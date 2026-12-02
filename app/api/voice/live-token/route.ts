import { NextResponse } from "next/server";

export const runtime = "edge";

const LIVE_TRANSCRIBE_MODEL = "models/gemini-3.5-transcribe-live";
const LIVE_WS_ENDPOINT =
  "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained";

export async function POST() {
  try {
    const geminiKey = (
      process.env.GEMINI_VOICE_API_KEY ||
      process.env.GEMINI_API_KEY ||
      ""
    ).trim();

    if (!geminiKey) {
      return NextResponse.json(
        { error: "Konfigurasi Gemini API belum tersedia." },
        { status: 500 }
      );
    }

    const expireTime = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1alpha/auth_tokens?key=${geminiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uses: 1,
          expireTime,
          bidiGenerateContentSetup: {
            model: LIVE_TRANSCRIBE_MODEL,
            generationConfig: { responseModalities: ["TEXT"] },
            inputAudioTranscription: {},
          },
        }),
        signal: AbortSignal.timeout(5000),
      }
    );

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      console.error("[voice-live-token] upstream error:", res.status, errBody.slice(0, 200));
      return NextResponse.json(
        { error: "Gagal menyiapkan sesi suara real-time." },
        { status: 502 }
      );
    }

    const data = await res.json();
    const token = typeof data?.name === "string" ? data.name : "";
    if (!token) {
      return NextResponse.json(
        { error: "Token sesi suara tidak valid." },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        token,
        model: LIVE_TRANSCRIBE_MODEL,
        wsUrl: LIVE_WS_ENDPOINT,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[voice-live-token] unexpected error:", err);
    return NextResponse.json(
      { error: "Gagal terhubung ke layanan suara real-time." },
      { status: 500 }
    );
  }
}
