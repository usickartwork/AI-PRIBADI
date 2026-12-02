/**
 * Client-side 16kHz PCM audio helpers and SSE streaming consumer for responsive mobile STT.
 */

export function downsampleToInt16(
  input: Float32Array,
  inputSampleRate: number,
  targetSampleRate = 16000
): Int16Array {
  if (!input.length) return new Int16Array(0);
  if (inputSampleRate === targetSampleRate) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }

  const ratio = inputSampleRate / targetSampleRate;
  const outLength = Math.max(1, Math.round(input.length / ratio));
  const out = new Int16Array(outLength);

  for (let i = 0; i < outLength; i++) {
    const srcIdx = i * ratio;
    const idx0 = Math.floor(srcIdx);
    const idx1 = Math.min(input.length - 1, idx0 + 1);
    const frac = srcIdx - idx0;
    const sample = input[idx0] * (1 - frac) + input[idx1] * frac;
    const clamped = Math.max(-1, Math.min(1, sample));
    out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  return out;
}

export function encodeWav16kMono(
  chunks: Int16Array[],
  totalSamples: number,
  sampleRate = 16000
): Blob {
  const dataByteLength = totalSamples * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataByteLength, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM format chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, "data");
  view.setUint32(40, dataByteLength, true);

  const pcmView = new Int16Array(buffer, 44, totalSamples);
  let offset = 0;
  for (const chunk of chunks) {
    if (offset >= totalSamples) break;
    const remaining = totalSamples - offset;
    if (chunk.length <= remaining) {
      pcmView.set(chunk, offset);
      offset += chunk.length;
    } else {
      pcmView.set(chunk.subarray(0, remaining), offset);
      offset += remaining;
    }
  }

  return new Blob([buffer], { type: "audio/wav" });
}

export function int16ToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    parts.push(String.fromCharCode(...sub));
  }
  return btoa(parts.join(""));
}

export async function decodeWsTextPayload(data: unknown): Promise<string> {
  if (typeof data === "string") return data;
  if (typeof Blob !== "undefined" && data instanceof Blob) {
    return data.text();
  }
  if (data instanceof ArrayBuffer) {
    return new TextDecoder().decode(data);
  }
  if (ArrayBuffer.isView(data)) {
    return new TextDecoder().decode(data);
  }
  return "";
}

export function sanitizeTranscriptText(raw: string): string {
  const cleaned = raw
    .replace(/<(?:noise|silence|music|inaudible|unk)[^>]*>/gi, "")
    .replace(/\[(?:silence|silent|hening|no[_\s-]?speech|inaudible|music|musik|noise|blank[_\s-]?audio)[^\]]*\]/gi, "")
    .replace(/\((?:silence|silent|hening|no[_\s-]?speech|inaudible|music|musik|noise)[^)]*\)/gi, "")
    .replace(/[\[(]\s*\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:\s*[-–—]\s*\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?)?\s*[\])]/g, "")
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\s*[-–—]\s*\d{1,2}:\d{2}(?::\d{2})?\b/g, "")
    .replace(/(?<!\b(?:jam|pukul|at|sekitar|kira-kira)\s+)00:\d{2}(?::\d{2})?\b[.,]*/gi, "")
    .replace(/(?<!\b(?:jam|pukul|at|sekitar|kira-kira))(?:\s+|^)0?\d:\d{2}(?::\d{2})?(?:\.\d+)?[.,!?]*\s*$/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned || /^[\s.,!?;:\-_0\[\]()]+$/.test(cleaned)) return "";
  if (/^0?\d:\d{2}(?::\d{2})?$/.test(cleaned)) return "";
  return cleaned;
}

export interface StreamTranscriptResult {
  text: string;
  engine?: string;
  error?: string;
}

export async function consumeSseTranscript(
  res: Response,
  onPartial?: (partialText: string) => void
): Promise<StreamTranscriptResult> {
  const ct = (res.headers.get("content-type") || "").toLowerCase();
  if (!ct.includes("text/event-stream") || !res.body) {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { text: "", error: data?.error || "Gagal mengubah suara menjadi teks." };
    }
    const text = typeof data?.text === "string" ? data.text.trim() : "";
    if (text && onPartial) onPartial(text);
    return { text, engine: data?.engine };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let latestText = "";
  let engine: string | undefined;
  let errorMsg: string | undefined;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });

    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr || jsonStr === "[DONE]") continue;
      try {
        const evt = JSON.parse(jsonStr);
        if (typeof evt.engine === "string") engine = evt.engine;
        if (typeof evt.error === "string") errorMsg = evt.error;
        if (typeof evt.text === "string") {
          latestText = evt.text.trim();
          if (latestText && onPartial) {
            onPartial(latestText);
          }
        }
      } catch {}
    }
  }

  return { text: latestText, engine, error: errorMsg };
}
