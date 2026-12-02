import { NextRequest, NextResponse } from "next/server";

export const runtime = "edge";

const MAX_AUDIO_BYTES = 15 * 1024 * 1024; // 15 MB

const TRANSCRIBE_PROMPT =
  "Transkripkan ucapan manusia pada audio ini apa adanya ke teks Bahasa Indonesia (atau Inggris bila diucapkan dalam bahasa Inggris). " +
  "Dilarang keras menulis timestamp, kode waktu, atau durasi audio seperti 00:05, [00:05], atau 00:00-00:05. " +
  "Balas HANYA teks transkrip murni tanpa tanda kutip dan tanpa komentar. " +
  "Jika audio hanya hening, napas, atau noise tanpa ucapan manusia yang jelas, balas persis: [SILENCE]";

function normalizeMimeType(raw?: string | null): string {
  const base = (raw || "").split(";")[0].trim().toLowerCase();
  if (!base || base === "application/octet-stream") return "audio/webm";
  if (base === "audio/x-m4a" || base === "audio/m4a" || base === "video/mp4") return "audio/mp4";
  if (base === "video/webm") return "audio/webm";
  if (base === "audio/x-wav" || base === "audio/wave" || base === "audio/vnd.wave") return "audio/wav";
  return base;
}

function arrayBufferToBase64(ab: ArrayBuffer): string {
  const bytes = new Uint8Array(ab);
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    parts.push(String.fromCharCode(...sub));
  }
  return btoa(parts.join(""));
}

/**
 * Strip model tags and audio-duration timestamps (e.g. `00:05`, `[00:00 - 00:05]`)
 * while preserving legitimate clock times preceded by words like `jam`, `pukul`, or `at`.
 */
function cleanTranscript(raw: string, isPartialStream = false): string {
  let cleaned = raw
    .replace(/\[(?:silence|silent|hening|no[_\s-]?speech|inaudible|music|musik|noise|blank[_\s-]?audio)[^\]]*\]/gi, "")
    .replace(/\((?:silence|silent|hening|no[_\s-]?speech|inaudible|music|musik|noise)[^)]*\)/gi, "")
    // Bracketed or parenthesized timestamps / ranges, e.g. [00:05], (00:05), [00:00 - 00:05]
    .replace(/[\[(]\s*\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:\s*[-–—]\s*\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?)?\s*[\])]/g, "")
    // Explicit timestamp ranges like 00:00 - 00:05 or 00:00-00:05
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\s*[-–—]\s*\d{1,2}:\d{2}(?::\d{2})?\b/g, "");

  if (isPartialStream) {
    // Avoid flashing incomplete bracket tags like "[SI..." or "[00:..." while SSE chunks arrive
    cleaned = cleaned.replace(/\[[^\]]*$/g, "");
  }

  cleaned = cleaned
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/^\s*(transkrip|transcript)\s*:\s*/i, "")
    // Leading unbracketed timestamp like "00:05 Halo" or "00:05: Halo"
    .replace(/^\s*0?\d:\d{2}(?::\d{2})?(?:\s*[:\-–—]|\s+)/, "")
    // Standalone 00:xx (not preceded by jam/pukul/at/sekitar/pukulan)
    .replace(/(?<!\b(?:jam|pukul|at|sekitar|kira-kira)\s+)00:\d{2}(?::\d{2})?\b[.,]*/gi, "")
    // Trailing unbracketed short duration timestamp at end of text (e.g. "Halo OneMind 00:05" or "Halo 01:02.")
    .replace(/(?<!\b(?:jam|pukul|at|sekitar|kira-kira))(?:\s+|^)0?\d:\d{2}(?::\d{2})?(?:\.\d+)?[.,!?]*\s*$/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return "";
  if (/^[\s.,!?;:\-_0\[\]()]+$/.test(cleaned)) return "";
  if (/^0?\d:\d{2}(?::\d{2})?$/.test(cleaned)) return "";
  return cleaned;
}

async function readAudioInput(req: NextRequest): Promise<{ arrayBuffer: ArrayBuffer; mimeType: string } | null> {
  const contentType = (req.headers.get("content-type") || "").toLowerCase();

  if (
    contentType.startsWith("audio/") ||
    contentType.startsWith("video/") ||
    contentType.startsWith("application/octet-stream")
  ) {
    const ab = await req.arrayBuffer();
    const mimeHeader = req.headers.get("x-audio-mime") || contentType;
    return {
      arrayBuffer: ab,
      mimeType: normalizeMimeType(mimeHeader),
    };
  }

  const formData = await req.formData();
  const audioFile = formData.get("audio");
  if (!audioFile || !(audioFile instanceof Blob)) {
    return null;
  }
  const ab = await audioFile.arrayBuffer();
  return {
    arrayBuffer: ab,
    mimeType: normalizeMimeType(
      (formData.get("mimeType") as string | null) || audioFile.type
    ),
  };
}

async function runCloudflareWhisper(
  cfAccount: string,
  cfToken: string,
  base64Audio: string
): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  try {
    const cfTurboRes = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${cfAccount}/ai/run/@cf/openai/whisper-large-v3-turbo`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cfToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          audio: base64Audio,
          task: "transcribe",
          language: "id",
          vad_filter: true,
        }),
        signal: AbortSignal.timeout(8500),
      }
    );

    if (!cfTurboRes.ok) {
      const errBody = await cfTurboRes.text().catch(() => "");
      return { ok: false, error: `cf-whisper-turbo:${cfTurboRes.status}:${errBody.slice(0, 120)}` };
    }

    const data = await cfTurboRes.json();
    const durationAfterVad = data?.result?.transcription_info?.duration_after_vad;
    if (typeof durationAfterVad === "number" && durationAfterVad <= 0) {
      return { ok: true, text: "" };
    }
    return { ok: true, text: cleanTranscript(data?.result?.text || "") };
  } catch (err) {
    return { ok: false, error: `cf-whisper-turbo:${err instanceof Error ? err.message : String(err)}` };
  }
}

export async function POST(req: NextRequest) {
  try {
    const parsed = await readAudioInput(req);
    if (!parsed) {
      return NextResponse.json(
        { error: "File audio tidak ditemukan." },
        { status: 400 }
      );
    }

    const { arrayBuffer, mimeType } = parsed;
    const url = new URL(req.url);
    const wantsStream = url.searchParams.get("stream") === "1";

    if (arrayBuffer.byteLength < 100) {
      if (wantsStream) {
        return new Response(`data: ${JSON.stringify({ text: "", done: true })}\n\n`, {
          headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache" },
        });
      }
      return NextResponse.json({ text: "" });
    }
    if (arrayBuffer.byteLength > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { error: "Rekaman suara terlalu panjang (maksimal 15 MB)." },
        { status: 413 }
      );
    }

    const base64Audio = arrayBufferToBase64(arrayBuffer);
    const geminiKey = (
      process.env.GEMINI_VOICE_API_KEY ||
      process.env.GEMINI_API_KEY ||
      ""
    ).trim();
    const cfAccount = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
    const cfToken = (
      process.env.CLOUDFLARE_API_TOKEN ||
      process.env.CLOUDFLARE_API_KEY ||
      ""
    ).trim();

    if (wantsStream) {
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          const emit = (payload: Record<string, unknown>) => {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
          };

          const errors: string[] = [];
          if (geminiKey) {
            for (const modelName of ["gemini-3.5-flash-lite", "gemini-flash-lite-latest"]) {
              try {
                const res = await fetch(
                  `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:streamGenerateContent?alt=sse&key=${geminiKey}`,
                  {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      contents: [
                        {
                          role: "user",
                          parts: [
                            { inlineData: { mimeType, data: base64Audio } },
                            { text: TRANSCRIBE_PROMPT },
                          ],
                        },
                      ],
                      generationConfig: {
                        temperature: 0,
                        maxOutputTokens: 256,
                        thinkingConfig: { thinkingLevel: "minimal" },
                      },
                    }),
                    signal: AbortSignal.timeout(7000),
                  }
                );

                if (!res.ok || !res.body) {
                  const errBody = await res.text().catch(() => "");
                  errors.push(`${modelName}:${res.status}:${errBody.slice(0, 120)}`);
                  continue;
                }

                const reader = res.body.getReader();
                const decoder = new TextDecoder();
                let sseBuffer = "";
                let rawAccum = "";
                let lastEmitted = "";

                while (true) {
                  const { value, done } = await reader.read();
                  if (done) break;
                  sseBuffer += decoder.decode(value, { stream: true });

                  const lines = sseBuffer.split("\n");
                  sseBuffer = lines.pop() ?? "";
                  for (const rawLine of lines) {
                    const line = rawLine.trim();
                    if (!line.startsWith("data:")) continue;
                    const jsonStr = line.slice(5).trim();
                    if (!jsonStr || jsonStr === "[DONE]") continue;
                    try {
                      const chunk = JSON.parse(jsonStr);
                      const delta =
                        chunk?.candidates?.[0]?.content?.parts
                          ?.map((p: { text?: string }) => p.text || "")
                          .join("") || "";
                      if (delta) {
                        rawAccum += delta;
                        const cleanPartial = cleanTranscript(rawAccum, true);
                        if (cleanPartial && cleanPartial !== lastEmitted) {
                          lastEmitted = cleanPartial;
                          emit({ text: cleanPartial, done: false, engine: modelName });
                        }
                      }
                    } catch {}
                  }
                }

                const finalText = cleanTranscript(rawAccum, false);
                emit({ text: finalText, done: true, engine: modelName });
                controller.close();
                return;
              } catch (err) {
                errors.push(`${modelName}:${err instanceof Error ? err.message : String(err)}`);
              }
            }
          }

          if (cfAccount && cfToken) {
            const cfResult = await runCloudflareWhisper(cfAccount, cfToken, base64Audio);
            if (cfResult.ok) {
              emit({ text: cfResult.text, done: true, engine: "cf-whisper-turbo" });
              controller.close();
              return;
            }
            errors.push(cfResult.error);
          }

          console.error("[voice-transcribe:stream] All engines failed:", errors);
          emit({ error: "Gagal mengubah suara menjadi teks. Silakan coba lagi sebentar.", done: true });
          controller.close();
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
        },
      });
    }

    const errors: string[] = [];

    // 1. Primary Engine: Gemini 3.5 Flash Lite (minimal thinking -> low latency on Edge)
    if (geminiKey) {
      for (const modelName of ["gemini-3.5-flash-lite", "gemini-flash-lite-latest"]) {
        try {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${geminiKey}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                contents: [
                  {
                    role: "user",
                    parts: [
                      { inlineData: { mimeType, data: base64Audio } },
                      { text: TRANSCRIBE_PROMPT },
                    ],
                  },
                ],
                generationConfig: {
                  temperature: 0,
                  maxOutputTokens: 256,
                  thinkingConfig: { thinkingLevel: "minimal" },
                },
              }),
              signal: AbortSignal.timeout(7000),
            }
          );

          if (res.ok) {
            const data = await res.json();
            const rawText =
              data?.candidates?.[0]?.content?.parts
                ?.map((p: { text?: string }) => p.text || "")
                .join(" ") || "";
            const text = cleanTranscript(rawText);
            return NextResponse.json({ text, engine: modelName });
          } else {
            const errBody = await res.text().catch(() => "");
            errors.push(`${modelName}:${res.status}:${errBody.slice(0, 120)}`);
          }
        } catch (err) {
          errors.push(`${modelName}:${err instanceof Error ? err.message : String(err)}`);
        }
      }
    }

    // 2. Automatic Failover Engine: Cloudflare Workers AI Whisper Large v3 Turbo (with VAD)
    if (cfAccount && cfToken) {
      const cfResult = await runCloudflareWhisper(cfAccount, cfToken, base64Audio);
      if (cfResult.ok) {
        return NextResponse.json({ text: cfResult.text, engine: "cf-whisper-turbo" });
      }
      errors.push(cfResult.error);
    }

    console.error("[voice-transcribe] All engines failed:", errors);
    return NextResponse.json(
      {
        error: "Gagal mengubah suara menjadi teks. Silakan coba lagi sebentar.",
      },
      { status: 502 }
    );
  } catch (err) {
    console.error("[voice-transcribe] Unexpected error:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memproses rekaman suara." },
      { status: 500 }
    );
  }
}
