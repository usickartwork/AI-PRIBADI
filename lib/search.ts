import { searchSearxng, SearchResult } from "./searxng";

export type { SearchResult };

export interface BrowseContextBlock {
  title: string;
  url: string;
  content: string;
  publishedDate?: string;
}

export interface BrowseWebResult {
  sources: SearchResult[];
  richBlocks: BrowseContextBlock[];
  answer?: string;
  cleanedQuery: string;
}

interface TavilyResultItem {
  title?: string;
  url?: string;
  content?: string;
  published_date?: string;
}

const TRACKING_PARAM_PREFIXES = ["utm_", "fbclid", "gclid", "mc_cid", "mc_eid"];

function normalizeUrlForDedupe(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    parsed.hash = "";
    for (const key of Array.from(parsed.searchParams.keys())) {
      const lower = key.toLowerCase();
      if (TRACKING_PARAM_PREFIXES.some((p) => lower === p || lower.startsWith(p))) {
        parsed.searchParams.delete(key);
      }
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, "") || "/";
    return `${parsed.origin.toLowerCase()}${cleanPath}${parsed.search}`;
  } catch {
    return rawUrl.trim();
  }
}

function isSafePublicHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (
      !host ||
      host === "localhost" ||
      host === "::1" ||
      host === "0.0.0.0" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host.startsWith("127.") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function extractUrls(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s<>"'`)\]]+/gi) ?? [];
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;:!?]+$/, "");
    if (!isSafePublicHttpUrl(cleaned)) continue;
    const key = normalizeUrlForDedupe(cleaned);
    if (!seen.has(key)) {
      seen.add(key);
      urls.push(cleaned);
    }
    if (urls.length >= 3) break;
  }
  return urls;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCharCode(n) : "";
    });
}

function htmlToReadableText(raw: string, fallbackTitle: string): { title: string; text: string } {
  const titleMatch = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch
    ? decodeHtmlEntities(titleMatch[1].replace(/\s+/g, " ").trim())
    : fallbackTitle;

  const stripped = raw
    .replace(/<(script|style|noscript|svg|iframe|nav|footer|aside)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/?(p|div|section|article|main|li|h[1-6]|tr|br)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  const text = decodeHtmlEntities(stripped)
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim()
    .slice(0, 2200);

  return { title: title || fallbackTitle, text };
}

async function fetchReadablePage(
  url: string,
  timeoutMs = 2600,
): Promise<{ title: string; url: string; text: string } | null> {
  if (!isSafePublicHttpUrl(url)) return null;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; OneMindBot/1.0; +https://onemind.web.id)",
        Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
        "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
      },
      signal: controller.signal,
    });

    if (!res.ok) return null;
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (
      !contentType.includes("text/html") &&
      !contentType.includes("application/xhtml") &&
      !contentType.includes("text/plain")
    ) {
      return null;
    }

    const raw = (await res.text()).slice(0, 180_000);
    const hostname = (() => {
      try {
        return new URL(url).hostname.replace(/^www\./, "");
      } catch {
        return url;
      }
    })();

    if (contentType.includes("text/plain")) {
      const clean = raw.replace(/\s+/g, " ").trim().slice(0, 2200);
      if (clean.length < 60) return null;
      return { title: hostname, url: res.url || url, text: clean };
    }

    const { title, text } = htmlToReadableText(raw, hostname);
    if (text.length < 80) return null;
    return { title, url: res.url || url, text };
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

export function cleanBrowseQuery(rawQuery: string, historyContext?: string): string {
  const withoutUrls = rawQuery
    .replace(/https?:\/\/[^\s<>"'`)\]]+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  const strippedFiller = withoutUrls
    .replace(
      /^(?:tolong|coba|mohon|bisa|hai|halo|hey)?\s*(?:cari(?:kan)?|browsing|browse|search(?:\s+(?:web|google|internet))?|cek(?:kan)?|jelaskan|ringkas(?:kan)?|rangkum(?:kan)?|baca(?:kan)?)\s+(?:tentang|mengenai|soal|info(?:rmasi)?(?:\s+terbaru)?|link\s+ini|halaman\s+ini|artikel\s+ini)?\s*/i,
      "",
    )
    .trim();

  let query = strippedFiller.length >= 3 ? strippedFiller : withoutUrls;

  if (historyContext && query) {
    const wordCount = query.split(/\s+/).filter(Boolean).length;
    const isReferentialFollowUp =
      wordCount <= 7 &&
      /\b(itu|tersebut|ini|nya|mereka|dia|berapa|kapan|siapa|dimana|di mana|kenapa|mengapa|bagaimana|update|terbaru|harga|rilis|versi|spek|compare|vs)\b/i.test(
        query,
      );
    if (isReferentialFollowUp) {
      const topic = historyContext
        .replace(/https?:\/\/[^\s]+/gi, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 90);
      if (topic && !query.toLowerCase().includes(topic.toLowerCase().slice(0, 20))) {
        query = `${topic} — ${query}`;
      }
    }
  }

  return query.slice(0, 360).trim();
}

export async function searchTavily(
  query: string,
  apiKey: string,
  options?: { maxResults?: number; searchDepth?: "basic" | "advanced" },
): Promise<{ results: TavilyResultItem[]; answer?: string }> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 9500);

  try {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        api_key: apiKey.trim(),
        query: query.trim().slice(0, 380),
        search_depth: options?.searchDepth ?? "advanced",
        max_results: options?.maxResults ?? 6,
        include_answer: true,
        include_raw_content: false,
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      let msg = errText.slice(0, 150);
      try {
        const parsed = JSON.parse(errText);
        if (parsed.detail?.error) msg = parsed.detail.error;
        else if (parsed.message) msg = parsed.message;
      } catch {}

      if (res.status === 401 || res.status === 403) {
        throw new Error(`API Key Tavily tidak valid. Periksa TAVILY_API_KEY di Vercel Dashboard.`);
      }

      throw new Error(`Tavily API merespons error (HTTP ${res.status}): ${msg}`);
    }

    const data = (await res.json()) as {
      answer?: string;
      results?: TavilyResultItem[];
    };

    return {
      answer: typeof data.answer === "string" && data.answer.trim() ? data.answer.trim() : undefined,
      results: Array.isArray(data.results) ? data.results.slice(0, options?.maxResults ?? 6) : [],
    };
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    if (err instanceof Error) {
      if (err.name === "AbortError") {
        throw new Error("Waktu pencarian web habis (timeout 9.5d).");
      }
      throw err;
    }
    throw new Error("Terjadi kesalahan saat mengontak Tavily API.");
  }
}

export async function browseWeb(
  rawInput: string,
  options?: { historyContext?: string },
): Promise<BrowseWebResult> {
  const explicitUrls = extractUrls(rawInput);
  const cleanedQuery = cleanBrowseQuery(rawInput, options?.historyContext);
  const tavilyKey = process.env.TAVILY_API_KEY?.trim();
  const searxngUrl = process.env.SEARXNG_URL?.trim();
  const hasRemoteSearxng = Boolean(
    searxngUrl && !searxngUrl.includes("localhost") && !searxngUrl.includes("127.0.0.1"),
  );

  // Start direct page reads in parallel whenever user shares URLs
  const directReadsPromise = Promise.all(
    explicitUrls.map((url) => fetchReadablePage(url, 3200)),
  );

  let tavilyAnswer: string | undefined;
  let searchItems: TavilyResultItem[] = [];
  let searchFailure: Error | null = null;

  const shouldSearchWeb = Boolean(cleanedQuery) && (explicitUrls.length === 0 || cleanedQuery.length >= 6);

  if (shouldSearchWeb) {
    if (tavilyKey) {
      try {
        const res = await searchTavily(cleanedQuery, tavilyKey, {
          maxResults: 6,
          searchDepth: "advanced",
        });
        tavilyAnswer = res.answer;
        searchItems = res.results;
      } catch (err) {
        searchFailure = err instanceof Error ? err : new Error("Gagal melakukan web search.");
      }
    } else if (hasRemoteSearxng) {
      try {
        const sx = await searchSearxng(cleanedQuery);
        searchItems = sx.map((item) => ({
          title: item.title,
          url: item.url,
          content: item.snippet,
        }));
      } catch (err) {
        searchFailure = err instanceof Error ? err : new Error("Gagal melakukan web search.");
      }
    } else if (explicitUrls.length === 0) {
      throw new Error(
        "Fitur Web Search memerlukan TAVILY_API_KEY pada Vercel Dashboard (Settings -> Environment Variables). Silakan dapatkan API key gratis di https://tavily.com.",
      );
    }
  }

  const directPages = (await directReadsPromise).filter(
    (page): page is NonNullable<typeof page> => page !== null,
  );

  // Merge direct URLs first, then search results (deduplicated by normalized URL)
  const merged = new Map<string, BrowseContextBlock>();

  for (const page of directPages) {
    const key = normalizeUrlForDedupe(page.url);
    merged.set(key, {
      title: page.title,
      url: page.url,
      content: page.text,
    });
  }

  for (const item of searchItems) {
    if (!item.url) continue;
    const key = normalizeUrlForDedupe(item.url);
    const existing = merged.get(key);
    const content = (item.content || "").trim();
    if (!existing) {
      merged.set(key, {
        title: (item.title || item.url).trim(),
        url: item.url.trim(),
        content,
        publishedDate: item.published_date,
      });
    } else if (content.length > existing.content.length) {
      existing.content = content;
      if (item.published_date && !existing.publishedDate) {
        existing.publishedDate = item.published_date;
      }
    }
  }

  const blocks = Array.from(merged.values()).slice(0, 6);

  // Enrich up to 2 top search results with short snippets so the LLM gets deeper factual details
  const candidatesToEnrich = blocks
    .filter((b) => b.content.length < 320 && !explicitUrls.includes(b.url))
    .slice(0, 2);

  if (candidatesToEnrich.length > 0) {
    const enriched = await Promise.all(
      candidatesToEnrich.map((b) => fetchReadablePage(b.url, 2200)),
    );
    enriched.forEach((page, idx) => {
      if (page && page.text.length > candidatesToEnrich[idx].content.length) {
        candidatesToEnrich[idx].content = page.text;
        if (!candidatesToEnrich[idx].title || candidatesToEnrich[idx].title === candidatesToEnrich[idx].url) {
          candidatesToEnrich[idx].title = page.title;
        }
      }
    });
  }

  if (blocks.length === 0 && searchFailure) {
    throw searchFailure;
  }

  const sources: SearchResult[] = blocks.map((b) => ({
    title: b.title || b.url || "Tanpa Judul",
    url: b.url,
    snippet: b.content.replace(/\s+/g, " ").trim().slice(0, 320),
  }));

  return {
    sources,
    richBlocks: blocks,
    answer: tavilyAnswer,
    cleanedQuery: cleanedQuery || rawInput.trim(),
  };
}

export async function searchWeb(query: string): Promise<SearchResult[]> {
  const { sources } = await browseWeb(query);
  return sources;
}
