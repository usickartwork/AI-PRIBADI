import { NextRequest, NextResponse } from "next/server";

export const runtime = "edge";

const MAX_AUDIO_BYTES = 15 * 1024 * 1024; // 15 MB

function normalizeMimeType(raw?: string | null): string {
  const base = (raw || "").split(";")[0].trim().toLowerCase();
  if (!base || base === "application/octet-stream") return "audio/webm";
  if (base === "audio/x-m4a" || base === "audio/m4a" || base === "video/mp4") return "audio/mp4";
  if (base === "video/webm") return "audio/webm";
  if (base === "audio/x-wav") return "audio/wav";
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

function cleanTranscript(raw: string): string {
  const cleaned = raw
    .replace(/\[(?:silence|silent|hening|no[_\s-]?speech|inaudible|music|musik|noise|blank[_\s-]?audio)[^\]]*\]/gi, "")
    .replace(/\((?:silence|silent|hening|no[_\s-]?speech|inaudible|music|musik|noise)[^)]*\)/gi, "")
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/^\s*(transkrip|transcript)\s*:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return "";
  if (/^[\s.,!?;:\-_0]+$/.test(cleaned)) return "";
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
    if (arrayBuffer.byteLength < 100) {
      return NextResponse.json({ text: "" });
    }
    if (arrayBuffer.byteLength > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { error: "Rekaman suara terlalu panjang (maksimal 15 MB)." },
        { status: 413 }
      );
    }

    const base64Audio = arrayBufferToBase64(arrayBuffer);
    const errors: string[] = [];

    // 1. Primary Engine: Gemini 3.5 Flash Lite (minimal thinking -> low latency on Edge)
    const geminiKey = (
      process.env.GEMINI_VOICE_API_KEY ||
      process.env.GEMINI_API_KEY ||
      ""
    ).trim();

    if (geminiKey) {
      const prompt =
        "Transkripkan ucapan manusia pada audio ini ke dalam teks Bahasa Indonesia (atau Inggris bila diucapkan dalam bahasa Inggris) dengan persis dan alami. " +
        "Balas HANYA teks transkrip murni tanpa tanda kutip dan tanpa komentar. " +
        "Jika audio hanya hening atau noise tanpa ucapan manusia yang jelas, balas persis: [SILENCE]";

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
                      { text: prompt },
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
    const cfAccount = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
    const cfToken = (
      process.env.CLOUDFLARE_API_TOKEN ||
      process.env.CLOUDFLARE_API_KEY ||
      ""
    ).trim();

    if (cfAccount && cfToken) {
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

        if (cfTurboRes.ok) {
          const data = await cfTurboRes.json();
          const durationAfterVad = data?.result?.transcription_info?.duration_after_vad;
          if (typeof durationAfterVad === "number" && durationAfterVad <= 0) {
            return NextResponse.json({ text: "", engine: "cf-whisper-turbo" });
          }
          const text = cleanTranscript(data?.result?.text || "");
          return NextResponse.json({ text, engine: "cf-whisper-turbo" });
        } else {
          const errBody = await cfTurboRes.text().catch(() => "");
          errors.push(`cf-whisper-turbo:${cfTurboRes.status}:${errBody.slice(0, 120)}`);
        }
      } catch (err) {
        errors.push(`cf-whisper-turbo:${err instanceof Error ? err.message : String(err)}`);
      }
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
