import { NextRequest, NextResponse } from "next/server";

const MAX_AUDIO_BYTES = 15 * 1024 * 1024; // 15 MB

function normalizeMimeType(raw?: string | null): string {
  const base = (raw || "").split(";")[0].trim().toLowerCase();
  if (!base || base === "application/octet-stream") return "audio/webm";
  if (base === "audio/x-m4a" || base === "audio/m4a" || base === "video/mp4") return "audio/mp4";
  if (base === "video/webm") return "audio/webm";
  if (base === "audio/x-wav") return "audio/wav";
  return base;
}

function cleanTranscript(raw: string): string {
  return raw
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/^\s*(transkrip|transcript)\s*:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const audioFile = formData.get("audio");

    if (!audioFile || !(audioFile instanceof Blob)) {
      return NextResponse.json(
        { error: "File audio tidak ditemukan." },
        { status: 400 }
      );
    }

    if (audioFile.size < 100) {
      return NextResponse.json({ text: "" });
    }

    if (audioFile.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { error: "Rekaman suara terlalu panjang (maksimal 15 MB)." },
        { status: 413 }
      );
    }

    const arrayBuffer = await audioFile.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const base64Audio = buffer.toString("base64");
    const mimeType = normalizeMimeType(
      (formData.get("mimeType") as string | null) || audioFile.type
    );

    const errors: string[] = [];

    // 1. Primary Engine: Cloudflare Workers AI Whisper Large v3 Turbo (with VAD filter)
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

      // 2. Secondary Failover: Cloudflare Workers AI Whisper Base
      try {
        const cfBaseRes = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${cfAccount}/ai/run/@cf/openai/whisper`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${cfToken}`,
              "Content-Type": "application/octet-stream",
            },
            body: buffer,
          }
        );

        if (cfBaseRes.ok) {
          const data = await cfBaseRes.json();
          const text = cleanTranscript(data?.result?.text || "");
          return NextResponse.json({ text, engine: "cf-whisper" });
        } else {
          const errBody = await cfBaseRes.text().catch(() => "");
          errors.push(`cf-whisper:${cfBaseRes.status}:${errBody.slice(0, 120)}`);
        }
      } catch (err) {
        errors.push(`cf-whisper:${err instanceof Error ? err.message : String(err)}`);
      }
    }

    // 3. Tertiary Failover: Gemini Audio Transcription
    const geminiKey = (
      process.env.GEMINI_VOICE_API_KEY ||
      process.env.GEMINI_API_KEY ||
      ""
    ).trim();

    if (geminiKey) {
      const geminiModels = ["gemini-2.5-flash", "gemini-flash-latest"];
      const prompt =
        "Transkripkan ucapan audio ini secara akurat menjadi teks persis seperti yang diucapkan (utamakan bahasa Indonesia atau Inggris sesuai yang diucapkan, dengan kapitalisasi dan tanda baca alami). " +
        "Balas HANYA teks transkrip murni tanpa penjelasan, tanpa tanda kutip, dan tanpa label pembicara. " +
        "Jika audio hanya berisi hening atau noise tanpa ucapan manusia yang jelas, balas kosong saja.";

      for (const modelName of geminiModels) {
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
                      {
                        inlineData: {
                          mimeType,
                          data: base64Audio,
                        },
                      },
                      { text: prompt },
                    ],
                  },
                ],
                generationConfig: {
                  temperature: 0.1,
                  maxOutputTokens: 1024,
                },
              }),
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
