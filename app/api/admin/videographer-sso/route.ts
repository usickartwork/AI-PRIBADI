export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession, getAdminSupabaseClient } from "@/lib/adminServer";

const CONFIG_ROW_ID = "videographer_admin_config";
const DEFAULT_SSO_PARAM = "sso";
const TOKEN_TTL_SECONDS = 300; // 5 menit

interface StoredVideographerConfig {
  targetUrl: string;
  ssoParamName: string;
  ssoSecret?: string;
  updatedAt?: string;
  updatedBy?: string;
}

function sanitizeSsoParamName(raw?: string | null): string {
  const cleaned = (raw || "").trim().replace(/[^a-zA-Z0-9_-]/g, "");
  return cleaned || DEFAULT_SSO_PARAM;
}

function validateTargetUrl(rawUrl?: string | null): { valid: true; url: string } | { valid: false; error: string } {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) {
    return { valid: true, url: "" };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: "Format URL tidak valid. Gunakan URL lengkap seperti https://minisoccerdocs.vercel.app/admin" };
  }

  const isLocalhost = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (parsed.protocol !== "https:" && !(isLocalhost && parsed.protocol === "http:")) {
    return { valid: false, error: "URL harus menggunakan protokol https:// (atau http:// khusus localhost)." };
  }

  return { valid: true, url: parsed.toString() };
}

function signHs256Jwt(payload: Record<string, unknown>, secret: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

function buildEmbedUrl(targetUrl: string, ssoParamName: string, token: string | null): string {
  if (!targetUrl) return "";
  try {
    const u = new URL(targetUrl);
    u.searchParams.set("embed", "onemind");
    if (token) {
      u.searchParams.set(ssoParamName, token);
    }
    return u.toString();
  } catch {
    return targetUrl;
  }
}

async function readStoredConfig(): Promise<StoredVideographerConfig> {
  const envFallbackUrl = process.env.VIDEOGRAPHER_ADMIN_URL?.trim() || "";
  const supabase = getAdminSupabaseClient();
  if (!supabase) {
    return { targetUrl: envFallbackUrl, ssoParamName: DEFAULT_SSO_PARAM };
  }

  try {
    const { data, error } = await supabase
      .from("system_maintenance")
      .select("is_enabled, message, updated_at, updated_by")
      .eq("id", CONFIG_ROW_ID)
      .maybeSingle();

    if (error || !data || !data.message) {
      return { targetUrl: envFallbackUrl, ssoParamName: DEFAULT_SSO_PARAM };
    }

    const parsed = JSON.parse(data.message) as Partial<StoredVideographerConfig>;
    return {
      targetUrl: (parsed.targetUrl || envFallbackUrl || "").trim(),
      ssoParamName: sanitizeSsoParamName(parsed.ssoParamName),
      ssoSecret: typeof parsed.ssoSecret === "string" ? parsed.ssoSecret : undefined,
      updatedAt: data.updated_at || parsed.updatedAt,
      updatedBy: data.updated_by || parsed.updatedBy,
    };
  } catch {
    return { targetUrl: envFallbackUrl, ssoParamName: DEFAULT_SSO_PARAM };
  }
}

/**
 * GET /api/admin/videographer-sso
 * Mengembalikan konfigurasi integrasi minisoccerdocs dan menandatangani token SSO
 * khusus untuk akun yang terverifikasi sebagai Admin OneMind.
 */
export async function GET() {
  const adminAuth = await verifyAdminSession();
  if (!adminAuth.authorized) {
    return NextResponse.json(
      { error: "Forbidden: Panel Admin videographer.mov hanya dapat diakses oleh Admin OneMind." },
      { status: adminAuth.status === 401 ? 401 : 403 }
    );
  }

  const stored = await readStoredConfig();
  const effectiveUrl = stored.targetUrl || process.env.VIDEOGRAPHER_ADMIN_URL?.trim() || "";
  const envSecret = process.env.VIDEOGRAPHER_SSO_SECRET?.trim() || "";
  const savedSecret = stored.ssoSecret?.trim() || "";
  const effectiveSecret = envSecret || savedSecret;
  const secretSource: "env" | "saved" | "none" = envSecret ? "env" : savedSecret ? "saved" : "none";
  const ssoParamName = sanitizeSsoParamName(stored.ssoParamName);

  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = nowSec + TOKEN_TTL_SECONDS;
  const token = effectiveSecret
    ? signHs256Jwt(
        {
          iss: "onemind",
          sub: adminAuth.userId,
          email: adminAuth.email,
          name: adminAuth.username || "Admin",
          role: "admin",
          iat: nowSec,
          exp: expSec,
          jti: crypto.randomBytes(8).toString("hex"),
        },
        effectiveSecret
      )
    : null;

  const embedUrl = buildEmbedUrl(effectiveUrl, ssoParamName, token);

  return NextResponse.json(
    {
      success: true,
      configured: Boolean(effectiveUrl),
      targetUrl: effectiveUrl,
      embedUrl,
      ssoEnabled: Boolean(effectiveSecret),
      secretSource,
      ssoParamName,
      token,
      expiresAt: token ? expSec * 1000 : null,
      adminEmail: adminAuth.email,
      updatedAt: stored.updatedAt || null,
      updatedBy: stored.updatedBy || null,
    },
    {
      headers: { "Cache-Control": "no-store, max-age=0" },
    }
  );
}

/**
 * POST /api/admin/videographer-sso
 * Menyimpan URL admin minisoccerdocs, nama query param SSO, serta membuat/mengatur SSO secret.
 * Hanya dapat dipanggil oleh Admin OneMind yang sah.
 */
export async function POST(req: NextRequest) {
  const adminAuth = await verifyAdminSession();
  if (!adminAuth.authorized) {
    return NextResponse.json(
      { error: "Forbidden: Pengaturan Admin videographer.mov hanya dapat diubah oleh Admin OneMind." },
      { status: adminAuth.status === 401 ? 401 : 403 }
    );
  }

  const supabase = getAdminSupabaseClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Service Unavailable: Layanan penyimpanan server belum terkonfigurasi." },
      { status: 503 }
    );
  }

  try {
    const body = await req.json().catch(() => ({}));
    const existing = await readStoredConfig();

    const nextTargetUrlRaw = body.targetUrl !== undefined ? String(body.targetUrl) : existing.targetUrl;
    const urlCheck = validateTargetUrl(nextTargetUrlRaw);
    if (!urlCheck.valid) {
      return NextResponse.json({ error: urlCheck.error }, { status: 400 });
    }

    const nextSsoParam =
      body.ssoParamName !== undefined ? sanitizeSsoParamName(String(body.ssoParamName)) : existing.ssoParamName;

    let nextSecret = existing.ssoSecret;
    let generatedSecret: string | null = null;

    if (body.clearSecret === true) {
      nextSecret = undefined;
    } else if (body.generateSecret === true) {
      generatedSecret = crypto.randomBytes(32).toString("hex");
      nextSecret = generatedSecret;
    } else if (typeof body.ssoSecret === "string" && body.ssoSecret.trim().length > 0) {
      nextSecret = body.ssoSecret.trim();
    }

    const nowIso = new Date().toISOString();
    const payloadToStore: StoredVideographerConfig = {
      targetUrl: urlCheck.url,
      ssoParamName: nextSsoParam,
      ...(nextSecret ? { ssoSecret: nextSecret } : {}),
      updatedAt: nowIso,
      updatedBy: adminAuth.email,
    };

    const { error } = await supabase.from("system_maintenance").upsert(
      {
        id: CONFIG_ROW_ID,
        is_enabled: Boolean(urlCheck.url),
        title: "videographer_admin",
        message: JSON.stringify(payloadToStore),
        updated_at: nowIso,
        updated_by: adminAuth.email,
      },
      { onConflict: "id" }
    );

    if (error) {
      throw error;
    }

    const envSecret = process.env.VIDEOGRAPHER_SSO_SECRET?.trim() || "";
    const effectiveSecret = envSecret || nextSecret || "";
    const secretSource: "env" | "saved" | "none" = envSecret ? "env" : nextSecret ? "saved" : "none";

    const nowSec = Math.floor(Date.now() / 1000);
    const expSec = nowSec + TOKEN_TTL_SECONDS;
    const token = effectiveSecret
      ? signHs256Jwt(
          {
            iss: "onemind",
            sub: adminAuth.userId,
            email: adminAuth.email,
            name: adminAuth.username || "Admin",
            role: "admin",
            iat: nowSec,
            exp: expSec,
            jti: crypto.randomBytes(8).toString("hex"),
          },
          effectiveSecret
        )
      : null;

    const embedUrl = buildEmbedUrl(urlCheck.url, nextSsoParam, token);

    return NextResponse.json({
      success: true,
      configured: Boolean(urlCheck.url),
      targetUrl: urlCheck.url,
      embedUrl,
      ssoEnabled: Boolean(effectiveSecret),
      secretSource,
      ssoParamName: nextSsoParam,
      token,
      expiresAt: token ? expSec * 1000 : null,
      generatedSecret,
      updatedAt: nowIso,
      updatedBy: adminAuth.email,
    });
  } catch (err: unknown) {
    console.error("[api/admin/videographer-sso] POST error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan konfigurasi Admin videographer.mov." },
      { status: 500 }
    );
  }
}
