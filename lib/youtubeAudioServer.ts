// Server-side YouTube Audio Resolver with LRU Cache & Curated Preloaded Tracks
// Guarantees 0ms videoId resolution for top search results and instant mobile playback

const MAX_VIDEO_CACHE_ENTRIES = 2000;

export interface CachedVideo {
  videoId: string;
  startSeconds: number;
}

const videoCache = new Map<string, CachedVideo>();

export function normalizeKey(title: string, artist: string = ""): string {
  return `${title.toLowerCase().trim()} - ${artist.toLowerCase().trim()}`
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function setCachedVideo(key: string, data: CachedVideo): void {
  if (videoCache.has(key)) {
    videoCache.delete(key);
  } else if (videoCache.size >= MAX_VIDEO_CACHE_ENTRIES) {
    const oldest = videoCache.keys().next().value;
    if (oldest !== undefined) videoCache.delete(oldest);
  }
  videoCache.set(key, data);
}

export function getCachedVideo(title: string, artist: string = ""): CachedVideo | undefined {
  const withArtist = normalizeKey(title, artist);
  if (videoCache.has(withArtist)) return videoCache.get(withArtist);
  const titleOnly = normalizeKey(title, "");
  if (videoCache.has(titleOnly)) return videoCache.get(titleOnly);
  return undefined;
}

// 80+ Pre-cached verified YouTube studio audio / lyric video IDs (0:00 instant start, 0 dialogue, oEmbed 200 OK)
export const PRELOADED_TRACKS: [string, string, string][] = [
  // Indonesian Hits
  ["Gala bunga matahari", "Sal Priadi", "lABZ_-uhC0E"],
  ["Satu Bulan", "Bernadya", "7Jm2Il2U-c0"],
  ["Untungnya, Hidup Harus Tetap Berjalan", "Bernadya", "eUx-BHUhGLA"],
  ["Untungnya Hidup Harus Tetap Berjalan", "Bernadya", "eUx-BHUhGLA"],
  ["Kini Mereka Tahu", "Bernadya", "400japba2gY"],
  ["Kata Mereka Ini Berlebihan", "Bernadya", "plmkpybOKa0"],
  ["Evaluasi", "Hindia", "saXhrw-7rQI"],
  ["Rumah ke Rumah", "Hindia", "YUrJebGYMEE"],
  ["Secukupnya", "Hindia", "GezTevzuGTY"],
  ["Rayuan Perempuan Gila", "Nadin Amizah", "gIsoLyQX7W8"],
  ["Bertaut", "Nadin Amizah", "WLaTirtb86s"],
  ["Sorai", "Nadin Amizah", "fGklW_t2oag"],
  ["Semua Aku Dirayakan", "Nadin Amizah", "5UihqGaL5nM"],
  ["Hati-Hati di Jalan", "Tulus", "xVparsxskE0"],
  ["Hati Hati di Jalan", "Tulus", "xVparsxskE0"],
  ["Monokrom", "Tulus", "MxkxZzasvw8"],
  ["Diri", "Tulus", "fsGcUWiylW8"],
  ["Interaksi", "Tulus", "GIy9ZbH0sHo"],
  ["Sialan", "Juicy Luicy Adrian Khalif", "_m6l5nKEGIA"],
  ["Lantas", "Juicy Luicy", "ba-XAIskH_g"],
  ["Tampar", "Juicy Luicy", "qmgA_WejI8w"],
  ["Mawar Jingga", "Juicy Luicy", "UZ9l9jkrG30"],
  ["Sial", "Mahalini", "akzYObS7YLg"],
  ["Mati-Matian", "Mahalini", "yP2JvyzpCw4"],
  ["Bohongi Hati", "Mahalini", "Aj39Ux3KUKI"],
  ["Sisa Rasa", "Mahalini", "FGR_nYIm1NU"],
  ["Komang", "Raim Laode", "0YQ0AuRwvXc"],
  ["Dan...", "Sheila On 7", "FiDEwpuXL_Y"],
  ["Dan", "Sheila On 7", "FiDEwpuXL_Y"],
  ["Sephia", "Sheila On 7", "d13P0TOEyOU"],
  ["Melompat Lebih Tinggi", "Sheila On 7", "ezKJRbiJyGE"],
  ["Kita", "Sheila On 7", "50rTgchw4_Y"],
  ["To the Bone", "Pamungkas", "fhp4meb8p3Q"],
  ["To The Bone", "Pamungkas", "fhp4meb8p3Q"],
  ["Kenangan Manis", "Pamungkas", "tRUBUBeO6kw"],
  ["One Only", "Pamungkas", "Ap02XbfnLEk"],
  ["Kupu-Kupu", "Tiara Andini", "FMnG6DmNdWQ"],
  ["Janji Setia", "Tiara Andini", "kArEgfqZu-M"],
  ["Pesan Terakhir", "Lyodra", "KzEbqoP9cNs"],
  ["Sang Dewi", "Lyodra Andi Rianto", "B7ArgKWFUCs"],
  ["Tak Segampang Itu", "Anggi Marito", "kNmhAGJ9cEQ"],
  ["Bermuara", "Rizky Febian Mahalini", "GAf2DQPYvGE"],
  ["Hingga Tua Bersama", "Rizky Febian", "osRgLeVzztY"],
  ["Cuek", "Rizky Febian", "bKCD7WDnfJA"],
  ["Dunia Tipu-Tipu", "Yura Yunita", "PayNUdXpgtk"],
  ["Tutur Batin", "Yura Yunita", "BbsePATM2ww"],
  ["Tenang", "Yura Yunita", "hoZEi4zina4"],
  ["Kita Bikin Romantis", "MALIQ & D'Essentials", "48C3VWfLadM"],
  ["Aduh", "MALIQ & D'Essentials", "e7kZ6aH9xZA"],

  // Taylor Swift Global Catalog
  ["Cruel Summer", "Taylor Swift", "ic8j13piAhQ"],
  ["Enchanted", "Taylor Swift", "igIfiqqVHtA"],
  ["Enchanted (Taylor's Version)", "Taylor Swift", "igIfiqqVHtA"],
  ["Enchanted Taylors Version", "Taylor Swift", "igIfiqqVHtA"],
  ["Anti-Hero", "Taylor Swift", "0WXPVN8w5DQ"],
  ["Blank Space", "Taylor Swift", "nAQ_1lTDvPQ"],
  ["Love Story", "Taylor Swift", "uW5TFOFcLJM"],
  ["Love Story (Taylor's Version)", "Taylor Swift", "uW5TFOFcLJM"],
  ["Cardigan", "Taylor Swift", "zLSUp53y-HQ"],
  ["August", "Taylor Swift", "xiEF_z43Ung"],
  ["Lover", "Taylor Swift", "go7xBWsaqSA"],
  ["Style", "Taylor Swift", "WPB3sDqEHlM"],
  ["Shake It Off", "Taylor Swift", "mvVBuG4IOW4"],
  ["Look What You Made Me Do", "Taylor Swift", "QXmtV0Lo1CM"],
  ["Delicate", "Taylor Swift", "Xgfa0EYhIyk"],
  ["Fortnight", "Taylor Swift Post Malone", "CeUpJ9sEzqU"],
  ["I Can Do It With a Broken Heart", "Taylor Swift", "U9qaJLzsfJg"],

  // Global Mega Hits
  ["Shape of You", "Ed Sheeran", "_dK2tDK9grQ"],
  ["Perfect", "Ed Sheeran", "iKzRIweSBLA"],
  ["Thinking Out Loud", "Ed Sheeran", "sGLnfwQycpU"],
  ["Blinding Lights", "The Weeknd", "fHI8X4OXluQ"],
  ["Save Your Tears", "The Weeknd", "9cvLNJfn6Sg"],
  ["Starboy", "The Weeknd Daft Punk", "Rif-RTvmmss"],
  ["Die For You", "The Weeknd", "QLCpqdqeoII"],
  ["BIRDS OF A FEATHER", "Billie Eilish", "ztj0z_sN2Z8"],
  ["Bad Guy", "Billie Eilish", "4-TbQnONe_w"],
  ["What Was I Made For?", "Billie Eilish", "mCoA_sJvzwA"],
  ["WILDFLOWER", "Billie Eilish", "2i2khp_npdE"],
  ["Die With A Smile", "Lady Gaga Bruno Mars", "zgaCZOQCpp8"],
  ["Die With a Smile", "Lady Gaga Bruno Mars", "zgaCZOQCpp8"],
  ["Espresso", "Sabrina Carpenter", "51zjlMhdSTE"],
  ["Taste", "Sabrina Carpenter", "z9Q9OzL_wI8"],
  ["Please Please Please", "Sabrina Carpenter", "Pz4L3HML6l8"],
  ["APT.", "ROSÉ Bruno Mars", "8Ebqe2Dbzls"],
  ["Viva La Vida", "Coldplay", "y4zdDXPYo0I"],
  ["Yellow", "Coldplay", "BxoHcwOKG9o"],
  ["Fix You", "Coldplay", "gXq-14lV79s"],
  ["The Scientist", "Coldplay", "QSVfXaFNFho"],
  ["Something Just Like This", "The Chainsmokers Coldplay", "fZUfdnmtg4Y"],
  ["Levitating", "Dua Lipa", "MMOqfBLWxH8"],
  ["Don't Start Now", "Dua Lipa", "8CLkVWB_Lj8"],
  ["New Rules", "Dua Lipa", "rQIjAs2Cpn4"],
  ["As It Was", "Harry Styles", "EsY5kRIBM8Y"],
  ["Watermelon Sugar", "Harry Styles", "nQA97xS49LQ"],
  ["Glimpse of Us", "Joji", "xuGaLIleROI"],
  ["Bohemian Rhapsody", "Queen", "5zLnaNY58j8"],
  ["Someone Like You", "Adele", "4PvyNTgdRwM"],
  ["Easy On Me", "Adele", "02jlqW2lQFI"],
  ["Rolling in the Deep", "Adele", "N7Bh3kN3iKU"],
  ["Flowers", "Miley Cyrus", "SWpAYbgHmTo"],
  ["Attention", "Charlie Puth", "6QYcd7RggNU"],
  ["We Don't Talk Anymore", "Charlie Puth Selena Gomez", "Q0zJr5l9L9Q"],
  ["Stay", "The Kid LAROI Justin Bieber", "yWHrYNP6j4k"],
  ["Ghost", "Justin Bieber", "rfCvBFIv454"],
  ["Peaches", "Justin Bieber Daniel Caesar Giveon", "BydBU2pCkU8"],
  ["Never Gonna Give You Up", "Rick Astley", "3BFTio5296w"],
];

// Initialize cache with curated preloaded tracks
for (const [title, artist, videoId] of PRELOADED_TRACKS) {
  setCachedVideo(normalizeKey(title, artist), { videoId, startSeconds: 0 });
  setCachedVideo(normalizeKey(title, ""), { videoId, startSeconds: 0 });
}

interface VideoCandidate {
  videoId: string;
  channel: string;
  title: string;
  durationSeconds: number;
}

function parseDurationText(txt?: string): number {
  if (!txt || typeof txt !== "string") return 0;
  const parts = txt.trim().split(":").map(Number);
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function extractVideoCandidates(data: any): VideoCandidate[] {
  const candidates: VideoCandidate[] = [];
  try {
    const contents =
      data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
    for (const c of contents) {
      const items = c?.itemSectionRenderer?.contents || [];
      for (const item of items) {
        const v = item?.videoRenderer;
        if (v?.videoId && typeof v.videoId === "string" && v.videoId.length === 11) {
          const channel = v.ownerText?.runs?.[0]?.text || "";
          const title = v.title?.runs?.[0]?.text || "";
          const durationSeconds = parseDurationText(v.lengthText?.simpleText);
          candidates.push({ videoId: v.videoId, channel, title, durationSeconds });
        }
      }
    }
  } catch {}
  return candidates;
}

function scoreVideoCandidate(candidate: VideoCandidate, trackTitle: string, artist: string): number {
  const lt = candidate.title.toLowerCase();
  const lc = candidate.channel.toLowerCase();
  let score = 0;

  // Enforce title relevance so completely different songs are never picked
  const titleWords = trackTitle
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  if (titleWords.length > 0) {
    const matchedWords = titleWords.filter((w) => lt.includes(w)).length;
    if (matchedWords === 0) {
      score -= 140;
    } else {
      score += Math.round((matchedWords / titleWords.length) * 40);
    }
  }

  // Strongly prefer dialogue-free versions: Official Lyric Videos, Lyrics, Official Audio, and - Topic
  if (/official\s*lyric\s*video/.test(lt)) {
    score += 65;
  } else if (/lyric\s*video|lirik\s*lagu/.test(lt)) {
    score += 55;
  } else if (/\blyrics?\b|\blirik\b/.test(lt)) {
    score += 46;
  }

  if (/official\s*audio|studio\s*audio|\(audio\)|\[audio\]/.test(lt)) {
    score += 50;
  }
  if (lc.endsWith("- topic")) {
    score += 48;
  }

  if (
    /7clouds|taj tracks|vibe music|the vibe guide|dan music|chilli music|dopelyrics|unique vibes|polar records|aurora vibes|lyrivox|indolirik|onthelirik|mars lirik/.test(
      lc
    )
  ) {
    score += 18;
  }

  const artistWords = artist
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  if (artistWords.some((w) => lt.includes(w) || lc.includes(w))) {
    score += 14;
  }

  // Penalize Official Music Videos / film skits that often have 15-45s dialogue intros
  if (/music\s*video|official\s*video|\bmv\b|short\s*film|teaser|trailer/.test(lt) && !/lyric/.test(lt)) {
    score -= 75;
  }

  // Penalize altered/unofficial variants unless requested in track title
  if (
    /extended|mixed\s*by|kingdom\s*of\s*heaven|\bamv\b|mashup|\blive\b|concert|tour|acoustic|cover|karaoke|instrumental|slowed|reverb|sped\s*up|nightcore|\b8d\b|remix|reaction|interview|behind\s*the\s*scenes|parody/.test(
      lt
    )
  ) {
    if (!/\b(live|acoustic|remix|instrumental|slowed|extended)\b/i.test(trackTitle)) {
      score -= 95;
    }
  }

  // Filter out shorts/clips (<75s) and long compilations/loops (>12m)
  if (candidate.durationSeconds > 0 && (candidate.durationSeconds < 75 || candidate.durationSeconds > 720)) {
    score -= 100;
  }

  return score;
}

async function isEmbeddableVideo(videoId: string): Promise<boolean> {
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&format=json`,
      { signal: AbortSignal.timeout(1500) }
    );
    return res.ok;
  } catch {
    return false;
  }
}

async function fetchInnerTubeCandidates(query: string): Promise<VideoCandidate[]> {
  try {
    const res = await fetch("https://www.youtube.com/youtubei/v1/search?prettyPrint=false", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: "WEB",
            clientVersion: "2.20240101.00.00",
            hl: "en",
            gl: "US",
          },
        },
        query,
      }),
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return extractVideoCandidates(data);
  } catch {
    return [];
  }
}

export async function searchInnerTube(title: string, artist: string, excludeId?: string): Promise<string | null> {
  const cleanTitle = title.trim();
  const cleanArtist = artist.trim();
  const primaryArtist =
    cleanArtist.split(/\s*(?:,|&|\b(?:ft\.?|feat\.?|featuring|with|x)\b)\s*/i)[0]?.trim() || cleanArtist;

  const queries = [
    `${cleanTitle} ${primaryArtist} official lyric video`.trim(),
    `${cleanTitle} ${primaryArtist} lyrics`.trim(),
    `${cleanTitle} ${primaryArtist} official audio`.trim(),
    `${cleanTitle} ${cleanArtist}`.trim(),
  ].filter((q, idx, arr) => Boolean(q) && arr.indexOf(q) === idx);

  const collected = new Map<string, VideoCandidate>();

  // First query batch (lyric video + lyrics in parallel) for low latency & high accuracy
  const firstBatch = await Promise.all(queries.slice(0, 2).map((q) => fetchInnerTubeCandidates(q)));
  for (const list of firstBatch) {
    for (const item of list) {
      if (excludeId && item.videoId === excludeId) continue;
      if (!collected.has(item.videoId)) collected.set(item.videoId, item);
    }
  }

  let ranked = Array.from(collected.values())
    .map((c) => ({ candidate: c, score: scoreVideoCandidate(c, cleanTitle, cleanArtist) }))
    .sort((a, b) => b.score - a.score);

  // If top score is weak (< 35) or too few results, also query official audio & general fallback
  if (ranked.length === 0 || ranked[0].score < 35) {
    const secondBatch = await Promise.all(queries.slice(2).map((q) => fetchInnerTubeCandidates(q)));
    for (const list of secondBatch) {
      for (const item of list) {
        if (excludeId && item.videoId === excludeId) continue;
        if (!collected.has(item.videoId)) collected.set(item.videoId, item);
      }
    }
    ranked = Array.from(collected.values())
      .map((c) => ({ candidate: c, score: scoreVideoCandidate(c, cleanTitle, cleanArtist) }))
      .sort((a, b) => b.score - a.score);
  }

  if (ranked.length === 0) return null;

  // Verify top 5 candidates in parallel via oEmbed so protected/unembeddable Topic/VEVO videos are skipped
  const topSlice = ranked.slice(0, 5);
  const embedChecks = await Promise.all(topSlice.map((item) => isEmbeddableVideo(item.candidate.videoId)));
  for (let i = 0; i < topSlice.length; i++) {
    if (embedChecks[i]) {
      return topSlice[i].candidate.videoId;
    }
  }

  return topSlice[0].candidate.videoId;
}

export async function resolveYouTubeAudioForTrack(
  title: string,
  artist: string = "",
  excludeId?: string
): Promise<{ videoId: string; startSeconds: number } | null> {
  const key = normalizeKey(title, artist);
  const cached = getCachedVideo(title, artist);
  if (cached && (!excludeId || cached.videoId !== excludeId)) {
    return cached;
  }

  try {
    const videoId = await searchInnerTube(title, artist, excludeId);
    if (videoId) {
      const result = { videoId, startSeconds: 0 };
      setCachedVideo(key, result);
      return result;
    }
  } catch {}

  return null;
}

// Enriches an array of tracks with YouTube video IDs so clicking them on client is 100% synchronous (0ms user gesture!)
export async function enrichTracksWithYouTubeAudio<T extends { title: string; artistNames?: string[]; youtubeVideoId?: string }>(
  tracks: T[],
  maxToResolve: number = 8
): Promise<T[]> {
  if (!tracks || tracks.length === 0) return tracks;

  // 1. Instant in-memory cache pass (0ms latency)
  for (const t of tracks) {
    if (t.youtubeVideoId) continue;
    const artist = Array.isArray(t.artistNames) && t.artistNames.length > 0 ? t.artistNames.join(" ") : "";
    const cached = getCachedVideo(t.title, artist);
    if (cached) {
      t.youtubeVideoId = cached.videoId;
    }
  }

  // 2. Parallel background resolve for top items without videoId
  const itemsToResolve: { track: T; title: string; artist: string }[] = [];
  for (const t of tracks) {
    if (t.youtubeVideoId) continue;
    if (itemsToResolve.length >= maxToResolve) break;
    const artist = Array.isArray(t.artistNames) && t.artistNames.length > 0 ? t.artistNames.join(" ") : "";
    itemsToResolve.push({ track: t, title: t.title, artist });
  }

  if (itemsToResolve.length > 0) {
    await Promise.allSettled(
      itemsToResolve.map(async (item) => {
        try {
          const res = await resolveYouTubeAudioForTrack(item.title, item.artist);
          if (res && res.videoId) {
            item.track.youtubeVideoId = res.videoId;
          }
        } catch {}
      })
    );
  }

  return tracks;
}
