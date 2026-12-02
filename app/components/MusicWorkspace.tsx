"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "@clerk/nextjs";
import Avatar from "@/components/ui/components-primitives-avatar";
import {
  MusicItem,
  LocalPlaylist,
  SpotifySearchResult,
  ArtistProfileData,
  AlbumDetailData,
  SPOTIFY_GENRES,
  MOOD_SHORTCUTS,
  getLocalPlaylists,
  saveLocalPlaylists,
  getLikedSongs,
  saveLikedSongs,
  getQueueState,
  saveQueueState,
  getRecentSearches,
  addRecentSearch,
  clearRecentSearches,
  formatDurationMs,
  generatePlaylistId,
  getCanonicalTrackKey,
  isSameMusicTrack,
} from "@/lib/music";
import {
  RadioStation,
  POPULAR_RADIO_STATIONS,
  radioStationToMusicItem,
} from "@/lib/radioStations";
import {
  LyricsData,
  findActiveLyricIndex,
  getClientLyricsCache,
  setClientLyricsCache,
} from "@/lib/lyrics";
import { useMusicConnect } from "@/lib/useMusicConnect";
import { getDeviceBaseId, getInterpolatedRemoteProgressSec, getOrCreateInstanceId } from "@/lib/musicConnect";
import {
  type ListeningEndReason,
  type ListeningSourceContext,
  deduplicateMusicItems,
  rankAutoplayCandidates,
  rankHomeRecommendations,
} from "@/lib/musicRecommendation";
import { useMusicTelemetry } from "@/lib/useMusicTelemetry";
import {
  MusicConnectButton,
  MusicConnectIcon,
  MusicConnectModal,
  MusicConnectSidePanel,
} from "./MusicConnectPanel";
import { ImportPlaylistModal } from "./ImportPlaylistModal";
import { AddToPlaylistModal, AddToPlaylistAnchor } from "./AddToPlaylistModal";

interface MusicWorkspaceProps {
  isDark: boolean;
  isVisible?: boolean;
  onClose: () => void;
  onTogglePanel?: () => void;
  userName?: string;
}

type SubTab = "home" | "search" | "playlists" | "radio";

// Valid 0.1s 8kHz 8-bit mono PCM silent WAV loop for holding mobile background audio session
const SILENT_AUDIO_URI =
  "data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==";

// Legacy dialogue-heavy Official Music Videos mapped to clean studio audio / lyric video IDs
const LEGACY_DIALOGUE_VIDEO_FIXES: Record<string, string> = {
  AQpEIZ8dNcU: "lABZ_-uhC0E", // Gala bunga matahari (removes 17.5s dialogue)
  JGwWNGJdvx8: "_dK2tDK9grQ", // Shape of You (removes 6s dialogue)
  "4NRXx6U8ABQ": "fHI8X4OXluQ", // Blinding Lights (removes 23s dialogue)
  "eVli-tstM5E": "51zjlMhdSTE", // Espresso (removes 14s dialogue)
  KEG7b851Ric: "z9Q9OzL_wI8", // Taste (removes 21s dialogue)
  yjnSX_iUFVo: "7Jm2Il2U-c0", // Satu Bulan (removes 7.5s dialogue)
  cWrSjCZ5AeE: "saXhrw-7rQI", // Evaluasi (removes 15s dialogue)
  ekr2nIex040: "8Ebqe2Dbzls", // APT. (lyric studio audio)
  "34Na4j8AVgA": "Rif-RTvmmss", // Starboy (removes 42.5s dialogue)
  "2Vv-BfVoq4g": "iKzRIweSBLA", // Perfect (removes 21.3s dialogue)
  G7KNmW9a75Y: "SWpAYbgHmTo", // Flowers (removes 4s dialogue)
  HB8vftGxsIc: "eUx-BHUhGLA", // Untungnya, Hidup Harus Tetap Berjalan (Official Video -> Lyric Video)
  vl_3mZx88zw: "0YQ0AuRwvXc", // Komang (Official Video -> Lyric Video)
  QSWYyoF79oE: "akzYObS7YLg", // Sial (Official MV -> Lyric Video)
  oIYWenB637c: "fhp4meb8p3Q", // To The Bone (Official MV -> Lyric Video)
  "-BjZmE2gtdo": "go7xBWsaqSA", // Lover (Official MV -> Lyric Video)
  b1kbLwvqugk: "0WXPVN8w5DQ", // Anti-Hero (Official MV -> Lyric Video)
  "lp-EO5I60KA": "sGLnfwQycpU", // Thinking Out Loud (Official MV -> Lyric Video)
  V9PVRfjEBTI: "ztj0z_sN2Z8", // BIRDS OF A FEATHER (Official MV -> Lyric Video)
  XXYlFuWEuKI: "9cvLNJfn6Sg", // Save Your Tears (Official MV -> Lyric Video)
  "kPa7bsKwL-c": "zgaCZOQCpp8", // Die With A Smile (Official MV -> Lyric Video)
  k4V3Mo61fJM: "gXq-14lV79s", // Fix You (Official Video -> Lyric Video)
  "TUVcZfQe-Kw": "MMOqfBLWxH8", // Levitating (Official MV -> Lyric Video)
  dvgZkm1xWPE: "y4zdDXPYo0I", // Viva La Vida (Official Video -> Lyric Video)
  yKNxeF4KMsY: "BxoHcwOKG9o", // Yellow (Official Video -> Lyric Video)
  oygrmJFKYZY: "8CLkVWB_Lj8", // Don't Start Now (Official MV -> Lyric Video)
  H5v3kku4y6Q: "EsY5kRIBM8Y", // As It Was (Official Video -> Lyric Video)
  "U3ASj1L6_sY": "02jlqW2lQFI", // Easy On Me (Official Video -> Lyric Video)
  k2qgadSvNyU: "rQIjAs2Cpn4", // New Rules (Official MV -> Lyric Video)
  rYEDA3JcQqw: "N7Bh3kN3iKU", // Rolling in the Deep (Official MV -> Lyric Video)
  hLQl3WQQoQ0: "4PvyNTgdRwM", // Someone Like You (Official MV -> Lyric Video)
  fJ9rUzIMcZQ: "5zLnaNY58j8", // Bohemian Rhapsody (Official Video -> Lyric Video)
  nfs8NYg7yQM: "6QYcd7RggNU", // Attention (Official Video -> Lyric Video)
  "3AtDnEC4zak": "Q0zJr5l9L9Q", // We Don't Talk Anymore (Official Video -> Lyric Video)
  "FM7Z-Xq8Drc": "fZUfdnmtg4Y", // Something Just Like This (wrong ID -> Lyric Video)
  "RB-RcX5DS5A": "QSVfXaFNFho", // The Scientist (Official Video -> Lyric Video)
  cF1Na4AIecM: "Pz4L3HML6l8", // Please Please Please (MV with skit -> Lyric Video)
  tQ0yjYUFKAE: "BydBU2pCkU8", // Peaches (MV -> Lyric Video)
  DyDfgMOUjCI: "4-TbQnONe_w", // bad guy (MV with intro -> Lyric Video)
  "3tmd-ClpJxA": "QXmtV0Lo1CM", // Look What You Made Me Do (MV with intro -> Lyric Video)
  "e-ORhEE9VVg": "nAQ_1lTDvPQ", // Blank Space (MV -> Lyric Video)
  tCXGJQYZ9JA: "Xgfa0EYhIyk", // Delicate (MV with intro -> Lyric Video)
  "nfWlot6h_JM": "mvVBuG4IOW4", // Shake It Off (MV -> Lyric Video)
  "K-a8s8OLBSE": "zLSUp53y-HQ", // cardigan (MV -> Official Lyric Video)
  "-CmadmM5cOk": "WPB3sDqEHlM", // Style (MV -> Lyric Video)
  Fp8msa5uYsc: "rfCvBFIv454", // Ghost (MV -> Lyric Video)
  FvOpPeKSf_4: "xuGaLIleROI", // Glimpse of Us (MV -> Lyric Video)
  "8xg3vE8Ie_E": "uW5TFOFcLJM", // Love Story (MV -> Lyric Video)
};

// Client-side instant preloaded tracks for 0ms audio lookup on popular titles
const CLIENT_PRELOADED_TRACKS: [string, string, string][] = [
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

function getClientPreloadedVideoId(title: string, artist: string = ""): string | undefined {
  if (!title) return undefined;
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^\w\s-]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  const cleanTitle = norm(title);
  const cleanArtist = norm(artist);

  for (const [pTitle, pArtist, vId] of CLIENT_PRELOADED_TRACKS) {
    const cpTitle = norm(pTitle);
    const cpArtist = norm(pArtist);
    if (
      (cleanTitle === cpTitle || cleanTitle.startsWith(cpTitle) || cpTitle.startsWith(cleanTitle)) &&
      (!cpArtist || cleanArtist.includes(cpArtist) || cpArtist.includes(cleanArtist))
    ) {
      return vId;
    }
  }
  return undefined;
}

// Curated starter tracks with 100% verified Spotify artworks & pre-resolved YouTube IDs
const FEATURED_STARTER_TRACKS: MusicItem[] = [
  {
    id: "spotify:track:4jXpabLpCjQ6Fk9x1hWfS2",
    provider: "spotify",
    providerItemId: "4jXpabLpCjQ6Fk9x1hWfS2",
    itemType: "track",
    title: "Gala bunga matahari",
    artistNames: ["Sal Priadi"],
    albumTitle: "MARKERS AND SUCH PENS FLASHDISKS",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b273ce96f88cb86d7fc857790757",
    durationMs: 236873,
    externalUrl: "https://open.spotify.com/track/4jXpabLpCjQ6Fk9x1hWfS2",
    uri: "spotify:track:4jXpabLpCjQ6Fk9x1hWfS2",
    youtubeVideoId: "lABZ_-uhC0E",
  },
  {
    id: "spotify:track:7qiZfU4dY1lWllzX7mPBI3",
    provider: "spotify",
    providerItemId: "7qiZfU4dY1lWllzX7mPBI3",
    itemType: "track",
    title: "Shape of You",
    artistNames: ["Ed Sheeran"],
    albumTitle: "÷ (Deluxe)",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b273ba5db46f4b838ef6027e6f96",
    durationMs: 233712,
    externalUrl: "https://open.spotify.com/track/7qiZfU4dY1lWllzX7mPBI3",
    uri: "spotify:track:7qiZfU4dY1lWllzX7mPBI3",
    youtubeVideoId: "_dK2tDK9grQ",
  },
  {
    id: "spotify:track:0VjIjW4GlUZAMYd2vXMi3b",
    provider: "spotify",
    providerItemId: "0VjIjW4GlUZAMYd2vXMi3b",
    itemType: "track",
    title: "Blinding Lights",
    artistNames: ["The Weeknd"],
    albumTitle: "After Hours",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b2738863bc11d2aa12b54f5aeb36",
    durationMs: 200040,
    externalUrl: "https://open.spotify.com/track/0VjIjW4GlUZAMYd2vXMi3b",
    uri: "spotify:track:0VjIjW4GlUZAMYd2vXMi3b",
    youtubeVideoId: "fHI8X4OXluQ",
  },
  {
    id: "spotify:track:5QO79kh1waicV47BqGRL3g",
    provider: "spotify",
    providerItemId: "5QO79kh1waicV47BqGRL3g",
    itemType: "track",
    title: "Save Your Tears",
    artistNames: ["The Weeknd"],
    albumTitle: "After Hours",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b2738863bc11d2aa12b54f5aeb36",
    durationMs: 215626,
    externalUrl: "https://open.spotify.com/track/5QO79kh1waicV47BqGRL3g",
    uri: "spotify:track:5QO79kh1waicV47BqGRL3g",
    youtubeVideoId: "9cvLNJfn6Sg",
  },
  {
    id: "spotify:track:6dOtVTDdiauQNBQEDOtlAB",
    provider: "spotify",
    providerItemId: "6dOtVTDdiauQNBQEDOtlAB",
    itemType: "track",
    title: "BIRDS OF A FEATHER",
    artistNames: ["Billie Eilish"],
    albumTitle: "HIT ME HARD AND SOFT",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b27371d62ea7ea8a5be92d3c1f62",
    durationMs: 210373,
    externalUrl: "https://open.spotify.com/track/6dOtVTDdiauQNBQEDOtlAB",
    uri: "spotify:track:6dOtVTDdiauQNBQEDOtlAB",
    youtubeVideoId: "ztj0z_sN2Z8",
  },
  {
    id: "spotify:track:7so0lgd0zP2Sbgs2d7a1SZ",
    provider: "spotify",
    providerItemId: "7so0lgd0zP2Sbgs2d7a1SZ",
    itemType: "track",
    title: "Die With A Smile",
    artistNames: ["Lady Gaga", "Bruno Mars"],
    albumTitle: "MAYHEM",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b273b0860cf0a98e09663c82290c",
    durationMs: 251667,
    externalUrl: "https://open.spotify.com/track/7so0lgd0zP2Sbgs2d7a1SZ",
    uri: "spotify:track:7so0lgd0zP2Sbgs2d7a1SZ",
    youtubeVideoId: "zgaCZOQCpp8",
  },
  {
    id: "spotify:track:2qSkIjg1o9h3YT9RAgYN75",
    provider: "spotify",
    providerItemId: "2qSkIjg1o9h3YT9RAgYN75",
    itemType: "track",
    title: "Espresso",
    artistNames: ["Sabrina Carpenter"],
    albumTitle: "Espresso",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b273659cd4673230913b3918e0d5",
    durationMs: 175459,
    externalUrl: "https://open.spotify.com/track/2qSkIjg1o9h3YT9RAgYN75",
    uri: "spotify:track:2qSkIjg1o9h3YT9RAgYN75",
    youtubeVideoId: "51zjlMhdSTE",
  },
  {
    id: "spotify:track:5G2f63n7IPVPPjfNIGih7Q",
    provider: "spotify",
    providerItemId: "5G2f63n7IPVPPjfNIGih7Q",
    itemType: "track",
    title: "Taste",
    artistNames: ["Sabrina Carpenter"],
    albumTitle: "Short n' Sweet",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b273fd8d7a8d96871e791cb1f626",
    durationMs: 157279,
    externalUrl: "https://open.spotify.com/track/5G2f63n7IPVPPjfNIGih7Q",
    uri: "spotify:track:5G2f63n7IPVPPjfNIGih7Q",
    youtubeVideoId: "z9Q9OzL_wI8",
  },
  {
    id: "spotify:track:1BxfuPKGuaTgP7aM0Bbdwr",
    provider: "spotify",
    providerItemId: "1BxfuPKGuaTgP7aM0Bbdwr",
    itemType: "track",
    title: "Cruel Summer",
    artistNames: ["Taylor Swift"],
    albumTitle: "Lover",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b273e787cffec20aa2a396a61647",
    durationMs: 178426,
    externalUrl: "https://open.spotify.com/track/1BxfuPKGuaTgP7aM0Bbdwr",
    uri: "spotify:track:1BxfuPKGuaTgP7aM0Bbdwr",
    youtubeVideoId: "ic8j13piAhQ",
  },
  {
    id: "spotify:track:7zOVh5fGpEwSbZd0g9z80B",
    provider: "spotify",
    providerItemId: "7zOVh5fGpEwSbZd0g9z80B",
    itemType: "track",
    title: "Satu Bulan",
    artistNames: ["Bernadya"],
    albumTitle: "Terlintas",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b273cb1e5f7d0942bf9196c1e711",
    durationMs: 200476,
    externalUrl: "https://open.spotify.com/track/7zOVh5fGpEwSbZd0g9z80B",
    uri: "spotify:track:7zOVh5fGpEwSbZd0g9z80B",
    youtubeVideoId: "7Jm2Il2U-c0",
  },
  {
    id: "spotify:track:2dIBMHByUGcNPzmYBJ6OAj",
    provider: "spotify",
    providerItemId: "2dIBMHByUGcNPzmYBJ6OAj",
    itemType: "track",
    title: "Evaluasi",
    artistNames: ["Hindia"],
    albumTitle: "Menari Dengan Bayangan",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b273d623688488865906052ef96b",
    durationMs: 194469,
    externalUrl: "https://open.spotify.com/track/2dIBMHByUGcNPzmYBJ6OAj",
    uri: "spotify:track:2dIBMHByUGcNPzmYBJ6OAj",
    youtubeVideoId: "saXhrw-7rQI",
  },
  {
    id: "spotify:track:1nYdkPCbHdYi4w7s2L6SHA",
    provider: "spotify",
    providerItemId: "1nYdkPCbHdYi4w7s2L6SHA",
    itemType: "track",
    title: "Rayuan Perempuan Gila",
    artistNames: ["Nadin Amizah"],
    albumTitle: "Rayuan Perempuan Gila",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b2739bbf0358fb086f43ffde5148",
    durationMs: 320000,
    externalUrl: "https://open.spotify.com/track/1nYdkPCbHdYi4w7s2L6SHA",
    uri: "spotify:track:1nYdkPCbHdYi4w7s2L6SHA",
    youtubeVideoId: "gIsoLyQX7W8",
  },
  {
    id: "spotify:track:1mea3bSkSGXuIRvnydlB5b",
    provider: "spotify",
    providerItemId: "1mea3bSkSGXuIRvnydlB5b",
    itemType: "track",
    title: "Viva La Vida",
    artistNames: ["Coldplay"],
    albumTitle: "Viva La Vida or Death and All His Friends",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b273e21cc1db05580b6f2d2a3b6e",
    durationMs: 242373,
    externalUrl: "https://open.spotify.com/track/1mea3bSkSGXuIRvnydlB5b",
    uri: "spotify:track:1mea3bSkSGXuIRvnydlB5b",
    youtubeVideoId: "y4zdDXPYo0I",
  },
  {
    id: "spotify:track:39LLxExYz6ewLAcYrzQQyP",
    provider: "spotify",
    providerItemId: "39LLxExYz6ewLAcYrzQQyP",
    itemType: "track",
    title: "Levitating",
    artistNames: ["Dua Lipa"],
    albumTitle: "Future Nostalgia",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b273c88bae7846e62a8ba59ee0bd",
    durationMs: 203807,
    externalUrl: "https://open.spotify.com/track/39LLxExYz6ewLAcYrzQQyP",
    uri: "spotify:track:39LLxExYz6ewLAcYrzQQyP",
    youtubeVideoId: "MMOqfBLWxH8",
  },
  {
    id: "spotify:track:2JiDi0qAXsPwhPqA2qaKGt",
    provider: "spotify",
    providerItemId: "2JiDi0qAXsPwhPqA2qaKGt",
    itemType: "track",
    title: "Bohemian Rhapsody",
    artistNames: ["Queen"],
    albumTitle: "A Night At The Opera",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b273fdab4a163ab9f6db72c952ee",
    durationMs: 355154,
    externalUrl: "https://open.spotify.com/track/2JiDi0qAXsPwhPqA2qaKGt",
    uri: "spotify:track:2JiDi0qAXsPwhPqA2qaKGt",
    youtubeVideoId: "5zLnaNY58j8",
  },
  {
    id: "spotify:track:5vNRhkKd0yEAg8suGBpjeY",
    provider: "spotify",
    providerItemId: "5vNRhkKd0yEAg8suGBpjeY",
    itemType: "track",
    title: "APT.",
    artistNames: ["ROSÉ", "Bruno Mars"],
    albumTitle: "APT.",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b27346085aa1855bd888abc51a5a",
    durationMs: 169917,
    externalUrl: "https://open.spotify.com/track/5vNRhkKd0yEAg8suGBpjeY",
    uri: "spotify:track:5vNRhkKd0yEAg8suGBpjeY",
    youtubeVideoId: "8Ebqe2Dbzls",
  },
  {
    id: "spotify:track:2gcMYiZzzmzoF8PPAfL3IO",
    provider: "spotify",
    providerItemId: "2gcMYiZzzmzoF8PPAfL3IO",
    itemType: "track",
    title: "Untungnya, Hidup Harus Tetap Berjalan",
    artistNames: ["Bernadya"],
    albumTitle: "Sialnya, Hidup Harus Tetap Berjalan",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b27327693aaf059002bba3a7655a",
    durationMs: 182903,
    externalUrl: "https://open.spotify.com/track/2gcMYiZzzmzoF8PPAfL3IO",
    uri: "spotify:track:2gcMYiZzzmzoF8PPAfL3IO",
    youtubeVideoId: "eUx-BHUhGLA",
  },
  {
    id: "spotify:track:4Dvkj6JhhA12EX05fT7y2e",
    provider: "spotify",
    providerItemId: "4Dvkj6JhhA12EX05fT7y2e",
    itemType: "track",
    title: "As It Was",
    artistNames: ["Harry Styles"],
    albumTitle: "Harry's House",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b27382ce362511fb3d9dda6578ee",
    durationMs: 167303,
    externalUrl: "https://open.spotify.com/track/4Dvkj6JhhA12EX05fT7y2e",
    uri: "spotify:track:4Dvkj6JhhA12EX05fT7y2e",
    youtubeVideoId: "EsY5kRIBM8Y",
  },
  {
    id: "spotify:track:3aBGKDiAAvH2H7HLOyQ4US",
    provider: "spotify",
    providerItemId: "3aBGKDiAAvH2H7HLOyQ4US",
    itemType: "track",
    title: "Glimpse of Us",
    artistNames: ["Joji"],
    albumTitle: "Glimpse of Us",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b273f3f7d2ea2ad435b57d6697df",
    durationMs: 233453,
    externalUrl: "https://open.spotify.com/track/3aBGKDiAAvH2H7HLOyQ4US",
    uri: "spotify:track:3aBGKDiAAvH2H7HLOyQ4US",
    youtubeVideoId: "xuGaLIleROI",
  },
  {
    id: "spotify:track:3e0wYnFxkqinmtXebYPMSt",
    provider: "spotify",
    providerItemId: "3e0wYnFxkqinmtXebYPMSt",
    itemType: "track",
    title: "Yellow",
    artistNames: ["Coldplay"],
    albumTitle: "Yellow",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b27383580914326a689d622ab4f2",
    durationMs: 266773,
    externalUrl: "https://open.spotify.com/track/3e0wYnFxkqinmtXebYPMSt",
    uri: "spotify:track:3e0wYnFxkqinmtXebYPMSt",
    youtubeVideoId: "BxoHcwOKG9o",
  },
  {
    id: "spotify:track:7MXVkk9YMctZqd1Srtv4MB",
    provider: "spotify",
    providerItemId: "7MXVkk9YMctZqd1Srtv4MB",
    itemType: "track",
    title: "Starboy",
    artistNames: ["The Weeknd", "Daft Punk"],
    albumTitle: "Starboy",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b2734718e2b124f79258be7bc452",
    durationMs: 230453,
    externalUrl: "https://open.spotify.com/track/7MXVkk9YMctZqd1Srtv4MB",
    uri: "spotify:track:7MXVkk9YMctZqd1Srtv4MB",
    youtubeVideoId: "Rif-RTvmmss",
  },
  {
    id: "spotify:track:6O0WEM0QNEhqpU50BKui7o",
    provider: "spotify",
    providerItemId: "6O0WEM0QNEhqpU50BKui7o",
    itemType: "track",
    title: "Sial",
    artistNames: ["Mahalini"],
    albumTitle: "fábula",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b2736f713eb92ebf7ca05a562542",
    durationMs: 243724,
    externalUrl: "https://open.spotify.com/track/6O0WEM0QNEhqpU50BKui7o",
    uri: "spotify:track:6O0WEM0QNEhqpU50BKui7o",
    youtubeVideoId: "akzYObS7YLg",
  },
  {
    id: "spotify:track:3blvSatB9XD5i705K4j2yP",
    provider: "spotify",
    providerItemId: "3blvSatB9XD5i705K4j2yP",
    itemType: "track",
    title: "Komang",
    artistNames: ["Raim Laode"],
    albumTitle: "iqro'",
    artworkUrl: "https://i.scdn.co/image/ab67616d0000b273a9d1f9b5d3275b0625e13e79",
    durationMs: 222706,
    externalUrl: "https://open.spotify.com/track/3blvSatB9XD5i705K4j2yP",
    uri: "spotify:track:3blvSatB9XD5i705K4j2yP",
    youtubeVideoId: "0YQ0AuRwvXc",
  },
];

function shuffleArray<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function MusicWorkspace({
  isDark,
  isVisible = true,
  onClose,
  onTogglePanel,
  userName,
}: MusicWorkspaceProps) {
  // Authenticated Account Identity for Per-User Recommendations & Telemetry
  const { userId: clerkUserId, isLoaded: isClerkLoaded } = useAuth();
  const instanceId = useMemo(() => getOrCreateInstanceId(), []);

  // Navigation & View State (Clean 2 primary tabs: home & playlists)
  const [subTab, setSubTab] = useState<SubTab>("home");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isSpotifyConfigured, setIsSpotifyConfigured] = useState<boolean | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const chatInputRef = useRef<HTMLInputElement>(null);

  // Discover Feed & Smart Autoplay Candidate Pool State
  const [discoverTracks, setDiscoverTracks] = useState<MusicItem[]>(() =>
    shuffleArray(FEATURED_STARTER_TRACKS)
  );
  const [autoplayCandidates, setAutoplayCandidates] = useState<MusicItem[]>([]);
  const [tasteSignalEpoch, setTasteSignalEpoch] = useState(0);

  const handleShuffleDiscover = () => {
    const pool = discoverTracks.length > 0
      ? discoverTracks
      : tracks.length > 0
      ? tracks
      : FEATURED_STARTER_TRACKS;
    const ranked = rankHomeRecommendations(
      pool,
      telemetryRef.current.localProfileRef.current,
      {
        limit: pool.length,
        explorationJitter: 0.14,
        seed: Date.now() & 0xffff,
      }
    );
    setDiscoverTracks(ranked.length > 0 ? ranked.map((r) => r.item) : shuffleArray(pool));
  };

  const handlePlayAllDiscover = () => {
    if (discoverTracks.length === 0) return;
    playAllTracks(discoverTracks);
  };

  // Music Catalog State (Defaults to rich starter selection)
  const [tracks, setTracks] = useState<MusicItem[]>(FEATURED_STARTER_TRACKS);
  const [artists, setArtists] = useState<MusicItem[]>([]);
  const [albums, setAlbums] = useState<MusicItem[]>([]);
  const [playlistsList, setPlaylistsList] = useState<MusicItem[]>([]);

  // Artist Profile & Album Detail State
  const [selectedArtist, setSelectedArtist] = useState<ArtistProfileData | null>(null);
  const [isLoadingArtist, setIsLoadingArtist] = useState(false);
  const [artistError, setArtistError] = useState<string | null>(null);

  const [selectedAlbum, setSelectedAlbum] = useState<AlbumDetailData | null>(null);
  const [isLoadingAlbum, setIsLoadingAlbum] = useState(false);
  const [albumError, setAlbumError] = useState<string | null>(null);
  const [discographyFilter, setDiscographyFilter] = useState<"all" | "album" | "single">("all");

  // User Library State
  const [likedSongs, setLikedSongs] = useState<MusicItem[]>([]);
  const [localPlaylists, setLocalPlaylists] = useState<LocalPlaylist[]>([]);
  const [selectedLocalPlaylist, setSelectedLocalPlaylist] = useState<LocalPlaylist | null>(null);
  const [isViewingLiked, setIsViewingLiked] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  // Playback & Queue State (Queue starts empty on load/refresh as requested)
  const [currentTrack, setCurrentTrack] = useState<MusicItem | null>(null);
  const currentTrackRef = useRef<MusicItem | null>(null);
  useEffect(() => { currentTrackRef.current = currentTrack; }, [currentTrack]);
  const [activeRadioStation, setActiveRadioStation] = useState<RadioStation | null>(null);
  const activeRadioStationRef = useRef<RadioStation | null>(null);
  useEffect(() => { activeRadioStationRef.current = activeRadioStation; }, [activeRadioStation]);
  const [isRadioMenuOpen, setIsRadioMenuOpen] = useState(false);
  const radioMenuRef = useRef<HTMLDivElement>(null);
  const [radioNowPlaying, setRadioNowPlaying] = useState<{
    title: string;
    artist: string;
    stationId: string;
  } | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(30);
  const [volume, setVolume] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<"off" | "all" | "one">("off");
  const [queue, setQueue] = useState<MusicItem[]>([]);
  const [queueIndex, setQueueIndex] = useState(0);

  // Modals, Drawers & Sidebars
  const [showMobilePlayer, setShowMobilePlayer] = useState(false);
  const [mobilePlayerMode, setMobilePlayerMode] = useState<"track" | "lyrics" | "queue">("track");
  const mobileQueueContainerRef = useRef<HTMLDivElement>(null);
  const [showSetupModal, setShowSetupModal] = useState(false);
  const [showCreatePlaylistModal, setShowCreatePlaylistModal] = useState(false);
  const [showImportPlaylistModal, setShowImportPlaylistModal] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [newPlaylistDesc, setNewPlaylistDesc] = useState("");
  const [addToPlaylistTrack, setAddToPlaylistTrack] = useState<MusicItem | null>(null);
  const [addToPlaylistAnchor, setAddToPlaylistAnchor] = useState<AddToPlaylistAnchor | null>(null);

  const handleOpenAddToPlaylist = (track: MusicItem, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      const rect = e.currentTarget.getBoundingClientRect();
      setAddToPlaylistAnchor({
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
        width: rect.width,
        height: rect.height,
      });
    } else {
      setAddToPlaylistAnchor(null);
    }
    setAddToPlaylistTrack(track);
  };
  const [activeMenuTrackId, setActiveMenuTrackId] = useState<string | null>(null);

  // Desktop Right Sidebar state: "library" ("Koleksi Kamu"), "queue" ("Antrean"), or null (closed)
  const [desktopRightPanelMode, setDesktopRightPanelMode] = useState<"library" | "queue" | null>(null);
  const showDesktopQueue = desktopRightPanelMode === "queue";
  const setShowDesktopQueue = (val: boolean | ((prev: boolean) => boolean)) => {
    setDesktopRightPanelMode((prev) => {
      const current = prev === "queue";
      const next = typeof val === "function" ? val(current) : val;
      return next ? "queue" : (prev === "queue" ? null : prev);
    });
  };
  const [libraryFilter, setLibraryFilter] = useState<"all" | "playlists" | "artists">("playlists");
  const [librarySearch, setLibrarySearch] = useState("");
  const [isLibrarySearchOpen, setIsLibrarySearchOpen] = useState(false);
  const [showLibraryCreateMenu, setShowLibraryCreateMenu] = useState(false);

  // In-playlist search state for desktop / landscape playlist view
  const [playlistSearchQuery, setPlaylistSearchQuery] = useState("");
  const [isPlaylistSearchOpen, setIsPlaylistSearchOpen] = useState(false);

  useEffect(() => {
    setPlaylistSearchQuery("");
    setIsPlaylistSearchOpen(false);
  }, [selectedLocalPlaylist?.id, isViewingLiked]);

  // Khusus desktop: pastikan "Koleksi Kamu" hanya ada 1 di panel kanan, tidak ganda di halaman utama
  useEffect(() => {
    const isDesktop = typeof window !== "undefined" && window.innerWidth >= 640;
    if (isDesktop && subTab === "playlists" && !isViewingLiked && !selectedLocalPlaylist) {
      setSubTab("home");
    }
  }, [subTab, isViewingLiked, selectedLocalPlaylist]);

  // Floating Queue Toast State (Snappy 1100ms duration with smooth fade-in/fade-out)
  const [queueToast, setQueueToast] = useState<string | null>(null);
  const [isQueueToastVisible, setIsQueueToastVisible] = useState(false);
  const queueToastTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const queueToastCleanupTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const musicConnectRef = useRef<any>(null);

  const showQueueToast = useCallback((msg: string) => {
    if (queueToastTimeoutRef.current) clearTimeout(queueToastTimeoutRef.current);
    if (queueToastCleanupTimeoutRef.current) clearTimeout(queueToastCleanupTimeoutRef.current);
    setQueueToast(msg);
    setIsQueueToastVisible(true);
    queueToastTimeoutRef.current = setTimeout(() => {
      setIsQueueToastVisible(false);
      queueToastCleanupTimeoutRef.current = setTimeout(() => {
        setQueueToast(null);
      }, 250);
    }, 1100);
  }, []);

  const [isRemotePlaybackActiveState, setIsRemotePlaybackActiveState] = useState(false);

  const telemetry = useMusicTelemetry({
    userId: clerkUserId,
    isAuthLoaded: isClerkLoaded,
    instanceId,
    isRemoteActive: isRemotePlaybackActiveState,
  });
  const telemetryRef = useRef(telemetry);
  telemetryRef.current = telemetry;

  // Smart Queue & Autoplay Recommendations (context-aware + personal taste + diversity)
  const recommendedTracks = useMemo(() => {
    void tasteSignalEpoch;
    const playlistItems = localPlaylists.slice(0, 6).flatMap((pl) => pl.items.slice(0, 8));
    const mergedPool = deduplicateMusicItems([
      ...autoplayCandidates,
      ...discoverTracks,
      ...likedSongs.slice(0, 20),
      ...playlistItems,
      ...FEATURED_STARTER_TRACKS,
    ]);
    const ranked = rankAutoplayCandidates(
      currentTrack && !currentTrack.isLiveRadio ? currentTrack : null,
      mergedPool,
      telemetry.localProfileRef.current,
      {
        limit: 8,
        excludeTrackIds: queue.map((q) => q.id),
        sessionRecentKeys: telemetry.sessionRecentKeysRef.current,
      }
    );
    return ranked.map((r) => r.item);
  }, [
    autoplayCandidates,
    discoverTracks,
    likedSongs,
    localPlaylists,
    currentTrack,
    queue,
    tasteSignalEpoch,
    telemetry.localProfileRef,
    telemetry.sessionRecentKeysRef,
  ]);

  // Interactive Continuous Scrubber State
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubTime, setScrubTime] = useState<number | null>(null);
  const scrubTimeRef = useRef<number | null>(null);
  const isScrubbingRef = useRef(false);

  // Mobile Full Player Swipe Gestures & Ref
  const mobilePlayerRef = useRef<HTMLDivElement>(null);
  const isClosingMobilePlayerRef = useRef(false);
  const touchStartYRef = useRef(0);
  const touchStartXRef = useRef(0);
  const touchStartTimeRef = useRef(0);
  const isTrackingTouchRef = useRef(false);
  const isDraggingDownRef = useRef(false);
  const animFrameIdRef = useRef<number | null>(null);

  // YouTube Full Song Streaming Refs
  const ytPlayerRef = useRef<any>(null);
  const isYtReadyRef = useRef<boolean>(false);
  const [isYtReady, setIsYtReady] = useState(false);
  const [isResolvingAudio, setIsResolvingAudio] = useState(false);
  const isResolvingAudioRef = useRef(false);
  const resolvedVideoIdsMapRef = useRef<Map<string, { videoId: string; startSeconds: number }>>(new Map());
  const pendingVideoIdRef = useRef<string | null>(null);
  const pendingVideoOptionsRef = useRef<{ startSeconds: number; autoPlay: boolean }>({
    startSeconds: 0,
    autoPlay: true,
  });
  const [currentVideoId, setCurrentVideoId] = useState<string>("");
  const loadedTrackIdRef = useRef<string | null>(null);

  // Time formatters for playback scrubber
  const formatPlaybackTime = (sec: number) => {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const remS = s % 60;
    return `${m}:${String(remS).padStart(2, "0")}`;
  };

  const formatRemainingPlaybackTime = (cur: number, total: number) => {
    const rem = Math.max(0, Math.floor(total - cur));
    const m = Math.floor(rem / 60);
    const s = rem % 60;
    return `-${m}:${String(s).padStart(2, "0")}`;
  };

  // User-Initiated Pause Ref (distinguishes intentional pause vs browser/OS background suspension)
  const userRequestedPauseRef = useRef<boolean>(false);
  const isPlayingRef = useRef<boolean>(isPlaying);
  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);
  const volumeRef = useRef<number>(volume);
  useEffect(() => { volumeRef.current = volume; }, [volume]);
  const isMutedRef = useRef<boolean>(isMuted);
  useEffect(() => { isMutedRef.current = isMuted; }, [isMuted]);
  const hasYtPlayedOnceRef = useRef<boolean>(false);
  const hasCuedWarmupRef = useRef<boolean>(false);
  const autoplayBlockedRef = useRef<boolean>(false);
  const inflightResolveMapRef = useRef<Map<string, Promise<{ videoId: string; startSeconds: number } | null>>>(new Map());

  // Synchronized Lyrics State & High-Performance Playback Clock
  const [showLyrics, setShowLyrics] = useState(false);
  const [lyricsData, setLyricsData] = useState<LyricsData | null>(null);
  const [isLoadingLyrics, setIsLoadingLyrics] = useState(false);
  const [lyricsError, setLyricsError] = useState<string | null>(null);
  const [isUserScrolling, setIsUserScrolling] = useState(false);
  const userScrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lyricsContainerRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLDivElement | null>(null);
  const mobileLyricsContainerRef = useRef<HTMLDivElement | null>(null);
  const mobileActiveLineRef = useRef<HTMLDivElement | null>(null);

  // High-performance active lyric index (updated ONLY when line index changes via rAF)
  const [activeLyricIndex, setActiveLyricIndex] = useState<number>(-1);
  const activeLyricIndexRef = useRef<number>(-1);
  useEffect(() => {
    activeLyricIndexRef.current = activeLyricIndex;
  }, [activeLyricIndex]);

  // Monotonic Playback Clock Snapshot (performance.now() based interpolation)
  const playbackClockRef = useRef<{
    positionSeconds: number;
    snapshotPerfTime: number;
    isPlaying: boolean;
    duration: number;
    trackId: string;
  }>({
    positionSeconds: 0,
    snapshotPerfTime: typeof performance !== "undefined" ? performance.now() : 0,
    isPlaying: false,
    duration: 0,
    trackId: "",
  });

  // Race-condition guard refs for lyrics fetch requests
  const fetchLyricsRequestIdRef = useRef<number>(0);
  const fetchLyricsAbortControllerRef = useRef<AbortController | null>(null);

  // Synchronized state refs for callbacks (prevent stale closures)
  const queueRef = useRef<MusicItem[]>(queue);
  const queueIndexRef = useRef<number>(queueIndex);
  const repeatModeRef = useRef<"off" | "all" | "one">(repeatMode);
  const isShuffleRef = useRef<boolean>(isShuffle);

  const discoverTracksRef = useRef<MusicItem[]>(discoverTracks);
  const autoplayCandidatesRef = useRef<MusicItem[]>(autoplayCandidates);
  const tracksRef = useRef<MusicItem[]>(tracks);
  const likedSongsRef = useRef<MusicItem[]>(likedSongs);
  const localPlaylistsRef = useRef<LocalPlaylist[]>(localPlaylists);
  const subTabRef = useRef<SubTab>(subTab);
  const hasSearchedRef = useRef<boolean>(hasSearched);
  const searchQueryRef = useRef<string>(searchQuery);
  const selectedArtistRef = useRef<ArtistProfileData | null>(selectedArtist);
  const selectedAlbumRef = useRef<AlbumDetailData | null>(selectedAlbum);
  const isViewingLikedRef = useRef<boolean>(isViewingLiked);
  const selectedLocalPlaylistRef = useRef<LocalPlaylist | null>(selectedLocalPlaylist);
  const recentlyPlayedIdsRef = useRef<string[]>([]);
  const failedAutoplayIdsRef = useRef<Set<string>>(new Set());
  const autoplayErrorRetryCountRef = useRef<number>(0);
  const playNextRef = useRef<(arg?: unknown) => MusicItem | null>(() => null);

  useEffect(() => { queueRef.current = queue; }, [queue]);
  useEffect(() => { queueIndexRef.current = queueIndex; }, [queueIndex]);
  useEffect(() => { repeatModeRef.current = repeatMode; }, [repeatMode]);
  useEffect(() => { isShuffleRef.current = isShuffle; }, [isShuffle]);
  useEffect(() => { discoverTracksRef.current = discoverTracks; }, [discoverTracks]);
  useEffect(() => { autoplayCandidatesRef.current = autoplayCandidates; }, [autoplayCandidates]);
  useEffect(() => { tracksRef.current = tracks; }, [tracks]);
  useEffect(() => { likedSongsRef.current = likedSongs; }, [likedSongs]);
  useEffect(() => { localPlaylistsRef.current = localPlaylists; }, [localPlaylists]);
  useEffect(() => { subTabRef.current = subTab; }, [subTab]);
  useEffect(() => { hasSearchedRef.current = hasSearched; }, [hasSearched]);
  useEffect(() => { searchQueryRef.current = searchQuery; }, [searchQuery]);
  useEffect(() => { selectedArtistRef.current = selectedArtist; }, [selectedArtist]);
  useEffect(() => { selectedAlbumRef.current = selectedAlbum; }, [selectedAlbum]);
  useEffect(() => { isViewingLikedRef.current = isViewingLiked; }, [isViewingLiked]);
  useEffect(() => { selectedLocalPlaylistRef.current = selectedLocalPlaylist; }, [selectedLocalPlaylist]);

  // Audio Ref (fallback)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // ─── Cloud Sync Helper (Debounced & Race-Safe Persistence to User Account) ──
  const cloudSyncTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const cloudSyncAbortRef = useRef<AbortController | null>(null);

  const syncLibraryToCloud = useCallback((nextLiked: MusicItem[], nextPlaylists: LocalPlaylist[]) => {
    telemetryRef.current.syncLocalLibraryMirror(nextLiked, nextPlaylists);
    setTasteSignalEpoch((v) => v + 1);
    if (cloudSyncTimeoutRef.current) {
      clearTimeout(cloudSyncTimeoutRef.current);
    }
    cloudSyncTimeoutRef.current = setTimeout(async () => {
      if (cloudSyncAbortRef.current) {
        cloudSyncAbortRef.current.abort();
      }
      const controller = new AbortController();
      cloudSyncAbortRef.current = controller;
      try {
        await fetch("/api/music/library", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            likedSongs: nextLiked,
            playlists: nextPlaylists,
          }),
          signal: controller.signal,
        });
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          console.warn("[music] Cloud sync error:", err);
        }
      }
    }, 350);
  }, []);

  // ─── Initialize Local & Cloud Account Library Data ──────────────────────────
  useEffect(() => {
    let isMounted = true;
    const initialLocalLiked = getLikedSongs();
    const initialLocalPlaylists = getLocalPlaylists();

    setLikedSongs(initialLocalLiked);
    setLocalPlaylists(initialLocalPlaylists);
    setRecentSearches(getRecentSearches());

    // When refreshing or entering the web, the queue starts empty until user adds tracks
    saveQueueState({ items: [], currentIndex: 0, updatedAt: new Date().toISOString() });
    setQueue([]);
    setCurrentTrack(null);

    // Sync Liked Songs & Playlists with the authenticated user's cloud account
    (async () => {
      try {
        const res = await fetch("/api/music/library", { cache: "no-store" });
        if (!res.ok) return;
        const json = await res.json();
        if (!isMounted || !json?.success || !json?.userId) return;

        const ownerKey = "usick_music_owner_user_id";
        const lastOwnerId = typeof window !== "undefined" ? localStorage.getItem(ownerKey) : null;
        const currentLocalLiked = getLikedSongs();
        const currentLocalPl = getLocalPlaylists();

        if (json.hasCloudRecord) {
          const cloudLiked: MusicItem[] = Array.isArray(json.likedSongs) ? json.likedSongs : [];
          const cloudPl: LocalPlaylist[] = Array.isArray(json.playlists) ? json.playlists : [];

          if (!lastOwnerId && (currentLocalLiked.length > 0 || currentLocalPl.length > 0)) {
            // First time linking this browser to the account: merge any local items with cloud
            const likedMap = new Map<string, MusicItem>();
            [...cloudLiked, ...currentLocalLiked].forEach((item) => {
              if (item?.id && !likedMap.has(item.id)) likedMap.set(item.id, item);
            });
            const mergedLiked = Array.from(likedMap.values());

            const plMap = new Map<string, LocalPlaylist>();
            [...cloudPl, ...currentLocalPl].forEach((pl) => {
              if (pl?.id && !plMap.has(pl.id)) plMap.set(pl.id, pl);
            });
            const mergedPl = Array.from(plMap.values());

            setLikedSongs(mergedLiked);
            saveLikedSongs(mergedLiked);
            setLocalPlaylists(mergedPl);
            saveLocalPlaylists(mergedPl);
            telemetryRef.current.syncLocalLibraryMirror(mergedLiked, mergedPl);
            setTasteSignalEpoch((v) => v + 1);
            try { localStorage.setItem(ownerKey, json.userId); } catch {}

            if (mergedLiked.length !== cloudLiked.length || mergedPl.length !== cloudPl.length) {
              syncLibraryToCloud(mergedLiked, mergedPl);
            }
          } else {
            // Use the account's cloud library across devices
            setLikedSongs(cloudLiked);
            saveLikedSongs(cloudLiked);
            setLocalPlaylists(cloudPl);
            saveLocalPlaylists(cloudPl);
            telemetryRef.current.syncLocalLibraryMirror(cloudLiked, cloudPl);
            setTasteSignalEpoch((v) => v + 1);
            try { localStorage.setItem(ownerKey, json.userId); } catch {}
          }
        } else {
          // Account has no cloud record yet
          if (!lastOwnerId || lastOwnerId === json.userId) {
            try { localStorage.setItem(ownerKey, json.userId); } catch {}
            telemetryRef.current.syncLocalLibraryMirror(currentLocalLiked, currentLocalPl);
            setTasteSignalEpoch((v) => v + 1);
            if (currentLocalLiked.length > 0 || currentLocalPl.length > 0) {
              syncLibraryToCloud(currentLocalLiked, currentLocalPl);
            }
          } else {
            // Different user logged in on the same browser and has an empty cloud library
            setLikedSongs([]);
            saveLikedSongs([]);
            setLocalPlaylists([]);
            saveLocalPlaylists([]);
            telemetryRef.current.syncLocalLibraryMirror([], []);
            setTasteSignalEpoch((v) => v + 1);
            try { localStorage.setItem(ownerKey, json.userId); } catch {}
          }
        }
      } catch (err) {
        console.warn("[music] Failed to load cloud music library:", err);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [syncLibraryToCloud]);

  // ─── Initialize YouTube IFrame Player API for 100% Full Playback ───────────
  useEffect(() => {
    let isMounted = true;

    const initPlayer = () => {
      if (!isMounted) return;
      if (!(window as any).YT || !(window as any).YT.Player) return;
      if (ytPlayerRef.current) return;

      const el = document.getElementById("youtube-music-player");
      if (!el) return;

      try {
        const player = new (window as any).YT.Player("youtube-music-player", {
          height: "100%",
          width: "100%",
          ...(currentVideoId ? { videoId: currentVideoId } : {}),
          playerVars: {
            autoplay: 0,
            controls: 1,
            modestbranding: 1,
            rel: 0,
            playsinline: 1,
            enablejsapi: 1,
            origin: typeof window !== "undefined" ? window.location.origin : undefined,
          },
          events: {
            onReady: (event: any) => {
              if (!isMounted) return;
              ytPlayerRef.current = event.target;
              (window as any).__ytPlayer = event.target;
              isYtReadyRef.current = true;
              setIsYtReady(true);
              try {
                event.target.setVolume(isMutedRef.current ? 0 : volumeRef.current * 100);
              } catch {}
              if (pendingVideoIdRef.current) {
                const vid = pendingVideoIdRef.current;
                const opts = pendingVideoOptionsRef.current;
                pendingVideoIdRef.current = null;
                try {
                  if (opts.autoPlay) {
                    try {
                      if (!isMutedRef.current) event.target.unMute();
                      event.target.setVolume(isMutedRef.current ? 0 : volumeRef.current * 100);
                    } catch {}
                    event.target.loadVideoById({
                      videoId: vid,
                      startSeconds: opts.startSeconds || 0,
                    });
                    event.target.playVideo();
                  } else if (typeof event.target.cueVideoById === "function") {
                    event.target.cueVideoById({
                      videoId: vid,
                      startSeconds: opts.startSeconds || 0,
                    });
                  } else {
                    event.target.loadVideoById(vid);
                  }
                } catch (loadErr) {
                  console.warn("ytPlayer onReady initial load error:", loadErr);
                }
              } else if (!currentTrackRef.current && !hasCuedWarmupRef.current) {
                // Warm up the hidden YouTube IFrame media pipeline silently before first click
                hasCuedWarmupRef.current = true;
                try {
                  event.target.mute();
                  if (typeof event.target.cueVideoById === "function") {
                    event.target.cueVideoById({ videoId: "lABZ_-uhC0E", startSeconds: 0 });
                  }
                } catch {}
              }
            },
            onAutoplayBlocked: () => {
              console.warn("[YT onAutoplayBlocked]: Autoplay blocked by mobile browser policy.");
              autoplayBlockedRef.current = true;
              setIsPlaying(false);
              isPlayingRef.current = false;
            },
            onStateChange: (event: any) => {
              if (!isMounted) return;
              console.log("[YT onStateChange]:", event.data);
              const hasActiveYtTrack = Boolean(
                currentTrackRef.current &&
                  !currentTrackRef.current.isLiveRadio &&
                  !activeRadioStationRef.current
              );
              // 1: PLAYING, 2: PAUSED, 0: ENDED, -1: UNSTARTED, 5: CUED
              if (event.data === 1) {
                if (!hasActiveYtTrack) {
                  try {
                    event.target.pauseVideo();
                  } catch {}
                  return;
                }
                if (isResolvingAudioRef.current) {
                  // Muted warmup unlock is running while fetching the real track's videoId
                  return;
                }
                hasYtPlayedOnceRef.current = true;
                autoplayBlockedRef.current = false;
                setIsPlaying(true);
                userRequestedPauseRef.current = false;
                try {
                  const cur = event.target.getCurrentTime() || 0;
                  const dur = event.target.getDuration() || 0;
                  if (dur > 0) setDuration(dur);
                  playbackClockRef.current = {
                    positionSeconds: cur,
                    snapshotPerfTime: performance.now(),
                    isPlaying: true,
                    duration: dur,
                    trackId: currentTrackRef.current?.id || "",
                  };
                } catch {}
              } else if (event.data === 2) {
                // If no track is selected or Live Radio is active, YouTube player must stay paused/stopped and never auto-resume!
                if (!hasActiveYtTrack) {
                  return;
                }
                // Background playback protection: if browser/OS paused playback due to tab switch or app minimize, keep playing!
                if (typeof document !== "undefined" && document.hidden && !userRequestedPauseRef.current) {
                  try {
                    event.target.playVideo();
                  } catch {}
                  return;
                }
                // Only mark as paused if user intentionally paused
                if (userRequestedPauseRef.current) {
                  playbackClockRef.current.isPlaying = false;
                  try {
                    playbackClockRef.current.positionSeconds = event.target.getCurrentTime() || playbackClockRef.current.positionSeconds;
                  } catch {}
                  setIsPlaying(false);
                } else if (!isResolvingAudioRef.current && !autoplayBlockedRef.current) {
                  // If YouTube transitioned to paused without user asking (e.g. transient buffering or video loading transition),
                  // auto-resume so the song starts immediately on the first click!
                  try {
                    event.target.playVideo();
                  } catch {}
                }
              } else if (event.data === -1) {
                // -1: UNSTARTED — If user tapped to play and not paused, attempt auto-start
                if (hasActiveYtTrack && !userRequestedPauseRef.current && !isResolvingAudioRef.current && !autoplayBlockedRef.current) {
                  try {
                    event.target.playVideo();
                  } catch {}
                }
              } else if (event.data === 0) {
                // If no track is selected or Live Radio is active, ignore YouTube track ended!
                if (!hasActiveYtTrack || isResolvingAudioRef.current) {
                  return;
                }
                playbackClockRef.current.isPlaying = false;
                setIsPlaying(false);
                handleTrackEnded();
              } else if (event.data === 5) {
                // 5: CUED — Video is ready and cued. If playback was requested and not paused, start it!
                if (hasActiveYtTrack && !userRequestedPauseRef.current && !isResolvingAudioRef.current && !autoplayBlockedRef.current) {
                  try {
                    if (!isMutedRef.current) event.target.unMute();
                    event.target.setVolume(isMutedRef.current ? 0 : volumeRef.current * 100);
                    event.target.playVideo();
                  } catch {}
                }
              }
            },
            onError: (err: any) => {
              console.warn("[YouTube Player Error]:", err);
              const track = currentTrackRef.current;
              const errCode = typeof err === "number" ? err : err?.data;
              // Error 150/101 (embedding disabled by owner) or 100 (not found/private): Auto-recover with alternative video
              if (track && (errCode === 150 || errCode === 101 || errCode === 100 || errCode === 2)) {
                const badVid = track.youtubeVideoId || currentVideoId;
                const artist = track.artistNames.length > 0 ? track.artistNames.join(" ") : "";
                fetch(
                  `/api/music/play?title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(artist)}&id=${encodeURIComponent(track.id)}&exclude=${encodeURIComponent(badVid || "")}`
                )
                  .then((r) => r.json())
                  .then((d) => {
                    if (d?.success && d?.videoId && d.videoId !== badVid && ytPlayerRef.current) {
                      console.log("[YouTube Player]: Embed blocked, recovered with alternative videoId:", d.videoId);
                      track.youtubeVideoId = d.videoId;
                      setCurrentVideoId(d.videoId);
                      try {
                        if (!isMutedRef.current) ytPlayerRef.current.unMute();
                        ytPlayerRef.current.setVolume(isMutedRef.current ? 0 : volumeRef.current * 100);
                        ytPlayerRef.current.loadVideoById({
                          videoId: d.videoId,
                          startSeconds: d.startSeconds || 0,
                        });
                        ytPlayerRef.current.playVideo();
                        setIsPlaying(true);
                      } catch {}
                      return;
                    }
                    if (track?.previewUrl && audioRef.current) {
                      try {
                        audioRef.current.src = track.previewUrl;
                        audioRef.current.loop = false;
                        audioRef.current.volume = isMutedRef.current ? 0 : volumeRef.current;
                        audioRef.current.muted = isMutedRef.current;
                        audioRef.current.onended = () => handleTrackEnded();
                        audioRef.current.play().then(() => {
                          setIsPlaying(true);
                          isPlayingRef.current = true;
                        }).catch(() => {});
                      } catch {}
                    }
                  })
                  .catch(() => {});
                return;
              }

              if (track?.previewUrl && audioRef.current) {
                console.log("[YouTube Player]: Falling back to audio preview stream");
                try {
                  audioRef.current.src = track.previewUrl;
                  audioRef.current.loop = false;
                  audioRef.current.volume = isMuted ? 0 : volume;
                  audioRef.current.muted = isMuted;
                  audioRef.current.onended = () => handleTrackEnded();
                  audioRef.current.play().then(() => {
                    setIsPlaying(true);
                    isPlayingRef.current = true;
                  }).catch(() => {});
                } catch {}
              } else {
                telemetryRef.current.markPlaybackFailure();
              }
            },
          },
        });
        ytPlayerRef.current = player;
      } catch (e) {
        console.error("[YouTube Init Error]:", e);
      }
    };

    const handleVisibilityChange = () => {
      if (typeof document === "undefined") return;

      const isRadio = Boolean(currentTrackRef.current?.isLiveRadio || activeRadioStationRef.current);

      if (!document.hidden) {
        // User returned to the app! If playback was active and not paused by user, resume only the active engine!
        if (isPlayingRef.current && !userRequestedPauseRef.current) {
          if (isRadio) {
            // Live Radio mode: ONLY resume HTML5 audioRef, NEVER touch YouTube player!
            if (audioRef.current && audioRef.current.src && !audioRef.current.src.startsWith("data:audio")) {
              try {
                audioRef.current.play().catch(() => {});
              } catch {}
            }
          } else {
            // Standard song mode: ONLY resume YouTube player!
            if (ytPlayerRef.current && typeof ytPlayerRef.current.playVideo === "function") {
              try {
                ytPlayerRef.current.playVideo();
              } catch {}
            }
            if (audioRef.current && audioRef.current.src && audioRef.current.src.startsWith("data:audio")) {
              try {
                audioRef.current.play().catch(() => {});
              } catch {}
            }
          }
          playbackClockRef.current.snapshotPerfTime = performance.now();
          playbackClockRef.current.isPlaying = true;
        }
      } else {
        // App minimized or user switched away to another app (e.g. WhatsApp)
        if (isPlayingRef.current && !userRequestedPauseRef.current) {
          if (isRadio) {
            // Live Radio mode: maintain HTML5 audio stream only
            if (audioRef.current && audioRef.current.src && !audioRef.current.src.startsWith("data:audio")) {
              try {
                audioRef.current.play().catch(() => {});
              } catch {}
            }
          } else {
            // Standard song mode: maintain silent keepalive & YouTube
            if (audioRef.current && audioRef.current.src && audioRef.current.src.startsWith("data:audio")) {
              try {
                audioRef.current.play().catch(() => {});
              } catch {}
            }
            if (ytPlayerRef.current && typeof ytPlayerRef.current.playVideo === "function") {
              try {
                ytPlayerRef.current.playVideo();
              } catch {}
            }
          }
          if ("mediaSession" in navigator) {
            navigator.mediaSession.playbackState = "playing";
          }
        }
      }
    };

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("focus", handleVisibilityChange);
    }

    const tryInitPlayer = () => {
      if (!isMounted) return;
      if (typeof window !== "undefined" && (window as any).YT && (window as any).YT.Player) {
        initPlayer();
      } else {
        setTimeout(tryInitPlayer, 100);
      }
    };

    if (typeof window !== "undefined") {
      if (!(window as any).YT) {
        const existingScript = document.getElementById("youtube-iframe-api-script");
        if (!existingScript) {
          const tag = document.createElement("script");
          tag.id = "youtube-iframe-api-script";
          tag.src = "https://www.youtube.com/iframe_api";
          document.body.appendChild(tag);
        }
        const prevReady = (window as any).onYouTubeIframeAPIReady;
        (window as any).onYouTubeIframeAPIReady = () => {
          if (typeof prevReady === "function") {
            try { prevReady(); } catch {}
          }
          tryInitPlayer();
        };
      } else {
        tryInitPlayer();
      }
    }

    return () => {
      isMounted = false;
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("focus", handleVisibilityChange);
      }
    };
  }, []);

  // Auto-recover immediately on next user gesture if initial YouTube autoplay was blocked (e.g. clicked before YT ready)
  useEffect(() => {
    if (typeof document === "undefined") return;
    const handleUnlockGesture = () => {
      if (!autoplayBlockedRef.current) return;
      if (userRequestedPauseRef.current || !currentTrackRef.current || currentTrackRef.current.isLiveRadio) return;
      if (ytPlayerRef.current && isYtReadyRef.current && typeof ytPlayerRef.current.playVideo === "function") {
        autoplayBlockedRef.current = false;
        try {
          if (!isMutedRef.current) ytPlayerRef.current.unMute();
          ytPlayerRef.current.setVolume(isMutedRef.current ? 0 : volumeRef.current * 100);
          ytPlayerRef.current.playVideo();
          setIsPlaying(true);
          isPlayingRef.current = true;
        } catch {}
      }
    };
    document.addEventListener("pointerdown", handleUnlockGesture, { capture: true, passive: true });
    document.addEventListener("touchstart", handleUnlockGesture, { capture: true, passive: true });
    return () => {
      document.removeEventListener("pointerdown", handleUnlockGesture, { capture: true });
      document.removeEventListener("touchstart", handleUnlockGesture, { capture: true });
    };
  }, []);

  // ─── Periodic Player State & Scrubber Synchronizer (Light 500ms cadence) ──
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      const isPreviewAudioActive = Boolean(
        !currentTrackRef.current?.isLiveRadio &&
          audioRef.current &&
          audioRef.current.src &&
          !audioRef.current.src.startsWith("data:audio") &&
          !audioRef.current.paused
      );

      if (isPreviewAudioActive && audioRef.current) {
        const cur = audioRef.current.currentTime;
        const dur = audioRef.current.duration;
        if (typeof cur === "number" && !isNaN(cur)) {
          setCurrentTime(cur);
          playbackClockRef.current = {
            positionSeconds: cur,
            snapshotPerfTime: performance.now(),
            isPlaying: true,
            duration: typeof dur === "number" && dur > 0 && !isNaN(dur) ? dur : playbackClockRef.current.duration,
            trackId: currentTrack?.id || "",
          };
          telemetryRef.current.tickAudiblePlayback({
            isPlaying: isPlayingRef.current,
            isScrubbing: isScrubbingRef.current,
            playerCurrentSec: cur,
            playerDurationSec: typeof dur === "number" && !isNaN(dur) ? dur : undefined,
          });
        }
        if (typeof dur === "number" && dur > 0 && !isNaN(dur)) setDuration(dur);
        return;
      }

      if (ytPlayerRef.current && typeof ytPlayerRef.current.getCurrentTime === "function") {
        try {
          const cur = ytPlayerRef.current.getCurrentTime();
          const dur = ytPlayerRef.current.getDuration();
          if (typeof cur === "number" && !isNaN(cur)) {
            setCurrentTime(cur);
            // Re-sync monotonic clock snapshot to correct any hardware/buffer drift
            playbackClockRef.current = {
              positionSeconds: cur,
              snapshotPerfTime: performance.now(),
              isPlaying: true,
              duration: typeof dur === "number" && dur > 0 ? dur : playbackClockRef.current.duration,
              trackId: currentTrack?.id || "",
            };
            telemetryRef.current.tickAudiblePlayback({
              isPlaying: isPlayingRef.current,
              isScrubbing: isScrubbingRef.current,
              playerCurrentSec: cur,
              playerDurationSec: typeof dur === "number" && !isNaN(dur) ? dur : undefined,
            });
          }
          if (typeof dur === "number" && dur > 0 && !isNaN(dur)) setDuration(dur);
        } catch {}
      }
    }, 500);

    return () => clearInterval(interval);
  }, [isPlaying, currentTrack?.id]);

  const lastFetchedSearchQueryRef = useRef<string>("");
  const searchAbortControllerRef = useRef<AbortController | null>(null);

  // ─── Initial & Category-Based Spotify Catalog Fetch (Loads 50 songs) ──────
  const fetchSpotifyMusic = useCallback(
    async (
      query: string = "",
      category: string = "all",
      limit: number = 50,
      options?: { skipDiscoverOverride?: boolean }
    ) => {
      const normalizedQuery = query.trim().replace(/\s+/g, " ").toLowerCase();
      if (normalizedQuery) {
        lastFetchedSearchQueryRef.current = `${normalizedQuery}__${category}__${limit}`;
      }

      if (searchAbortControllerRef.current) {
        searchAbortControllerRef.current.abort();
      }
      const controller = new AbortController();
      searchAbortControllerRef.current = controller;

      if (!options?.skipDiscoverOverride) {
        setIsSearching(true);
      }
      setSearchError(null);
      try {
        const categoryParam = category !== "all" ? `&category=${encodeURIComponent(category)}` : "";
        const seedParam = !query.trim() ? `&seed=${Math.floor(Math.random() * 10000)}` : "";
        const res = await fetch(
          `/api/music/search?q=${encodeURIComponent(query.trim())}${categoryParam}${seedParam}&limit=${limit}`,
          { signal: controller.signal }
        );
        const json = await res.json();

        if (controller.signal.aborted) return;

        setIsSpotifyConfigured(json.configured ?? false);

        if (json.success && json.data) {
          const fetchedTracks: MusicItem[] = json.data.tracks || [];
          if (fetchedTracks.length > 0 && !options?.skipDiscoverOverride) {
            if (!query.trim()) {
              const combined = deduplicateMusicItems([
                ...fetchedTracks,
                ...(fetchedTracks.length < 20 ? FEATURED_STARTER_TRACKS : []),
              ]);
              const ranked = rankHomeRecommendations(
                combined,
                telemetryRef.current.localProfileRef.current,
                { limit: combined.length }
              );
              const ordered = ranked.length > 0 ? ranked.map((r) => r.item) : shuffleArray(combined);
              setTracks(ordered);
              setDiscoverTracks(ordered);
            } else {
              setTracks(fetchedTracks);
              // Pre-resolve top search results into memory so clicking ANY result is 100% instantaneous!
              fetchedTracks.slice(0, 8).forEach((trackItem) => {
                if (trackItem.youtubeVideoId && trackItem.id) {
                  resolvedVideoIdsMapRef.current.set(trackItem.id, {
                    videoId: trackItem.youtubeVideoId,
                    startSeconds: 0,
                  });
                } else {
                  const preloaded = getClientPreloadedVideoId(trackItem.title, trackItem.artistNames.join(" "));
                  if (preloaded) {
                    trackItem.youtubeVideoId = preloaded;
                    if (trackItem.id) {
                      resolvedVideoIdsMapRef.current.set(trackItem.id, {
                        videoId: preloaded,
                        startSeconds: 0,
                      });
                    }
                  } else {
                    const artist = trackItem.artistNames.length > 0 ? trackItem.artistNames.join(" ") : "";
                    fetch(
                      `/api/music/play?title=${encodeURIComponent(trackItem.title)}&artist=${encodeURIComponent(artist)}&id=${encodeURIComponent(trackItem.id)}`
                    )
                      .then((r) => r.json())
                      .then((d) => {
                        if (d?.success && d?.videoId) {
                          trackItem.youtubeVideoId = d.videoId;
                          if (trackItem.id) {
                            resolvedVideoIdsMapRef.current.set(trackItem.id, {
                              videoId: d.videoId,
                              startSeconds: d.startSeconds || 0,
                            });
                          }
                        }
                      })
                      .catch(() => {});
                  }
                }
              });
            }
          }
          if (json.data.artists) setArtists(json.data.artists);
          if (json.data.albums) setAlbums(json.data.albums);
          if (json.data.playlists) setPlaylistsList(json.data.playlists);
        } else if (json.error && !options?.skipDiscoverOverride) {
          setSearchError(json.error);
        }
      } catch (err: any) {
        if (err?.name === "AbortError") return;
        if (!options?.skipDiscoverOverride) {
          setSearchError(err?.message || "Gagal menghubungkan ke Spotify API.");
        }
      } finally {
        if (searchAbortControllerRef.current === controller) {
          setIsSearching(false);
        }
      }
    },
    []
  );

  // Load auxiliary artists/albums/playlists once on mount without clobbering personalized Home feed
  useEffect(() => {
    void fetchSpotifyMusic("", "all", 30, { skipDiscoverOverride: true });
  }, [fetchSpotifyMusic]);

  // ─── Personalized Per-Account Home Recommendations Loader ──────────────────
  useEffect(() => {
    if (!isClerkLoaded) return;
    const scopeKey = `usick_music_home_recs_v1::${clerkUserId || "guest"}`;
    let isCancelled = false;
    const controller = new AbortController();

    // 1. Instant scoped hydration from localStorage (prevents cross-account bleed & zero-flash reload)
    if (typeof window !== "undefined") {
      try {
        const cachedRaw = window.localStorage.getItem(scopeKey);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setDiscoverTracks(parsed);
            if (!hasSearchedRef.current) {
              setTracks(parsed);
            }
          }
        } else {
          // Account has no cached feed on this browser yet: reset to neutral starter ranking immediately
          const neutral = rankHomeRecommendations(
            FEATURED_STARTER_TRACKS,
            telemetryRef.current.localProfileRef.current,
            { limit: FEATURED_STARTER_TRACKS.length }
          ).map((r) => r.item);
          setDiscoverTracks(neutral.length > 0 ? neutral : shuffleArray(FEATURED_STARTER_TRACKS));
        }
      } catch {}
    }

    // 2. Fetch fresh personalized Home recommendations from server
    (async () => {
      try {
        const res = await fetch("/api/music/recommendations?mode=home&limit=36", {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (isCancelled || controller.signal.aborted) return;

        if (json?.success && Array.isArray(json.tracks) && json.tracks.length > 0) {
          setIsSpotifyConfigured(true);
          setDiscoverTracks(json.tracks);
          if (!hasSearchedRef.current) {
            setTracks(json.tracks);
          }
          if (typeof window !== "undefined") {
            try {
              window.localStorage.setItem(scopeKey, JSON.stringify(json.tracks));
            } catch {}
          }
          return;
        }
      } catch (err: any) {
        if (err?.name === "AbortError" || isCancelled) return;
      }

      // Offline / error fallback: populate via standard catalog fetch
      if (!isCancelled && !hasSearchedRef.current) {
        void fetchSpotifyMusic("", "all", 50);
      }
    })();

    return () => {
      isCancelled = true;
      controller.abort();
    };
  }, [isClerkLoaded, clerkUserId, fetchSpotifyMusic]);

  // ─── Debounced Smart Autoplay Candidate Prefetch ───────────────────────────
  useEffect(() => {
    if (!currentTrack || currentTrack.isLiveRadio) return;
    let isCancelled = false;
    const controller = new AbortController();

    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          mode: "autoplay",
          seedId: currentTrack.id,
          seedTitle: currentTrack.title,
          seedArtists: currentTrack.artistNames.join("||"),
          limit: "18",
        });
        if (currentTrack.genres && currentTrack.genres.length > 0) {
          params.set("seedGenres", currentTrack.genres.join("||"));
        }
        if (currentTrack.releaseYear) {
          params.set("seedYear", String(currentTrack.releaseYear));
        }
        const excludeIds = queueRef.current.slice(0, 30).map((q) => q.id);
        if (excludeIds.length > 0) {
          params.set("excludeIds", excludeIds.join("||"));
        }
        const recentKeys = telemetryRef.current.sessionRecentKeysRef.current.slice(0, 20);
        if (recentKeys.length > 0) {
          params.set("recentKeys", recentKeys.join("||"));
        }

        const res = await fetch(`/api/music/recommendations?${params.toString()}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = await res.json();
        if (!isCancelled && json?.success && Array.isArray(json.tracks) && json.tracks.length > 0) {
          setAutoplayCandidates(json.tracks);
        }
      } catch {
        // Silent fallback: Smart Autoplay still ranks over discoverTracks + library + starter tracks locally
      }
    }, 350);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [currentTrack?.id, clerkUserId]);

  // Debounced search as user types in chat box (seamless typing without interruption)
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      lastFetchedSearchQueryRef.current = "";
      setHasSearched(false);
      return;
    }
    const normalizedKey = `${trimmed.replace(/\s+/g, " ").toLowerCase()}__all__50`;
    // Jika query yang dinormalisasi sudah sama persis dengan pencarian terakhir
    // (mis. saat tutup keyboard HP yang meng-commit teks IME/spasi akhir), jangan refresh ulang!
    if (normalizedKey === lastFetchedSearchQueryRef.current) {
      return;
    }
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    searchTimeoutRef.current = setTimeout(() => {
      setHasSearched(true);
      fetchSpotifyMusic(trimmed, "all", 50);
    }, 400);
    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, [searchQuery, fetchSpotifyMusic]);

  // ─── Search Execution Handlers ─────────────────────────────────────────────
  const handleExecuteSearch = (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
      searchTimeoutRef.current = null;
    }
    setSelectedArtist(null);
    setSelectedAlbum(null);
    if (searchQuery !== query) {
      setSearchQuery(query);
    }
    setHasSearched(true);
    if (subTab !== "home") setSubTab("home");
    addRecentSearch(trimmed);
    setRecentSearches(getRecentSearches());
    // Tutup mode ketik (keyboard mobile) dengan mulus
    if (chatInputRef.current) {
      chatInputRef.current.blur();
    }
    // Hanya fetch jika query belum pernah di-fetch oleh debounce saat mengetik
    const normalizedKey = `${trimmed.replace(/\s+/g, " ").toLowerCase()}__all__50`;
    if (normalizedKey !== lastFetchedSearchQueryRef.current) {
      fetchSpotifyMusic(trimmed, "all", 50);
    }
  };

  const handleQuickSearch = (term: string) => {
    const trimmed = term.trim();
    if (!trimmed) return;
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
      searchTimeoutRef.current = null;
    }
    setSelectedArtist(null);
    setSelectedAlbum(null);
    setSearchQuery(term);
    setHasSearched(true);
    if (subTab !== "home") setSubTab("home");
    addRecentSearch(trimmed);
    setRecentSearches(getRecentSearches());
    const normalizedKey = `${trimmed.replace(/\s+/g, " ").toLowerCase()}__all__50`;
    if (normalizedKey !== lastFetchedSearchQueryRef.current) {
      fetchSpotifyMusic(trimmed, "all", 50);
    }
  };

  const handleResetToNewSearch = () => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
      searchTimeoutRef.current = null;
    }
    lastFetchedSearchQueryRef.current = "";
    setSelectedArtist(null);
    setSelectedAlbum(null);
    setSearchQuery("");
    setHasSearched(false);
    if (chatInputRef.current) {
      setTimeout(() => chatInputRef.current?.focus(), 50);
    }
  };

  const handleSelectRecentSearch = (term: string) => {
    handleQuickSearch(term);
  };

  // ─── Artist Profile & Album Navigation Handlers ─────────────────────────────
  const openArtistProfile = useCallback(async (artistIdOrName: string) => {
    if (!artistIdOrName) return;
    setShowLyrics(false);
    setSelectedAlbum(null);
    setIsLoadingArtist(true);
    setArtistError(null);
    setDiscographyFilter("all");
    if (subTab !== "home") setSubTab("home");

    try {
      let rawId = artistIdOrName;
      if (rawId.startsWith("spotify:artist:")) {
        rawId = rawId.replace("spotify:artist:", "");
      }
      try {
        rawId = decodeURIComponent(rawId);
      } catch {}

      const isSpotifyId = /^[0-9A-Za-z]{22}$/.test(rawId);
      const queryParam = isSpotifyId
        ? `id=${encodeURIComponent(rawId)}`
        : `name=${encodeURIComponent(rawId)}`;

      const res = await fetch(`/api/music/artist?${queryParam}`);
      const json = await res.json();
      if (json.success && json.data) {
        setSelectedArtist(json.data);
      } else {
        setArtistError(json.error || "Gagal memuat profil artis.");
      }
    } catch (err: any) {
      setArtistError(err?.message || "Gagal memuat profil artis.");
    } finally {
      setIsLoadingArtist(false);
    }
  }, [subTab]);

  const openAlbumDetail = useCallback(async (albumIdOrUri: string) => {
    if (!albumIdOrUri) return;
    setShowLyrics(false);
    setIsLoadingAlbum(true);
    setAlbumError(null);
    if (subTab !== "home") setSubTab("home");

    try {
      let rawId = albumIdOrUri;
      if (rawId.startsWith("spotify:album:")) {
        rawId = rawId.replace("spotify:album:", "");
      }
      try {
        rawId = decodeURIComponent(rawId);
      } catch {}

      const res = await fetch(`/api/music/album?id=${encodeURIComponent(rawId)}`);
      const json = await res.json();
      if (json.success && json.data) {
        setSelectedAlbum(json.data);
      } else {
        setAlbumError(json.error || "Gagal memuat album.");
      }
    } catch (err: any) {
      setAlbumError(err?.message || "Gagal memuat album.");
    } finally {
      setIsLoadingAlbum(false);
    }
  }, [subTab]);

  const closeArtistProfile = useCallback(() => {
    setSelectedArtist(null);
    setSelectedAlbum(null);
    setArtistError(null);
    setDiscographyFilter("all");
  }, []);

  const closeAlbumDetail = useCallback(() => {
    setSelectedAlbum(null);
    setAlbumError(null);
  }, []);

  // ─── 24/7 Live Radio Streaming Logic (Zero API rate limits, non-stop popular songs) ─
  const playRadioStation = useCallback((station: RadioStation) => {
    // If user tapped on the same station that is already active, toggle playback
    if (currentTrack?.isLiveRadio && (currentTrack.id === `radio:${station.id}` || currentTrack.streamUrl === station.streamUrl)) {
      if (isPlayingRef.current) {
        userRequestedPauseRef.current = true;
        if (audioRef.current) {
          try { audioRef.current.pause(); } catch {}
        }
        setIsPlaying(false);
        isPlayingRef.current = false;
      } else {
        userRequestedPauseRef.current = false;
        if (audioRef.current) {
          try {
            if (currentTrack.streamUrl && audioRef.current.src !== currentTrack.streamUrl) {
              audioRef.current.src = currentTrack.streamUrl;
            }
            audioRef.current.volume = isMuted ? 0 : volume;
            audioRef.current.muted = isMuted;
            audioRef.current.play().catch(() => {});
          } catch {}
        }
        setIsPlaying(true);
        isPlayingRef.current = true;
      }
      return;
    }

    // 1. Finalize any active song telemetry session & stop YouTube playback so it NEVER clashes with live radio
    telemetryRef.current.finalizeActiveSession("track_change");
    if (ytPlayerRef.current) {
      try {
        if (typeof ytPlayerRef.current.stopVideo === "function") {
          ytPlayerRef.current.stopVideo();
        } else if (typeof ytPlayerRef.current.pauseVideo === "function") {
          ytPlayerRef.current.pauseVideo();
        }
      } catch {}
    }

    // 2. Convert station to MusicItem and set state
    const radioItem = radioStationToMusicItem(station);
    setActiveRadioStation(station);
    activeRadioStationRef.current = station;
    setRadioNowPlaying(null);
    setCurrentTrack(radioItem);
    currentTrackRef.current = radioItem;
    loadedTrackIdRef.current = radioItem.id;
    setIsResolvingAudio(false);
    setLyricsData(null);
    setShowLyrics(false);
    setCurrentTime(0);
    setDuration(0);
    playbackClockRef.current = {
      positionSeconds: 0,
      snapshotPerfTime: performance.now(),
      isPlaying: true,
      duration: 0,
      trackId: radioItem.id,
    };

    // 3. Play stream via HTML5 audioRef directly
    if (audioRef.current) {
      try {
        audioRef.current.src = station.streamUrl;
        audioRef.current.loop = false;
        audioRef.current.volume = isMuted ? 0 : volume;
        audioRef.current.muted = isMuted;
        audioRef.current.play().catch((err) => {
          console.warn("Live radio stream play error:", err);
        });
      } catch (err) {
        console.warn("Audio element configuration error:", err);
      }
    }

    setIsPlaying(true);
    isPlayingRef.current = true;
    userRequestedPauseRef.current = false;
  }, [currentTrack, isMuted, volume]);

  // ─── Instant Audio Prefetcher (Resolves videoId in background on touchstart/hover) ─
  const resolveTrackAudio = useCallback((track: MusicItem): Promise<{ videoId: string; startSeconds: number } | null> => {
    if (!track) return Promise.resolve(null);
    const cacheKey = track.id || `${track.title}__${track.artistNames.join(" ")}`;
    const existing = inflightResolveMapRef.current.get(cacheKey);
    if (existing) return existing;

    const artist = track.artistNames.length > 0 ? track.artistNames.join(" ") : "";
    const req = fetch(
      `/api/music/play?title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(artist)}&id=${encodeURIComponent(track.id)}`
    )
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && d?.videoId) {
          let resolvedId = String(d.videoId);
          if (LEGACY_DIALOGUE_VIDEO_FIXES[resolvedId]) {
            resolvedId = LEGACY_DIALOGUE_VIDEO_FIXES[resolvedId];
          }
          const result = { videoId: resolvedId, startSeconds: Number(d.startSeconds) || 0 };
          track.youtubeVideoId = resolvedId;
          if (track.id) {
            resolvedVideoIdsMapRef.current.set(track.id, result);
          }
          return result;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        inflightResolveMapRef.current.delete(cacheKey);
      });

    inflightResolveMapRef.current.set(cacheKey, req);
    return req;
  }, []);

  const prefetchTrackAudio = useCallback(
    (track: MusicItem) => {
      if (!track || track.youtubeVideoId) return;
      const pre = getClientPreloadedVideoId(track.title, track.artistNames.join(" "));
      if (pre) {
        track.youtubeVideoId = pre;
        if (track.id) {
          resolvedVideoIdsMapRef.current.set(track.id, { videoId: pre, startSeconds: 0 });
        }
        return;
      }
      if (track.id && resolvedVideoIdsMapRef.current.has(track.id)) return;
      void resolveTrackAudio(track);
    },
    [resolveTrackAudio]
  );

  // ─── Audio Playback Logic (100% Full Song Streaming) ───────────────────────
  const playTrack = useCallback(
    async (
      track: MusicItem,
      options?: {
        startSeconds?: number;
        autoPlay?: boolean;
        forceLocal?: boolean;
        sourceContext?: ListeningSourceContext;
        previousEndReason?: ListeningEndReason;
      }
    ) => {
      if (track.isLiveRadio) {
        const match = POPULAR_RADIO_STATIONS.find(
          (s) => `radio:${s.id}` === track.id || s.streamUrl === track.streamUrl
        );
        if (match) {
          playRadioStation(match);
          return;
        }
      }

      // Infer selection context seamlessly when triggered from existing UI handlers
      const inferredSourceContext: ListeningSourceContext =
        options?.sourceContext ||
        (selectedAlbumRef.current
          ? "album"
          : selectedArtistRef.current
          ? "artist"
          : isViewingLikedRef.current
          ? "liked"
          : selectedLocalPlaylistRef.current
          ? "playlist"
          : hasSearchedRef.current && searchQueryRef.current.trim()
          ? "search"
          : subTabRef.current === "home"
          ? "home"
          : "unknown");

      // Stop active live radio stream immediately when switching to standard track
      if (audioRef.current) {
        try {
          audioRef.current.onended = null;
          audioRef.current.pause();
          audioRef.current.src = SILENT_AUDIO_URI;
          audioRef.current.loop = true;
        } catch {}
      }
      setActiveRadioStation(null);
      activeRadioStationRef.current = null;
      currentTrackRef.current = track;

      const mc = musicConnectRef.current;
      const isRemoteSameDevice =
        Boolean(mc?.remoteActiveSession) &&
        Boolean(mc?.localInstanceId) &&
        getDeviceBaseId(mc!.remoteActiveSession!.session_instance_id) === getDeviceBaseId(mc!.localInstanceId);

      if (!options?.forceLocal && mc?.enabled && mc?.remoteActiveSession && !isRemoteSameDevice) {
        mc.sendAppCommand(
          mc.remoteActiveSession.session_instance_id,
          "PLAY_TRACK",
          {
            track,
            positionSeconds: options?.startSeconds || 0,
            autoPlay: options?.autoPlay !== false,
          }
        );
        showQueueToast(
          `Memutar "${track.title}" di ${mc.remoteActiveSession.device_name}`
        );
        return;
      }

      let startSec = Math.max(0, options?.startSeconds || 0);
      const shouldAutoPlay = options?.autoPlay !== false;

      // Start verified local playback telemetry session (finalizing previous session with exact reason)
      telemetryRef.current.startTrackSession(track, {
        sourceContext: inferredSourceContext,
        searchQuery:
          inferredSourceContext === "search" ? searchQueryRef.current : undefined,
        previousEndReason: options?.previousEndReason || "track_change",
      });

      setCurrentTrack(track);
      setIsPlaying(shouldAutoPlay);
      userRequestedPauseRef.current = !shouldAutoPlay;
      autoplayBlockedRef.current = false;
      setCurrentTime(startSec);
      loadedTrackIdRef.current = track.id;
      if (track.id) {
        recentlyPlayedIdsRef.current = [
          track.id,
          ...recentlyPlayedIdsRef.current.filter((id) => id !== track.id),
        ].slice(0, 30);
      }

      // Reset clock snapshot and lyric index immediately to prevent stale interpolation
      playbackClockRef.current = {
        positionSeconds: startSec,
        snapshotPerfTime: performance.now(),
        isPlaying: shouldAutoPlay,
        duration: track.durationMs ? track.durationMs / 1000 : 0,
        trackId: track.id,
      };
      activeLyricIndexRef.current = -1;
      setActiveLyricIndex(-1);

      // Keep mobile background audio alive by acquiring HTML5 audio session lock
      if (shouldAutoPlay && audioRef.current) {
        try {
          if (!audioRef.current.src || !audioRef.current.src.startsWith("data:audio")) {
            audioRef.current.src = SILENT_AUDIO_URI;
            audioRef.current.loop = true;
          }
          audioRef.current.play().catch(() => {});
        } catch {}
      }

      // Update queue index if track is already in queue, but never auto-add unqueued tracks to queue
      setQueue((prevQueue) => {
        const existingIdx = prevQueue.findIndex((item) => item.id === track.id);
        const newIdx = existingIdx !== -1 ? existingIdx : -1;
        setQueueIndex(newIdx);
        saveQueueState({ items: prevQueue, currentIndex: newIdx, updatedAt: new Date().toISOString() });
        return prevQueue;
      });

      if (track.durationMs && track.durationMs > 0) {
        setDuration(track.durationMs / 1000);
      }

      let videoId: string | undefined =
        track.youtubeVideoId ||
        (track.id ? resolvedVideoIdsMapRef.current.get(track.id)?.videoId : undefined) ||
        getClientPreloadedVideoId(track.title, track.artistNames.join(" "));

      if (videoId && !track.youtubeVideoId) {
        track.youtubeVideoId = videoId;
      }
      if (videoId && LEGACY_DIALOGUE_VIDEO_FIXES[videoId]) {
        videoId = LEGACY_DIALOGUE_VIDEO_FIXES[videoId];
        track.youtubeVideoId = videoId;
      }

      if (!videoId) {
        isResolvingAudioRef.current = true;
        setIsResolvingAudio(true);

        // Synchronously consume the user gesture inside the YouTube IFrame while silent before async fetch,
        // so Safari/Chrome unlock cross-origin autoplay on the very first click!
        if (
          shouldAutoPlay &&
          !hasYtPlayedOnceRef.current &&
          ytPlayerRef.current &&
          isYtReadyRef.current &&
          typeof ytPlayerRef.current.playVideo === "function"
        ) {
          try {
            ytPlayerRef.current.mute();
            ytPlayerRef.current.playVideo();
            hasYtPlayedOnceRef.current = true;
          } catch {}
        } else if (ytPlayerRef.current && typeof ytPlayerRef.current.pauseVideo === "function") {
          try {
            ytPlayerRef.current.pauseVideo();
          } catch {}
        }

        try {
          const resolved = await resolveTrackAudio(track);
          if (resolved && resolved.videoId) {
            videoId = resolved.videoId;
            // If the resolved video has an intro dialogue/skit to skip and caller didn't pass custom seek
            if (resolved.startSeconds > 0 && !options?.startSeconds) {
              startSec = resolved.startSeconds;
              setCurrentTime(startSec);
              if (playbackClockRef.current) {
                playbackClockRef.current.positionSeconds = startSec;
                playbackClockRef.current.snapshotPerfTime = performance.now();
              }
            }
            // Persist the resolved videoId to the queue
            setQueue((prevQueue) => {
              const updated = prevQueue.map((item) =>
                item.id === track.id ? { ...item, youtubeVideoId: videoId } : item
              );
              saveQueueState({ items: updated, currentIndex: queueIndexRef.current, updatedAt: new Date().toISOString() });
              return updated;
            });
          }
        } catch (err) {
          console.warn("Failed to resolve audio for track:", err);
        } finally {
          isResolvingAudioRef.current = false;
          setIsResolvingAudio(false);
        }
      }

      // Abort loading if user already switched to a different track while resolving
      if (currentTrackRef.current?.id !== track.id) {
        return;
      }

      if (!videoId) {
        if (ytPlayerRef.current && typeof ytPlayerRef.current.pauseVideo === "function") {
          try { ytPlayerRef.current.pauseVideo(); } catch {}
        }
        if (track.previewUrl && audioRef.current) {
          autoplayErrorRetryCountRef.current = 0;
          try {
            audioRef.current.src = track.previewUrl;
            audioRef.current.loop = false;
            audioRef.current.volume = isMutedRef.current ? 0 : volumeRef.current;
            audioRef.current.muted = isMutedRef.current;
            audioRef.current.onended = () => handleTrackEnded();
            if (shouldAutoPlay) {
              audioRef.current.play().then(() => {
                setIsPlaying(true);
                isPlayingRef.current = true;
              }).catch(() => {});
            }
            return;
          } catch {}
        }
        console.warn("Could not resolve videoId for track:", track.title);
        telemetryRef.current.markPlaybackFailure();
        failedAutoplayIdsRef.current.add(track.id);
        if (
          inferredSourceContext === "autoplay" &&
          autoplayErrorRetryCountRef.current < 2
        ) {
          autoplayErrorRetryCountRef.current += 1;
          setTimeout(() => {
            if (currentTrackRef.current?.id === track.id) {
              playNextRef.current("ended");
            }
          }, 150);
        }
        return;
      }

      autoplayErrorRetryCountRef.current = 0;
      const targetVideoId = videoId;
      setCurrentVideoId(targetVideoId);
      console.log("[playTrack loading targetVideoId]:", targetVideoId, "isYtReady:", isYtReadyRef.current, "hasPlayer:", !!ytPlayerRef.current);

      if (ytPlayerRef.current && isYtReadyRef.current && typeof ytPlayerRef.current.loadVideoById === "function") {
        try {
          if (shouldAutoPlay) {
            try {
              if (!isMutedRef.current) ytPlayerRef.current.unMute();
              ytPlayerRef.current.setVolume(isMutedRef.current ? 0 : volumeRef.current * 100);
            } catch {}
            ytPlayerRef.current.loadVideoById({
              videoId: targetVideoId,
              startSeconds: startSec,
            });
            ytPlayerRef.current.playVideo();
          } else if (typeof ytPlayerRef.current.cueVideoById === "function") {
            ytPlayerRef.current.cueVideoById({
              videoId: targetVideoId,
              startSeconds: startSec,
            });
          }
        } catch (err) {
          console.warn("ytPlayer loadVideoById error:", err);
        }
      } else {
        pendingVideoIdRef.current = targetVideoId;
        pendingVideoOptionsRef.current = {
          startSeconds: startSec,
          autoPlay: shouldAutoPlay,
        };
      }
    },
    []
  );

  const playAllTracks = (items: MusicItem[]) => {
    if (!items || items.length === 0) return;
    setQueue(items);
    setQueueIndex(0);
    saveQueueState({ items, currentIndex: 0, updatedAt: new Date().toISOString() });
    playTrack(items[0]);
  };

  const addToQueue = (track: MusicItem) => {
    const mc = musicConnectRef.current;
    if (mc?.enabled && mc?.remoteActiveSession) {
      mc.sendAppCommand(
        mc.remoteActiveSession.session_instance_id,
        "ADD_TO_QUEUE",
        { track }
      );
      showQueueToast(
        `"${track.title}" ditambahkan ke antrean ${mc.remoteActiveSession.device_name}`
      );
      // Keep local queue state synced so Device B's queue view reflects the addition
      setQueue((prevQueue) => {
        const exists = prevQueue.some((item) => item.id === track.id);
        if (exists) return prevQueue;
        const updated = [...prevQueue, track];
        saveQueueState({ items: updated, currentIndex: queueIndex, updatedAt: new Date().toISOString() });
        return updated;
      });
      return;
    }

    if (!currentTrack) {
      playTrack(track);
      setQueue([track]);
      setQueueIndex(0);
      saveQueueState({ items: [track], currentIndex: 0, updatedAt: new Date().toISOString() });
      showQueueToast(`Memutar "${track.title}" & memulai antrean`);
      return;
    }
    setQueue((prevQueue) => {
      const exists = prevQueue.some((item) => item.id === track.id);
      if (exists) {
        showQueueToast(`"${track.title}" sudah ada di antrean`);
        return prevQueue;
      }
      const updated = [...prevQueue, track];
      saveQueueState({ items: updated, currentIndex: queueIndex, updatedAt: new Date().toISOString() });
      showQueueToast(`"${track.title}" ditambahkan ke antrean`);
      return updated;
    });
  };

  const togglePlayPause = () => {
    const mc = musicConnectRef.current;
    const isRemoteSameDevice =
      Boolean(mc?.remoteActiveSession) &&
      Boolean(mc?.localInstanceId) &&
      getDeviceBaseId(mc!.remoteActiveSession!.session_instance_id) === getDeviceBaseId(mc!.localInstanceId);

    if (mc?.enabled && mc?.remoteActiveSession && !isRemoteSameDevice) {
      mc.sendAppCommand(
        mc.remoteActiveSession.session_instance_id,
        mc.remoteActiveSession.is_playing ? "PAUSE" : "PLAY"
      );
      return;
    }

    if (!currentTrack) {
      if (queue.length > 0) {
        playTrack(queue[0]);
      }
      return;
    }

    // Live Radio Toggle Play/Pause
    if (currentTrackRef.current?.isLiveRadio || activeRadioStationRef.current) {
      if (isPlaying) {
        userRequestedPauseRef.current = true;
        if (audioRef.current) {
          try { audioRef.current.pause(); } catch {}
        }
        setIsPlaying(false);
        isPlayingRef.current = false;
      } else {
        userRequestedPauseRef.current = false;
        if (audioRef.current) {
          try {
            const stream = currentTrackRef.current?.streamUrl || activeRadioStationRef.current?.streamUrl;
            if (stream && audioRef.current.src !== stream) {
              audioRef.current.src = stream;
            }
            audioRef.current.volume = isMuted ? 0 : volume;
            audioRef.current.muted = isMuted;
            audioRef.current.play().catch(() => {});
          } catch {}
        }
        setIsPlaying(true);
        isPlayingRef.current = true;
      }
      return;
    }

    // If the displayed track hasn't been loaded into the YouTube engine yet
    // (e.g. restored from saved queue when opening the tab), load and play it directly!
    if (loadedTrackIdRef.current !== currentTrack.id) {
      playTrack(currentTrack);
      return;
    }

    if (ytPlayerRef.current && typeof ytPlayerRef.current.playVideo === "function") {
      try {
        if (isPlaying) {
          userRequestedPauseRef.current = true;
          ytPlayerRef.current.pauseVideo();
          if (audioRef.current) {
            try { audioRef.current.pause(); } catch {}
          }
          setIsPlaying(false);
        } else {
          userRequestedPauseRef.current = false;
          // Ensure audioRef is not playing radio stream
          if (audioRef.current && audioRef.current.src && !audioRef.current.src.startsWith("data:audio")) {
            try {
              audioRef.current.pause();
              audioRef.current.src = SILENT_AUDIO_URI;
              audioRef.current.loop = true;
            } catch {}
          }
          try {
            ytPlayerRef.current.unMute();
            ytPlayerRef.current.setVolume(isMuted ? 0 : volume * 100);
          } catch {}
          ytPlayerRef.current.playVideo();
          if (audioRef.current) {
            try {
              if (!audioRef.current.src || !audioRef.current.src.startsWith("data:audio")) {
                audioRef.current.src = SILENT_AUDIO_URI;
                audioRef.current.loop = true;
              }
              audioRef.current.play().catch(() => {});
            } catch {}
          }
          setIsPlaying(true);
        }
        return;
      } catch (err) {
        console.warn("togglePlay error:", err);
      }
    }

    playTrack(currentTrack);
  };

  // Desktop Spacebar Shortcut for Play/Pause (Spotify-style)
  // Gated: only active when isVisible is true, and ignored when user is typing in search/input/textarea
  const togglePlayPauseRef = useRef(togglePlayPause);
  useEffect(() => {
    togglePlayPauseRef.current = togglePlayPause;
  });

  useEffect(() => {
    if (!isVisible) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Only handle Space
      if (e.code !== "Space" && e.key !== " " && e.keyCode !== 32) return;

      // Ignore repeated keydown events when holding space down
      if (e.repeat) return;

      // Do not intercept system / browser shortcuts (e.g. Cmd+Space, Ctrl+Space, Alt+Space)
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      // Check if user is typing in any text input, search field, textarea, or editable element
      const target = e.target as HTMLElement | null;
      const activeEl = typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null;

      const isTyping = (el: HTMLElement | null): boolean => {
        if (!el) return false;
        if (el.closest?.("input:not([type='range']):not([type='checkbox']):not([type='radio']):not([type='button']):not([type='submit']):not([type='reset']):not([type='color']):not([type='file']), textarea, [contenteditable='true'], [role='textbox']")) {
          return true;
        }
        const tag = el.tagName?.toUpperCase();
        if (tag === "TEXTAREA" || el.isContentEditable || el.getAttribute("role") === "textbox") {
          return true;
        }
        if (tag === "INPUT") {
          const type = (el as HTMLInputElement).type?.toLowerCase();
          const nonTextTypes = ["range", "checkbox", "radio", "button", "submit", "reset", "color", "file"];
          return !nonTextTypes.includes(type);
        }
        return false;
      };

      if (isTyping(target) || isTyping(activeEl)) {
        return; // Allow native typing of space
      }

      // Spotify desktop behavior: toggle play/pause and prevent default page scrolling
      e.preventDefault();
      togglePlayPauseRef.current();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isVisible]);

  const handleSeek = (newTime: number) => {
    if (currentTrackRef.current?.isLiveRadio || activeRadioStationRef.current) return; // Disallow seek on live radio
    setCurrentTime(newTime);
    playbackClockRef.current = {
      positionSeconds: newTime,
      snapshotPerfTime: performance.now(),
      isPlaying: isPlayingRef.current,
      duration: playbackClockRef.current.duration,
      trackId: currentTrack?.id || "",
    };
    const mc = musicConnectRef.current;
    if (mc?.enabled && mc?.remoteActiveSession) {
      mc.sendAppCommand(
        mc.remoteActiveSession.session_instance_id,
        "SEEK",
        { positionSeconds: newTime, positionMs: Math.round(newTime * 1000) }
      );
      return;
    }
    if (ytPlayerRef.current && typeof ytPlayerRef.current.seekTo === "function") {
      try {
        ytPlayerRef.current.seekTo(newTime, true);
      } catch {}
    }
  };

  // Continuous Pointer Dragging Logic for Scrubber with Zero Latency & Visible Circle Handle
  const calcScrubTime = useCallback(
    (clientX: number, rect: DOMRect) => {
      const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const targetTime = pct * Math.max(duration, 1);
      return { pct, targetTime };
    },
    [duration]
  );

  const handleScrubberPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const { targetTime } = calcScrubTime(e.clientX, rect);
    isScrubbingRef.current = true;
    scrubTimeRef.current = targetTime;
    setIsScrubbing(true);
    setScrubTime(targetTime);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handleScrubberPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const { targetTime } = calcScrubTime(e.clientX, rect);
    scrubTimeRef.current = targetTime;
    setScrubTime(targetTime);
  };

  const handleScrubberPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    const finalTime = scrubTimeRef.current ?? currentTime;
    isScrubbingRef.current = false;
    scrubTimeRef.current = null;
    setIsScrubbing(false);
    setScrubTime(null);
    handleSeek(finalTime);
  };

  const handleScrubberPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    isScrubbingRef.current = false;
    scrubTimeRef.current = null;
    setIsScrubbing(false);
    setScrubTime(null);
  };

  // Smooth Mobile Full-Screen Player Dismissal (Animated Slide Down)
  const closeMobilePlayerAnimated = useCallback(() => {
    if (isClosingMobilePlayerRef.current) return;
    const el = mobilePlayerRef.current;
    if (!el) {
      setShowMobilePlayer(false);
      return;
    }
    isClosingMobilePlayerRef.current = true;
    const animDuration = 240;
    el.style.transition = `transform ${animDuration}ms cubic-bezier(0.16, 1, 0.3, 1), opacity ${animDuration}ms ease`;
    el.style.transform = "translateY(100%)";
    el.style.opacity = "0";
    setTimeout(() => {
      setShowMobilePlayer(false);
      isClosingMobilePlayerRef.current = false;
      if (el) {
        el.style.transition = "";
        el.style.transform = "";
        el.style.opacity = "";
      }
    }, animDuration);
  }, []);

  // Lock body scroll and overscroll when mobile full player is open to prevent background web scrolling
  useEffect(() => {
    if (!showMobilePlayer) return;
    const prevOverflow = document.body.style.overflow;
    const prevTouchAction = document.body.style.touchAction;
    const prevOverscroll = document.body.style.overscrollBehavior;

    document.body.style.overflow = "hidden";
    document.body.style.touchAction = "none";
    document.body.style.overscrollBehavior = "none";

    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.touchAction = prevTouchAction;
      document.body.style.overscrollBehavior = prevOverscroll;
    };
  }, [showMobilePlayer]);

  // Native non-passive touch controller: prevents mobile Safari/Chrome rubber-banding & background web scrolling
  useEffect(() => {
    if (!showMobilePlayer) return;
    const el = mobilePlayerRef.current;
    if (!el) return;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length > 1) {
        isTrackingTouchRef.current = false;
        return;
      }

      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-scrubber='true'], input, textarea")) {
        isTrackingTouchRef.current = false;
        return;
      }

      if (mobilePlayerMode === "lyrics" && mobileLyricsContainerRef.current) {
        if (mobileLyricsContainerRef.current.scrollTop > 5) {
          isTrackingTouchRef.current = false;
          return;
        }
      }

      if (mobilePlayerMode === "queue" && mobileQueueContainerRef.current) {
        if (mobileQueueContainerRef.current.scrollTop > 5) {
          isTrackingTouchRef.current = false;
          return;
        }
      }

      touchStartYRef.current = e.touches[0].clientY;
      touchStartXRef.current = e.touches[0].clientX;
      touchStartTimeRef.current = Date.now();
      isTrackingTouchRef.current = true;
      isDraggingDownRef.current = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!isTrackingTouchRef.current) return;

      const touch = e.touches[0];
      const deltaY = touch.clientY - touchStartYRef.current;
      const deltaX = Math.abs(touch.clientX - touchStartXRef.current);

      if (!isDraggingDownRef.current) {
        if (deltaY < 0 || deltaX > deltaY) {
          isTrackingTouchRef.current = false;
          return;
        }
        if (deltaY > 6) {
          isDraggingDownRef.current = true;
        }
      }

      if (isDraggingDownRef.current) {
        // Crucial: non-passive preventDefault stops background browser scrolling & rubber-band bounce
        if (e.cancelable) {
          e.preventDefault();
        }

        if (animFrameIdRef.current) cancelAnimationFrame(animFrameIdRef.current);
        animFrameIdRef.current = requestAnimationFrame(() => {
          if (!el) return;
          el.style.transition = "none";
          el.style.transform = `translateY(${Math.max(0, deltaY)}px)`;
          const windowH = typeof window !== "undefined" ? window.innerHeight : 800;
          const opacity = Math.max(0.4, 1 - deltaY / (windowH * 0.85));
          el.style.opacity = String(opacity);
        });
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!isTrackingTouchRef.current || !isDraggingDownRef.current) {
        isTrackingTouchRef.current = false;
        isDraggingDownRef.current = false;
        return;
      }
      isTrackingTouchRef.current = false;
      isDraggingDownRef.current = false;

      if (animFrameIdRef.current) {
        cancelAnimationFrame(animFrameIdRef.current);
        animFrameIdRef.current = null;
      }

      const touch = e.changedTouches[0];
      const deltaY = touch.clientY - touchStartYRef.current;
      const durationMs = Math.max(1, Date.now() - touchStartTimeRef.current);
      const velocityY = deltaY / durationMs;

      if (deltaY > 100 || velocityY > 0.3) {
        closeMobilePlayerAnimated();
      } else {
        const animDuration = 220;
        el.style.transition = `transform ${animDuration}ms cubic-bezier(0.16, 1, 0.3, 1), opacity ${animDuration}ms ease`;
        el.style.transform = "translateY(0px)";
        el.style.opacity = "1";
        setTimeout(() => {
          if (el) {
            el.style.transition = "";
            el.style.transform = "";
            el.style.opacity = "";
          }
        }, animDuration + 20);
      }
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("touchcancel", onTouchEnd, { passive: true });

    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [showMobilePlayer, mobilePlayerMode, closeMobilePlayerAnimated]);

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    setIsMuted(val === 0);
    if (audioRef.current && (currentTrackRef.current?.isLiveRadio || activeRadioStationRef.current)) {
      try {
        audioRef.current.volume = val;
        audioRef.current.muted = val === 0;
      } catch {}
    }
    const mc = musicConnectRef.current;
    if (mc?.enabled && mc?.remoteActiveSession) {
      mc.sendAppCommand(
        mc.remoteActiveSession.session_instance_id,
        "SET_VOLUME",
        { volumePercent: Math.round(val * 100) }
      );
    }
    if (ytPlayerRef.current && typeof ytPlayerRef.current.setVolume === "function") {
      try {
        ytPlayerRef.current.setVolume(val * 100);
        if (val === 0) ytPlayerRef.current.mute();
        else ytPlayerRef.current.unMute();
      } catch {}
    }
  };

  const toggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (audioRef.current && (currentTrackRef.current?.isLiveRadio || activeRadioStationRef.current)) {
      try {
        audioRef.current.muted = nextMuted;
        if (!nextMuted) audioRef.current.volume = volume || 0.8;
      } catch {}
    }
    const mc = musicConnectRef.current;
    if (mc?.enabled && mc?.remoteActiveSession) {
      mc.sendAppCommand(
        mc.remoteActiveSession.session_instance_id,
        "SET_VOLUME",
        { volumePercent: nextMuted ? 0 : Math.round((volume || 0.8) * 100) }
      );
    }
    if (ytPlayerRef.current) {
      try {
        if (nextMuted) {
          ytPlayerRef.current.mute();
        } else {
          ytPlayerRef.current.unMute();
          ytPlayerRef.current.setVolume((volume || 0.8) * 100);
        }
      } catch {}
    }
  };

  const toggleShuffle = () => {
    if (currentTrackRef.current?.isLiveRadio || activeRadioStationRef.current) return; // Disallow shuffle on live radio
    const nextShuffle = !isShuffle;
    setIsShuffle(nextShuffle);
    const mc = musicConnectRef.current;
    if (mc?.enabled && mc?.remoteActiveSession) {
      mc.sendAppCommand(mc.remoteActiveSession.session_instance_id, "SHUFFLE", {
        shuffle: nextShuffle,
      });
    }
  };

  const toggleRepeat = () => {
    if (currentTrackRef.current?.isLiveRadio || activeRadioStationRef.current) return; // Disallow repeat on live radio
    const nextMode = repeatMode === "off" ? "all" : repeatMode === "all" ? "one" : "off";
    setRepeatMode(nextMode);
    const mc = musicConnectRef.current;
    if (mc?.enabled && mc?.remoteActiveSession) {
      mc.sendAppCommand(mc.remoteActiveSession.session_instance_id, "REPEAT", {
        repeatMode: nextMode,
      });
    }
  };

  const playNext = (arg?: unknown): MusicItem | null => {
    if (currentTrackRef.current?.isLiveRadio || activeRadioStationRef.current) return null; // Disallow skip on live radio
    const mc = musicConnectRef.current;
    if (mc?.enabled && mc?.remoteActiveSession) {
      mc.sendAppCommand(mc.remoteActiveSession.session_instance_id, "NEXT");
      return null;
    }
    const endReason: ListeningEndReason = arg === "ended" ? "ended" : "manual_skip";
    let currentQueue = queueRef.current;
    const finishedTrack = currentTrackRef.current;

    // Hapus lagu yang telah selesai diputar dari antrean agar langsung hilang
    if (finishedTrack) {
      const foundIdx = currentQueue.findIndex((t) => t.id === finishedTrack.id);
      if (foundIdx !== -1) {
        const withoutFinished = currentQueue.filter((_, idx) => idx !== foundIdx);
        if (repeatModeRef.current === "all") {
          currentQueue = [...withoutFinished, finishedTrack];
        } else {
          currentQueue = withoutFinished;
        }
        setQueue(currentQueue);
        saveQueueState({
          items: currentQueue,
          currentIndex: 0,
          updatedAt: new Date().toISOString(),
        });
      }
    }

    // Smart Autoplay: memilih lagu berikutnya secara personal + kontekstual saat antrean manual kosong
    const getNextRecommendation = (): MusicItem | null => {
      const lastTrack = currentTrackRef.current;
      const playlistItems = localPlaylistsRef.current
        .slice(0, 6)
        .flatMap((pl) => pl.items.slice(0, 10));
      const candidatePool = deduplicateMusicItems([
        ...autoplayCandidatesRef.current,
        ...discoverTracksRef.current,
        ...likedSongsRef.current.slice(0, 24),
        ...playlistItems,
        ...tracksRef.current,
        ...FEATURED_STARTER_TRACKS,
      ]);

      const excludeIds = new Set<string>([
        ...currentQueue.map((q) => q.id),
        ...failedAutoplayIdsRef.current,
      ]);
      if (lastTrack?.id) excludeIds.add(lastTrack.id);

      const recentCanonicalKeys = [
        ...telemetryRef.current.sessionRecentKeysRef.current,
        ...recentlyPlayedIdsRef.current
          .map((id) => candidatePool.find((c) => c.id === id))
          .filter((item): item is MusicItem => Boolean(item))
          .map((item) => getCanonicalTrackKey(item)),
      ];

      const ranked = rankAutoplayCandidates(
        lastTrack,
        candidatePool,
        telemetryRef.current.localProfileRef.current,
        {
          limit: 6,
          excludeTrackIds: excludeIds,
          sessionRecentKeys: recentCanonicalKeys,
        }
      );

      return ranked[0]?.item || null;
    };

    if (currentQueue.length === 0) {
      setQueueIndex(-1);
      const rec = getNextRecommendation();
      if (rec) {
        void playTrack(rec, {
          sourceContext: "autoplay",
          previousEndReason: endReason,
        });
        return rec;
      }
      telemetryRef.current.finalizeActiveSession(endReason);
      return null;
    }

    let nextIdx = 0;
    if (isShuffleRef.current) {
      nextIdx = Math.floor(Math.random() * currentQueue.length);
    } else {
      nextIdx = 0;
    }
    setQueueIndex(nextIdx);
    const nextTrack = currentQueue[nextIdx];
    if (nextTrack) {
      void playTrack(nextTrack, {
        sourceContext: "queue",
        previousEndReason: endReason,
      });
    }
    return nextTrack || null;
  };
  playNextRef.current = playNext;

  const playPrevious = (): MusicItem | null => {
    if (currentTrackRef.current?.isLiveRadio || activeRadioStationRef.current) return null; // Disallow skip on live radio
    const mc = musicConnectRef.current;
    if (mc?.enabled && mc?.remoteActiveSession) {
      mc.sendAppCommand(mc.remoteActiveSession.session_instance_id, "PREVIOUS");
      return null;
    }
    if (currentTime > 3) {
      handleSeek(0);
      return currentTrack;
    }
    const currentQueue = queueRef.current;
    const currentIndex = queueIndexRef.current;
    if (currentQueue.length === 0) return null;

    let prevIdx = 0;
    if (currentIndex <= 0) {
      prevIdx = currentQueue.length - 1;
    } else {
      prevIdx = currentIndex - 1;
    }
    setQueueIndex(prevIdx);
    const prevTrack = currentQueue[prevIdx];
    if (prevTrack) {
      void playTrack(prevTrack, {
        sourceContext: "queue",
        previousEndReason: "manual_skip",
      });
    }
    return prevTrack || null;
  };

  const handleTrackEnded = () => {
    if (currentTrackRef.current?.isLiveRadio || activeRadioStationRef.current) return;
    if (repeatModeRef.current === "one") {
      telemetryRef.current.recordRepeatOneLoop();
      handleSeek(0);
      if (ytPlayerRef.current && typeof ytPlayerRef.current.playVideo === "function") {
        ytPlayerRef.current.playVideo();
      } else if (
        audioRef.current &&
        audioRef.current.src &&
        !audioRef.current.src.startsWith("data:audio")
      ) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(() => {});
      }
      return;
    }
    playNext("ended");
  };

  // ─── Music Connect (Multi-Device Playback Awareness & Remote Control) ───────
  const musicConnect = useMusicConnect({
    currentTrack,
    queue,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    isShuffle,
    repeatMode,
    onRemotePlay: async () => {
      userRequestedPauseRef.current = false;
      const trackToPlay = currentTrack || queueRef.current[0] || null;
      if (!trackToPlay) return false;
      if (!currentTrack || loadedTrackIdRef.current !== trackToPlay.id) {
        await playTrack(trackToPlay, { autoPlay: true, forceLocal: true });
      } else if (ytPlayerRef.current && typeof ytPlayerRef.current.playVideo === "function") {
        try {
          ytPlayerRef.current.playVideo();
          if (audioRef.current) {
            audioRef.current.play().catch(() => {});
          }
          setIsPlaying(true);
        } catch {
          await playTrack(trackToPlay, { autoPlay: true, forceLocal: true });
        }
      } else {
        await playTrack(trackToPlay, { autoPlay: true, forceLocal: true });
      }
      return true;
    },
    onRemotePause: () => {
      userRequestedPauseRef.current = true;
      playbackClockRef.current.isPlaying = false;
      if (ytPlayerRef.current && typeof ytPlayerRef.current.pauseVideo === "function") {
        try {
          ytPlayerRef.current.pauseVideo();
        } catch {}
      }
      if (audioRef.current) {
        try {
          audioRef.current.pause();
        } catch {}
      }
      setIsPlaying(false);
    },
    onRemoteTogglePlay: () => {
      togglePlayPause();
    },
    onRemoteNext: () => playNext(),
    onRemotePrevious: () => playPrevious(),
    onRemoteSeek: (seconds: number) => {
      handleSeek(seconds);
    },
    onRemoteVolume: (vol0to1: number) => {
      handleVolumeChange(vol0to1);
    },
    onRemoteShuffle: (nextShuffle: boolean) => {
      setIsShuffle(nextShuffle);
    },
    onRemoteRepeat: (nextMode: "off" | "all" | "one") => {
      setRepeatMode(nextMode);
    },
    onRemoteTransferHere: async ({ track, queue: incomingQueue, positionSeconds, autoPlay }) => {
      const targetTrack = track || currentTrack || incomingQueue?.[0] || queueRef.current[0] || null;
      if (Array.isArray(incomingQueue) && incomingQueue.length > 0) {
        setQueue(incomingQueue);
        const idx = targetTrack
          ? incomingQueue.findIndex((item) => item.id === targetTrack.id)
          : 0;
        const validIdx = idx >= 0 ? idx : 0;
        setQueueIndex(validIdx);
        saveQueueState({
          items: incomingQueue,
          currentIndex: validIdx,
          updatedAt: new Date().toISOString(),
        });
      }
      if (!targetTrack) return false;
      await playTrack(targetTrack, { startSeconds: positionSeconds, autoPlay, forceLocal: true });
      return true;
    },
    onRemoteAddToQueue: (track: MusicItem) => {
      setQueue((prevQueue) => {
        const exists = prevQueue.some((item) => item.id === track.id);
        if (exists) return prevQueue;
        const updated = [...prevQueue, track];
        saveQueueState({
          items: updated,
          currentIndex: queueIndexRef.current,
          updatedAt: new Date().toISOString(),
        });
        showQueueToast(`"${track.title}" ditambahkan ke antrean`);
        return updated;
      });
    },
    onRemotePlayTrack: async (track: MusicItem, incomingQueue?: MusicItem[]) => {
      if (Array.isArray(incomingQueue) && incomingQueue.length > 0) {
        setQueue(incomingQueue);
        const idx = incomingQueue.findIndex((item) => item.id === track.id);
        const validIdx = idx >= 0 ? idx : 0;
        setQueueIndex(validIdx);
        saveQueueState({
          items: incomingQueue,
          currentIndex: validIdx,
          updatedAt: new Date().toISOString(),
        });
      }
      await playTrack(track, { autoPlay: true, forceLocal: true });
      return true;
    },
  });
  musicConnectRef.current = musicConnect;

  // ─── Unified Player State (Seamless Local or Remote Connect Playback) ────────
  const isRemoteActive = Boolean(musicConnect.enabled && musicConnect.remoteActiveSession);
  const remoteActiveSession = musicConnect.remoteActiveSession;

  useEffect(() => {
    setIsRemotePlaybackActiveState(isRemoteActive);
  }, [isRemoteActive]);

  const [remoteTickMs, setRemoteTickMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!isRemoteActive || !remoteActiveSession?.is_playing) return;
    setRemoteTickMs(Date.now());
    const timer = setInterval(() => setRemoteTickMs(Date.now()), 250);
    return () => clearInterval(timer);
  }, [isRemoteActive, remoteActiveSession?.is_playing]);

  // ─── Real-Time Remote Queue Synchronization (Device B reflects Device A's Queue) ─
  useEffect(() => {
    if (!isRemoteActive || !remoteActiveSession) return;
    const remoteQueue = remoteActiveSession.queue_payload;
    if (Array.isArray(remoteQueue)) {
      const currentIds = queueRef.current.map((t) => t.id).join(",");
      const remoteIds = remoteQueue.map((t) => t.id).join(",");
      if (currentIds !== remoteIds) {
        setQueue(remoteQueue);
        saveQueueState({
          items: remoteQueue,
          currentIndex: queueIndexRef.current,
          updatedAt: new Date().toISOString(),
        });
      }
    }
  }, [isRemoteActive, remoteActiveSession?.queue_payload]);

  // ─── Real-Time Radio Song Title Polling (Zero Rate Limit) ───────────────────
  useEffect(() => {
    if (!currentTrack?.isLiveRadio) {
      setRadioNowPlaying(null);
      return;
    }

    const stationId = currentTrack.providerItemId;
    let isMounted = true;

    const fetchNowPlaying = async () => {
      try {
        const res = await fetch(`/api/music/radio/now-playing?stationId=${encodeURIComponent(stationId)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (isMounted && data.title && data.title !== stationId) {
          setRadioNowPlaying({
            title: data.title,
            artist: data.artist || currentTrack.artistNames[0],
            stationId,
          });
        }
      } catch (err) {
        // Silently preserve current metadata
      }
    };

    fetchNowPlaying();
    const interval = setInterval(fetchNowPlaying, 20000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [currentTrack?.isLiveRadio, currentTrack?.providerItemId]);

  // The active track to show in mini/desktop player
  const activeTrack: MusicItem | null =
    isRemoteActive && remoteActiveSession?.current_track_name
      ? {
          id: remoteActiveSession.current_track_id || currentTrack?.id || "remote-track",
          provider: "spotify",
          providerItemId: remoteActiveSession.current_track_id || "remote",
          itemType: "track",
          title: remoteActiveSession.current_track_name,
          artistNames: remoteActiveSession.current_artist_name
            ? [remoteActiveSession.current_artist_name]
            : currentTrack?.artistNames || ["Artis"],
          artworkUrl: remoteActiveSession.current_album_art || currentTrack?.artworkUrl || "",
          durationMs: remoteActiveSession.duration_ms || (currentTrack?.durationMs ?? 0),
          albumTitle: currentTrack?.albumTitle || "",
          externalUrl: currentTrack?.externalUrl || "",
          youtubeVideoId: currentTrack?.youtubeVideoId,
        }
      : currentTrack?.isLiveRadio && radioNowPlaying && radioNowPlaying.stationId === currentTrack.providerItemId
      ? {
          ...currentTrack,
          title: radioNowPlaying.title,
          artistNames: radioNowPlaying.artist ? [radioNowPlaying.artist] : currentTrack.artistNames,
          albumTitle: currentTrack.title,
        }
      : currentTrack;

  // The device currently listening/playing (ONLY shown on devices that are NOT listening directly)
  const currentListeningDevice =
    isRemoteActive &&
    remoteActiveSession &&
    (remoteActiveSession.is_playing || remoteActiveSession.is_active_playback)
      ? remoteActiveSession.device_name
      : null;

  const effectiveCurrentTime =
    isRemoteActive && remoteActiveSession
      ? getInterpolatedRemoteProgressSec(remoteActiveSession, remoteTickMs)
      : currentTime;

  const effectiveDuration =
    isRemoteActive && remoteActiveSession
      ? Math.max(1, (remoteActiveSession.duration_ms || 0) / 1000)
      : Math.max(1, duration);

  const effectiveIsPlaying =
    isRemoteActive && remoteActiveSession
      ? remoteActiveSession.is_playing
      : isPlaying;

  const effectiveShuffle =
    isRemoteActive && remoteActiveSession
      ? Boolean(remoteActiveSession.shuffle_state)
      : isShuffle;

  const effectiveRepeat =
    isRemoteActive && remoteActiveSession
      ? remoteActiveSession.repeat_state || "off"
      : repeatMode;

  // Remote Desktop Volume Control: specifically detects when a Desktop is actively playing music via Connect
  const isRemoteDesktopPlaying = Boolean(
    isRemoteActive &&
    remoteActiveSession &&
    remoteActiveSession.device_type === "desktop" &&
    (remoteActiveSession.is_playing || remoteActiveSession.is_active_playback)
  );

  const [remoteDesktopVolumeLocal, setRemoteDesktopVolumeLocal] = useState<number>(() => {
    return remoteActiveSession?.volume_percent ?? 80;
  });

  useEffect(() => {
    if (typeof remoteActiveSession?.volume_percent === "number") {
      setRemoteDesktopVolumeLocal(remoteActiveSession.volume_percent);
    }
  }, [remoteActiveSession?.volume_percent]);

  const handleRemoteDesktopVolume = (pct: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    setRemoteDesktopVolumeLocal(clamped);
    if (remoteActiveSession) {
      musicConnect.sendAppCommand(remoteActiveSession.session_instance_id, "SET_VOLUME", {
        volumePercent: clamped,
      });
    }
  };

  const handleToggleRemoteDesktopMute = () => {
    const nextPct = remoteDesktopVolumeLocal > 0 ? 0 : 80;
    handleRemoteDesktopVolume(nextPct);
  };

  // ─── Mobile Background Playback & MediaSession Integration ────────────────
  useEffect(() => {
    if (typeof window === "undefined" || !("mediaSession" in navigator)) return;

    if (activeTrack) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: activeTrack.title,
          artist: activeTrack.artistNames.join(", "),
          album: activeTrack.albumTitle || (activeTrack.isLiveRadio ? "Radio Siaran 24/7" : "Music One"),
          artwork: activeTrack.artworkUrl
            ? [
                { src: activeTrack.artworkUrl, sizes: "96x96", type: "image/jpeg" },
                { src: activeTrack.artworkUrl, sizes: "128x128", type: "image/jpeg" },
                { src: activeTrack.artworkUrl, sizes: "192x192", type: "image/jpeg" },
                { src: activeTrack.artworkUrl, sizes: "256x256", type: "image/jpeg" },
                { src: activeTrack.artworkUrl, sizes: "512x512", type: "image/jpeg" },
              ]
            : [],
        });
      } catch (err) {
        console.warn("MediaMetadata error:", err);
      }
    }

    navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused";

    const handlePlay = () => {
      userRequestedPauseRef.current = false;
      const isRadio = Boolean(currentTrackRef.current?.isLiveRadio || activeRadioStationRef.current);
      if (isRadio) {
        if (audioRef.current) {
          try {
            const stream = currentTrackRef.current?.streamUrl || activeRadioStationRef.current?.streamUrl;
            if (stream && audioRef.current.src !== stream) {
              audioRef.current.src = stream;
            }
            audioRef.current.play().catch(() => {});
          } catch {}
        }
        setIsPlaying(true);
        isPlayingRef.current = true;
        return;
      }
      if (currentTrack && loadedTrackIdRef.current !== currentTrack.id) {
        playTrack(currentTrack);
        return;
      }
      // Ensure audioRef is not playing radio stream
      if (audioRef.current && audioRef.current.src && !audioRef.current.src.startsWith("data:audio")) {
        try {
          audioRef.current.pause();
          audioRef.current.src = SILENT_AUDIO_URI;
          audioRef.current.loop = true;
        } catch {}
      }
      if (ytPlayerRef.current && typeof ytPlayerRef.current.playVideo === "function") {
        ytPlayerRef.current.playVideo();
      }
      if (audioRef.current) {
        try {
          if (!audioRef.current.src || !audioRef.current.src.startsWith("data:audio")) {
            audioRef.current.src = SILENT_AUDIO_URI;
            audioRef.current.loop = true;
          }
          audioRef.current.play().catch(() => {});
        } catch {}
      }
      setIsPlaying(true);
      isPlayingRef.current = true;
    };

    const handlePause = () => {
      userRequestedPauseRef.current = true;
      const isRadio = Boolean(currentTrackRef.current?.isLiveRadio || activeRadioStationRef.current);
      if (isRadio) {
        if (audioRef.current) {
          try { audioRef.current.pause(); } catch {}
        }
        setIsPlaying(false);
        isPlayingRef.current = false;
        return;
      }
      if (ytPlayerRef.current && typeof ytPlayerRef.current.pauseVideo === "function") {
        ytPlayerRef.current.pauseVideo();
      }
      if (audioRef.current) {
        try { audioRef.current.pause(); } catch {}
      }
      setIsPlaying(false);
      isPlayingRef.current = false;
    };

    const handlePrev = () => {
      if (currentTrackRef.current?.isLiveRadio || activeRadioStationRef.current) return;
      playPrevious();
    };

    const handleNext = () => {
      if (currentTrackRef.current?.isLiveRadio || activeRadioStationRef.current) return;
      playNext();
    };

    const handleSeekTo = (details: any) => {
      if (currentTrackRef.current?.isLiveRadio || activeRadioStationRef.current) return;
      if (details.seekTime !== undefined && details.seekTime !== null) {
        handleSeek(details.seekTime);
      }
    };

    try {
      navigator.mediaSession.setActionHandler("play", handlePlay);
      navigator.mediaSession.setActionHandler("pause", handlePause);
      if (currentTrackRef.current?.isLiveRadio || activeRadioStationRef.current) {
        navigator.mediaSession.setActionHandler("previoustrack", null);
        navigator.mediaSession.setActionHandler("nexttrack", null);
        navigator.mediaSession.setActionHandler("seekto", null);
      } else {
        navigator.mediaSession.setActionHandler("previoustrack", handlePrev);
        navigator.mediaSession.setActionHandler("nexttrack", handleNext);
        navigator.mediaSession.setActionHandler("seekto", handleSeekTo);
      }
    } catch (err) {
      console.warn("MediaSession action handler error:", err);
    }

    return () => {
      if ("mediaSession" in navigator) {
        try {
          navigator.mediaSession.setActionHandler("play", null);
          navigator.mediaSession.setActionHandler("pause", null);
          navigator.mediaSession.setActionHandler("previoustrack", null);
          navigator.mediaSession.setActionHandler("nexttrack", null);
          navigator.mediaSession.setActionHandler("seekto", null);
        } catch {}
      }
    };
  }, [activeTrack, isPlaying]);

  // Synchronize playback position with OS lockscreen scrubber
  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      "mediaSession" in navigator &&
      "setPositionState" in navigator.mediaSession &&
      !currentTrack?.isLiveRadio &&
      duration > 0 &&
      currentTime >= 0 &&
      currentTime <= duration
    ) {
      try {
        navigator.mediaSession.setPositionState({
          duration: Math.max(duration, 1),
          playbackRate: 1,
          position: Math.min(currentTime, duration),
        });
      } catch {}
    }
  }, [currentTime, duration]);

  // ─── Synchronized Lyrics Fetcher & Manager ────────────────────────────────
  const fetchLyricsForTrack = useCallback(async (track: MusicItem) => {
    if (!track) return;
    const title = track.title || "";
    const artist = track.artistNames && track.artistNames.length > 0 ? track.artistNames[0] : "";
    const album = track.albumTitle || "";
    const durationSec = track.durationMs ? Math.round(track.durationMs / 1000) : undefined;

    // Abort previous in-flight request if track changed rapidly
    if (fetchLyricsAbortControllerRef.current) {
      fetchLyricsAbortControllerRef.current.abort();
    }
    const controller = new AbortController();
    fetchLyricsAbortControllerRef.current = controller;
    const requestId = ++fetchLyricsRequestIdRef.current;

    // Check client-side localStorage cache first (< 5ms response)
    const cached = getClientLyricsCache(title, artist);
    if (cached) {
      setLyricsData(cached);
      setIsLoadingLyrics(false);
      setLyricsError(null);
      return;
    }

    setIsLoadingLyrics(true);
    setLyricsError(null);
    try {
      const params = new URLSearchParams({
        title,
        artist,
        ...(album ? { album } : {}),
        ...(durationSec ? { duration: String(durationSec) } : {}),
      });

      const res = await fetch(`/api/music/lyrics?${params.toString()}`, {
        signal: controller.signal,
      });

      // Ignore response if a newer track request was already initiated
      if (requestId !== fetchLyricsRequestIdRef.current) return;

      if (res.status === 429) {
        setLyricsError("Batas permintaan lirik tercapai. Coba lagi dalam beberapa saat.");
        setLyricsData(null);
        return;
      }

      const json = await res.json();
      if (requestId !== fetchLyricsRequestIdRef.current) return;

      if (json.success && json.data) {
        setLyricsData(json.data);
        setClientLyricsCache(title, artist, json.data);
      } else if (json.notFound) {
        setLyricsData(null);
        setLyricsError("Lirik tidak ditemukan di LRCLIB untuk lagu ini.");
      } else {
        setLyricsData(null);
        setLyricsError(json.error || "Gagal memuat lirik.");
      }
    } catch (err: any) {
      if (err.name === "AbortError" || requestId !== fetchLyricsRequestIdRef.current) {
        return;
      }
      setLyricsData(null);
      setLyricsError(err?.message || "Koneksi ke server lirik terputus.");
    } finally {
      if (requestId === fetchLyricsRequestIdRef.current) {
        setIsLoadingLyrics(false);
      }
    }
  }, []);

  // Fetch lyrics whenever currentTrack changes
  useEffect(() => {
    if (currentTrack) {
      fetchLyricsForTrack(currentTrack);
    }
  }, [currentTrack?.id, fetchLyricsForTrack]);

  // Monotonic Clock Interpolation: calculates frame-accurate playback position
  // positionMs + (performance.now() - snapshotPerfTime)
  const getInterpolatedPlaybackTime = useCallback((): number => {
    const clock = playbackClockRef.current;
    if (!clock.isPlaying) {
      return clock.positionSeconds;
    }
    const elapsedSec = (performance.now() - clock.snapshotPerfTime) / 1000;
    // Limit extrapolation to maximum 2 seconds without snapshot refresh
    const clampedElapsed = Math.min(Math.max(0, elapsedSec), 2.0);
    const estimated = clock.positionSeconds + clampedElapsed;
    return clock.duration > 0 ? Math.min(estimated, clock.duration) : estimated;
  }, []);

  // High-performance requestAnimationFrame loop for real-time lyric highlighting
  // Frame-accurate (60/120Hz) without causing full React re-renders on every frame.
  // React state is ONLY dispatched when active line index actually transitions.
  useEffect(() => {
    const isLyricsActive = showLyrics || (showMobilePlayer && mobilePlayerMode === "lyrics");
    if (!isLyricsActive || !isPlaying || !lyricsData || !lyricsData.synced || !lyricsData.lines || lyricsData.lines.length === 0) {
      return;
    }

    let animationFrameId: number;

    const loop = () => {
      const curTime = getInterpolatedPlaybackTime();
      // findActiveLyricIndex uses binary search O(log n), 0 offset by default
      const newIdx = findActiveLyricIndex(lyricsData.lines, curTime, 0);

      // Crucial performance optimization: ONLY dispatch state update when active line index actually changes
      if (newIdx !== activeLyricIndexRef.current) {
        if (process.env.NODE_ENV !== "production") {
          const activeLine = lyricsData.lines[newIdx];
          console.debug(
            `[LyricsSync] Active line changed -> #${newIdx} @ ${curTime.toFixed(3)}s (target: ${activeLine?.time.toFixed(2)}s | "${activeLine?.text}")`
          );
        }
        activeLyricIndexRef.current = newIdx;
        setActiveLyricIndex(newIdx);
      }

      animationFrameId = requestAnimationFrame(loop);
    };

    animationFrameId = requestAnimationFrame(loop);

    return () => {
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
      }
    };
  }, [showLyrics, showMobilePlayer, mobilePlayerMode, isPlaying, lyricsData, getInterpolatedPlaybackTime]);

  // Container-only auto-scroll to active lyric line (respects prefers-reduced-motion)
  useEffect(() => {
    const isLyricsActive = showLyrics || (showMobilePlayer && mobilePlayerMode === "lyrics");
    if (isLyricsActive && !isUserScrolling && activeLyricIndex >= 0) {
      const prefersReduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      // Scroll desktop lyrics container
      if (lyricsContainerRef.current && activeLineRef.current) {
        const container = lyricsContainerRef.current;
        const activeEl = activeLineRef.current;
        const targetScrollTop = activeEl.offsetTop - container.clientHeight * 0.38 + activeEl.clientHeight / 2;
        container.scrollTo({
          top: Math.max(0, targetScrollTop),
          behavior: prefersReduced ? "auto" : "smooth",
        });
      }

      // Scroll mobile lyrics container
      if (mobileLyricsContainerRef.current && mobileActiveLineRef.current) {
        const container = mobileLyricsContainerRef.current;
        const activeEl = mobileActiveLineRef.current;
        const targetScrollTop = activeEl.offsetTop - container.clientHeight * 0.38 + activeEl.clientHeight / 2;
        container.scrollTo({
          top: Math.max(0, targetScrollTop),
          behavior: prefersReduced ? "auto" : "smooth",
        });
      }
    }
  }, [activeLyricIndex, showLyrics, showMobilePlayer, mobilePlayerMode, isUserScrolling]);

  // Handle manual scroll in lyrics container
  const handleLyricsScroll = () => {
    setIsUserScrolling(true);
    if (userScrollTimeoutRef.current) {
      clearTimeout(userScrollTimeoutRef.current);
    }
    // Auto-resume after 2.5 seconds of idle scrolling (user stopped scrolling)
    userScrollTimeoutRef.current = setTimeout(() => {
      resumeAutoScroll();
    }, 2500);
  };

  const resumeAutoScroll = () => {
    if (userScrollTimeoutRef.current) {
      clearTimeout(userScrollTimeoutRef.current);
    }
    setIsUserScrolling(false);
    const prefersReduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (lyricsContainerRef.current && activeLineRef.current) {
      const container = lyricsContainerRef.current;
      const activeEl = activeLineRef.current;
      const targetScrollTop = activeEl.offsetTop - container.clientHeight * 0.38 + activeEl.clientHeight / 2;
      container.scrollTo({
        top: Math.max(0, targetScrollTop),
        behavior: prefersReduced ? "auto" : "smooth",
      });
    }

    if (mobileLyricsContainerRef.current && mobileActiveLineRef.current) {
      const container = mobileLyricsContainerRef.current;
      const activeEl = mobileActiveLineRef.current;
      const targetScrollTop = activeEl.offsetTop - container.clientHeight * 0.38 + activeEl.clientHeight / 2;
      container.scrollTo({
        top: Math.max(0, targetScrollTop),
        behavior: prefersReduced ? "auto" : "smooth",
      });
    }
  };

  const seekToLyric = (timeSeconds: number) => {
    handleSeek(timeSeconds);
    resumeAutoScroll();
  };

  // ─── Like / Playlist Actions ────────────────────────────────────────────────
  const isTrackLiked = (trackOrId: MusicItem | string) =>
    typeof trackOrId === "string"
      ? likedSongs.some((t) => t.id === trackOrId)
      : likedSongs.some((t) => isSameMusicTrack(t, trackOrId));

  const isTrackSaved = (track: MusicItem) =>
    isTrackLiked(track) ||
    localPlaylists.some((pl) => pl.items.some((t) => isSameMusicTrack(t, track)));

  const toggleLike = (track: MusicItem) => {
    let updated: MusicItem[];
    if (isTrackLiked(track)) {
      updated = likedSongs.filter((t) => !isSameMusicTrack(t, track));
    } else {
      updated = [track, ...likedSongs];
    }
    setLikedSongs(updated);
    saveLikedSongs(updated);
    syncLibraryToCloud(updated, localPlaylists);
  };

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;

    const newPl: LocalPlaylist = {
      id: generatePlaylistId(),
      name: newPlaylistName.trim(),
      description: newPlaylistDesc.trim() || undefined,
      items: addToPlaylistTrack ? [addToPlaylistTrack] : [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const updated = [newPl, ...localPlaylists];
    setLocalPlaylists(updated);
    saveLocalPlaylists(updated);
    syncLibraryToCloud(likedSongs, updated);

    setNewPlaylistName("");
    setNewPlaylistDesc("");
    setAddToPlaylistTrack(null);
    setShowCreatePlaylistModal(false);
  };

  const handleImportPlaylistSuccess = (importedPl: LocalPlaylist) => {
    const updated = [importedPl, ...localPlaylists];
    setLocalPlaylists(updated);
    saveLocalPlaylists(updated);
    syncLibraryToCloud(likedSongs, updated);
    setSelectedLocalPlaylist(importedPl);
    setIsViewingLiked(false);
    showQueueToast(`Playlist "${importedPl.name}" berhasil diimpor!`);
  };

  const addTrackToPlaylist = (playlistId: string, track: MusicItem, closeModal = true) => {
    let targetPlName = "";
    const updated = localPlaylists.map((pl) => {
      if (pl.id === playlistId) {
        targetPlName = pl.name;
        const exists = pl.items.some((item) => isSameMusicTrack(item, track));
        if (exists) return pl;
        const updatedPl = {
          ...pl,
          items: [...pl.items, track],
          updatedAt: new Date().toISOString(),
        };
        if (selectedLocalPlaylist?.id === playlistId) {
          setSelectedLocalPlaylist(updatedPl);
        }
        return updatedPl;
      }
      return pl;
    });
    setLocalPlaylists(updated);
    saveLocalPlaylists(updated);
    syncLibraryToCloud(likedSongs, updated);
    if (closeModal) {
      setAddToPlaylistTrack(null);
    }
    if (targetPlName) {
      showQueueToast(`Ditambahkan ke "${targetPlName}"`);
    }
  };

  const removeTrackFromPlaylist = (playlistId: string, trackId: string) => {
    const updated = localPlaylists.map((pl) => {
      if (pl.id === playlistId) {
        const nextItems = pl.items.filter((item) => item.id !== trackId);
        const updatedPl = { ...pl, items: nextItems, updatedAt: new Date().toISOString() };
        if (selectedLocalPlaylist?.id === playlistId) {
          setSelectedLocalPlaylist(updatedPl);
        }
        return updatedPl;
      }
      return pl;
    });
    setLocalPlaylists(updated);
    saveLocalPlaylists(updated);
    syncLibraryToCloud(likedSongs, updated);
  };

  const handleTogglePlaylistTrack = (playlistId: string, track: MusicItem) => {
    const pl = localPlaylists.find((p) => p.id === playlistId);
    if (!pl) return;
    const matchedItem = pl.items.find((item) => isSameMusicTrack(item, track));
    if (matchedItem) {
      removeTrackFromPlaylist(playlistId, matchedItem.id);
      showQueueToast(`Dihapus dari "${pl.name}"`);
    } else {
      addTrackToPlaylist(playlistId, track, false);
    }
  };

  const handleCreatePlaylistWithTrack = (name: string, trackToAdd?: MusicItem) => {
    if (!name.trim()) return;
    const newPl: LocalPlaylist = {
      id: generatePlaylistId(),
      name: name.trim(),
      description: "",
      items: trackToAdd ? [trackToAdd] : [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const updated = [newPl, ...localPlaylists];
    setLocalPlaylists(updated);
    saveLocalPlaylists(updated);
    syncLibraryToCloud(likedSongs, updated);
    showQueueToast(trackToAdd ? `Playlist "${newPl.name}" dibuat & lagu ditambahkan!` : `Playlist "${newPl.name}" dibuat!`);
  };

  const deletePlaylist = async (playlistId: string) => {
    if (!confirm("Hapus playlist ini?")) return;
    const updated = localPlaylists.filter((pl) => pl.id !== playlistId);
    setLocalPlaylists(updated);
    saveLocalPlaylists(updated);
    if (selectedLocalPlaylist?.id === playlistId) {
      setSelectedLocalPlaylist(null);
    }
    telemetryRef.current.syncLocalLibraryMirror(likedSongs, updated);
    setTasteSignalEpoch((v) => v + 1);
    // Langsung hapus dari cloud database tanpa debounce
    if (cloudSyncTimeoutRef.current) clearTimeout(cloudSyncTimeoutRef.current);
    try {
      await fetch("/api/music/library", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          likedSongs,
          playlists: updated,
        }),
      });
    } catch (err) {
      console.warn("[music] Cloud delete playlist error:", err);
    }
    showQueueToast("Playlist berhasil dihapus.");
  };

  // ─── Render Centered or Sticky Search Chat Box (Styled like Tab Chat) ───────
  const renderSearchChatBox = () => (
    <div className="prompt-bar-glow relative w-full rounded-[24px] sm:rounded-[28px] p-[1.5px] shadow-2xl">
      <div
        className={`w-full rounded-[22px] sm:rounded-[26px] border transition-colors relative ${
          isDark
            ? "bg-[#1c1c1f] border-zinc-800/80 shadow-black/80"
            : "bg-white border-zinc-200/80 shadow-zinc-200/80"
        }`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (searchQuery.trim()) {
              handleExecuteSearch(searchQuery.trim());
            }
          }}
          className="p-1.5 sm:p-2.5 flex items-center gap-2"
        >
          {/* Music Search Icon */}
          <div className="pl-2.5 sm:pl-3 text-zinc-400 shrink-0">
            <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>

          {/* Input Field (Persistent DOM node with stable key & ref to prevent focus loss) */}
          <input
            ref={chatInputRef}
            key="music-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => {
              const val = e.target.value;
              setSearchQuery(val);
              if (val.trim()) {
                setSelectedArtist(null);
                setSelectedAlbum(null);
              } else {
                setHasSearched(false);
              }
            }}
            placeholder="Ketik lagu atau artis yang ingin kamu putar..."
            className={`flex-1 bg-transparent px-2 py-1.5 sm:py-2 text-sm sm:text-base outline-none leading-relaxed ${
              isDark ? "text-white placeholder-zinc-500" : "text-zinc-900 placeholder-zinc-400"
            }`}
            autoFocus
          />

          {/* Clear Input Button */}
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                if (searchTimeoutRef.current) {
                  clearTimeout(searchTimeoutRef.current);
                  searchTimeoutRef.current = null;
                }
                lastFetchedSearchQueryRef.current = "";
                setSearchQuery("");
                setHasSearched(false);
                if (chatInputRef.current) chatInputRef.current.focus();
              }}
              className="p-1.5 rounded-full text-zinc-400 hover:text-white cursor-pointer transition-colors shrink-0"
              title="Bersihkan teks"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}

          {/* Send / Search Button */}
          <button
            type="submit"
            disabled={!searchQuery.trim() || isSearching}
            className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer shadow-md shrink-0 ${
              searchQuery.trim() && !isSearching
                ? isDark
                  ? "bg-white text-black hover:bg-zinc-200"
                  : "bg-black text-white hover:bg-zinc-800"
                : isDark
                ? "bg-zinc-800 text-zinc-500 cursor-not-allowed"
                : "bg-zinc-200 text-zinc-400 cursor-not-allowed"
            }`}
            title="Cari lagu"
          >
            {isSearching ? (
              <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
            ) : (
              <svg className="w-4 h-4 sm:w-4.5 sm:h-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
              </svg>
            )}
          </button>
        </form>
      </div>
    </div>
  );

  // ─── Mobile & Desktop Reusable Track Table (Spotify Landscape Style) ──────
  const renderTrackTable = (
    items: MusicItem[],
    options?: {
      emptyMessage?: string;
      showRemoveFromPlaylist?: boolean;
      onRemoveFromPlaylist?: (trackId: string) => void;
      showHeader?: boolean;
      playlistDate?: string;
    }
  ) => {
    if (items.length === 0) {
      return (
        <div className="py-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-zinc-800/60 border border-zinc-700/50 flex items-center justify-center mx-auto text-zinc-400">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018M21 16c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018" />
            </svg>
          </div>
          <h4 className="text-sm font-bold text-zinc-300">
            {options?.emptyMessage || "Belum ada lagu"}
          </h4>
        </div>
      );
    }

    const formatTrackDate = (dateStr?: string) => {
      if (!dateStr) return "Baru saja";
      try {
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return "Baru saja";
        return d.toLocaleDateString("id-ID", {
          day: "numeric",
          month: "short",
          year: "numeric",
        });
      } catch {
        return "Baru saja";
      }
    };

    return (
      <div className="space-y-1 w-full">
        {options?.showHeader && (
          <div className="hidden sm:grid sm:grid-cols-[2.5rem_1fr_auto] md:grid-cols-[2.5rem_1fr_12rem_auto] lg:grid-cols-[2.5rem_1fr_14rem_9rem_auto] items-center gap-3 px-3 sm:px-4 py-2 border-b border-white/10 text-xs font-semibold text-zinc-400 select-none mb-1">
            <div className="text-center font-mono">#</div>
            <div>Judul</div>
            <div className="hidden md:block">Album</div>
            <div className="hidden lg:block">Tanggal ditambahkan</div>
            <div className="w-20 sm:w-28 text-right pr-3 sm:pr-4 flex items-center justify-end">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <circle cx="12" cy="12" r="9" strokeWidth={1.5} />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6v6l3.5 2" />
              </svg>
            </div>
          </div>
        )}

        {items.map((track, idx) => {
          const isCurrent = currentTrack?.id === track.id;
          const isTrackPlaying = isCurrent && isPlaying;
          const isSaved = isTrackSaved(track);

          return (
            <div
              key={`${track.id}-${idx}`}
              onClick={() => playTrack(track)}
              onPointerDown={() => prefetchTrackAudio(track)}
              className={`grid grid-cols-[2rem_1fr_auto] sm:grid-cols-[2.5rem_1fr_auto] md:grid-cols-[2.5rem_1fr_12rem_auto] lg:grid-cols-[2.5rem_1fr_14rem_9rem_auto] items-center gap-2.5 sm:gap-3 px-3 sm:px-4 py-2 rounded-xl transition-colors duration-150 cursor-pointer group select-none ${
                activeMenuTrackId === track.id ? "relative z-30" : ""
              } ${
                isCurrent
                  ? isDark
                    ? "bg-zinc-800/90 border border-zinc-700/90 shadow-md"
                    : "bg-zinc-200/90 border border-zinc-300"
                  : isDark
                  ? "hover:bg-zinc-900/80 border border-transparent hover:border-zinc-800"
                  : "hover:bg-zinc-100/80 border border-transparent"
              }`}
            >
              {/* Index / Play animation */}
              <div className="relative w-full h-5 flex items-center justify-center text-xs font-mono font-medium text-zinc-500">
                {isTrackPlaying ? (
                  <div className="flex items-end gap-0.5 h-3.5">
                    <span className="w-1 bg-white rounded-full animate-bounce h-3" />
                    <span className="w-1 bg-white rounded-full animate-bounce h-2" style={{ animationDelay: "0.2s" }} />
                    <span className="w-1 bg-white rounded-full animate-bounce h-3.5" style={{ animationDelay: "0.4s" }} />
                  </div>
                ) : (
                  <>
                    <span className="group-hover:opacity-0 transition-opacity duration-100">{idx + 1}</span>
                    <span className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-100 text-white">
                      <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                        <polygon points="6 4, 18 12, 6 20" />
                      </svg>
                    </span>
                  </>
                )}
              </div>

              {/* Artwork + Title + Artist */}
              <div className="flex items-center gap-3 min-w-0 pr-1">
                <div className="relative shrink-0 w-10 h-10 rounded-md overflow-hidden bg-zinc-800 shadow-xs flex items-center justify-center text-zinc-500">
                  {track.artworkUrl ? (
                    <img
                      src={track.artworkUrl}
                      alt={track.title}
                      decoding="async"
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = "none";
                      }}
                    />
                  ) : (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018M21 16c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018" />
                    </svg>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <h4
                    className={`text-xs sm:text-sm font-semibold truncate ${
                      isCurrent ? "text-white font-bold" : isDark ? "text-white" : "text-zinc-900"
                    }`}
                  >
                    {track.title}
                  </h4>
                  <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                    {track.artistNames.map((name, i) => (
                      <span key={`${name}-${i}`}>
                        {i > 0 && ", "}
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            openArtistProfile(name);
                          }}
                          className="hover:underline hover:text-white transition cursor-pointer"
                          title={`Lihat profil ${name}`}
                        >
                          {name}
                        </span>
                      </span>
                    ))}
                  </p>
                </div>
              </div>

              {/* Album (hidden on mobile, visible on tablet/desktop) */}
              <div className="hidden md:block text-xs text-zinc-400 truncate hover:text-zinc-200 transition">
                {track.albumTitle || "—"}
              </div>

              {/* Tanggal ditambahkan (hidden on mobile/tablet, visible on desktop lg:) */}
              <div className="hidden lg:block text-xs text-zinc-400 truncate">
                {formatTrackDate(options?.playlistDate)}
              </div>

              {/* Duration & Actions */}
              <div className="w-20 sm:w-28 flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
                {/* Add to Playlist / Suka Button (+) */}
                <button
                  type="button"
                  onClick={(e) => handleOpenAddToPlaylist(track, e)}
                  className={`p-1.5 rounded-xl transition cursor-pointer active:scale-90 shrink-0 ${
                    isSaved
                      ? isDark
                        ? "text-white hover:bg-white/10"
                        : "text-black hover:bg-black/5"
                      : isDark
                      ? "text-zinc-200 hover:text-white hover:bg-white/10"
                      : "text-zinc-700 hover:text-black hover:bg-black/5"
                  }`}
                  title={isSaved ? "Tersimpan di Koleksi (Klik untuk kelola)" : "Tambahkan ke Playlist / Suka"}
                  aria-label={isSaved ? "Tersimpan di Koleksi" : "Tambahkan ke Playlist / Suka"}
                >
                  {isSaved ? (
                    <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                      <path
                        fillRule="evenodd"
                        d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15-5-5 1.41-1.41L11 14.17l7.59-7.59L20 8l-9 9z"
                        clipRule="evenodd"
                      />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <circle cx="12" cy="12" r="9" strokeWidth={1.85} />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v8m-4-4h8" />
                    </svg>
                  )}
                </button>

                {/* Duration */}
                <div className="text-xs text-zinc-400 font-mono shrink-0">
                  {track.durationMs ? formatDurationMs(track.durationMs) : "3:30"}
                </div>

                {/* Single 3-Dots Action Button & Dropdown Menu */}
                <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => setActiveMenuTrackId(activeMenuTrackId === track.id ? null : track.id)}
                  className={`p-2 rounded-xl transition cursor-pointer active:scale-90 ${
                    activeMenuTrackId === track.id
                      ? isDark
                        ? "bg-white/15 text-white"
                        : "bg-black/10 text-black"
                      : isDark
                      ? "text-zinc-500 hover:text-white hover:bg-white/10"
                      : "text-zinc-400 hover:text-black hover:bg-black/5"
                  }`}
                  title="Opsi lagu"
                  aria-label="Opsi lagu"
                >
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                    <circle cx="12" cy="5" r="1.75" />
                    <circle cx="12" cy="12" r="1.75" />
                    <circle cx="12" cy="19" r="1.75" />
                  </svg>
                </button>

                {activeMenuTrackId === track.id && (
                  <>
                    <div
                      className="fixed inset-0 z-40 cursor-default"
                      onClick={() => setActiveMenuTrackId(null)}
                    />
                    <div
                      className={`absolute right-0 top-full mt-1.5 w-48 sm:w-52 rounded-2xl border shadow-xl py-1.5 z-50 text-left animate-in fade-in-0 zoom-in-95 duration-150 backdrop-blur-md ${
                        isDark
                          ? "bg-[#18181b]/95 border-white/15 text-zinc-200 shadow-2xl shadow-black/80"
                          : "bg-white/95 border-black/10 text-zinc-800 shadow-xl shadow-black/10"
                      }`}
                    >
                      {/* 1. Tambahkan ke Playlist / Suka */}
                      <button
                        type="button"
                        onClick={(e) => {
                          handleOpenAddToPlaylist(track, e);
                          setActiveMenuTrackId(null);
                        }}
                        className={`w-full flex items-center gap-3 px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                          isDark
                            ? "hover:bg-white/10 text-zinc-300 hover:text-white"
                            : "hover:bg-black/5 text-zinc-700 hover:text-black"
                        }`}
                      >
                        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                          <circle cx="12" cy="12" r="9" strokeWidth={1.8} />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v8m-4-4h8" />
                        </svg>
                        <span>Tambahkan ke Playlist / Suka</span>
                      </button>

                      {/* 2. Tambahkan ke Antrean */}
                      <button
                        type="button"
                        onClick={() => {
                          addToQueue(track);
                          setActiveMenuTrackId(null);
                        }}
                        className={`w-full flex items-center gap-3 px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                          isDark
                            ? "hover:bg-white/10 text-zinc-300 hover:text-white"
                            : "hover:bg-black/5 text-zinc-700 hover:text-black"
                        }`}
                      >
                        {queue.some((q) => q.id === track.id) ? (
                          <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                          </svg>
                        ) : (
                          <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h10M4 14h10M18 12v6m3-3h-6" />
                          </svg>
                        )}
                        <span>{queue.some((q) => q.id === track.id) ? "Sudah dalam Antrean" : "Tambahkan ke Antrean"}</span>
                      </button>

                      {/* 3. Playlist Action if removable */}
                      {options?.showRemoveFromPlaylist && options.onRemoveFromPlaylist && (
                        <button
                          type="button"
                          onClick={() => {
                            options.onRemoveFromPlaylist!(track.id);
                            setActiveMenuTrackId(null);
                          }}
                          className={`w-full flex items-center gap-3 px-3.5 py-2 text-xs font-semibold transition cursor-pointer border-t ${
                            isDark
                              ? "border-white/10 hover:bg-white/10 text-zinc-400 hover:text-white"
                              : "border-black/5 hover:bg-black/5 text-zinc-600 hover:text-black"
                          }`}
                        >
                          <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                          <span>Hapus dari Playlist</span>
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
            </div>
          );
        })}
      </div>
    );
  };

  // ─── Artist Profile View Renderer (Strict Monochrome Zinc / Web Theme) ─────
  const renderArtistProfileView = () => {
    if (!selectedArtist) return null;

    return (
      <div className="w-full max-w-4xl mx-auto flex-1 flex flex-col space-y-6 pt-2 pb-10 animate-in fade-in-0 duration-200">
        {/* Navigation Bar inside Artist Profile */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-zinc-800/40">
          <button
            type="button"
            onClick={closeArtistProfile}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
              isDark
                ? "border-zinc-800 bg-zinc-900/80 text-zinc-300 hover:text-white hover:bg-zinc-800"
                : "border-zinc-200 bg-white text-zinc-700 hover:text-black hover:bg-zinc-100"
            }`}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            <span>Kembali</span>
          </button>
        </div>

        {/* Artist Header / Hero Card */}
        <div className="flex flex-col sm:flex-row items-center sm:items-end gap-5 sm:gap-6 pt-1">
          {selectedArtist.imageUrl ? (
            <img
              src={selectedArtist.imageUrl}
              alt={selectedArtist.name}
              className="w-28 h-28 sm:w-36 sm:h-36 rounded-full object-cover shadow-2xl border-2 border-white/10 shrink-0"
            />
          ) : (
            <div
              className={`w-28 h-28 sm:w-36 sm:h-36 rounded-full flex items-center justify-center shrink-0 border-2 border-white/10 ${
                isDark ? "bg-zinc-800 text-zinc-400" : "bg-zinc-200 text-zinc-500"
              }`}
            >
              <svg className="w-14 h-14" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            </div>
          )}

          <div className="text-center sm:text-left min-w-0 flex-1 space-y-2">
            <span className="text-[11px] font-bold tracking-wider uppercase text-zinc-400">
              Profil Musisi
            </span>
            <h1 className={`text-2xl sm:text-4xl font-black tracking-tight truncate ${isDark ? "text-white" : "text-zinc-900"}`}>
              {selectedArtist.name}
            </h1>

            {selectedArtist.genres && selectedArtist.genres.length > 0 && (
              <div className="flex flex-wrap justify-center sm:justify-start gap-1.5 pt-1">
                {selectedArtist.genres.slice(0, 5).map((genre) => (
                  <span
                    key={genre}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border capitalize ${
                      isDark
                        ? "bg-zinc-800/80 border-zinc-700/60 text-zinc-300"
                        : "bg-zinc-100 border-zinc-300 text-zinc-700"
                    }`}
                  >
                    {genre}
                  </span>
                ))}
              </div>
            )}

            {selectedArtist.topTracks.length > 0 && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => playAllTracks(selectedArtist.topTracks)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-black font-bold text-xs hover:bg-zinc-200 transition cursor-pointer shadow-lg hover:scale-102 active:scale-98"
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                    <polygon points="6 4, 18 12, 6 20" />
                  </svg>
                  <span>Putar Populer ({selectedArtist.topTracks.length})</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Section: Popular Tracks */}
        <div className="space-y-3 pt-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-bold tracking-tight">
              Lagu Populer
            </h2>
            <span className="text-xs text-zinc-500">
              {selectedArtist.topTracks.length} trek
            </span>
          </div>

          {renderTrackTable(selectedArtist.topTracks, {
            emptyMessage: "Belum ada lagu populer yang dapat ditampilkan.",
          })}
        </div>

        {/* Section: Albums & Singles (Diskografi Spotify-Style) */}
        <div className="space-y-4 pt-5 border-t border-zinc-800/40">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-bold tracking-tight">
                Diskografi
              </h2>
              <p className="text-xs text-zinc-500">
                {selectedArtist.albums.length} rilis album & single
              </p>
            </div>

            {/* Filter Pills: Semua | Album | Single & EP */}
            {selectedArtist.albums.length > 0 && (
              <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-900/60 border border-zinc-800/80">
                {(
                  [
                    { id: "all", label: "Semua" },
                    { id: "album", label: "Album" },
                    { id: "single", label: "Single & EP" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDiscographyFilter(tab.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      discographyFilter === tab.id
                        ? isDark
                          ? "bg-white text-black shadow-sm"
                          : "bg-black text-white shadow-sm"
                        : isDark
                        ? "text-zinc-400 hover:text-white"
                        : "text-zinc-600 hover:text-black"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {(() => {
            const filteredAlbums = selectedArtist.albums.filter((album) => {
              if (discographyFilter === "album") {
                return (album.albumTitle || "").toLowerCase().includes("album");
              }
              if (discographyFilter === "single") {
                return (album.albumTitle || "").toLowerCase().includes("single");
              }
              return true;
            });

            if (filteredAlbums.length === 0) {
              return (
                <div className="py-10 text-center text-xs text-zinc-500">
                  Tidak ada {discographyFilter === "album" ? "album" : "single"} yang ditemukan untuk artis ini.
                </div>
              );
            }

            return (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-4.5 pt-1">
                {filteredAlbums.map((album) => (
                  <div
                    key={album.id}
                    onClick={() => openAlbumDetail(album.providerItemId)}
                    className={`p-3 rounded-2xl border transition-all cursor-pointer group flex flex-col relative select-none ${
                      isDark
                        ? "bg-zinc-900/50 hover:bg-zinc-800/80 border-zinc-800/60 hover:border-zinc-700"
                        : "bg-white hover:bg-zinc-50 border-zinc-200 shadow-xs"
                    }`}
                  >
                    <div className="relative aspect-square w-full rounded-xl overflow-hidden mb-2.5 bg-zinc-800 shadow-md">
                      {album.artworkUrl ? (
                        <img
                          src={album.artworkUrl}
                          alt={album.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-zinc-500">
                          <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018M21 16c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018" />
                          </svg>
                        </div>
                      )}

                      {/* Spotify-style floating play button overlay */}
                      <div className="absolute right-2 bottom-2 translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-200 shadow-xl">
                        <div className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center shadow-lg hover:scale-105">
                          <svg className="w-4 h-4 fill-current ml-0.5" viewBox="0 0 24 24">
                            <polygon points="6 4, 18 12, 6 20" />
                          </svg>
                        </div>
                      </div>
                    </div>

                    <h4 className={`text-xs sm:text-sm font-semibold truncate group-hover:underline ${
                      isDark ? "text-white" : "text-zinc-900"
                    }`}>
                      {album.title}
                    </h4>
                    <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                      {album.albumTitle || "Rilisan"}
                    </p>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      </div>
    );
  };

  // ─── Album Detail View Renderer (Strict Monochrome Zinc / Web Theme) ───────
  const renderAlbumDetailView = () => {
    if (!selectedAlbum) return null;

    return (
      <div className="w-full max-w-4xl mx-auto flex-1 flex flex-col space-y-6 pt-2 pb-10 animate-in fade-in-0 duration-200">
        {/* Navigation Bar inside Album View */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-zinc-800/40">
          <button
            type="button"
            onClick={closeAlbumDetail}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
              isDark
                ? "border-zinc-800 bg-zinc-900/80 text-zinc-300 hover:text-white hover:bg-zinc-800"
                : "border-zinc-200 bg-white text-zinc-700 hover:text-black hover:bg-zinc-100"
            }`}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            <span>{selectedArtist ? `Kembali ke ${selectedArtist.name}` : "Kembali"}</span>
          </button>
        </div>

        {/* Album Header / Hero Card */}
        <div className="flex flex-col sm:flex-row items-center sm:items-end gap-5 sm:gap-6 pt-1">
          {selectedAlbum.artworkUrl ? (
            <img
              src={selectedAlbum.artworkUrl}
              alt={selectedAlbum.title}
              className="w-28 h-28 sm:w-36 sm:h-36 rounded-2xl object-cover shadow-2xl border border-white/10 shrink-0"
            />
          ) : (
            <div
              className={`w-28 h-28 sm:w-36 sm:h-36 rounded-2xl flex items-center justify-center shrink-0 border border-white/10 ${
                isDark ? "bg-zinc-800 text-zinc-400" : "bg-zinc-200 text-zinc-500"
              }`}
            >
              <svg className="w-14 h-14" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018M21 16c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018" />
              </svg>
            </div>
          )}

          <div className="text-center sm:text-left min-w-0 flex-1 space-y-2">
            <span className="text-[11px] font-bold tracking-wider uppercase text-zinc-400">
              Album
            </span>
            <h1 className={`text-2xl sm:text-3xl font-black tracking-tight truncate ${isDark ? "text-white" : "text-zinc-900"}`}>
              {selectedAlbum.title}
            </h1>

            <p className="text-xs sm:text-sm text-zinc-400">
              {selectedAlbum.artistNames.map((artName, i) => (
                <span key={`${artName}-${i}`}>
                  {i > 0 && ", "}
                  <span
                    onClick={() => openArtistProfile(selectedAlbum.artistId || artName)}
                    className="hover:underline hover:text-white cursor-pointer font-semibold transition"
                    title={`Lihat profil ${artName}`}
                  >
                    {artName}
                  </span>
                </span>
              ))}
              {selectedAlbum.releaseDate && ` • ${selectedAlbum.releaseDate.slice(0, 4)}`}
              {selectedAlbum.totalTracks > 0 && ` • ${selectedAlbum.totalTracks} trek`}
            </p>

            {selectedAlbum.tracks.length > 0 && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => playAllTracks(selectedAlbum.tracks)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-black font-bold text-xs hover:bg-zinc-200 transition cursor-pointer shadow-lg hover:scale-102 active:scale-98"
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                    <polygon points="6 4, 18 12, 6 20" />
                  </svg>
                  <span>Putar Album ({selectedAlbum.tracks.length})</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Section: Album Tracklist */}
        <div className="space-y-3 pt-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-bold tracking-tight">
              Daftar Lagu
            </h2>
            <span className="text-xs text-zinc-500">
              {selectedAlbum.tracks.length} trek
            </span>
          </div>

          {renderTrackTable(selectedAlbum.tracks, {
            emptyMessage: "Tidak ada trek di album ini.",
          })}
        </div>
      </div>
    );
  };

  // ─── 24/7 Live Popular Radio Station View Renderer ─────────────────────────
  const renderRadioView = () => {
    return (
      <div className="w-full max-w-4xl mx-auto flex-1 flex flex-col pt-1 pb-10 space-y-6 animate-in fade-in-0 duration-200">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/5 dark:border-white/5">
          <div>
            <div className="flex items-center gap-2">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-zinc-400 opacity-50" />
                <span className={`relative inline-flex rounded-full h-3 w-3 ${isDark ? "bg-white" : "bg-black"}`} />
              </span>
              <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight">
                Radio Siaran Live 24/7
              </h2>
            </div>
            <p className={`text-xs sm:text-sm mt-1 ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
              Siaran musik populer & hits trending non-stop secara langsung. Bebas kuota API dan tanpa rate-limit.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSubTab("home")}
            className={`self-start sm:self-auto flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
              isDark
                ? "border-zinc-800 bg-zinc-900/60 hover:bg-zinc-800 text-zinc-300 hover:text-white"
                : "border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-700 hover:text-black"
            }`}
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            <span>Kembali ke Musik</span>
          </button>
        </div>

        {/* Stations Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
          {POPULAR_RADIO_STATIONS.map((station) => {
            const isCurrent = currentTrack?.id === `radio:${station.id}`;
            const isStationPlaying = isCurrent && isPlaying;

            return (
              <div
                key={`station-${station.id}`}
                onClick={() => playRadioStation(station)}
                className={`group relative flex flex-col rounded-2xl overflow-hidden border transition-all duration-200 cursor-pointer ${
                  isCurrent
                    ? isDark
                      ? "bg-white/10 border-white/30 shadow-lg ring-1 ring-white/20"
                      : "bg-black/5 border-black/25 shadow-md ring-1 ring-black/10"
                    : isDark
                    ? "bg-zinc-900/60 hover:bg-zinc-800/80 border-white/5 hover:border-white/15"
                    : "bg-white hover:bg-zinc-50 border-black/5 hover:border-black/15 shadow-xs"
                }`}
              >
                {/* Station Cover Artwork */}
                <div className="relative aspect-video w-full overflow-hidden bg-zinc-950">
                  <img
                    src={station.artworkUrl}
                    alt={station.name}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/20" />

                  {/* Top Badges */}
                  <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between">
                    <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-black/70 backdrop-blur-md text-white border border-white/20 shadow-sm">
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                      <span>LIVE</span>
                    </span>
                    {station.genre && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black/50 backdrop-blur-md text-white/90 border border-white/10">
                        {station.genre}
                      </span>
                    )}
                  </div>

                  {/* Center Play Button Overlay */}
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                    <div className="w-12 h-12 rounded-full bg-white text-black flex items-center justify-center shadow-xl transform scale-90 group-hover:scale-100 transition-transform">
                      {isStationPlaying ? (
                        <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                          <path d="M6 4h4v16H6z M14 4h4v16h-4z" />
                        </svg>
                      ) : (
                        <svg className="w-5 h-5 fill-current ml-0.5" viewBox="0 0 24 24">
                          <polygon points="6 4, 18 12, 6 20" />
                        </svg>
                      )}
                    </div>
                  </div>

                  {/* Bottom Info over Image */}
                  <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-end justify-between text-white">
                    <span className="text-[11px] font-medium text-white/80">
                      {station.genre}
                    </span>
                    {isStationPlaying && (
                      <span className="flex items-end gap-0.5 h-3.5 px-2 py-1 rounded bg-black/70 backdrop-blur-md border border-white/10">
                        <span className="w-0.5 bg-white rounded-full animate-bounce h-3" />
                        <span className="w-0.5 bg-white rounded-full animate-bounce h-2" style={{ animationDelay: "0.15s" }} />
                        <span className="w-0.5 bg-white rounded-full animate-bounce h-3.5" style={{ animationDelay: "0.3s" }} />
                      </span>
                    )}
                  </div>
                </div>

                {/* Station Meta Info */}
                <div className="p-3.5 flex flex-col justify-between flex-1 space-y-2">
                  <div>
                    <h4 className={`text-sm sm:text-base font-bold truncate ${
                      isCurrent
                        ? isDark
                          ? "text-white font-extrabold underline decoration-white/40 underline-offset-4"
                          : "text-black font-extrabold underline decoration-black/40 underline-offset-4"
                        : isDark
                        ? "text-white"
                        : "text-zinc-900"
                    }`}>
                      {station.name}
                    </h4>
                    <p className="text-xs text-zinc-400 line-clamp-1 mt-0.5">
                      {station.tagline}
                    </p>
                    <p className="text-[11px] text-zinc-500 line-clamp-2 mt-1.5">
                      {station.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/5 dark:border-white/5 text-[11px]">
                    <span className="text-zinc-500 font-mono">
                      {station.listenersEstimate || "Siaran Aktif"}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        playRadioStation(station);
                      }}
                      className={`px-3 py-1 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                        isStationPlaying
                          ? isDark
                            ? "bg-white text-black shadow-sm"
                            : "bg-black text-white shadow-sm"
                          : isDark
                          ? "bg-white/10 hover:bg-white text-zinc-200 hover:text-black"
                          : "bg-black/10 hover:bg-black text-zinc-800 hover:text-white"
                      }`}
                    >
                      {isStationPlaying ? "Jeda" : "Putar Siaran"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // ─── DESKTOP SPOTIFY-STYLE UNIFIED RIGHT SIDEBAR ("Koleksi Kamu" OR "Antrean") ─
  const renderDesktopRightSidebar = () => {
    if (!desktopRightPanelMode) return null;

    return (
      <aside
        className={`hidden sm:flex flex-col w-72 xl:w-80 shrink-0 h-full border-l overflow-hidden transition-all duration-300 select-none z-20 ${
          isDark
            ? "bg-[#121215]/95 backdrop-blur-md border-white/10 text-white shadow-[-8px_0_24px_rgba(0,0,0,0.3)]"
            : "bg-[#fafafc]/95 backdrop-blur-md border-black/10 text-zinc-900 shadow-[-8px_0_24px_rgba(0,0,0,0.05)]"
        }`}
      >
        {desktopRightPanelMode === "library" ? (
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {/* Header: Koleksi Kamu + (+) Create/Import + (X) Close button */}
            <div className="flex items-center justify-between px-4 pt-4 pb-2 shrink-0">
              <div className="flex items-center gap-2 select-none">
                <svg className="w-5 h-5 text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 11H5m14 0l-7-7m7 7l-7 7" />
                </svg>
                <span className="font-bold text-sm text-zinc-200">Koleksi Kamu</span>
              </div>

              <div className="flex items-center gap-1">
                {/* + Create Playlist / Import Button with Popover */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowLibraryCreateMenu((prev) => !prev)}
                    className={`p-1.5 rounded-full transition cursor-pointer ${
                      isDark ? "hover:bg-white/10 text-zinc-400 hover:text-white" : "hover:bg-black/5 text-zinc-600 hover:text-black"
                    }`}
                    title="Buat playlist atau import"
                  >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                    </svg>
                  </button>

                  {showLibraryCreateMenu && (
                    <>
                      <div
                        className="fixed inset-0 z-30"
                        onClick={() => setShowLibraryCreateMenu(false)}
                      />
                      <div
                        className={`absolute right-0 top-full mt-2 w-48 rounded-2xl border shadow-2xl py-1.5 z-40 text-left animate-in fade-in-0 zoom-in-95 backdrop-blur-md ${
                          isDark
                            ? "bg-[#18181b]/95 border-white/15 text-zinc-200"
                            : "bg-white/95 border-black/10 text-zinc-800"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setShowLibraryCreateMenu(false);
                            setShowCreatePlaylistModal(true);
                          }}
                          className={`w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                            isDark ? "hover:bg-white/10 text-zinc-200 hover:text-white" : "hover:bg-black/5 text-zinc-800 hover:text-black"
                          }`}
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                          </svg>
                          <span>Buat Playlist Baru</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowLibraryCreateMenu(false);
                            setShowImportPlaylistModal(true);
                          }}
                          className={`w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold transition cursor-pointer border-t ${
                            isDark ? "border-white/10 hover:bg-white/10 text-zinc-200 hover:text-white" : "border-black/5 hover:bg-black/5 text-zinc-800 hover:text-black"
                          }`}
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                          </svg>
                          <span>Import Playlist Spotify</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>

                {/* Close Panel Button */}
                <button
                  type="button"
                  onClick={() => setDesktopRightPanelMode(null)}
                  className={`p-1.5 rounded-full transition cursor-pointer ${
                    isDark ? "hover:bg-white/10 text-zinc-400 hover:text-white" : "hover:bg-black/10 text-zinc-600 hover:text-black"
                  }`}
                  title="Tutup Panel"
                  aria-label="Tutup Panel"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Filter Pills (Playlist, Artis) AND Search Icon in the SAME ROW */}
            <div className="flex items-center justify-between px-4 pt-2.5 pb-2 shrink-0">
              {!isLibrarySearchOpen ? (
                <>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setLibraryFilter("playlists")}
                      className={`px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                        libraryFilter === "playlists"
                          ? isDark ? "bg-zinc-800 text-white" : "bg-black text-white"
                          : isDark ? "text-zinc-400 hover:text-white" : "text-zinc-600 hover:text-black"
                      }`}
                    >
                      Playlist
                    </button>
                    <button
                      type="button"
                      onClick={() => setLibraryFilter("artists")}
                      className={`px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                        libraryFilter === "artists"
                          ? isDark ? "bg-zinc-800 text-white" : "bg-black text-white"
                          : isDark ? "text-zinc-400 hover:text-white" : "text-zinc-600 hover:text-black"
                      }`}
                    >
                      Artis
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsLibrarySearchOpen(true)}
                    className={`p-1.5 rounded-full transition cursor-pointer ${
                      isDark ? "hover:bg-white/10 text-zinc-400 hover:text-white" : "hover:bg-black/10 text-zinc-600 hover:text-black"
                    }`}
                    title="Cari dalam koleksi"
                    aria-label="Cari dalam koleksi"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </button>
                </>
              ) : (
                <div className="flex items-center gap-2 w-full animate-in fade-in-0 duration-150">
                  <div className={`flex items-center gap-2 flex-1 px-2.5 py-1 rounded-full border ${
                    isDark ? "bg-zinc-900 border-zinc-700 text-white" : "bg-zinc-100 border-zinc-300 text-black"
                  }`}>
                    <svg className="w-3.5 h-3.5 text-zinc-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                    <input
                      type="text"
                      value={librarySearch}
                      onChange={(e) => setLibrarySearch(e.target.value)}
                      onBlur={() => {
                        if (!librarySearch.trim()) {
                          setIsLibrarySearchOpen(false);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          setLibrarySearch("");
                          setIsLibrarySearchOpen(false);
                        }
                      }}
                      placeholder="Cari dalam koleksi..."
                      className="w-full bg-transparent text-xs outline-none"
                      autoFocus
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setLibrarySearch("");
                      setIsLibrarySearchOpen(false);
                    }}
                    className="p-1 rounded-full text-zinc-400 hover:text-white transition cursor-pointer"
                    title="Tutup pencarian"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              )}
            </div>

            {/* Vertical Scrollable List */}
            <div className="flex-1 overflow-y-auto px-2 py-1 space-y-1">
              {libraryFilter === "artists" ? (
                /* Artists list */
                <div className="space-y-1">
                  {Array.from(new Set([
                    ...likedSongs.flatMap((t) => t.artistNames),
                    ...localPlaylists.flatMap((pl) => pl.items.flatMap((t) => t.artistNames)),
                  ]))
                    .filter((name) => name.toLowerCase().includes(librarySearch.toLowerCase().trim()))
                    .map((artistName) => (
                      <div
                        key={`lib-art-${artistName}`}
                        onClick={() => openArtistProfile(artistName)}
                        className={`flex items-center gap-3 p-2 rounded-xl transition cursor-pointer group select-none ${
                          selectedArtist?.name === artistName
                            ? isDark ? "bg-white/15 text-white" : "bg-black/10 text-black font-semibold"
                            : isDark ? "hover:bg-white/5 text-zinc-300 hover:text-white" : "hover:bg-black/5 text-zinc-700 hover:text-black"
                        }`}
                      >
                        <div className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 border ${
                          isDark ? "bg-zinc-800 border-zinc-700/80 text-zinc-300" : "bg-zinc-100 border-zinc-300 text-zinc-700"
                        }`}>
                          <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                            <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
                          </svg>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs sm:text-sm font-semibold truncate group-hover:text-white">
                            {artistName}
                          </p>
                          <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                            Artis
                          </p>
                        </div>
                      </div>
                    ))}
                </div>
              ) : (
                /* Playlists and Liked Songs */
                <>
                  {/* Liked Songs item */}
                  <div
                    onClick={() => {
                      setIsViewingLiked(true);
                      setSelectedLocalPlaylist(null);
                      setSubTab("playlists");
                    }}
                    className={`flex items-center gap-3 p-2 rounded-xl transition cursor-pointer group select-none ${
                      isViewingLiked
                        ? isDark ? "bg-white/15 text-white" : "bg-black/10 text-black font-semibold"
                        : isDark ? "hover:bg-white/5 text-zinc-300 hover:text-white" : "hover:bg-black/5 text-zinc-700 hover:text-black"
                    }`}
                  >
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#4b2bee] via-[#7343e6] to-[#8d67f5] flex items-center justify-center shrink-0 shadow-sm">
                      <svg className="w-5 h-5 text-white fill-white" viewBox="0 0 24 24">
                        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                      </svg>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-semibold truncate group-hover:text-white">
                        Liked Songs
                      </p>
                      <p className="text-[11px] text-zinc-400 truncate mt-0.5 flex items-center gap-1">
                        <span>📌</span>
                        <span>Playlist</span>
                        <span>•</span>
                        <span>{likedSongs.length} songs</span>
                      </p>
                    </div>
                  </div>

                  {/* Playlists */}
                  {localPlaylists
                    .filter((pl) => pl.name.toLowerCase().includes(librarySearch.toLowerCase().trim()))
                    .map((pl) => {
                      const isSelected = selectedLocalPlaylist?.id === pl.id;
                      const coverImg = pl.items[0]?.artworkUrl;
                      return (
                        <div
                          key={pl.id}
                          onClick={() => {
                            setSelectedLocalPlaylist(pl);
                            setIsViewingLiked(false);
                            setSubTab("playlists");
                          }}
                          className={`flex items-center gap-3 p-2 rounded-xl transition cursor-pointer group select-none ${
                            isSelected
                              ? isDark ? "bg-white/15 text-white" : "bg-black/10 text-black font-semibold"
                              : isDark ? "hover:bg-white/5 text-zinc-300 hover:text-white" : "hover:bg-black/5 text-zinc-700 hover:text-black"
                          }`}
                        >
                          <div className="w-12 h-12 rounded-xl bg-zinc-800 flex items-center justify-center shrink-0 overflow-hidden shadow-xs border border-white/5">
                            {coverImg ? (
                              <img src={coverImg} alt={pl.name} className="w-full h-full object-cover" />
                            ) : (
                              <svg className="w-5 h-5 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018M21 16c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018" />
                              </svg>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs sm:text-sm font-semibold truncate group-hover:text-white">
                              {pl.name}
                            </p>
                            <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                              Playlist • {pl.items.length} lagu
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              deletePlaylist(pl.id);
                            }}
                            className="p-1.5 rounded-lg opacity-0 group-hover:opacity-100 hover:text-red-400 transition cursor-pointer text-zinc-500"
                            title="Hapus playlist"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>
                      );
                    })}
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            <div className={`flex items-center justify-between px-5 min-h-[57px] sm:min-h-[61px] border-b shrink-0 ${
              isDark ? "border-white/10" : "border-black/10"
            }`}>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold tracking-tight">Antrean</h3>
                {queue.length > 0 && (
                  <span className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${
                    isDark ? "bg-white/10 text-zinc-300" : "bg-black/10 text-zinc-700"
                  }`}>
                    {queue.length} lagu
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {queue.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setQueue([]);
                      saveQueueState({ items: [], currentIndex: 0, updatedAt: new Date().toISOString() });
                    }}
                    className={`text-xs transition cursor-pointer font-medium ${
                      isDark ? "text-zinc-400 hover:text-white" : "text-zinc-500 hover:text-black"
                    }`}
                  >
                    Hapus Semua
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDesktopRightPanelMode(null)}
                  className={`p-1.5 rounded-full transition cursor-pointer ${
                    isDark ? "hover:bg-white/10 text-zinc-400 hover:text-white" : "hover:bg-black/10 text-zinc-600 hover:text-black"
                  }`}
                  title="Tutup antrean"
                  aria-label="Tutup antrean"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Scrollable Queue Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-6">
              {currentTrack && (
                <div className="space-y-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    Sedang Diputar
                  </h4>
                  <div
                    className={`flex items-center justify-between p-2.5 rounded-2xl border transition ${
                      isDark
                        ? "bg-white/5 border-white/10 hover:bg-white/10"
                        : "bg-black/5 border-black/10 hover:bg-black/10"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {currentTrack.artworkUrl ? (
                        <img
                          src={currentTrack.artworkUrl}
                          alt={currentTrack.title}
                          className="w-11 h-11 rounded-xl object-cover shrink-0 shadow-sm"
                        />
                      ) : (
                        <div className={`w-11 h-11 rounded-xl shrink-0 flex items-center justify-center ${
                          isDark ? "bg-zinc-800 text-zinc-400" : "bg-zinc-200 text-zinc-500"
                        }`}>
                          <svg className="w-5 h-5 fill-none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018M21 16c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018" />
                          </svg>
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold truncate">{currentTrack.title}</p>
                        <p className="text-[10px] text-zinc-500 truncate mt-0.5">{currentTrack.artistNames.join(", ")}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {isPlaying && (
                        <span className="flex items-end gap-0.5 h-3 px-1 mr-1">
                          <span className={`w-0.5 h-3 rounded-full animate-pulse ${isDark ? "bg-white" : "bg-black"}`} />
                          <span className={`w-0.5 h-2 rounded-full animate-pulse delay-75 ${isDark ? "bg-white" : "bg-black"}`} />
                          <span className={`w-0.5 h-3.5 rounded-full animate-pulse delay-150 ${isDark ? "bg-white" : "bg-black"}`} />
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => handleOpenAddToPlaylist(currentTrack, e)}
                        className={`p-1.5 rounded-lg transition cursor-pointer ${
                          isTrackSaved(currentTrack)
                            ? isDark
                              ? "text-white hover:bg-white/10"
                              : "text-black hover:bg-black/5"
                            : isDark
                            ? "text-zinc-200 hover:text-white hover:bg-white/10"
                            : "text-zinc-700 hover:text-black hover:bg-black/5"
                        }`}
                        title={isTrackSaved(currentTrack) ? "Tersimpan di Koleksi (Klik untuk kelola)" : "Tambahkan ke Playlist / Suka"}
                        aria-label="Tambahkan ke Playlist / Suka"
                      >
                        {isTrackSaved(currentTrack) ? (
                          <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                            <path
                              fillRule="evenodd"
                              d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15-5-5 1.41-1.41L11 14.17l7.59-7.59L20 8l-9 9z"
                              clipRule="evenodd"
                            />
                          </svg>
                        ) : (
                          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                            <circle cx="12" cy="12" r="9" strokeWidth={1.85} />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v8m-4-4h8" />
                          </svg>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Section 2: Berikutnya dalam Antrean */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    Berikutnya Dalam Antrean
                  </h4>
                  {queue.length > 0 && (
                    <span className="text-[10px] text-zinc-500">{queue.length} lagu tersisa</span>
                  )}
                </div>

                {queue.length === 0 ? (
                  <div className={`p-6 rounded-2xl border text-center space-y-2 ${
                    isDark ? "bg-zinc-900/30 border-white/5" : "bg-zinc-50 border-black/5"
                  }`}>
                    <p className="text-xs font-medium text-zinc-400">Antrean kamu kosong</p>
                    <p className="text-[10px] text-zinc-500">
                      Gunakan tombol menu di sebelah lagu untuk menambahkan trek ke antrean
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {queue.map((track, idx) => (
                      <div
                        key={`dt-queue-${track.id}-${idx}`}
                        className={`group flex items-center justify-between p-2 rounded-xl transition ${
                          isDark ? "hover:bg-white/5 text-zinc-300" : "hover:bg-black/5 text-zinc-700"
                        }`}
                      >
                        <div
                          onClick={() => {
                            setQueueIndex(idx);
                            playTrack(track);
                          }}
                          className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
                        >
                          <span className="text-[11px] text-zinc-500 font-mono w-4 shrink-0">{idx + 1}</span>
                          {track.artworkUrl && (
                            <img
                              src={track.artworkUrl}
                              alt={track.title}
                              className="w-8 h-8 rounded-lg object-cover shrink-0"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium truncate group-hover:underline">{track.title}</p>
                            <p className="text-[10px] text-zinc-500 truncate">{track.artistNames.join(", ")}</p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const updated = queue.filter((_, i) => i !== idx);
                            setQueue(updated);
                            saveQueueState({
                              items: updated,
                              currentIndex: Math.min(queueIndex, updated.length - 1),
                              updatedAt: new Date().toISOString(),
                            });
                          }}
                          className={`p-1 rounded-lg opacity-0 group-hover:opacity-100 transition cursor-pointer shrink-0 ${
                            isDark ? "text-zinc-500 hover:text-white hover:bg-white/10" : "text-zinc-400 hover:text-black hover:bg-black/5"
                          }`}
                          title="Hapus dari antrean"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Section 3: Rekomendasi Lagu */}
              <div className="space-y-2 pt-2 border-t border-white/5">
                <div>
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    Rekomendasi Lagu
                  </h4>
                  <p className="text-[10px] text-zinc-500">Berdasarkan musik yang sedang diputar</p>
                </div>

                <div className="space-y-1">
                  {recommendedTracks.map((rec) => (
                    <div
                      key={`dt-rec-${rec.id}`}
                      className={`group flex items-center justify-between p-2 rounded-xl transition ${
                        isDark ? "hover:bg-white/5 text-zinc-300" : "hover:bg-black/5 text-zinc-700"
                      }`}
                    >
                      <div
                        onClick={() => playTrack(rec)}
                        onPointerDown={() => prefetchTrackAudio(rec)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
                      >
                        {rec.artworkUrl && (
                          <img
                            src={rec.artworkUrl}
                            alt={rec.title}
                            className="w-8 h-8 rounded-lg object-cover shrink-0"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium truncate group-hover:underline">{rec.title}</p>
                          <p className="text-[10px] text-zinc-500 truncate">{rec.artistNames.join(", ")}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => addToQueue(rec)}
                          className={`p-1.5 rounded-lg transition cursor-pointer active:scale-90 ${
                            queue.some((q) => q.id === rec.id)
                              ? isDark ? "text-white bg-white/10" : "text-black bg-black/10"
                              : isDark
                              ? "text-zinc-200 hover:text-white hover:bg-white/10"
                              : "text-zinc-700 hover:text-black hover:bg-black/10"
                          }`}
                          title={queue.some((q) => q.id === rec.id) ? "Sudah dalam antrean" : "Tambahkan ke antrean"}
                        >
                          {queue.some((q) => q.id === rec.id) ? (
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M5 13l4 4L19 7" />
                            </svg>
                          ) : (
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 4v16m8-8H4" />
                            </svg>
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </aside>
    );
  };

  return (
    <div
      className={`relative w-full h-full flex flex-col overflow-hidden select-none font-sans bg-transparent overscroll-none touch-pan-y ${
        isDark ? "text-zinc-100" : "text-zinc-900"
      }`}
    >
      {/* Hidden Audio Player for audio previews & mobile background keepalive */}
      <audio
        ref={audioRef}
        playsInline
        onTimeUpdate={() => {
          if (audioRef.current && audioRef.current.src && !audioRef.current.src.startsWith("data:audio")) {
            if (!currentTrack?.isLiveRadio) {
              setCurrentTime(audioRef.current.currentTime);
              setDuration(audioRef.current.duration || 30);
            }
          }
        }}
        onEnded={() => {
          if (audioRef.current && audioRef.current.src && !audioRef.current.src.startsWith("data:audio")) {
            if (currentTrackRef.current?.isLiveRadio || activeRadioStationRef.current) {
              const stream = currentTrackRef.current?.streamUrl || activeRadioStationRef.current?.streamUrl;
              if (stream && isPlayingRef.current) {
                audioRef.current.src = stream;
                audioRef.current.play().catch(() => {});
              }
            } else if (repeatMode === "one") {
              audioRef.current.currentTime = 0;
              audioRef.current.play().catch(() => {});
            } else {
              handleTrackEnded();
            }
          }
        }}
        onError={() => {
          if ((currentTrackRef.current?.isLiveRadio || activeRadioStationRef.current) && isPlayingRef.current) {
            setTimeout(() => {
              const stream = currentTrackRef.current?.streamUrl || activeRadioStationRef.current?.streamUrl;
              if (audioRef.current && stream && isPlayingRef.current) {
                audioRef.current.src = stream;
                audioRef.current.play().catch(() => {});
              }
            }, 2500);
          }
        }}
      />

      {/* Background YouTube Audio Container (Portaled to document.body so it is never affected by ancestor display:none or tab transitions) */}
      {typeof document !== "undefined" &&
        createPortal(
          <div
            id="youtube-music-player-container"
            className="fixed bottom-0 right-0 w-[200px] h-[120px] pointer-events-none opacity-[0.01] z-0 overflow-hidden"
            aria-hidden="true"
          >
            <div id="youtube-music-player" />
          </div>,
          document.body
        )}

      {/* ─── TOP WORKSPACE CONTAINER: MAIN CONTENT + DESKTOP RIGHT SIDEBAR ─ */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Left Column: Header + Main Content View (Width auto-adjusts when right panel opens) */}
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden min-w-0">
          {/* ─── TOP HEADER BAR (Clean, Transparent, Minimalist) ─── */}
          <header
            className="shrink-0 w-full z-20 flex items-center justify-between px-3.5 sm:px-8 py-2.5 sm:py-3.5 bg-transparent border-none transition"
          >
            {/* Left: Hamburger & Brand Title */}
            <div className="flex items-center gap-2.5 min-w-0">
              {onTogglePanel && (
                <button
                  onClick={onTogglePanel}
                  title="Menu Panel"
                  className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full backdrop-blur-md transition-all cursor-pointer shrink-0 shadow-sm hover:scale-105 active:scale-95 ${
                    isDark
                      ? "bg-zinc-900/60 hover:bg-zinc-800/80 border border-white/10 text-zinc-200 hover:text-white"
                      : "bg-white/70 hover:bg-white/90 border border-black/10 text-zinc-800 hover:text-black"
                  }`}
                >
                  <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                  </svg>
                </button>
              )}

              <span className="font-extrabold text-sm sm:text-base tracking-tight truncate">Music One</span>
            </div>

            {/* Right: Bespoke Liquid-Glass Controls with Radio Broadcast Button & Popover Options */}
            <div className="flex items-center gap-2.5 shrink-0 relative" ref={radioMenuRef}>
              {/* Radio Broadcast Button in Top Right */}
              <button
                type="button"
                onClick={() => setIsRadioMenuOpen((prev) => !prev)}
                title="Siaran Radio Populer 24/7"
                aria-label="Siaran Radio Populer 24/7"
                aria-expanded={isRadioMenuOpen}
                className={`relative flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full backdrop-blur-md transition-all cursor-pointer shrink-0 shadow-sm hover:scale-105 active:scale-95 ${
                  isRadioMenuOpen
                    ? isDark
                      ? "bg-white text-black border border-white shadow-md shadow-white/10"
                      : "bg-black text-white border border-black shadow-md shadow-black/10"
                    : currentTrack?.isLiveRadio && isPlaying
                    ? isDark
                      ? "bg-zinc-800 text-white border border-white/20 shadow-sm"
                      : "bg-zinc-200 text-black border border-black/15 shadow-sm"
                    : isDark
                    ? "bg-zinc-900/60 hover:bg-zinc-800/80 border border-white/10 text-zinc-200 hover:text-white shadow-black/40"
                    : "bg-white/70 hover:bg-white/90 border border-black/10 text-zinc-800 hover:text-black shadow-zinc-900/10"
                }`}
              >
                <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M5.636 18.364a9 9 0 010-12.728m12.728 0a9 9 0 010 12.728m-9.9-2.828a5 5 0 010-7.072m7.072 0a5 5 0 010 7.072M13 12a1 1 0 11-2 0 1 1 0 012 0z" />
                </svg>
                {/* Clean Monochrome On-Air Indicator (NO RED AT ALL) */}
                {currentTrack?.isLiveRadio && isPlaying && (
                  <span className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full animate-pulse ${
                    isDark ? "bg-white" : "bg-black"
                  }`} />
                )}
              </button>

              {/* Navigation / Action Button (Close Lyrics, Back, or Open Playlist) */}
              {showLyrics ? (
                <button
                  type="button"
                  onClick={() => setShowLyrics(false)}
                  title="Tutup Lirik"
                  aria-label="Tutup Lirik"
                  className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full backdrop-blur-md transition-all cursor-pointer shrink-0 shadow-sm hover:scale-105 active:scale-95 ${
                    isDark
                      ? "bg-zinc-900/60 hover:bg-zinc-800/80 border border-white/10 text-zinc-200 hover:text-white shadow-black/40"
                      : "bg-white/70 hover:bg-white/90 border border-black/10 text-zinc-800 hover:text-black shadow-zinc-900/10"
                  }`}
                >
                  <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              ) : selectedAlbum ? (
                <button
                  type="button"
                  onClick={closeAlbumDetail}
                  title="Kembali"
                  aria-label="Kembali"
                  className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full backdrop-blur-md transition-all cursor-pointer shrink-0 shadow-sm hover:scale-105 active:scale-95 ${
                    isDark
                      ? "bg-zinc-900/60 hover:bg-zinc-800/80 border border-white/10 text-zinc-200 hover:text-white shadow-black/40"
                      : "bg-white/70 hover:bg-white/90 border border-black/10 text-zinc-800 hover:text-black shadow-zinc-900/10"
                  }`}
                >
                  <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
              ) : selectedArtist ? (
                <button
                  type="button"
                  onClick={closeArtistProfile}
                  title="Kembali"
                  aria-label="Kembali"
                  className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full backdrop-blur-md transition-all cursor-pointer shrink-0 shadow-sm hover:scale-105 active:scale-95 ${
                    isDark
                      ? "bg-zinc-900/60 hover:bg-zinc-800/80 border border-white/10 text-zinc-200 hover:text-white shadow-black/40"
                      : "bg-white/70 hover:bg-white/90 border border-black/10 text-zinc-800 hover:text-black shadow-zinc-900/10"
                  }`}
                >
                  <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
              ) : subTab === "home" ? (
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== "undefined" && window.innerWidth < 640) {
                      setSubTab("playlists");
                      setSelectedLocalPlaylist(null);
                      setIsViewingLiked(false);
                    } else {
                      musicConnect.setShowConnectModal(false);
                      setDesktopRightPanelMode((prev) => (prev === "library" ? null : "library"));
                    }
                  }}
                  title={desktopRightPanelMode === "library" ? "Tutup Koleksi Kamu" : "Koleksi Kamu"}
                  aria-label="Koleksi Kamu"
                  className={`relative flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full backdrop-blur-md transition-all cursor-pointer shrink-0 shadow-sm hover:scale-105 active:scale-95 ${
                    desktopRightPanelMode === "library"
                      ? isDark
                        ? "bg-white text-black hover:bg-zinc-200 shadow-white/10"
                        : "bg-black text-white hover:bg-zinc-800 shadow-black/10"
                      : isDark
                      ? "bg-zinc-900/60 hover:bg-zinc-800/80 border border-white/10 text-zinc-200 hover:text-white shadow-black/40"
                      : "bg-white/70 hover:bg-white/90 border border-black/10 text-zinc-800 hover:text-black shadow-zinc-900/10"
                  }`}
                >
                  <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018M21 16c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018" />
                  </svg>
                  {likedSongs.length > 0 && (
                    <span className={`absolute -top-0.5 -right-0.5 min-w-[18px] h-4.5 px-1 rounded-full text-[10px] font-bold flex items-center justify-center shadow-xs ${
                      desktopRightPanelMode === "library"
                        ? isDark ? "bg-black text-white" : "bg-white text-black"
                        : isDark ? "bg-white text-black" : "bg-black text-white"
                    }`}>
                      {likedSongs.length}
                    </span>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSubTab("home");
                    setSelectedArtist(null);
                    setSelectedAlbum(null);
                    setIsViewingLiked(false);
                    setSelectedLocalPlaylist(null);
                  }}
                  title="Kembali ke Musik"
                  aria-label="Kembali ke Musik"
                  className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full backdrop-blur-md transition-all cursor-pointer shrink-0 shadow-sm hover:scale-105 active:scale-95 ${
                    isDark
                      ? "bg-white text-black hover:bg-zinc-200 shadow-white/10"
                      : "bg-black text-white hover:bg-zinc-800 shadow-black/10"
                  }`}
                >
                  <svg className="w-5 h-5 sm:w-6 sm:h-6 fill-current" viewBox="0 0 24 24">
                    <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z" />
                  </svg>
                </button>
              )}

              {/* ─── RADIO POPUP / DROPDOWN OPTIONS ─────────────────────────── */}
              {isRadioMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40 cursor-default"
                    onClick={() => setIsRadioMenuOpen(false)}
                  />
                  <div
                    className={`absolute right-0 top-full mt-2 w-72 sm:w-80 max-h-[80vh] overflow-y-auto rounded-2xl p-2.5 shadow-2xl z-50 border backdrop-blur-2xl animate-in fade-in-0 zoom-in-95 duration-150 ${
                      isDark
                        ? "bg-zinc-950/95 border-white/15 text-white shadow-black/80"
                        : "bg-white/95 border-black/10 text-zinc-900 shadow-zinc-900/20"
                    }`}
                  >
                    {/* Popover Header */}
                    <div className="px-2.5 py-2 border-b border-white/5 dark:border-white/5 flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full animate-pulse ${isDark ? "bg-white" : "bg-black"}`} />
                          <h4 className="text-xs sm:text-sm font-bold tracking-tight">Siaran Radio 24/7</h4>
                        </div>
                        <p className={`text-[11px] mt-0.5 ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                          Pilih siaran musik populer langsung
                        </p>
                      </div>
                      {currentTrack?.isLiveRadio && (
                        <span className={`text-[9px] px-2 py-0.5 rounded-full font-mono font-bold uppercase tracking-wider ${
                          isDark ? "bg-white/10 text-zinc-200 border border-white/10" : "bg-zinc-100 text-zinc-800 border border-zinc-200"
                        }`}>
                          ON AIR
                        </span>
                      )}
                    </div>

                    {/* Radio Station Options */}
                    <div className="mt-1.5 space-y-1">
                      {POPULAR_RADIO_STATIONS.map((station) => {
                        const isCurrent = currentTrack?.id === `radio:${station.id}`;
                        const isStationPlaying = isCurrent && isPlaying;

                        return (
                          <button
                            key={`dropdown-station-${station.id}`}
                            type="button"
                            onClick={() => {
                              playRadioStation(station);
                              setIsRadioMenuOpen(false);
                            }}
                            className={`w-full flex items-center gap-2.5 p-2 rounded-xl text-left transition-all cursor-pointer ${
                              isCurrent
                                ? isDark
                                  ? "bg-white/15 text-white font-semibold"
                                  : "bg-black/10 text-black font-semibold"
                                : isDark
                                ? "hover:bg-white/5 text-zinc-300 hover:text-white"
                                : "hover:bg-zinc-100 text-zinc-700 hover:text-black"
                            }`}
                          >
                            <div className="relative w-9 h-9 rounded-lg overflow-hidden shrink-0 bg-zinc-900">
                              <img
                                src={station.artworkUrl}
                                alt={station.name}
                                className="w-full h-full object-cover"
                              />
                              {isStationPlaying && (
                                <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                                  <span className="flex items-end gap-0.5 h-3">
                                    <span className="w-0.5 bg-white rounded-full animate-bounce h-3" />
                                    <span className="w-0.5 bg-white rounded-full animate-bounce h-2" style={{ animationDelay: "0.15s" }} />
                                    <span className="w-0.5 bg-white rounded-full animate-bounce h-3.5" style={{ animationDelay: "0.3s" }} />
                                  </span>
                                </div>
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold truncate leading-tight">
                                {station.name}
                              </p>
                              <p className={`text-[10px] truncate mt-0.5 ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                                {station.genre}
                              </p>
                            </div>

                            <div className="shrink-0">
                              {isStationPlaying ? (
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  isDark ? "bg-white text-black" : "bg-black text-white"
                                }`}>
                                  Memutar
                                </span>
                              ) : isCurrent ? (
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                                  isDark ? "bg-white/10 text-zinc-300" : "bg-zinc-200 text-zinc-700"
                                }`}>
                                  Jeda
                                </span>
                              ) : (
                                <svg className="w-4 h-4 opacity-50 group-hover:opacity-100" fill="currentColor" viewBox="0 0 24 24">
                                  <polygon points="6 4, 18 12, 6 20" />
                                </svg>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Current Playing Radio Info & Stop/Play Action */}
                    {currentTrack?.isLiveRadio && (
                      <div className="mt-2 pt-2 border-t border-white/5 dark:border-white/5 flex items-center justify-between px-1">
                        <div className="min-w-0 flex-1 pr-2">
                          <p className="text-[10px] text-zinc-400 truncate">
                            {activeTrack?.title || currentTrack.title}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => togglePlayPause()}
                          className={`text-xs font-semibold px-2.5 py-1 rounded-lg transition cursor-pointer shrink-0 ${
                            isDark ? "bg-white/10 hover:bg-white/20 text-white" : "bg-zinc-100 hover:bg-zinc-200 text-black"
                          }`}
                        >
                          {isPlaying ? "Hentikan" : "Lanjutkan"}
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </header>

          {/* ─── MAIN FULL-WIDTH CONTENT AREA ─────────────────────────────────── */}
          <main
            className={`flex-1 flex flex-col min-h-0 overflow-y-auto overscroll-contain bg-transparent ${
              searchQuery.trim() || subTab === "playlists" || subTab === "radio" || selectedArtist || selectedAlbum || showLyrics
                ? "pb-8 sm:pb-10"
                : "pb-0"
            }`}
          >
        {showLyrics ? (
          <div className="w-full max-w-4xl mx-auto flex-1 flex flex-col px-4 sm:px-8 py-3 sm:py-6 h-full min-h-0 relative animate-in fade-in-0 duration-200">
            {/* Top Bar inside Lyrics: Clean Track Meta */}
            <div className="flex items-center gap-3.5 pb-4 border-b border-white/5 dark:border-white/5 shrink-0">
              {currentTrack?.artworkUrl ? (
                <img
                  src={currentTrack.artworkUrl}
                  alt={currentTrack.title}
                  className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover shrink-0 shadow-md"
                />
              ) : (
                <div
                  className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl shrink-0 flex items-center justify-center ${
                    isDark ? "bg-zinc-800 text-zinc-400" : "bg-zinc-200 text-zinc-500"
                  }`}
                >
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018M21 16c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018" />
                  </svg>
                </div>
              )}
              <div className="min-w-0 flex-1">
                <h3 className="font-extrabold text-sm sm:text-base truncate">
                  {currentTrack?.title || "Tidak ada lagu yang dipilih"}
                </h3>
                <p className="text-xs text-zinc-400 truncate">
                  {currentTrack ? (
                    currentTrack.artistNames.map((name, i) => (
                      <span key={`${name}-${i}`}>
                        {i > 0 && ", "}
                        <span
                          onClick={() => {
                            setShowLyrics(false);
                            openArtistProfile(name);
                          }}
                          className="hover:underline hover:text-white transition cursor-pointer"
                          title={`Lihat profil ${name}`}
                        >
                          {name}
                        </span>
                      </span>
                    ))
                  ) : (
                    "Artis"
                  )}
                </p>
              </div>
            </div>

            {/* Lyrics Content Body (Spotify format: left-aligned with focal autoscroll) */}
            <div
              ref={lyricsContainerRef}
              onScroll={handleLyricsScroll}
              className="flex-1 overflow-y-auto min-h-0 py-24 sm:py-36 px-4 sm:px-12 space-y-3 sm:space-y-4 text-left scroll-smooth relative select-none"
            >
              {/* State 1: Loading */}
              {isLoadingLyrics && (
                <div className="py-12 flex flex-col items-center justify-center space-y-4 animate-pulse">
                  <div className="h-5 bg-zinc-700/30 dark:bg-zinc-700/30 rounded-full w-2/5" />
                  <div className="h-6 bg-zinc-700/40 dark:bg-zinc-700/40 rounded-full w-3/5" />
                  <div className="h-5 bg-zinc-700/30 dark:bg-zinc-700/30 rounded-full w-1/2" />
                  <div className="h-7 bg-zinc-700/50 dark:bg-zinc-700/50 rounded-full w-4/5" />
                  <div className="h-5 bg-zinc-700/30 dark:bg-zinc-700/30 rounded-full w-3/5" />
                  <div className="h-6 bg-zinc-700/40 dark:bg-zinc-700/40 rounded-full w-2/3" />
                  <div className="h-5 bg-zinc-700/30 dark:bg-zinc-700/30 rounded-full w-1/3" />
                </div>
              )}

              {/* State 2: Instrumental */}
              {!isLoadingLyrics && lyricsData?.instrumental && (
                <div className="py-20 flex flex-col items-center justify-center text-center space-y-3">
                  <div
                    className={`w-14 h-14 rounded-full flex items-center justify-center ${
                      isDark ? "bg-zinc-800/80 text-zinc-300" : "bg-zinc-200 text-zinc-600"
                    }`}
                  >
                    <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018M21 16c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018" />
                    </svg>
                  </div>
                  <h4 className="text-lg font-bold">Lagu Instrumental</h4>
                  <p className="text-xs text-zinc-400 max-w-sm">
                    Trek ini dikonfirmasi sebagai instrumental dan tidak mengandung vokal atau lirik.
                  </p>
                </div>
              )}

              {/* State 3: Error or Not Found */}
              {!isLoadingLyrics && !lyricsData?.instrumental && (lyricsError || (!lyricsData?.synced && !lyricsData?.plainText)) && (
                <div className="py-20 flex flex-col items-center justify-center text-center space-y-3">
                  <div
                    className={`w-14 h-14 rounded-full flex items-center justify-center ${
                      isDark ? "bg-zinc-800/80 text-zinc-400" : "bg-zinc-200 text-zinc-500"
                    }`}
                  >
                    <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <h4 className="text-base sm:text-lg font-bold">
                    {lyricsError || "Lirik Belum Tersedia"}
                  </h4>
                  <p className="text-xs text-zinc-400 max-w-sm">
                    Lirik untuk lagu ini belum ditemukan di database LRCLIB.
                  </p>
                  {currentTrack && (
                    <button
                      type="button"
                      onClick={() => fetchLyricsForTrack(currentTrack)}
                      className={`mt-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                        isDark ? "bg-white text-black hover:bg-zinc-200" : "bg-black text-white hover:bg-zinc-800"
                      }`}
                    >
                      Coba Cari Ulang
                    </button>
                  )}
                </div>
              )}

              {/* State 4: Synchronized Lyrics (Spotify Format: Left-aligned, bold, punchy, smooth fade) */}
              {!isLoadingLyrics && lyricsData?.synced && lyricsData.lines && lyricsData.lines.length > 0 && (
                lyricsData.lines.map((line, idx) => {
                  const isActive = activeLyricIndex === idx;
                  const isPast = activeLyricIndex > idx;
                  return (
                    <div
                      key={`${line.time}-${idx}`}
                      ref={isActive ? activeLineRef : null}
                      onClick={() => seekToLyric(line.time)}
                      className={`cursor-pointer transition-all duration-300 py-2 sm:py-3 px-2 sm:px-3 rounded-xl select-none text-left max-w-3xl mx-auto origin-left ${
                        isActive
                          ? isDark
                            ? "text-white opacity-100 font-extrabold text-3xl sm:text-4xl lg:text-[40px] leading-snug drop-shadow-[0_2px_14px_rgba(255,255,255,0.25)] scale-[1.01]"
                            : "text-zinc-950 opacity-100 font-extrabold text-3xl sm:text-4xl lg:text-[40px] leading-snug drop-shadow-[0_2px_10px_rgba(0,0,0,0.1)] scale-[1.01]"
                          : isPast
                          ? isDark
                            ? "text-zinc-500 opacity-40 hover:opacity-80 hover:text-zinc-300 font-bold text-2xl sm:text-3xl lg:text-[32px] leading-snug"
                            : "text-zinc-400 opacity-45 hover:opacity-85 hover:text-zinc-700 font-bold text-2xl sm:text-3xl lg:text-[32px] leading-snug"
                          : isDark
                          ? "text-zinc-400 opacity-45 hover:opacity-85 hover:text-zinc-200 font-bold text-2xl sm:text-3xl lg:text-[32px] leading-snug"
                          : "text-zinc-500 opacity-50 hover:opacity-90 hover:text-zinc-800 font-bold text-2xl sm:text-3xl lg:text-[32px] leading-snug"
                      }`}
                      title={`Lompat ke ${Math.floor(line.time / 60)}:${String(Math.floor(line.time % 60)).padStart(2, "0")}`}
                    >
                      {line.text}
                    </div>
                  );
                })
              )}

              {/* State 5: Plain / Unsynced Lyrics */}
              {!isLoadingLyrics && !lyricsData?.synced && lyricsData?.plainText && (
                <div className="py-6 max-w-3xl mx-auto text-left space-y-4">
                  <div
                    className={`p-3 rounded-2xl text-xs inline-block mb-4 ${
                      isDark ? "bg-zinc-800/60 text-zinc-300" : "bg-zinc-100 text-zinc-600"
                    }`}
                  >
                    Lirik ini belum memiliki timestamp sinkronisasi berjalan dari LRCLIB.
                  </div>
                  {lyricsData.plainText.split("\n").map((line: string, i: number) => (
                    <p
                      key={i}
                      className={`text-xl sm:text-3xl font-bold tracking-tight leading-relaxed ${
                        line.trim() === "" ? "h-4" : isDark ? "text-zinc-300" : "text-zinc-700"
                      }`}
                    >
                      {line}
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="px-3.5 sm:px-8 flex-1 flex flex-col py-4 sm:py-6">
          {/* ─── TAB 1: MUSIK / SEARCH / ARTIST / ALBUM ───────── */}
          {subTab === "home" && (
            selectedAlbum ? (
              renderAlbumDetailView()
            ) : selectedArtist ? (
              renderArtistProfileView()
            ) : isLoadingArtist ? (
              <div className="w-full max-w-4xl mx-auto py-16 flex flex-col items-center justify-center space-y-4 animate-pulse">
                <div className="w-28 h-28 rounded-full bg-zinc-800/80" />
                <div className="h-6 w-48 bg-zinc-800/80 rounded-full" />
                <div className="h-4 w-32 bg-zinc-800/50 rounded-full" />
                <p className="text-xs text-zinc-500 pt-2 font-medium">Memuat profil artis dari Spotify...</p>
              </div>
            ) : isLoadingAlbum ? (
              <div className="w-full max-w-4xl mx-auto py-16 flex flex-col items-center justify-center space-y-4 animate-pulse">
                <div className="w-32 h-32 rounded-2xl bg-zinc-800/80" />
                <div className="h-6 w-52 bg-zinc-800/80 rounded-full" />
                <div className="h-4 w-36 bg-zinc-800/50 rounded-full" />
                <p className="text-xs text-zinc-500 pt-2 font-medium">Memuat album dari Spotify...</p>
              </div>
            ) : artistError ? (
              <div className="w-full max-w-md mx-auto py-16 text-center space-y-4">
                <div className="w-16 h-16 mx-auto rounded-full bg-zinc-800/80 border border-white/10 flex items-center justify-center text-zinc-400">
                  <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
                <p className="text-sm text-zinc-300 font-medium">{artistError}</p>
                <button
                  type="button"
                  onClick={() => setArtistError(null)}
                  className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs text-white font-medium transition cursor-pointer"
                >
                  Kembali ke Beranda
                </button>
              </div>
            ) : albumError ? (
              <div className="w-full max-w-md mx-auto py-16 text-center space-y-4">
                <div className="w-16 h-16 mx-auto rounded-full bg-zinc-800/80 border border-white/10 flex items-center justify-center text-zinc-400">
                  <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
                <p className="text-sm text-zinc-300 font-medium">{albumError}</p>
                <button
                  type="button"
                  onClick={() => setAlbumError(null)}
                  className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs text-white font-medium transition cursor-pointer"
                >
                  Kembali ke Beranda
                </button>
              </div>
            ) : (
            <div
              className={`w-full max-w-4xl mx-auto flex-1 flex flex-col ${
                !searchQuery.trim()
                  ? "pt-1 pb-8 sm:pb-12"
                  : "pt-2"
              }`}
            >
              {/* Initial Hero: Avatar & Greeting (Visible ONLY when search box is empty) */}
              {/* Initial Hero: Headset Icon & Greeting (Visible ONLY when search box is empty) */}
              {!searchQuery.trim() && (
                <div className="flex flex-col items-center justify-center text-center mb-4 sm:mb-5 px-3 sm:px-4 animate-in fade-in-0 duration-200">
                  {/* Clean Living Headset Icon (Pure icon without background box or glow) */}
                  <div className="relative mb-3.5 sm:mb-4 flex items-center justify-center">
                    <svg
                      className={`w-9 h-9 sm:w-10 sm:h-10 transition-transform duration-300 animate-usick-breath hover:scale-105 ${
                        isDark ? "text-white" : "text-zinc-900"
                      }`}
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.85}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      {/* Headband arch */}
                      <path d="M3 14v-3a9 9 0 0 1 18 0v3" />
                      {/* Right Earpad */}
                      <path
                        d="M21 16a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3v5z"
                        fill="currentColor"
                        className="opacity-90"
                      />
                      {/* Left Earpad */}
                      <path
                        d="M3 16a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3v5z"
                        fill="currentColor"
                        className="opacity-90"
                      />
                      {/* Subtle living audio wave arc under the headband */}
                      <path d="M9 12.5a3 3 0 0 1 6 0" strokeWidth={1.5} opacity={0.65} />
                    </svg>
                  </div>

                  {/* Headline */}
                  <h1 className={`text-2xl sm:text-4xl font-extrabold tracking-tight ${isDark ? "text-white" : "text-zinc-900"}`}>
                    Mau dengar apa hari ini{userName ? `, ${userName}` : ""}?
                  </h1>
                  <p className={`mt-2 mb-2 text-xs sm:text-sm font-medium max-w-md px-2 ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                    Ketik judul lagu, musisi, atau genre untuk memutar musik langsung.
                  </p>
                </div>
              )}

              {/* PERSISTENT SINGLE CHAT BOX (Never unmounts, preserves focus seamlessly) */}
              <div className="w-full max-w-2xl mx-auto py-1">
                {renderSearchChatBox()}
              </div>

              {/* Lower Section: Recommendations & Tracks (When empty) OR Results & Tracks (When typed) */}
              {!searchQuery.trim() ? (
                <div className="space-y-6 sm:space-y-8 w-full mt-1 sm:mt-2">
                  {/* ─── 24/7 LIVE RADIO SHOWCASE (Zero API Rate Limit) ─── */}
                  <div className="space-y-3.5 pt-1">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="relative flex h-2.5 w-2.5">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-zinc-400 opacity-50" />
                          <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${isDark ? "bg-white" : "bg-black"}`} />
                        </span>
                        <h3 className={`text-base sm:text-lg font-bold tracking-tight ${isDark ? "text-white" : "text-zinc-900"}`}>
                          Radio Siaran Populer 24/7
                        </h3>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                          isDark ? "bg-white/10 text-zinc-200 border border-white/15" : "bg-zinc-100 text-zinc-800 border border-zinc-200"
                        }`}>
                          Live
                        </span>
                      </div>
                    </div>

                    {/* Quick Radio Station Cards Grid (2 cols mobile, 3 cols desktop) */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
                      {POPULAR_RADIO_STATIONS.slice(0, 6).map((station) => {
                        const isCurrent = currentTrack?.id === `radio:${station.id}`;
                        const isStationPlaying = isCurrent && isPlaying;

                        return (
                          <div
                            key={`home-radio-${station.id}`}
                            onClick={() => playRadioStation(station)}
                            className={`group relative flex items-center gap-2 sm:gap-2.5 p-1.5 sm:p-2 pr-2.5 sm:pr-3 rounded-xl sm:rounded-2xl transition-colors cursor-pointer overflow-hidden border ${
                              isCurrent
                                ? isDark
                                  ? "bg-white/10 border-white/30 shadow-md ring-1 ring-white/20"
                                  : "bg-black/5 border-black/20 shadow-xs ring-1 ring-black/10"
                                : isDark
                                ? "bg-zinc-900/50 hover:bg-zinc-800/80 border-white/5 hover:border-white/10"
                                : "bg-white/80 hover:bg-white border-black/5 hover:border-black/10 shadow-xs"
                            }`}
                          >
                            {/* Artwork with Live Dot */}
                            <div className="relative w-11 h-11 sm:w-13 sm:h-13 rounded-lg sm:rounded-xl overflow-hidden shrink-0 bg-zinc-900 shadow-xs">
                              <img
                                src={station.artworkUrl}
                                alt={station.name}
                                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                              <div className="absolute inset-0 bg-black/20" />
                              <span className="absolute top-1 left-1 w-2 h-2 rounded-full bg-white shadow-xs animate-pulse" />
                              {isStationPlaying && (
                                <div className="absolute inset-0 bg-black/50 flex items-center justify-center backdrop-blur-xs">
                                  <span className="flex items-end gap-0.5 h-3">
                                    <span className="w-0.5 bg-white rounded-full animate-bounce h-3" />
                                    <span className="w-0.5 bg-white rounded-full animate-bounce h-2" style={{ animationDelay: "0.15s" }} />
                                    <span className="w-0.5 bg-white rounded-full animate-bounce h-3.5" style={{ animationDelay: "0.3s" }} />
                                  </span>
                                </div>
                              )}
                            </div>

                            {/* Meta */}
                            <div className="min-w-0 flex-1">
                              <p className={`text-xs sm:text-sm font-semibold truncate ${
                                isCurrent
                                  ? isDark
                                    ? "text-white font-bold underline decoration-white/40 underline-offset-2"
                                    : "text-black font-bold underline decoration-black/40 underline-offset-2"
                                  : isDark ? "text-zinc-100" : "text-zinc-900"
                              }`}>
                                {station.name}
                              </p>
                              <p className="text-[10px] sm:text-xs text-zinc-400 truncate mt-0.5">
                                {station.genre}
                              </p>
                            </div>

                            {/* Play / Pause button icon on hover/tap */}
                            <div className="shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  playRadioStation(station);
                                }}
                                className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition active:scale-90 ${
                                  isStationPlaying
                                    ? isDark
                                      ? "bg-white text-black shadow-sm"
                                      : "bg-black text-white shadow-sm"
                                    : isDark
                                    ? "bg-white/10 hover:bg-white text-white hover:text-black"
                                    : "bg-black/10 hover:bg-black text-black hover:text-white"
                                }`}
                                title={isStationPlaying ? "Jeda siaran" : "Putar siaran langsung"}
                              >
                                {isStationPlaying ? (
                                  <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                                    <path d="M6 4h4v16H6z M14 4h4v16h-4z" />
                                  </svg>
                                ) : (
                                  <svg className="w-3.5 h-3.5 fill-current ml-0.5" viewBox="0 0 24 24">
                                    <polygon points="6 4, 18 12, 6 20" />
                                  </svg>
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* ─── SPOTIFY / APPLE MUSIC DISCOVER HOME (Clean One Mind Theme) ─── */}
                  <div className="space-y-3.5 pt-1">
                    {/* Clean Headline: Direkomendasikan untuk anda */}
                    <div>
                      <h3 className={`text-base sm:text-lg font-bold tracking-tight ${isDark ? "text-white" : "text-zinc-900"}`}>
                        Direkomendasikan untuk anda
                      </h3>
                    </div>

                    {/* Quick Picks Cards Grid (2 cols mobile, 3 cols tablet/desktop) */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
                      {discoverTracks.slice(0, 6).map((track) => {
                        const isCurrent = currentTrack?.id === track.id;
                        const isTrackPlaying = isCurrent && isPlaying;
                        const isSaved = isTrackSaved(track);

                        return (
                          <div
                            key={`quick-pick-${track.id}`}
                            onClick={() => playTrack(track)}
                            onPointerDown={() => prefetchTrackAudio(track)}
                            className={`group relative flex items-center gap-2 sm:gap-2.5 p-1.5 sm:p-2 pr-2.5 sm:pr-3 rounded-xl sm:rounded-2xl transition-colors cursor-pointer overflow-hidden border ${
                              isCurrent
                                ? isDark
                                  ? "bg-white/15 border-white/25 shadow-md"
                                  : "bg-black/10 border-black/20 shadow-xs"
                                : isDark
                                ? "bg-zinc-900/50 hover:bg-zinc-800/80 border-white/5 hover:border-white/10"
                                : "bg-white/80 hover:bg-white border-black/5 hover:border-black/10 shadow-xs"
                            }`}
                          >
                            {/* Artwork */}
                            <div className="relative w-11 h-11 sm:w-13 sm:h-13 rounded-lg sm:rounded-xl overflow-hidden shrink-0 bg-zinc-800 shadow-xs flex items-center justify-center text-zinc-500">
                              <svg className="w-5 h-5 absolute" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018M21 16c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018" />
                              </svg>
                              {track.artworkUrl && (
                                <img
                                  src={track.artworkUrl}
                                  alt={track.title}
                                  className="relative z-1 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                                  onError={(e) => {
                                    (e.target as HTMLImageElement).style.opacity = "0";
                                  }}
                                />
                              )}
                              {/* Playing badge on art */}
                              {isTrackPlaying && (
                                <div className="absolute inset-0 z-2 bg-black/40 flex items-center justify-center backdrop-blur-xs">
                                  <span className="flex items-end gap-0.5 h-3">
                                    <span className="w-0.5 bg-white rounded-full animate-bounce h-3" />
                                    <span className="w-0.5 bg-white rounded-full animate-bounce h-2" style={{ animationDelay: "0.2s" }} />
                                    <span className="w-0.5 bg-white rounded-full animate-bounce h-3.5" style={{ animationDelay: "0.4s" }} />
                                  </span>
                                </div>
                              )}
                            </div>

                            {/* Meta */}
                            <div className="min-w-0 flex-1">
                              <p className={`text-xs sm:text-sm font-semibold truncate ${
                                isCurrent ? "text-white font-bold" : isDark ? "text-zinc-100" : "text-zinc-900"
                              }`}>
                                {track.title}
                              </p>
                              <p className="text-[10px] sm:text-xs text-zinc-400 truncate mt-0.5">
                                {track.artistNames.join(", ")}
                              </p>
                            </div>

                            {/* Card Actions: Add to Playlist / Suka (+) */}
                            <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={(e) => handleOpenAddToPlaylist(track, e)}
                                className={`p-1.5 rounded-lg transition cursor-pointer active:scale-90 ${
                                  isSaved
                                    ? isDark
                                      ? "text-white hover:bg-white/10"
                                      : "text-black hover:bg-black/5"
                                    : isDark
                                    ? "text-zinc-200 hover:text-white hover:bg-white/10"
                                    : "text-zinc-700 hover:text-black hover:bg-black/5"
                                }`}
                                title={isSaved ? "Tersimpan di Koleksi (Klik untuk kelola)" : "Tambahkan ke Playlist / Suka"}
                                aria-label={isSaved ? "Tersimpan di Koleksi" : "Tambahkan ke Playlist / Suka"}
                              >
                                {isSaved ? (
                                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                                    <path
                                      fillRule="evenodd"
                                      d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15-5-5 1.41-1.41L11 14.17l7.59-7.59L20 8l-9 9z"
                                      clipRule="evenodd"
                                    />
                                  </svg>
                                ) : (
                                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                                    <circle cx="12" cy="12" r="9" strokeWidth={1.85} />
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v8m-4-4h8" />
                                  </svg>
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Full Track List directly below */}
                    <div className="pt-2">
                      {renderTrackTable(discoverTracks.slice(6), {
                        emptyMessage: "Tidak ada lagu yang ditemukan.",
                      })}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 pt-2 pb-8 w-full">
                  {/* Results Header Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-b border-zinc-800/40 pb-3">
                    <div>
                      <h2 className="text-base sm:text-lg font-bold tracking-tight">
                        Hasil: &quot;{searchQuery}&quot;
                      </h2>
                      <p className="text-xs text-zinc-500">
                        {isSearching
                          ? "Mencari musik dari katalog Spotify..."
                          : `${tracks.length} lagu siap diputar`}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleResetToNewSearch}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                          isDark
                            ? "border-zinc-800 bg-zinc-900/80 text-zinc-400 hover:text-white hover:bg-zinc-800"
                            : "border-zinc-200 bg-white text-zinc-600 hover:text-black hover:bg-zinc-100"
                        }`}
                      >
                        Bersihkan
                      </button>

                      {tracks.length > 0 && (
                        <button
                          onClick={() => playAllTracks(tracks)}
                          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-black font-bold text-xs hover:bg-zinc-200 transition cursor-pointer shadow-md"
                        >
                          <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                            <polygon points="6 4, 18 12, 6 20" />
                          </svg>
                          <span>Putar Semua ({tracks.length})</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Loading Indicator (only when list is empty) */}
                  {isSearching && tracks.length === 0 && (
                    <div className="flex items-center gap-2 py-8 justify-center text-xs text-zinc-400">
                      <span className="w-2 h-2 rounded-full bg-zinc-400 animate-ping" />
                      <span>Mengambil daftar lagu Spotify...</span>
                    </div>
                  )}

                  {/* Error Notice */}
                  {searchError && (
                    <div
                      className={`py-3 px-4 rounded-2xl border text-xs text-center ${
                        isDark ? "bg-zinc-900 border-zinc-800 text-zinc-300" : "bg-zinc-100 border-zinc-200 text-zinc-700"
                      }`}
                    >
                      {searchError}
                    </div>
                  )}

                  {/* Artists Section in Search Results */}
                  {artists.length > 0 && (
                    <div className="space-y-3 pb-2 pt-1">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                          Artis
                        </h3>
                        <span className="text-xs text-zinc-500">
                          {artists.length} ditemukan
                        </span>
                      </div>
                      <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-none">
                        {artists.map((art) => (
                          <button
                            key={art.id}
                            type="button"
                            onClick={() => openArtistProfile(art.providerItemId || art.title)}
                            className={`flex flex-col items-center p-3 rounded-2xl border transition-colors cursor-pointer group shrink-0 w-28 text-center ${
                              isDark
                                ? "bg-zinc-900/60 border-zinc-800/80 hover:bg-zinc-800/90 hover:border-zinc-700"
                                : "bg-zinc-50 border-zinc-200 hover:bg-zinc-100"
                            }`}
                          >
                            {art.artworkUrl ? (
                              <img
                                src={art.artworkUrl}
                                alt={art.title}
                                className="w-16 h-16 rounded-full object-cover shadow-sm group-hover:scale-105 transition-transform"
                              />
                            ) : (
                              <div
                                className={`w-16 h-16 rounded-full flex items-center justify-center group-hover:scale-105 transition-transform ${
                                  isDark ? "bg-zinc-800 text-zinc-400" : "bg-zinc-200 text-zinc-500"
                                }`}
                              >
                                <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                </svg>
                              </div>
                            )}
                            <span className={`mt-2 text-xs font-semibold truncate w-full ${isDark ? "text-white" : "text-zinc-900"}`}>
                              {art.title}
                            </span>
                            <span className="text-[10px] text-zinc-500 mt-0.5">Artis</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Song List */}
                  {(!isSearching || tracks.length > 0) && (
                    <div className="space-y-2 pt-1">
                      {artists.length > 0 && (
                        <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                          Lagu
                        </h3>
                      )}
                      {renderTrackTable(tracks)}
                    </div>
                  )}
                </div>
              )}
            </div>
            )
          )}

          {/* ─── TAB 3: PLAYLISTS ───────────────────────────────────────────── */}
          {subTab === "playlists" && (
            <div className="space-y-6 animate-in fade-in-0 duration-200">
              {/* Mode A: Viewing Liked Songs */}
              {isViewingLiked && (() => {
                const likedTotalMs = likedSongs.reduce((acc, t) => acc + (t.durationMs || 210000), 0);
                const likedMnt = Math.floor(likedTotalMs / 60000);
                const likedSec = Math.floor((likedTotalMs % 60000) / 1000);
                const filteredLikedSongs = playlistSearchQuery.trim()
                  ? likedSongs.filter(
                      (t) =>
                        t.title.toLowerCase().includes(playlistSearchQuery.toLowerCase()) ||
                        t.artistNames.some((a) => a.toLowerCase().includes(playlistSearchQuery.toLowerCase())) ||
                        (t.albumTitle && t.albumTitle.toLowerCase().includes(playlistSearchQuery.toLowerCase()))
                    )
                  : likedSongs;

                return (
                  <div className="space-y-4 w-full max-w-6xl mx-auto pb-8">
                    {/* Top Bar with Back Button */}
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          setIsViewingLiked(false);
                          if (typeof window !== "undefined" && window.innerWidth >= 640) {
                            setSubTab("home");
                          }
                        }}
                        className={`p-2 rounded-full backdrop-blur-md transition cursor-pointer shrink-0 ${
                          isDark ? "bg-black/40 hover:bg-black/60 text-white" : "bg-white/80 hover:bg-white text-black shadow-sm"
                        }`}
                        title={typeof window !== "undefined" && window.innerWidth >= 640 ? "Kembali ke Beranda" : "Kembali"}
                        aria-label="Kembali"
                      >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                        </svg>
                      </button>
                    </div>

                    {/* Header: Liked Songs Artwork + Details (Spotify Desktop Landscape Style) */}
                    <div className="relative rounded-2xl sm:rounded-3xl p-4 sm:p-6 sm:pb-8 bg-gradient-to-b from-[#371f76]/40 via-zinc-900/40 to-transparent border border-white/5 overflow-hidden">
                      <div className="flex flex-col sm:flex-row sm:items-end gap-5 sm:gap-6">
                        <div className="w-48 h-48 sm:w-52 sm:h-52 md:w-56 md:h-56 lg:w-60 lg:h-60 mx-auto sm:mx-0 rounded-lg overflow-hidden shadow-2xl bg-gradient-to-br from-[#4b2bee] via-[#7343e6] to-[#8d67f5] flex items-center justify-center text-white shrink-0 border border-white/10 select-none">
                          <svg className="w-20 h-20 fill-white" viewBox="0 0 24 24">
                            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                          </svg>
                        </div>

                        <div className="flex-1 min-w-0 flex flex-col justify-end pb-1 text-center sm:text-left">
                          <p className="text-xs sm:text-sm font-bold tracking-wider uppercase text-zinc-300">
                            Playlist Publik
                          </p>
                          <h1 className="text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-black tracking-tight text-white my-1 sm:my-2 truncate">
                            Lagu yang Disukai
                          </h1>
                          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs sm:text-sm text-zinc-300 mt-1">
                            <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                              isDark ? "bg-zinc-800 text-zinc-200 border border-zinc-700" : "bg-zinc-200 text-zinc-800 border border-zinc-300"
                            }`}>
                              {userName ? userName.charAt(0).toUpperCase() : "U"}
                            </div>
                            <span className="font-bold text-white hover:underline truncate">{userName || "Fsic"}</span>
                            <span>•</span>
                            <span>{likedSongs.length} lagu</span>
                            {likedSongs.length > 0 && (
                              <>
                                <span>•</span>
                                <span>
                                  {likedMnt} mnt{likedSec > 0 ? ` ${likedSec} dtk` : ""}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Actions Bar (Spotify Desktop Landscape Style - strictly monochrome / web theme, NO GREEN) */}
                    <div className="flex flex-wrap items-center justify-between gap-4 pt-2 pb-2">
                      <div className="flex items-center gap-3 sm:gap-4 flex-wrap">
                        {/* Big Play Button */}
                        <button
                          type="button"
                          disabled={filteredLikedSongs.length === 0}
                          onClick={() => playAllTracks(filteredLikedSongs)}
                          className={`w-14 h-14 rounded-full flex items-center justify-center shadow-2xl transition cursor-pointer active:scale-95 hover:scale-105 disabled:opacity-40 disabled:cursor-not-allowed shrink-0 ${
                            isDark
                              ? "bg-white text-black hover:bg-zinc-200"
                              : "bg-black text-white hover:bg-zinc-800"
                          }`}
                          title="Putar Semua"
                          aria-label="Putar Semua"
                        >
                          <svg className="w-6 h-6 fill-current translate-x-0.5" viewBox="0 0 24 24">
                            <polygon points="6 4, 18 12, 6 20" />
                          </svg>
                        </button>

                        {/* Shuffle Button */}
                        <button
                          type="button"
                          disabled={filteredLikedSongs.length === 0}
                          onClick={() => {
                            if (filteredLikedSongs.length === 0) return;
                            const shuffled = [...filteredLikedSongs].sort(() => Math.random() - 0.5);
                            playAllTracks(shuffled);
                          }}
                          className={`p-3 rounded-full transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                            isDark ? "text-zinc-400 hover:text-white hover:bg-white/10" : "text-zinc-600 hover:text-black hover:bg-black/5"
                          }`}
                          title="Acak putar lagu disukai"
                          aria-label="Acak putar lagu disukai"
                        >
                          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H4a2 2 0 01-2-2V6a2 2 0 012-2h4m8 0h4a2 2 0 012 2v2m-6 10h6m0 0l-3-3m3 3l-3 3M4 18l16-12" />
                          </svg>
                        </button>

                        {/* Share Button */}
                        <button
                          type="button"
                          onClick={() => {
                            if (typeof navigator !== "undefined" && navigator.clipboard) {
                              navigator.clipboard.writeText(window.location.href);
                              showQueueToast("Tautan lagu disukai disalin ke clipboard!");
                            }
                          }}
                          className={`p-3 rounded-full transition cursor-pointer ${
                            isDark ? "text-zinc-400 hover:text-white hover:bg-white/10" : "text-zinc-600 hover:text-black hover:bg-black/5"
                          }`}
                          title="Bagikan"
                          aria-label="Bagikan"
                        >
                          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                          </svg>
                        </button>

                        {/* Quick Chips */}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSubTab("home");
                              if (chatInputRef.current) {
                                chatInputRef.current.focus();
                              }
                            }}
                            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer shrink-0 ${
                              isDark
                                ? "bg-zinc-800/80 border-zinc-700/80 hover:bg-zinc-700 text-zinc-200 hover:text-white"
                                : "bg-zinc-100 border-zinc-300 hover:bg-zinc-200 text-zinc-800 hover:text-black"
                            }`}
                          >
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                            </svg>
                            <span>Tambahkan</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setShowImportPlaylistModal(true)}
                            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer shrink-0 ${
                              isDark
                                ? "bg-zinc-800/80 border-zinc-700/80 hover:bg-zinc-700 text-zinc-200 hover:text-white"
                                : "bg-zinc-100 border-zinc-300 hover:bg-zinc-200 text-zinc-800 hover:text-black"
                            }`}
                          >
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                            </svg>
                            <span>Import Spotify</span>
                          </button>
                        </div>
                      </div>

                      {/* Right side: Search within playlist & Custom order */}
                      <div className="flex items-center gap-3">
                        {isPlaylistSearchOpen ? (
                          <div className="flex items-center gap-2 bg-zinc-800/80 border border-zinc-700/80 rounded-full px-3 py-1.5 animate-in fade-in-0 duration-150">
                            <svg className="w-3.5 h-3.5 text-zinc-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                            </svg>
                            <input
                              type="text"
                              value={playlistSearchQuery}
                              onChange={(e) => setPlaylistSearchQuery(e.target.value)}
                              placeholder="Cari lagu disukai..."
                              className="bg-transparent text-xs text-white placeholder-zinc-500 focus:outline-none w-36 sm:w-48"
                              autoFocus
                              onBlur={() => {
                                if (!playlistSearchQuery.trim()) setIsPlaylistSearchOpen(false);
                              }}
                            />
                            {playlistSearchQuery && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPlaylistSearchQuery("");
                                  setIsPlaylistSearchOpen(false);
                                }}
                                className="text-zinc-400 hover:text-white text-xs cursor-pointer"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setIsPlaylistSearchOpen(true)}
                            className={`p-2.5 rounded-full transition cursor-pointer ${
                              isDark ? "text-zinc-400 hover:text-white hover:bg-white/10" : "text-zinc-600 hover:text-black hover:bg-black/5"
                            }`}
                            title="Cari lagu"
                            aria-label="Cari lagu"
                          >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                            </svg>
                          </button>
                        )}

                        <div className="hidden sm:flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 transition cursor-pointer px-2 py-1 select-none">
                          <span>Urutan kustom</span>
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h10M4 18h6" />
                          </svg>
                        </div>
                      </div>
                    </div>

                    {renderTrackTable(filteredLikedSongs, {
                      emptyMessage: playlistSearchQuery.trim()
                        ? "Tidak ada lagu yang cocok dengan pencarian."
                        : "Belum ada lagu yang kamu sukai. Klik ikon tambah (+) pada lagu untuk menyimpannya di sini.",
                      showHeader: true,
                    })}
                  </div>
                );
              })()}

              {/* Mode B: Viewing a Specific Custom Playlist */}
              {!isViewingLiked && selectedLocalPlaylist && (() => {
                const plTotalMs = selectedLocalPlaylist.items.reduce((acc, t) => acc + (t.durationMs || 210000), 0);
                const plMnt = Math.floor(plTotalMs / 60000);
                const plSec = Math.floor((plTotalMs % 60000) / 1000);
                const filteredPlaylistItems = playlistSearchQuery.trim()
                  ? selectedLocalPlaylist.items.filter(
                      (t) =>
                        t.title.toLowerCase().includes(playlistSearchQuery.toLowerCase()) ||
                        t.artistNames.some((a) => a.toLowerCase().includes(playlistSearchQuery.toLowerCase())) ||
                        (t.albumTitle && t.albumTitle.toLowerCase().includes(playlistSearchQuery.toLowerCase()))
                    )
                  : selectedLocalPlaylist.items;

                return (
                  <div className="space-y-4 w-full max-w-6xl mx-auto pb-8">
                    {/* Top Bar with Back Button */}
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedLocalPlaylist(null);
                          if (typeof window !== "undefined" && window.innerWidth >= 640) {
                            setSubTab("home");
                          }
                        }}
                        className={`p-2 rounded-full backdrop-blur-md transition cursor-pointer shrink-0 ${
                          isDark ? "bg-black/40 hover:bg-black/60 text-white" : "bg-white/80 hover:bg-white text-black shadow-sm"
                        }`}
                        title={typeof window !== "undefined" && window.innerWidth >= 640 ? "Kembali ke Beranda" : "Kembali"}
                        aria-label="Kembali"
                      >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                        </svg>
                      </button>
                    </div>

                    {/* Header: Collage Artwork + Details (Spotify Desktop Landscape Style) */}
                    <div className="relative rounded-2xl sm:rounded-3xl p-4 sm:p-6 sm:pb-8 bg-gradient-to-b from-zinc-800/50 via-zinc-900/30 to-transparent border border-white/5 overflow-hidden">
                      <div className="flex flex-col sm:flex-row sm:items-end gap-5 sm:gap-6">
                        {/* Big Square Artwork (Collage of 4 covers if >= 4, single cover if > 0, or fallback) */}
                        <div className="w-48 h-48 sm:w-52 sm:h-52 md:w-56 md:h-56 lg:w-60 lg:h-60 mx-auto sm:mx-0 rounded-lg overflow-hidden shadow-2xl shrink-0 border border-white/10 select-none bg-zinc-900">
                          {selectedLocalPlaylist.items.filter((t) => t.artworkUrl).length >= 4 ? (
                            <div className="w-full h-full grid grid-cols-2 grid-rows-2">
                              {selectedLocalPlaylist.items
                                .filter((t) => t.artworkUrl)
                                .slice(0, 4)
                                .map((t, i) => (
                                  <img
                                    key={i}
                                    src={t.artworkUrl}
                                    alt=""
                                    className="w-full h-full object-cover"
                                  />
                                ))}
                            </div>
                          ) : selectedLocalPlaylist.items.find((t) => t.artworkUrl) ? (
                            <img
                              src={selectedLocalPlaylist.items.find((t) => t.artworkUrl)!.artworkUrl}
                              alt={selectedLocalPlaylist.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-zinc-800 to-zinc-900 text-zinc-500">
                              <svg className="w-16 h-16" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018M21 16c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018" />
                              </svg>
                            </div>
                          )}
                        </div>

                        {/* Meta info & Titles */}
                        <div className="flex-1 min-w-0 flex flex-col justify-end pb-1 text-center sm:text-left">
                          <p className="text-xs sm:text-sm font-bold tracking-wider uppercase text-zinc-300">
                            Playlist Publik
                          </p>
                          <h1 className="text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-black tracking-tight text-white my-1 sm:my-2 truncate">
                            {selectedLocalPlaylist.name}
                          </h1>
                          {selectedLocalPlaylist.description && (
                            <p className="text-xs sm:text-sm text-zinc-300 line-clamp-2 mb-2">
                              {selectedLocalPlaylist.description}
                            </p>
                          )}

                          {/* Creator & Stats row */}
                          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs sm:text-sm text-zinc-300 mt-1">
                            <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                              isDark ? "bg-zinc-800 text-zinc-200 border border-zinc-700" : "bg-zinc-200 text-zinc-800 border border-zinc-300"
                            }`}>
                              {userName ? userName.charAt(0).toUpperCase() : "U"}
                            </div>
                            <span className="font-bold text-white hover:underline truncate">{userName || "Fsic"}</span>
                            <span>•</span>
                            <span>{selectedLocalPlaylist.items.length} lagu</span>
                            {selectedLocalPlaylist.items.length > 0 && (
                              <>
                                <span>•</span>
                                <span>
                                  {plMnt} mnt{plSec > 0 ? ` ${plSec} dtk` : ""}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Actions Bar (Spotify Desktop Landscape Style - strictly monochrome / web theme, NO GREEN) */}
                    <div className="flex flex-wrap items-center justify-between gap-4 pt-2 pb-2">
                      <div className="flex items-center gap-3 sm:gap-4 flex-wrap">
                        {/* Big Play button */}
                        <button
                          type="button"
                          disabled={filteredPlaylistItems.length === 0}
                          onClick={() => playAllTracks(filteredPlaylistItems)}
                          className={`w-14 h-14 rounded-full flex items-center justify-center shadow-2xl transition cursor-pointer active:scale-95 hover:scale-105 disabled:opacity-40 disabled:cursor-not-allowed shrink-0 ${
                            isDark
                              ? "bg-white text-black hover:bg-zinc-200"
                              : "bg-black text-white hover:bg-zinc-800"
                          }`}
                          title="Putar Playlist"
                          aria-label="Putar Playlist"
                        >
                          <svg className="w-6 h-6 fill-current translate-x-0.5" viewBox="0 0 24 24">
                            <polygon points="6 4, 18 12, 6 20" />
                          </svg>
                        </button>

                        {/* Shuffle Button */}
                        <button
                          type="button"
                          disabled={filteredPlaylistItems.length === 0}
                          onClick={() => {
                            if (filteredPlaylistItems.length === 0) return;
                            const shuffled = [...filteredPlaylistItems].sort(() => Math.random() - 0.5);
                            playAllTracks(shuffled);
                          }}
                          className={`p-3 rounded-full transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                            isDark ? "text-zinc-400 hover:text-white hover:bg-white/10" : "text-zinc-600 hover:text-black hover:bg-black/5"
                          }`}
                          title="Acak putar playlist"
                          aria-label="Acak putar playlist"
                        >
                          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H4a2 2 0 01-2-2V6a2 2 0 012-2h4m8 0h4a2 2 0 012 2v2m-6 10h6m0 0l-3-3m3 3l-3 3M4 18l16-12" />
                          </svg>
                        </button>

                        {/* Share button */}
                        <button
                          type="button"
                          onClick={() => {
                            if (typeof navigator !== "undefined" && navigator.clipboard) {
                              navigator.clipboard.writeText(window.location.href);
                              showQueueToast("Tautan playlist disalin ke clipboard!");
                            }
                          }}
                          className={`p-3 rounded-full transition cursor-pointer ${
                            isDark ? "text-zinc-400 hover:text-white hover:bg-white/10" : "text-zinc-600 hover:text-black hover:bg-black/5"
                          }`}
                          title="Bagikan Playlist"
                          aria-label="Bagikan Playlist"
                        >
                          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                          </svg>
                        </button>

                        {/* Delete Playlist button */}
                        <button
                          type="button"
                          onClick={() => deletePlaylist(selectedLocalPlaylist.id)}
                          className={`p-3 rounded-full transition cursor-pointer ${
                            isDark ? "text-zinc-400 hover:text-red-400 hover:bg-white/10" : "text-zinc-600 hover:text-red-600 hover:bg-black/5"
                          }`}
                          title="Hapus Playlist"
                          aria-label="Hapus Playlist"
                        >
                          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>

                        {/* Quick Chips */}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSubTab("home");
                              if (chatInputRef.current) {
                                chatInputRef.current.focus();
                              }
                            }}
                            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer shrink-0 ${
                              isDark
                                ? "bg-zinc-800/80 border-zinc-700/80 hover:bg-zinc-700 text-zinc-200 hover:text-white"
                                : "bg-zinc-100 border-zinc-300 hover:bg-zinc-200 text-zinc-800 hover:text-black"
                            }`}
                          >
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                            </svg>
                            <span>Tambahkan</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setShowImportPlaylistModal(true)}
                            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer shrink-0 ${
                              isDark
                                ? "bg-zinc-800/80 border-zinc-700/80 hover:bg-zinc-700 text-zinc-200 hover:text-white"
                                : "bg-zinc-100 border-zinc-300 hover:bg-zinc-200 text-zinc-800 hover:text-black"
                            }`}
                          >
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                            </svg>
                            <span>Import Spotify</span>
                          </button>
                        </div>
                      </div>

                      {/* Right side: Search within playlist & Custom order */}
                      <div className="flex items-center gap-3">
                        {isPlaylistSearchOpen ? (
                          <div className="flex items-center gap-2 bg-zinc-800/80 border border-zinc-700/80 rounded-full px-3 py-1.5 animate-in fade-in-0 duration-150">
                            <svg className="w-3.5 h-3.5 text-zinc-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                            </svg>
                            <input
                              type="text"
                              value={playlistSearchQuery}
                              onChange={(e) => setPlaylistSearchQuery(e.target.value)}
                              placeholder="Cari dalam playlist..."
                              className="bg-transparent text-xs text-white placeholder-zinc-500 focus:outline-none w-36 sm:w-48"
                              autoFocus
                              onBlur={() => {
                                if (!playlistSearchQuery.trim()) setIsPlaylistSearchOpen(false);
                              }}
                            />
                            {playlistSearchQuery && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPlaylistSearchQuery("");
                                  setIsPlaylistSearchOpen(false);
                                }}
                                className="text-zinc-400 hover:text-white text-xs cursor-pointer"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setIsPlaylistSearchOpen(true)}
                            className={`p-2.5 rounded-full transition cursor-pointer ${
                              isDark ? "text-zinc-400 hover:text-white hover:bg-white/10" : "text-zinc-600 hover:text-black hover:bg-black/5"
                            }`}
                            title="Cari dalam playlist"
                            aria-label="Cari dalam playlist"
                          >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                            </svg>
                          </button>
                        )}

                        <div className="hidden sm:flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 transition cursor-pointer px-2 py-1 select-none">
                          <span>Urutan kustom</span>
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h10M4 18h6" />
                          </svg>
                        </div>
                      </div>
                    </div>

                    {/* Track List */}
                    {renderTrackTable(filteredPlaylistItems, {
                      emptyMessage: playlistSearchQuery.trim()
                        ? "Tidak ada lagu yang cocok dengan pencarian."
                        : "Playlist ini masih kosong. Klik 'Tambahkan' untuk mencari dan memasukkan lagu.",
                      showRemoveFromPlaylist: true,
                      onRemoveFromPlaylist: (trackId) => removeTrackFromPlaylist(selectedLocalPlaylist.id, trackId),
                      showHeader: true,
                      playlistDate: selectedLocalPlaylist.createdAt,
                    })}
                  </div>
                );
              })()}

              {/* Mode C: Mobile / Main Playlist Overview (Image 2 Design) - Khusus Mobile */}
              {!isViewingLiked && !selectedLocalPlaylist && (
                <div className="space-y-4 max-w-2xl mx-auto block sm:hidden">
                  {/* Top Bar matching Image 2 */}
                  <div className="flex items-center justify-between gap-3 pt-1 pb-1">
                    <div className="flex items-center gap-3 min-w-0">
                      {/* Back button to return to Home view */}
                      <button
                        type="button"
                        onClick={() => setSubTab("home")}
                        className="p-1.5 -ml-1.5 rounded-full text-zinc-400 hover:text-white transition cursor-pointer"
                        title="Kembali ke Beranda Musik"
                        aria-label="Kembali ke Beranda Musik"
                      >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                        </svg>
                      </button>

                      <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate">
                        Koleksi Kamu
                      </h2>
                    </div>

                    {/* Right actions: Search icon & + Create button */}
                    <div className="flex items-center gap-1.5 shrink-0 relative">
                      <button
                        type="button"
                        onClick={() => setIsLibrarySearchOpen((prev) => !prev)}
                        className={`p-2 rounded-full transition cursor-pointer ${
                          isDark ? "hover:bg-zinc-800 text-zinc-300 hover:text-white" : "hover:bg-zinc-100 text-zinc-700 hover:text-black"
                        }`}
                        title="Cari playlist"
                        aria-label="Cari playlist"
                      >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                      </button>

                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setShowLibraryCreateMenu((prev) => !prev)}
                          className={`p-2 rounded-full transition cursor-pointer ${
                            isDark ? "hover:bg-zinc-800 text-zinc-300 hover:text-white" : "hover:bg-zinc-100 text-zinc-700 hover:text-black"
                          }`}
                          title="Buat playlist baru atau import"
                          aria-label="Buat playlist baru atau import"
                        >
                          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                          </svg>
                        </button>

                        {showLibraryCreateMenu && (
                          <>
                            <div
                              className="fixed inset-0 z-30"
                              onClick={() => setShowLibraryCreateMenu(false)}
                            />
                            <div
                              className={`absolute right-0 top-full mt-2 w-48 rounded-2xl border shadow-2xl py-1.5 z-40 text-left animate-in fade-in-0 zoom-in-95 backdrop-blur-md ${
                                isDark
                                  ? "bg-[#18181b]/95 border-white/15 text-zinc-200"
                                  : "bg-white/95 border-black/10 text-zinc-800"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setShowLibraryCreateMenu(false);
                                  setShowCreatePlaylistModal(true);
                                }}
                                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold transition cursor-pointer ${
                                  isDark ? "hover:bg-white/10 text-zinc-200 hover:text-white" : "hover:bg-black/5 text-zinc-800 hover:text-black"
                                }`}
                              >
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                                </svg>
                                <span>Buat Playlist Baru</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setShowLibraryCreateMenu(false);
                                  setShowImportPlaylistModal(true);
                                }}
                                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold transition cursor-pointer border-t ${
                                  isDark ? "border-white/10 hover:bg-white/10 text-zinc-200 hover:text-white" : "border-black/5 hover:bg-black/5 text-zinc-800 hover:text-black"
                                }`}
                              >
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                                </svg>
                                <span>Import Playlist Spotify</span>
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Inline Search (if active) */}
                  {isLibrarySearchOpen && (
                    <div className="relative">
                      <input
                        type="text"
                        value={librarySearch}
                        onChange={(e) => setLibrarySearch(e.target.value)}
                        onBlur={() => {
                          if (!librarySearch.trim()) {
                            setIsLibrarySearchOpen(false);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            setLibrarySearch("");
                            setIsLibrarySearchOpen(false);
                          }
                        }}
                        placeholder="Cari dalam koleksi kamu..."
                        className={`w-full rounded-xl px-3.5 py-2 text-xs border outline-none ${
                          isDark
                            ? "bg-zinc-900 border-zinc-800 text-white placeholder-zinc-500"
                            : "bg-zinc-100 border-zinc-300 text-zinc-900 placeholder-zinc-400"
                        }`}
                        autoFocus
                      />
                    </div>
                  )}

                  {/* Filter Pills row matching Image 2 */}
                  <div className="flex items-center gap-2 pt-1 pb-1">
                    <button
                      type="button"
                      onClick={() => setLibraryFilter("playlists")}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                        libraryFilter === "playlists"
                          ? isDark ? "bg-zinc-800 text-white" : "bg-black text-white"
                          : isDark ? "bg-zinc-900/60 text-zinc-400 border border-zinc-800" : "bg-zinc-100 text-zinc-600 border border-zinc-200"
                      }`}
                    >
                      Playlist
                    </button>
                    <button
                      type="button"
                      onClick={() => setLibraryFilter("artists")}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                        libraryFilter === "artists"
                          ? isDark ? "bg-zinc-800 text-white" : "bg-black text-white"
                          : isDark ? "bg-zinc-900/60 text-zinc-400 border border-zinc-800" : "bg-zinc-100 text-zinc-600 border border-zinc-200"
                      }`}
                    >
                      Artis
                    </button>
                  </div>

                  {/* Vertical List matching Image 2 */}
                  <div className="space-y-1 pt-1">
                    {/* Item 1: Lagu yang Disukai */}
                    <div
                      onClick={() => setIsViewingLiked(true)}
                      className={`flex items-center gap-3.5 p-2 rounded-2xl transition cursor-pointer group ${
                        isDark ? "hover:bg-zinc-800/50" : "hover:bg-zinc-100"
                      }`}
                    >
                      <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-[#4b2bee] via-[#7343e6] to-[#8d67f5] flex items-center justify-center shrink-0 shadow-md">
                        <svg className="w-6 h-6 text-white fill-white" viewBox="0 0 24 24">
                          <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                        </svg>
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className={`text-sm sm:text-base font-bold truncate ${isDark ? "text-white" : "text-zinc-900"}`}>
                          Lagu yang Disukai
                        </h3>
                        <p className="text-xs text-zinc-400 truncate mt-0.5 flex items-center gap-1.5">
                          <span>📌</span>
                          <span>Playlist</span>
                          <span>•</span>
                          <span>{userName || "Fsic"}</span>
                        </p>
                      </div>
                    </div>

                    {/* Playlist Items */}
                    {localPlaylists
                      .filter((pl) => pl.name.toLowerCase().includes(librarySearch.toLowerCase().trim()))
                      .map((pl) => {
                        const coverImg = pl.items[0]?.artworkUrl;
                        return (
                          <div
                            key={pl.id}
                            onClick={() => setSelectedLocalPlaylist(pl)}
                            className={`flex items-center justify-between gap-3.5 p-2 rounded-2xl transition cursor-pointer group ${
                              isDark ? "hover:bg-zinc-800/50" : "hover:bg-zinc-100"
                            }`}
                          >
                            <div className="flex items-center gap-3.5 min-w-0 flex-1">
                              <div className="w-14 h-14 rounded-xl overflow-hidden bg-zinc-800 shrink-0 flex items-center justify-center border border-zinc-700/50 shadow-xs">
                                {coverImg ? (
                                  <img src={coverImg} alt={pl.name} className="w-full h-full object-cover" />
                                ) : (
                                  <svg className="w-6 h-6 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018M21 16c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018" />
                                  </svg>
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <h3 className={`text-sm sm:text-base font-bold truncate ${isDark ? "text-white" : "text-zinc-900"}`}>
                                  {pl.name}
                                </h3>
                                <p className="text-xs text-zinc-400 truncate mt-0.5">
                                  Playlist • {userName || "Fsic"}
                                </p>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                deletePlaylist(pl.id);
                              }}
                              className={`p-2 rounded-xl opacity-0 group-hover:opacity-100 transition cursor-pointer shrink-0 ${
                                isDark ? "text-zinc-500 hover:text-white hover:bg-white/10" : "text-zinc-400 hover:text-black hover:bg-black/5"
                              }`}
                              title="Hapus Playlist"
                            >
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            </button>
                          </div>
                        );
                      })}

                    {localPlaylists.length === 0 && (
                      <div
                        onClick={() => setShowCreatePlaylistModal(true)}
                        className={`p-6 rounded-2xl border border-dashed text-center space-y-2 cursor-pointer transition ${
                          isDark ? "border-zinc-800 hover:border-zinc-600 bg-zinc-900/30" : "border-zinc-200 hover:border-zinc-400 bg-zinc-50"
                        }`}
                      >
                        <p className="text-xs font-semibold text-zinc-400">Belum ada playlist dibuat</p>
                        <p className="text-[11px] text-zinc-500">Klik di sini atau tombol '+' di atas untuk membuat playlist baru.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ─── TAB 4: LIVE RADIO EXPLORER ─────────────────────────────────── */}
          {subTab === "radio" && renderRadioView()}
        </div>
        )}
      </main>
        </div>

        {/* ─── DESKTOP SPOTIFY-STYLE UNIFIED RIGHT SIDE PANEL ("Koleksi Kamu" OR "Antrean") ────── */}
        {renderDesktopRightSidebar()}

        {/* ─── DESKTOP SPOTIFY-STYLE CONNECT SIDE PANEL ───────────────────────── */}
        {musicConnect.enabled && musicConnect.showConnectModal && (
          <aside
            className={`hidden sm:flex flex-col w-80 lg:w-96 shrink-0 h-full border-l overflow-hidden transition-all duration-300 animate-in slide-in-from-right z-20 select-none ${
              isDark
                ? "bg-[#121215]/95 backdrop-blur-md border-white/10 text-white shadow-[-8px_0_24px_rgba(0,0,0,0.3)]"
                : "bg-[#fafafc]/95 backdrop-blur-md border-black/10 text-zinc-900 shadow-[-8px_0_24px_rgba(0,0,0,0.05)]"
            }`}
          >
            <MusicConnectSidePanel
              isDark={isDark}
              onClose={() => musicConnect.setShowConnectModal(false)}
              localInstanceId={musicConnect.localInstanceId}
              localDeviceName={musicConnect.localDeviceName}
              onRenameLocalDevice={musicConnect.handleRenameLocalDevice}
              sessions={musicConnect.sessions}
              activeSession={musicConnect.activeSession}
              spotifyConnect={musicConnect.spotifyConnect}
              isLoadingDevices={musicConnect.isLoadingDevices}
              isSendingCommand={musicConnect.isSendingCommand}
              commandFeedback={musicConnect.commandFeedback}
              onRefreshDevices={musicConnect.refreshDevices}
              onSendAppCommand={musicConnect.sendAppCommand}
              onTransferAppPlayback={musicConnect.transferAppPlayback}
              onExecuteSpotifyAction={musicConnect.executeSpotifyAction}
              onJamClick={() => {
                musicConnect.refreshDevices(true);
                showQueueToast("Sesi Jam aktif • Perangkat terhubung realtime");
              }}
            />
          </aside>
        )}
      </div>

      {/* ─── PERSISTENT BOTTOM PLAYER (Unified Local & Remote Connect) ──────── */}
      {activeTrack && (
        <footer
          className={`shrink-0 z-30 transition-all relative border-t ${
            isDark
              ? "bg-[#121215] border-white/10 text-white"
              : "bg-[#fafafc] border-black/10 text-zinc-900"
          } pb-[max(0.5rem,calc(env(safe-area-inset-bottom)+0.25rem))]`}
        >
          {/* Autoplay Unlock Banner for iOS / Mobile Safari after Transfer */}
          {musicConnect.autoplayBlockedPrompt && (
            <div
              className={`px-4 py-2 flex items-center justify-between gap-3 text-xs border-b ${
                isDark
                  ? "bg-white/10 border-white/10 text-white"
                  : "bg-black/5 border-black/10 text-zinc-900"
              }`}
            >
              <span className="font-medium truncate">
                Browser memerlukan sentuhan untuk mulai memutar audio di perangkat ini.
              </span>
              <button
                type="button"
                onClick={() => {
                  void musicConnect.unlockAutoplayAndConfirmTransfer();
                }}
                className={`px-3 py-1 rounded-lg font-bold text-xs shrink-0 cursor-pointer transition ${
                  isDark
                    ? "bg-white text-black hover:bg-zinc-200"
                    : "bg-black text-white hover:bg-zinc-800"
                }`}
              >
                Aktifkan Audio
              </button>
            </div>
          )}

          {/* ─── TOP STRIP: "Sedang mendengarkan di [Device Name]" (Matching Image 1 & 2) ─── */}
          {currentListeningDevice && (
            <div
              onClick={() => {
                setDesktopRightPanelMode(null);
                musicConnect.setShowConnectModal(true);
              }}
              className={`w-full px-4 sm:px-8 py-1.5 flex items-center justify-between text-xs transition cursor-pointer select-none border-b ${
                isDark
                  ? "bg-zinc-900/95 hover:bg-zinc-800/90 border-white/10 text-zinc-300 hover:text-white"
                  : "bg-zinc-100 hover:bg-zinc-200/80 border-black/10 text-zinc-700 hover:text-black"
              }`}
              title="Klik untuk memilih perangkat (Music Connect)"
            >
              <div className="flex items-center gap-2 min-w-0">
                <MusicConnectIcon className="w-4 h-4 shrink-0" />
                <span className="font-semibold truncate">
                  Sedang mendengarkan di{" "}
                  <span className="font-bold">{currentListeningDevice}</span>
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-zinc-400 shrink-0">
                <span className="text-[11px] hidden sm:inline">Connect</span>
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </div>
          )}

          {/* ─── MOBILE VIEW (< sm): Sleek, Larger Bar (Click to expand, Heart + Play on right) ─ */}
          <div className="block sm:hidden">
            {/* Top Progress Bar */}
            {activeTrack.isLiveRadio ? (
              <div className="w-full h-1 relative overflow-hidden bg-white/10 select-none">
                <div className={`h-full w-full animate-pulse ${
                  isDark
                    ? "bg-gradient-to-r from-zinc-700 via-zinc-200 to-zinc-700"
                    : "bg-gradient-to-r from-zinc-300 via-zinc-800 to-zinc-300"
                }`} />
              </div>
            ) : (
              <div
                className={`w-full h-1.5 cursor-pointer overflow-hidden relative ${isDark ? "bg-white/10" : "bg-black/10"}`}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const pct = (e.clientX - rect.left) / rect.width;
                  handleSeek(pct * effectiveDuration);
                }}
              >
                <div
                  className={`h-full transition-all ${isDark ? "bg-white" : "bg-zinc-900"}`}
                  style={{ width: `${(effectiveCurrentTime / Math.max(effectiveDuration, 1)) * 100}%` }}
                />
              </div>
            )}

            <div
              onClick={() => setShowMobilePlayer(true)}
              className="px-4 py-3 flex items-center justify-between gap-3 cursor-pointer select-none group"
              title="Buka pemutar musik"
            >
              {/* Left: Artwork & Song Meta */}
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {activeTrack.artworkUrl ? (
                  <img
                    src={activeTrack.artworkUrl}
                    alt={activeTrack.title}
                    className="w-12 h-12 rounded-2xl object-cover shrink-0 shadow-md group-hover:opacity-90 transition-opacity"
                  />
                ) : (
                  <div
                    className={`w-12 h-12 rounded-2xl shrink-0 flex items-center justify-center ${
                      isDark
                        ? "bg-zinc-800/70 border border-white/5 text-zinc-400"
                        : "bg-zinc-200/80 border border-black/5 text-zinc-500"
                    }`}
                  >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018M21 16c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018" />
                    </svg>
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h4 className="text-sm font-bold truncate group-hover:underline flex items-center gap-1.5">
                    {activeTrack.isLiveRadio && (
                      <span className={`w-2 h-2 rounded-full animate-pulse shrink-0 ${isDark ? "bg-white" : "bg-black"}`} />
                    )}
                    <span className="truncate">{activeTrack.title}</span>
                  </h4>
                  <p className="text-xs text-zinc-400 truncate mt-0.5">
                    {activeTrack.isLiveRadio ? (
                      <span className={`font-semibold ${isDark ? "text-zinc-300" : "text-zinc-700"}`}>
                        {activeTrack.artistNames && activeTrack.artistNames.length > 0 && activeTrack.artistNames[0] !== activeTrack.albumTitle ? `${activeTrack.artistNames.join(", ")} • ` : ""}{activeTrack.albumTitle || "Radio"}
                      </span>
                    ) : (
                      activeTrack.artistNames.join(", ")
                    )}
                  </p>
                </div>
              </div>

              {/* Right: Connect button, Heart (Like) button, and Play/Pause button */}
              <div
                className="flex items-center gap-1.5 sm:gap-2 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                {musicConnect.enabled && (
                  <MusicConnectButton
                    isDark={isDark}
                    isOpen={musicConnect.showConnectModal}
                    onClick={() => musicConnect.setShowConnectModal(true)}
                    onlineOtherDevicesCount={musicConnect.onlineOtherDevicesCount}
                    remoteActiveDeviceName={remoteActiveSession?.device_name}
                    variant="mini-player"
                  />
                )}

                <button
                  type="button"
                  onClick={(e) => handleOpenAddToPlaylist(activeTrack as any, e)}
                  className={`w-10 h-10 rounded-2xl flex items-center justify-center transition cursor-pointer active:scale-90 ${
                    isTrackSaved(activeTrack)
                      ? isDark
                        ? "text-white"
                        : "text-black"
                      : isDark
                      ? "text-zinc-200 hover:text-white"
                      : "text-zinc-700 hover:text-black"
                  }`}
                  title={isTrackSaved(activeTrack) ? "Tersimpan di Koleksi (Klik untuk kelola)" : "Tambahkan ke Playlist / Suka"}
                  aria-label="Tambahkan ke Playlist / Suka"
                >
                  {isTrackSaved(activeTrack) ? (
                    <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24">
                      <path
                        fillRule="evenodd"
                        d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15-5-5 1.41-1.41L11 14.17l7.59-7.59L20 8l-9 9z"
                        clipRule="evenodd"
                      />
                    </svg>
                  ) : (
                    <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <circle cx="12" cy="12" r="9" strokeWidth={1.85} />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v8m-4-4h8" />
                    </svg>
                  )}
                </button>

                <button
                  type="button"
                  onClick={togglePlayPause}
                  disabled={!isRemoteActive && isResolvingAudio}
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition shadow-lg cursor-pointer active:scale-95 ${
                    isDark ? "bg-white text-black hover:bg-zinc-200" : "bg-black text-white hover:bg-zinc-800"
                  } ${!isRemoteActive && isResolvingAudio ? "opacity-75 cursor-wait" : ""}`}
                  title={!isRemoteActive && isResolvingAudio ? "Memuat audio..." : effectiveIsPlaying ? "Jeda" : "Putar"}
                >
                  {!isRemoteActive && isResolvingAudio ? (
                    <svg className="w-6 h-6 animate-spin" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                    </svg>
                  ) : effectiveIsPlaying ? (
                    <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24">
                      <path d="M6 4h4v16H6z M14 4h4v16h-4z" />
                    </svg>
                  ) : (
                    <svg className="w-6 h-6 fill-current ml-0.5" viewBox="0 0 24 24">
                      <polygon points="6 4, 18 12, 6 20" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {/* Remote Desktop Volume Strip in Mobile Mini-Player (Auto-appears on HP when Desktop is playing music via Connect) */}
            {isRemoteDesktopPlaying && remoteActiveSession && (
              <div
                className={`px-4 py-2 border-t flex items-center justify-between gap-2.5 text-xs select-none transition-colors ${
                  isDark ? "bg-black/35 border-white/5 text-white" : "bg-black/5 border-black/5 text-zinc-900"
                }`}
                onClick={(e) => e.stopPropagation()}
              >
                <div className={`flex items-center gap-1.5 shrink-0 font-bold text-[11px] truncate max-w-[120px] ${
                  isDark ? "text-zinc-200" : "text-zinc-800"
                }`}>
                  <svg className="w-3.5 h-3.5 shrink-0 opacity-75" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                  <span className="truncate">{remoteActiveSession.device_name}</span>
                </div>

                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <button
                    type="button"
                    onClick={handleToggleRemoteDesktopMute}
                    className={`p-1 shrink-0 cursor-pointer transition ${
                      isDark ? "text-zinc-400 hover:text-white" : "text-zinc-500 hover:text-black"
                    }`}
                    title={remoteDesktopVolumeLocal === 0 ? "Bunyikan" : "Bisukan"}
                  >
                    {remoteDesktopVolumeLocal === 0 ? (
                      <svg className="w-3.5 h-3.5 text-rose-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                      </svg>
                    ) : (
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                      </svg>
                    )}
                  </button>

                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="1"
                    value={remoteDesktopVolumeLocal}
                    onChange={(e) => handleRemoteDesktopVolume(parseInt(e.target.value, 10))}
                    className={`flex-1 h-1.5 rounded-full cursor-pointer ${
                      isDark ? "bg-white/15 accent-white" : "bg-black/15 accent-black"
                    }`}
                  />

                  <span className={`text-[10px] font-mono font-bold shrink-0 w-8 text-right ${
                    isDark ? "text-zinc-400" : "text-zinc-600"
                  }`}>
                    {remoteDesktopVolumeLocal}%
                  </span>
                </div>
              </div>
            )}
          </div>

        {/* ─── DESKTOP VIEW (>= sm): Full 3-Column Experience ────────────────── */}
        <div className="hidden sm:block px-4 sm:px-8 py-3">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            {/* Left: Metadata */}
            <div
              onClick={() => {
                if (isRemoteActive) {
                  togglePlayPause();
                } else if (currentTrack) {
                  if (loadedTrackIdRef.current !== currentTrack.id || !isPlaying) {
                    playTrack(currentTrack);
                  } else {
                    togglePlayPause();
                  }
                }
              }}
              className="flex items-center gap-3 w-1/4 min-w-0 cursor-pointer select-none group"
              title={activeTrack ? `Putar ${activeTrack.title}` : undefined}
            >
              {activeTrack?.artworkUrl ? (
                <img
                  src={activeTrack.artworkUrl}
                  alt={activeTrack.title}
                  className="w-12 h-12 rounded-xl object-cover shrink-0 shadow-md group-hover:opacity-90 transition-opacity"
                />
              ) : (
                <div
                  className={`w-12 h-12 rounded-xl shrink-0 flex items-center justify-center ${
                    isDark
                      ? "bg-zinc-800/70 border border-white/5 text-zinc-400"
                      : "bg-zinc-200/80 border border-black/5 text-zinc-500"
                  }`}
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018M21 16c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018" />
                  </svg>
                </div>
              )}
              <div className="min-w-0 flex-1">
                <h4 className="text-xs sm:text-sm font-bold truncate group-hover:underline">
                  {activeTrack?.title || "Belum ada trek yang diputar"}
                </h4>
                <p className="text-[11px] text-zinc-500 truncate">
                  {activeTrack ? (
                    activeTrack.isLiveRadio ? (
                      <span className={`font-semibold flex items-center gap-1.5 ${isDark ? "text-zinc-300" : "text-zinc-700"}`}>
                        <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${isDark ? "bg-white" : "bg-black"}`} />
                        <span>{activeTrack.artistNames && activeTrack.artistNames.length > 0 && activeTrack.artistNames[0] !== activeTrack.albumTitle ? `${activeTrack.artistNames.join(", ")} • ` : ""}{activeTrack.albumTitle || "Radio"}</span>
                      </span>
                    ) : (
                      activeTrack.artistNames.map((name, i) => (
                        <span key={`${name}-${i}`}>
                          {i > 0 && ", "}
                          <span
                            onClick={(e) => {
                              e.stopPropagation();
                              openArtistProfile(name);
                            }}
                            className="hover:underline hover:text-white transition cursor-pointer"
                            title={`Lihat profil ${name}`}
                          >
                            {name}
                          </span>
                        </span>
                      ))
                    )
                  ) : (
                    "Pilih lagu untuk memulai"
                  )}
                </p>
              </div>
              {activeTrack && (
                <button
                  type="button"
                  onClick={(e) => handleOpenAddToPlaylist(activeTrack as any, e)}
                  className={`p-2 rounded-full transition cursor-pointer hover:scale-105 active:scale-95 ${
                    isTrackSaved(activeTrack)
                      ? isDark
                        ? "text-white"
                        : "text-black"
                      : isDark
                      ? "text-zinc-200 hover:text-white"
                      : "text-zinc-700 hover:text-black"
                  }`}
                  title={isTrackSaved(activeTrack) ? "Tersimpan di Koleksi (Klik untuk kelola)" : "Tambahkan ke Playlist / Suka"}
                >
                  {isTrackSaved(activeTrack) ? (
                    <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                      <path fillRule="evenodd" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15-5-5 1.41-1.41L11 14.17l7.59-7.59L20 8l-9 9z" clipRule="evenodd" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <circle cx="12" cy="12" r="9" strokeWidth={1.85} />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v8m-4-4h8" />
                    </svg>
                  )}
                </button>
              )}
            </div>

            {/* Center: Controls & Interactive Timeline Slider */}
            <div className="flex flex-col items-center gap-1.5 w-1/2 max-w-xl">
              <div className="flex items-center gap-4 sm:gap-5">
                {/* Shuffle */}
                <button
                  type="button"
                  onClick={toggleShuffle}
                  disabled={activeTrack?.isLiveRadio}
                  className={`p-2 rounded-xl transition cursor-pointer ${
                    activeTrack?.isLiveRadio
                      ? "opacity-25 cursor-not-allowed"
                      : effectiveShuffle
                      ? isDark
                        ? "text-white bg-white/10"
                        : "text-black bg-black/10 font-bold"
                      : isDark
                      ? "text-zinc-500 hover:text-white"
                      : "text-zinc-500 hover:text-black"
                  }`}
                  title={activeTrack?.isLiveRadio ? "Siaran radio live tidak dapat diacak" : "Shuffle"}
                >
                  <svg className="w-4.5 h-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                  </svg>
                </button>

                {/* Previous */}
                <button
                  type="button"
                  onClick={playPrevious}
                  disabled={activeTrack?.isLiveRadio}
                  className={`p-2 transition cursor-pointer ${
                    activeTrack?.isLiveRadio
                      ? "opacity-25 cursor-not-allowed"
                      : isDark ? "text-zinc-400 hover:text-white" : "text-zinc-600 hover:text-black"
                  }`}
                  title={activeTrack?.isLiveRadio ? "Siaran radio live tidak dapat di-skip" : "Sebelumnya"}
                >
                  <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                    <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" />
                  </svg>
                </button>

                {/* Play / Pause button */}
                <button
                  type="button"
                  onClick={togglePlayPause}
                  disabled={!isRemoteActive && isResolvingAudio}
                  className={`w-12 h-12 rounded-full flex items-center justify-center hover:scale-105 active:scale-95 transition shadow-lg cursor-pointer ${
                    isDark ? "bg-white text-black hover:bg-zinc-200" : "bg-black text-white hover:bg-zinc-800"
                  } ${!isRemoteActive && isResolvingAudio ? "opacity-75 cursor-wait" : ""}`}
                  title={!isRemoteActive && isResolvingAudio ? "Memuat audio..." : effectiveIsPlaying ? "Jeda" : "Putar"}
                >
                  {!isRemoteActive && isResolvingAudio ? (
                    <svg className="w-5.5 h-5.5 animate-spin" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                    </svg>
                  ) : effectiveIsPlaying ? (
                    <svg className="w-5.5 h-5.5 fill-current" viewBox="0 0 24 24">
                      <path d="M6 4h4v16H6z M14 4h4v16h-4z" />
                    </svg>
                  ) : (
                    <svg className="w-5.5 h-5.5 fill-current" viewBox="0 0 24 24">
                      <polygon points="6 4, 18 12, 6 20" />
                    </svg>
                  )}
                </button>

                {/* Next */}
                <button
                  type="button"
                  onClick={playNext}
                  disabled={activeTrack?.isLiveRadio}
                  className={`p-2 transition cursor-pointer ${
                    activeTrack?.isLiveRadio
                      ? "opacity-25 cursor-not-allowed"
                      : isDark ? "text-zinc-400 hover:text-white" : "text-zinc-600 hover:text-black"
                  }`}
                  title={activeTrack?.isLiveRadio ? "Siaran radio live tidak dapat di-skip" : "Berikutnya"}
                >
                  <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                    <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
                  </svg>
                </button>

                {/* Repeat */}
                <button
                  type="button"
                  onClick={toggleRepeat}
                  disabled={activeTrack?.isLiveRadio}
                  className={`p-2 rounded-xl transition cursor-pointer ${
                    activeTrack?.isLiveRadio
                      ? "opacity-25 cursor-not-allowed"
                      : effectiveRepeat !== "off"
                      ? isDark
                        ? "text-white bg-white/10 font-bold"
                        : "text-black bg-black/10 font-bold"
                      : isDark
                      ? "text-zinc-500 hover:text-white"
                      : "text-zinc-500 hover:text-black"
                  }`}
                  title={activeTrack?.isLiveRadio ? "Siaran radio live tidak dapat diulang" : `Repeat: ${effectiveRepeat}`}
                >
                  <svg className="w-4.5 h-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                </button>
              </div>

              {/* Progress Bar Slider or Live Radio On-Air Badge */}
              {activeTrack?.isLiveRadio ? (
                <div className="w-full flex items-center justify-center gap-3 py-1 select-none">
                  <span className={`flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-bold shadow-xs ${
                    isDark
                      ? "bg-white/10 text-zinc-200 border border-white/20"
                      : "bg-zinc-100 text-zinc-800 border border-zinc-300"
                  }`}>
                    <span className={`w-2 h-2 rounded-full animate-pulse ${isDark ? "bg-white" : "bg-black"}`} />
                    <span>SIARAN LANGSUNG 24/7</span>
                  </span>
                  <span className="text-[11px] text-zinc-500 font-mono tracking-wide">
                    {activeTrack.radioFrequency || activeTrack.albumTitle || "RADIO"}
                  </span>
                  <span className="flex items-end gap-0.5 h-3">
                    <span className={`w-0.5 rounded-full animate-bounce h-3 ${isDark ? "bg-white" : "bg-black"}`} />
                    <span className={`w-0.5 rounded-full animate-bounce h-2 ${isDark ? "bg-white" : "bg-black"}`} style={{ animationDelay: "0.15s" }} />
                    <span className={`w-0.5 rounded-full animate-bounce h-3.5 ${isDark ? "bg-white" : "bg-black"}`} style={{ animationDelay: "0.3s" }} />
                  </span>
                </div>
              ) : (
                <div className="w-full flex items-center gap-2.5 text-[11px] font-mono text-zinc-500">
                  <span>{Math.floor(effectiveCurrentTime / 60)}:{String(Math.floor(effectiveCurrentTime % 60)).padStart(2, "0")}</span>
                  <div
                    className={`flex-1 h-1.5 rounded-full relative overflow-hidden cursor-pointer ${
                      isDark ? "bg-white/10" : "bg-black/10"
                    }`}
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const pct = (e.clientX - rect.left) / rect.width;
                      const newTime = pct * effectiveDuration;
                      handleSeek(newTime);
                    }}
                  >
                    <div
                      className={`h-full rounded-full transition-all ${isDark ? "bg-white" : "bg-zinc-900"}`}
                      style={{ width: `${(effectiveCurrentTime / Math.max(effectiveDuration, 1)) * 100}%` }}
                    />
                  </div>
                  <span>{Math.floor(effectiveDuration / 60)}:{String(Math.floor(effectiveDuration % 60)).padStart(2, "0")}</span>
                </div>
              )}
            </div>

            {/* Right: Lyrics, Queue, Connect & Volume Control (Symmetrically spaced) */}
            <div className="flex items-center justify-end gap-2 sm:gap-2.5 w-1/4 pr-4 sm:pr-8">
              {/* Lyrics Toggle Button */}
              <button
                type="button"
                onClick={() => setShowLyrics((prev) => !prev)}
                className={`w-9 h-9 rounded-xl flex items-center justify-center transition cursor-pointer relative shrink-0 ${
                  showLyrics
                    ? isDark
                      ? "text-white bg-white/15 font-bold"
                      : "text-black bg-black/10 font-bold"
                    : isDark
                    ? "text-zinc-400 hover:text-white"
                    : "text-zinc-500 hover:text-black"
                }`}
                title={showLyrics ? "Tutup Lirik" : "Lihat Lirik (Synchronized)"}
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.8}
                    d="M8 9h8m-8 3.5h5m-2 7.5L6 21v-3.5H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v9.5a2 2 0 01-2 2h-7l-4 3.5z"
                  />
                </svg>
                {lyricsData?.synced && (
                  <span className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full ${isDark ? "bg-white" : "bg-zinc-900"}`} />
                )}
              </button>

              {/* Queue Button */}
              <button
                type="button"
                onClick={() => {
                  musicConnect.setShowConnectModal(false);
                  setDesktopRightPanelMode((prev) => (prev === "queue" ? null : "queue"));
                }}
                className={`w-9 h-9 rounded-xl flex items-center justify-center transition cursor-pointer relative shrink-0 ${
                  desktopRightPanelMode === "queue"
                    ? isDark
                      ? "text-white bg-white/15 font-bold"
                      : "text-black bg-black/10 font-bold"
                    : isDark
                    ? "text-zinc-400 hover:text-white"
                    : "text-zinc-600 hover:text-black"
                }`}
                title={desktopRightPanelMode === "queue" ? "Tutup Antrean" : "Antrean Putar"}
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
                </svg>
                {queue.length > 0 && (
                  <span className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full ${
                    desktopRightPanelMode === "queue" ? (isDark ? "bg-black" : "bg-white") : (isDark ? "bg-white" : "bg-black")
                  }`} />
                )}
              </button>

              {/* Connect Button */}
              {musicConnect.enabled && (
                <MusicConnectButton
                  isDark={isDark}
                  isOpen={musicConnect.showConnectModal}
                  onClick={() => {
                    musicConnect.setShowConnectModal((prev) => {
                      const next = !prev;
                      if (next) setDesktopRightPanelMode(null);
                      return next;
                    });
                  }}
                  onlineOtherDevicesCount={musicConnect.onlineOtherDevicesCount}
                  remoteActiveDeviceName={musicConnect.remoteActiveSession?.device_name}
                  variant="desktop-footer"
                />
              )}

              {/* Volume control */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={toggleMute}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center transition cursor-pointer shrink-0 ${
                    isDark ? "text-zinc-400 hover:text-white" : "text-zinc-600 hover:text-black"
                  }`}
                  title={isMuted ? "Unmute" : "Mute"}
                >
                  {isMuted ? (
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                    </svg>
                  )}
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={isMuted ? 0 : volume}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    handleVolumeChange(val);
                    if (isRemoteActive && remoteActiveSession) {
                      musicConnect.sendAppCommand(remoteActiveSession.session_instance_id, "SET_VOLUME", {
                        volumePercent: Math.round(val * 100),
                      });
                    }
                  }}
                  className={`w-24 sm:w-32 md:w-40 h-1.5 rounded-full cursor-pointer transition-all ${
                    isDark ? "bg-white/15 accent-white" : "bg-black/15 accent-black"
                  }`}
                />
              </div>
            </div>
          </div>
        </div>
      </footer>
      )}

      {/* ─── SPOTIFY-STYLE MOBILE FULL-SCREEN MUSIC PLAYER ───────────────────── */}
      {showMobilePlayer && activeTrack && (
        <div
          ref={mobilePlayerRef}
          className={`fixed inset-0 z-50 sm:hidden flex flex-col transition-all duration-300 animate-in slide-in-from-bottom overflow-hidden overscroll-none touch-none select-none ${
            isDark ? "bg-[#121215] text-white" : "bg-[#fafafc] text-zinc-900"
          }`}
        >
          {/* Pull-down indicator bar handle for intuitive swipe dismissal */}
          <div className="w-10 h-1 rounded-full bg-zinc-500/30 mx-auto mt-2 -mb-0.5 shrink-0 select-none" />

          {/* Top Bar: Close Chevron, Title/Context, Options */}
          <div className="flex items-center justify-between px-5 pt-[max(0.5rem,env(safe-area-inset-top))] pb-1 shrink-0">
            <button
              type="button"
              onClick={closeMobilePlayerAnimated}
              className={`p-3 -ml-2 rounded-full transition cursor-pointer active:scale-90 ${
                isDark ? "text-zinc-300 hover:text-white" : "text-zinc-600 hover:text-black"
              }`}
              title="Tutup pemutar"
              aria-label="Tutup pemutar"
            >
              <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            <div className="min-w-0 text-center flex-1 px-3">
              {activeTrack.isLiveRadio ? (
                <div className="flex items-center justify-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full animate-pulse ${isDark ? "bg-white" : "bg-black"}`} />
                  <p className={`text-[10px] font-bold tracking-wider uppercase truncate ${isDark ? "text-zinc-300" : "text-zinc-700"}`}>
                    RADIO 24/7
                  </p>
                </div>
              ) : (
                <p className={`text-[10px] font-semibold tracking-wider uppercase truncate ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                  {activeTrack.albumTitle || "Sedang Diputar"}
                </p>
              )}
              <p className="text-xs font-bold truncate">
                {activeTrack.title}
              </p>
            </div>

            {!activeTrack.isLiveRadio ? (
              <button
                type="button"
                onClick={() => setMobilePlayerMode((prev) => (prev === "queue" ? "track" : "queue"))}
                className={`p-3 -mr-2 rounded-full transition cursor-pointer active:scale-90 relative ${
                  mobilePlayerMode === "queue"
                    ? isDark
                      ? "bg-white text-black font-bold shadow-sm"
                      : "bg-black text-white font-bold shadow-sm"
                    : isDark
                    ? "text-zinc-400 hover:text-white"
                    : "text-zinc-500 hover:text-black"
                }`}
                title="Antrean Putar"
                aria-label="Antrean Putar"
              >
                <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                  <circle cx="5" cy="12" r="2.2" />
                  <circle cx="12" cy="12" r="2.2" />
                  <circle cx="19" cy="12" r="2.2" />
                </svg>
                {queue.length > 0 && (
                  <span className={`absolute top-2 right-2 w-2 h-2 rounded-full ${
                    mobilePlayerMode === "queue"
                      ? isDark ? "bg-black" : "bg-white"
                      : isDark ? "bg-white" : "bg-black"
                  }`} />
                )}
              </button>
            ) : (
              <div className="w-10 h-10" />
            )}
          </div>

          {/* Listening device indicator pill in mobile full player */}
          {currentListeningDevice && (
            <div
              onClick={() => musicConnect.setShowConnectModal(true)}
              className={`mx-auto mb-1 px-3 py-1 rounded-full border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition select-none max-w-fit shrink-0 ${
                isDark
                  ? "bg-white/10 border-white/15 text-white hover:bg-white/20"
                  : "bg-black/5 border-black/10 text-black hover:bg-black/10"
              }`}
            >
              <MusicConnectIcon className="w-3.5 h-3.5 shrink-0" />
              <span>
                Sedang mendengarkan di <span className="font-bold">{currentListeningDevice}</span>
              </span>
            </div>
          )}

          {/* Middle Body: Artwork or Synced Lyrics View or Queue View */}
          <div className="flex-1 min-h-0 flex flex-col px-6 py-2 overflow-hidden justify-center">
            {mobilePlayerMode === "lyrics" ? (
              /* Clean borderless lyrics view directly on mobile player background */
              <div className="flex-1 min-h-0 flex flex-col relative overflow-hidden py-2 px-1">
                {isLoadingLyrics ? (
                  <div className="flex-1 flex flex-col items-center justify-center gap-3">
                    <svg className={`w-6 h-6 animate-spin ${isDark ? "text-zinc-400" : "text-zinc-600"}`} viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                    </svg>
                    <p className={`text-xs font-medium ${isDark ? "text-zinc-400" : "text-zinc-600"}`}>Memuat lirik...</p>
                  </div>
                ) : lyricsData?.lines && lyricsData.lines.length > 0 ? (
                  <div
                    ref={mobileLyricsContainerRef}
                    onScroll={handleLyricsScroll}
                    className="flex-1 overflow-y-auto space-y-3.5 sm:space-y-4 py-20 px-2 text-left scroll-smooth select-none touch-pan-y overscroll-contain"
                  >
                    {lyricsData.lines.map((line, idx) => {
                      const isActive = lyricsData.synced && idx === activeLyricIndex;
                      const isPast = lyricsData.synced && idx < activeLyricIndex;
                      return (
                        <p
                          key={`${line.time}-${idx}`}
                          ref={isActive ? (el) => { mobileActiveLineRef.current = el; } : undefined}
                          onClick={() => {
                            if (lyricsData.synced) {
                              seekToLyric(line.time);
                            }
                          }}
                          className={`cursor-pointer transition-all duration-300 py-2 px-2.5 rounded-lg origin-left select-none text-left ${
                            isActive
                              ? isDark
                                ? "text-white opacity-100 font-extrabold text-2xl sm:text-3xl leading-snug drop-shadow-[0_2px_12px_rgba(255,255,255,0.25)] scale-[1.01]"
                                : "text-zinc-950 opacity-100 font-extrabold text-2xl sm:text-3xl leading-snug drop-shadow-[0_2px_8px_rgba(0,0,0,0.1)] scale-[1.01]"
                              : isPast
                              ? isDark
                                ? "text-zinc-500 opacity-40 font-bold text-xl sm:text-2xl leading-snug"
                                : "text-zinc-400 opacity-45 font-bold text-xl sm:text-2xl leading-snug"
                              : isDark
                              ? "text-zinc-400 opacity-45 font-bold text-xl sm:text-2xl leading-snug"
                              : "text-zinc-500 opacity-50 font-bold text-xl sm:text-2xl leading-snug"
                          }`}
                        >
                          {line.text}
                        </p>
                      );
                    })}
                  </div>
                ) : lyricsData?.plainText ? (
                  <div
                    ref={mobileLyricsContainerRef}
                    className="flex-1 overflow-y-auto space-y-3.5 py-16 px-2.5 text-left scroll-smooth select-none touch-pan-y overscroll-contain"
                  >
                    <div
                      className={`p-2.5 rounded-xl text-[11px] font-medium inline-block mb-2 ${
                        isDark ? "bg-white/5 text-zinc-400" : "bg-black/5 text-zinc-600"
                      }`}
                    >
                      Lirik belum memiliki sinkronisasi waktu.
                    </div>
                    {lyricsData.plainText.split("\n").map((line: string, i: number) => (
                      <p
                        key={i}
                        className={`text-xl sm:text-2xl font-bold tracking-tight leading-snug ${
                          line.trim() === "" ? "h-3" : isDark ? "text-zinc-300" : "text-zinc-700"
                        }`}
                      >
                        {line}
                      </p>
                    ))}
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center text-center p-4">
                    <p className={`text-sm font-semibold ${isDark ? "text-zinc-300" : "text-zinc-700"}`}>
                      {lyricsError || "Lirik Belum Tersedia"}
                    </p>
                    <p className={`text-xs mt-1 ${isDark ? "text-zinc-500" : "text-zinc-400"}`}>
                      Lirik belum ditemukan untuk lagu ini.
                    </p>
                  </div>
                )}
              </div>
            ) : mobilePlayerMode === "queue" ? (
              /* Clean Mobile Queue View: Replaces Cover/Lyrics in Middle Area */
              <div
                ref={mobileQueueContainerRef}
                className="flex-1 min-h-0 flex flex-col relative overflow-y-auto py-2 px-1 space-y-4 overscroll-contain select-none touch-pan-y"
              >
                {/* Header inside mobile queue */}
                <div className="flex items-center justify-between pb-2 border-b border-white/5 shrink-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold">Antrean Pemutaran</h3>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                      isDark ? "bg-white/10 text-zinc-300" : "bg-black/10 text-zinc-700"
                    }`}>
                      {queue.length}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    {queue.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setQueue([]);
                          saveQueueState({ items: [], currentIndex: 0, updatedAt: new Date().toISOString() });
                        }}
                        className={`text-xs transition font-medium cursor-pointer ${
                          isDark ? "text-zinc-400 hover:text-white" : "text-zinc-500 hover:text-black"
                        }`}
                      >
                        Hapus Semua
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setMobilePlayerMode("track")}
                      className={`text-xs px-2.5 py-1 rounded-full transition cursor-pointer font-medium ${
                        isDark ? "bg-white/10 text-zinc-300 hover:text-white" : "bg-black/10 text-zinc-700 hover:text-black"
                      }`}
                    >
                      Tutup
                    </button>
                  </div>
                </div>

                {/* Queue items */}
                {queue.length === 0 ? (
                  <div className={`p-4 rounded-2xl border border-dashed text-center space-y-1 ${
                    isDark ? "border-zinc-800 bg-zinc-900/30" : "border-zinc-200 bg-zinc-50"
                  }`}>
                    <p className={`text-xs font-semibold ${isDark ? "text-zinc-400" : "text-zinc-600"}`}>
                      Antrean Kosong
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Pilih lagu di bawah untuk menambahkan ke antrean
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {queue.map((item, idx) => (
                      <div
                        key={`mob-q-${item.id}-${idx}`}
                        onClick={() => {
                          setQueueIndex(idx);
                          playTrack(item);
                        }}
                        onPointerDown={() => prefetchTrackAudio(item)}
                        className={`flex items-center justify-between p-2.5 rounded-2xl transition cursor-pointer active:scale-[0.98] ${
                          queueIndex === idx
                            ? isDark
                              ? "bg-white/15 border border-white/20 font-bold text-white"
                              : "bg-black/10 border border-black/20 font-bold text-black"
                            : isDark
                            ? "bg-white/5 hover:bg-white/10 text-zinc-300"
                            : "bg-black/5 hover:bg-black/10 text-zinc-700"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <span className="text-xs font-mono text-zinc-500 w-4 text-center shrink-0">
                            {idx + 1}
                          </span>
                          {item.artworkUrl && (
                            <img
                              src={item.artworkUrl}
                              alt={item.title}
                              className="w-9 h-9 rounded-xl object-cover shrink-0"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs truncate">{item.title}</p>
                            <p className="text-[10px] text-zinc-500 truncate">{item.artistNames.join(", ")}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const updated = queue.filter((_, i) => i !== idx);
                            setQueue(updated);
                            saveQueueState({
                              items: updated,
                              currentIndex: Math.min(queueIndex, updated.length - 1),
                              updatedAt: new Date().toISOString(),
                            });
                          }}
                          className={`p-1.5 rounded-lg transition cursor-pointer ${
                            isDark ? "text-zinc-500 hover:text-white hover:bg-white/10" : "text-zinc-400 hover:text-black hover:bg-black/5"
                          }`}
                          title="Hapus dari antrean"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Recommendations in mobile queue view (Spotify style) */}
                <div className="pt-2 space-y-2">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                      Rekomendasi Lagu
                    </h4>
                    <p className="text-[10px] text-zinc-500">Disarankan untuk Anda</p>
                  </div>
                  <div className="space-y-1.5">
                    {recommendedTracks.map((rec) => (
                      <div
                        key={`mob-rec-${rec.id}`}
                        className={`flex items-center justify-between p-2 rounded-2xl transition ${
                          isDark ? "bg-white/5 text-zinc-300" : "bg-black/5 text-zinc-700"
                        }`}
                      >
                        <div
                          onClick={() => playTrack(rec)}
                          onPointerDown={() => prefetchTrackAudio(rec)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
                        >
                          {rec.artworkUrl && (
                            <img
                              src={rec.artworkUrl}
                              alt={rec.title}
                              className="w-9 h-9 rounded-xl object-cover shrink-0"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium truncate">{rec.title}</p>
                            <p className="text-[10px] text-zinc-500 truncate">{rec.artistNames.join(", ")}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => addToQueue(rec)}
                            className={`p-1.5 rounded-xl transition cursor-pointer active:scale-90 ${
                              queue.some((q) => q.id === rec.id)
                                ? isDark
                                  ? "text-white bg-white/15"
                                  : "text-black bg-black/10"
                                : isDark
                                ? "hover:bg-white/10 text-zinc-200 hover:text-white"
                                : "hover:bg-black/10 text-zinc-700 hover:text-black"
                            }`}
                            title={queue.some((q) => q.id === rec.id) ? "Sudah dalam antrean" : "Tambahkan ke antrean"}
                          >
                            {queue.some((q) => q.id === rec.id) ? (
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M5 13l4 4L19 7" />
                              </svg>
                            ) : (
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 4v16m8-8H4" />
                              </svg>
                            )}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              /* Artwork View */
              <div className="w-full flex items-center justify-center py-2 relative">
                <div
                  className={`w-full max-w-[320px] aspect-square rounded-3xl overflow-hidden relative mx-auto border shadow-xl ${
                    isDark
                      ? "bg-zinc-900 border-white/10 shadow-black/40"
                      : "bg-zinc-100 border-black/10 shadow-zinc-900/10"
                  }`}
                >
                  {activeTrack.artworkUrl ? (
                    <img
                      src={activeTrack.artworkUrl}
                      alt={activeTrack.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className={`w-full h-full flex items-center justify-center ${isDark ? "text-zinc-600" : "text-zinc-400"}`}>
                      <svg className="w-20 h-20" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018M21 16c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2c.968 0 1.815.395 2.378 1.018" />
                      </svg>
                    </div>
                  )}

                  {/* Live Radio Badge Overlay on Artwork */}
                  {activeTrack.isLiveRadio && (
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/35 flex flex-col justify-between p-4 text-white">
                      <div className="flex items-center justify-between">
                        <span className="px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/20 text-[10px] font-extrabold tracking-wider uppercase flex items-center gap-1.5 shadow-md">
                          <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                          <span>ON AIR</span>
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-white/20 backdrop-blur-md text-[10px] font-bold tracking-wide">
                          {activeTrack.radioFrequency || "24/7 RADIO"}
                        </span>
                      </div>
                      <div className="flex items-end justify-between">
                        <div className="min-w-0 pr-2">
                          <p className="text-[11px] font-medium text-white/80">Stasiun Radio</p>
                          <p className="text-sm font-bold text-white drop-shadow-sm truncate">{activeTrack.title}</p>
                        </div>
                        {effectiveIsPlaying && (
                          <div className="flex items-end gap-1 h-5 px-2 py-1 rounded-lg bg-black/40 backdrop-blur-md shrink-0">
                            <span className="w-1 bg-white rounded-full animate-bounce h-5" />
                            <span className="w-1 bg-white rounded-full animate-bounce h-3" style={{ animationDelay: "0.15s" }} />
                            <span className="w-1 bg-white rounded-full animate-bounce h-4.5" style={{ animationDelay: "0.3s" }} />
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Bottom Panel: Track Info, Scrubber, Controls, Utilities */}
          <div className="shrink-0 px-6 pb-[max(1.5rem,calc(env(safe-area-inset-bottom)+0.75rem))] pt-2 space-y-3">
            {/* Track Info Row */}
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <h2 className="text-xl sm:text-2xl font-bold truncate leading-tight">
                  {activeTrack.title}
                </h2>
                <p className={`text-sm font-medium truncate mt-1 ${isDark ? "text-zinc-400" : "text-zinc-600"}`}>
                  {activeTrack.isLiveRadio ? (
                    <span className={`font-semibold flex items-center gap-1.5 ${isDark ? "text-zinc-300" : "text-zinc-700"}`}>
                      <span className={`w-2 h-2 rounded-full animate-pulse ${isDark ? "bg-white" : "bg-black"}`} />
                      <span>{activeTrack.albumTitle || activeTrack.artistNames.join(", ")}</span>
                    </span>
                  ) : (
                    activeTrack.artistNames.map((name, i) => (
                      <span key={`${name}-${i}`}>
                        {i > 0 && ", "}
                        <span
                          onClick={() => {
                            setShowMobilePlayer(false);
                            openArtistProfile(name);
                          }}
                          className={`hover:underline cursor-pointer ${isDark ? "hover:text-white" : "hover:text-black"}`}
                        >
                          {name}
                        </span>
                      </span>
                    ))
                  )}
                </p>
              </div>

              {/* Add to Playlist / Suka Button (replaces old Heart button) */}
              <button
                type="button"
                onClick={(e) => handleOpenAddToPlaylist(activeTrack as any, e)}
                className={`p-3 rounded-full transition cursor-pointer shrink-0 active:scale-90 ${
                  isTrackSaved(activeTrack)
                    ? isDark ? "text-white" : "text-black"
                    : isDark ? "text-zinc-200 hover:text-white" : "text-zinc-700 hover:text-black"
                }`}
                title={isTrackSaved(activeTrack) ? "Tersimpan di Koleksi (Klik untuk kelola)" : "Tambahkan ke Playlist / Suka"}
              >
                {isTrackSaved(activeTrack) ? (
                  <svg className="w-7 h-7 fill-current" viewBox="0 0 24 24">
                    <path fillRule="evenodd" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15-5-5 1.41-1.41L11 14.17l7.59-7.59L20 8l-9 9z" clipRule="evenodd" />
                  </svg>
                ) : (
                  <svg className="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <circle cx="12" cy="12" r="9" strokeWidth={1.85} />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v8m-4-4h8" />
                  </svg>
                )}
              </button>
            </div>

            {/* Progress Scrubber with Circle Handle and Continuous Touch Drag or Live Indicator */}
            {activeTrack.isLiveRadio ? (
              <div className="py-2.5 flex items-center justify-between px-1 select-none">
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full animate-ping ${isDark ? "bg-white" : "bg-black"}`} />
                  <span className={`text-xs font-bold tracking-wider uppercase ${isDark ? "text-zinc-200" : "text-zinc-800"}`}>
                    RADIO 24/7
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="flex items-end gap-0.5 h-3">
                    <span className={`w-0.5 rounded-full animate-bounce h-3 ${isDark ? "bg-white" : "bg-black"}`} />
                    <span className={`w-0.5 rounded-full animate-bounce h-2 ${isDark ? "bg-white" : "bg-black"}`} style={{ animationDelay: "0.15s" }} />
                    <span className={`w-0.5 rounded-full animate-bounce h-3.5 ${isDark ? "bg-white" : "bg-black"}`} style={{ animationDelay: "0.3s" }} />
                  </span>
                  <span className={`text-[11px] font-mono px-2 py-0.5 rounded-full ${isDark ? "bg-white/10 text-zinc-300" : "bg-black/10 text-zinc-700"}`}>
                    {activeTrack.radioFrequency || "24/7"}
                  </span>
                </div>
              </div>
            ) : (
              (() => {
                const displayPlaybackTime = isScrubbing && scrubTime !== null ? scrubTime : effectiveCurrentTime;
                const displayProgressPct = Math.max(0, Math.min(1, displayPlaybackTime / Math.max(effectiveDuration, 1)));
                return (
                  <div className="space-y-1.5 pt-1 select-none">
                    <div
                      data-scrubber="true"
                      onPointerDown={handleScrubberPointerDown}
                      onPointerMove={handleScrubberPointerMove}
                      onPointerUp={handleScrubberPointerUp}
                      onPointerCancel={handleScrubberPointerCancel}
                      className="w-full py-2.5 cursor-pointer relative flex items-center select-none touch-none group"
                    >
                      {/* Background Track Bar */}
                      <div
                        className={`w-full h-1.5 sm:h-2 rounded-full relative overflow-visible ${
                          isDark ? "bg-white/20" : "bg-black/15"
                        }`}
                      >
                        {/* Active Progress Fill */}
                        <div
                          className={`h-full rounded-full transition-[width] ${isScrubbing ? "duration-0" : "duration-75"} ${
                            isDark ? "bg-white" : "bg-zinc-950"
                          }`}
                          style={{ width: `${displayProgressPct * 100}%` }}
                        />
                        {/* Draggable Circle (Lingkaran Thumb) */}
                        <div
                          className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-5 rounded-full shadow-md transition-transform pointer-events-none ${
                            isScrubbing ? "scale-125 ring-2 ring-white/50" : "scale-100 group-hover:scale-110"
                          } ${
                            isDark
                              ? "bg-white text-black shadow-[0_0_10px_rgba(255,255,255,0.45)]"
                              : "bg-zinc-900 text-white shadow-[0_0_10px_rgba(0,0,0,0.35)]"
                          }`}
                          style={{ left: `${displayProgressPct * 100}%` }}
                        />
                      </div>
                    </div>

                    <div className={`flex items-center justify-between text-[11px] font-mono ${isDark ? "text-zinc-400" : "text-zinc-600"}`}>
                      <span>{formatPlaybackTime(displayPlaybackTime)}</span>
                      <span>{formatRemainingPlaybackTime(displayPlaybackTime, effectiveDuration)}</span>
                    </div>
                  </div>
                );
              })()
            )}

            {/* Main Playback Control Row */}
            <div className="flex items-center justify-between pt-1">
              {/* Shuffle */}
              <button
                type="button"
                onClick={toggleShuffle}
                disabled={activeTrack.isLiveRadio}
                className={`p-3 rounded-full transition cursor-pointer active:scale-90 ${
                  activeTrack.isLiveRadio
                    ? "opacity-25 pointer-events-none"
                    : effectiveShuffle
                    ? isDark ? "text-white" : "text-black font-bold"
                    : isDark ? "text-zinc-500 hover:text-zinc-300" : "text-zinc-400 hover:text-zinc-700"
                }`}
                title={activeTrack.isLiveRadio ? "Siaran radio live tidak dapat diacak" : "Acak"}
              >
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H8m0 0l4 4m-4-4l4-4" />
                </svg>
              </button>

              {/* Previous */}
              <button
                type="button"
                onClick={playPrevious}
                disabled={activeTrack.isLiveRadio}
                className={`p-3 rounded-full active:scale-90 transition cursor-pointer ${
                  activeTrack.isLiveRadio
                    ? "opacity-25 pointer-events-none"
                    : isDark ? "text-white hover:text-zinc-200" : "text-black hover:text-zinc-800"
                }`}
                title={activeTrack.isLiveRadio ? "Siaran radio live tidak dapat di-skip" : "Sebelumnya"}
              >
                <svg className="w-9 h-9 fill-current" viewBox="0 0 24 24">
                  <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" />
                </svg>
              </button>

              {/* Big Play / Pause */}
              <button
                type="button"
                onClick={togglePlayPause}
                disabled={!isRemoteActive && isResolvingAudio}
                className={`w-18 h-18 sm:w-20 sm:h-20 rounded-full flex items-center justify-center shadow-xl active:scale-95 transition cursor-pointer ${
                  isDark
                    ? "bg-white text-black hover:bg-zinc-200"
                    : "bg-black text-white hover:bg-zinc-800"
                } ${!isRemoteActive && isResolvingAudio ? "opacity-75 cursor-wait" : ""}`}
                title={!isRemoteActive && isResolvingAudio ? "Memuat..." : effectiveIsPlaying ? "Jeda" : "Putar"}
              >
                {!isRemoteActive && isResolvingAudio ? (
                  <svg className="w-8 h-8 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                  </svg>
                ) : effectiveIsPlaying ? (
                  <svg className="w-8 h-8 fill-current" viewBox="0 0 24 24">
                    <path d="M6 4h4v16H6z M14 4h4v16h-4z" />
                  </svg>
                ) : (
                  <svg className="w-8 h-8 fill-current ml-0.5" viewBox="0 0 24 24">
                    <polygon points="6 4, 18 12, 6 20" />
                  </svg>
                )}
              </button>

              {/* Next */}
              <button
                type="button"
                onClick={playNext}
                disabled={activeTrack.isLiveRadio}
                className={`p-3 rounded-full active:scale-90 transition cursor-pointer ${
                  activeTrack.isLiveRadio
                    ? "opacity-25 pointer-events-none"
                    : isDark ? "text-white hover:text-zinc-200" : "text-black hover:text-zinc-800"
                }`}
                title={activeTrack.isLiveRadio ? "Siaran radio live tidak dapat di-skip" : "Berikutnya"}
              >
                <svg className="w-9 h-9 fill-current" viewBox="0 0 24 24">
                  <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
                </svg>
              </button>

              {/* Repeat */}
              <button
                type="button"
                onClick={toggleRepeat}
                disabled={activeTrack.isLiveRadio}
                className={`p-3 rounded-full transition cursor-pointer relative active:scale-90 ${
                  activeTrack.isLiveRadio
                    ? "opacity-25 pointer-events-none"
                    : effectiveRepeat !== "off"
                    ? isDark ? "text-white" : "text-black font-bold"
                    : isDark ? "text-zinc-500 hover:text-zinc-300" : "text-zinc-400 hover:text-zinc-700"
                }`}
                title={activeTrack.isLiveRadio ? "Siaran radio live tidak dapat diulang" : `Ulang: ${effectiveRepeat}`}
              >
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                {repeatMode === "one" && (
                  <span className="absolute top-1 right-1 text-[9px] font-bold bg-zinc-800 text-white rounded-full w-3.5 h-3.5 flex items-center justify-center">1</span>
                )}
              </button>
            </div>

            {/* Bottom Utility Row (Matching Gambar 1): Connect on left, Lyrics & Queue on right */}
            <div className={`flex items-center justify-between pt-1 px-1 ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
              {/* Left: Connect Button (Matching Gambar 1) */}
              {musicConnect.enabled ? (
                <MusicConnectButton
                  isDark={isDark}
                  isOpen={musicConnect.showConnectModal}
                  onClick={() => musicConnect.setShowConnectModal(true)}
                  onlineOtherDevicesCount={musicConnect.onlineOtherDevicesCount}
                  remoteActiveDeviceName={musicConnect.remoteActiveSession?.device_name}
                  variant="mobile-player"
                />
              ) : (
                <div />
              )}

              {/* Right: Lyrics & Queue Buttons */}
              <div className="flex items-center gap-2 shrink-0">
                {/* Lyrics Toggle Button */}
                <button
                  type="button"
                  onClick={() => setMobilePlayerMode((prev) => (prev === "lyrics" ? "track" : "lyrics"))}
                  className={`p-3 rounded-2xl transition-all cursor-pointer relative active:scale-90 ${
                    mobilePlayerMode === "lyrics"
                      ? isDark
                        ? "bg-white text-black shadow-md font-bold"
                        : "bg-black text-white shadow-md font-bold"
                      : isDark
                      ? "hover:text-white hover:bg-white/10 text-zinc-300 bg-white/5"
                      : "hover:text-black hover:bg-black/10 text-zinc-700 bg-black/5"
                  }`}
                  title={mobilePlayerMode === "lyrics" ? "Tutup Lirik" : "Lirik Lagu"}
                  aria-label={mobilePlayerMode === "lyrics" ? "Tutup Lirik" : "Lirik Lagu"}
                >
                  <svg className="w-6 h-6 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.8}
                      d="M8 9h8m-8 3.5h5m-2 7.5L6 21v-3.5H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v9.5a2 2 0 01-2 2h-7l-4 3.5z"
                    />
                  </svg>
                  {lyricsData?.synced && (
                    <span
                      className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ${
                        mobilePlayerMode === "lyrics"
                          ? isDark ? "bg-black" : "bg-white"
                          : isDark ? "bg-white" : "bg-black"
                      }`}
                    />
                  )}
                </button>

                {/* Queue Button */}
                <button
                  type="button"
                  onClick={() => setMobilePlayerMode((prev) => (prev === "queue" ? "track" : "queue"))}
                  className={`p-3 rounded-2xl transition-all cursor-pointer relative active:scale-90 ${
                    mobilePlayerMode === "queue"
                      ? isDark
                        ? "bg-white text-black shadow-md font-bold"
                        : "bg-black text-white shadow-md font-bold"
                      : isDark
                      ? "hover:text-white hover:bg-white/10 text-zinc-300 bg-white/5"
                      : "hover:text-black hover:bg-black/10 text-zinc-700 bg-black/5"
                  }`}
                  title="Antrean Putar"
                  aria-label="Antrean Putar"
                >
                  <svg className="w-6 h-6 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
                  </svg>
                  {queue.length > 0 && (
                    <span
                      className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ${
                        mobilePlayerMode === "queue"
                          ? isDark ? "bg-black" : "bg-white"
                          : isDark ? "bg-white" : "bg-black"
                      }`}
                    />
                  )}
                </button>
              </div>
            </div>

            {/* Remote Desktop Volume Card in Mobile Full-Screen Player (Auto-appears on HP when Desktop is playing music via Connect) */}
            {isRemoteDesktopPlaying && remoteActiveSession && (
              <div
                className={`p-3 rounded-2xl border transition-all animate-in fade-in slide-in-from-bottom-2 ${
                  isDark
                    ? "bg-white/5 border-white/10 text-white"
                    : "bg-black/5 border-black/10 text-zinc-900"
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold mb-2 px-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <svg className="w-4 h-4 shrink-0 opacity-80" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                    <span className="truncate">
                      Volume <span className="font-bold underline decoration-zinc-500/30 underline-offset-2">{remoteActiveSession.device_name}</span>
                    </span>
                  </div>
                  <span className={`text-[11px] font-mono px-2 py-0.5 rounded-full shrink-0 font-bold ${
                    isDark ? "bg-white/10 text-white" : "bg-black/10 text-zinc-900"
                  }`}>
                    {remoteDesktopVolumeLocal}%
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleToggleRemoteDesktopMute}
                    className={`p-1.5 rounded-xl transition cursor-pointer active:scale-90 shrink-0 ${
                      remoteDesktopVolumeLocal === 0
                        ? "text-rose-400 bg-rose-500/10"
                        : isDark
                        ? "text-zinc-400 hover:text-white"
                        : "text-zinc-600 hover:text-black"
                    }`}
                    title={remoteDesktopVolumeLocal === 0 ? "Bunyikan" : "Bisukan"}
                  >
                    {remoteDesktopVolumeLocal === 0 ? (
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
                      </svg>
                    ) : (
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                      </svg>
                    )}
                  </button>

                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="1"
                    value={remoteDesktopVolumeLocal}
                    onChange={(e) => handleRemoteDesktopVolume(parseInt(e.target.value, 10))}
                    className={`flex-1 h-2 rounded-full cursor-pointer transition-all ${
                      isDark ? "bg-white/15 accent-white" : "bg-black/15 accent-black"
                    }`}
                  />

                  <svg className="w-4 h-4 text-zinc-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                  </svg>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── MODAL: MUSIC CONNECT (MULTI-DEVICE PLAYBACK & SPOTIFY CONNECT) ──── */}
      {musicConnect.enabled && (
        <MusicConnectModal
          isOpen={musicConnect.showConnectModal}
          isDark={isDark}
          onClose={() => musicConnect.setShowConnectModal(false)}
          localInstanceId={musicConnect.localInstanceId}
          localDeviceName={musicConnect.localDeviceName}
          onRenameLocalDevice={musicConnect.handleRenameLocalDevice}
          sessions={musicConnect.sessions}
          activeSession={musicConnect.activeSession}
          spotifyConnect={musicConnect.spotifyConnect}
          isLoadingDevices={musicConnect.isLoadingDevices}
          isSendingCommand={musicConnect.isSendingCommand}
          commandFeedback={musicConnect.commandFeedback}
          onRefreshDevices={musicConnect.refreshDevices}
          onSendAppCommand={musicConnect.sendAppCommand}
          onTransferAppPlayback={musicConnect.transferAppPlayback}
          onExecuteSpotifyAction={musicConnect.executeSpotifyAction}
          onJamClick={() => {
            musicConnect.refreshDevices(true);
            showQueueToast("Sesi Jam aktif • Perangkat terhubung realtime");
          }}
        />
      )}

      {/* ─── MODAL 1: SPOTIFY SETUP & API CREDENTIALS GUIDE ──────────────────── */}
      {showSetupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in-0">
          <div
            className={`w-full max-w-lg rounded-3xl border p-6 space-y-5 shadow-2xl ${
              isDark ? "bg-[#18181f] border-zinc-800 text-white" : "bg-white border-zinc-200 text-zinc-900"
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-zinc-800 border border-zinc-700 flex items-center justify-center text-white">
                  <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24">
                    <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-base font-bold">Panduan Konfigurasi Spotify API</h3>
                  <p className="text-xs text-zinc-500">Gratis 100% tanpa biaya langganan</p>
                </div>
              </div>
              <button
                onClick={() => setShowSetupModal(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-3 text-xs leading-relaxed text-zinc-300">
              <p>
                Agar fitur pencarian musik dapat mengakses seluruh 100+ juta lagu di katalog Spotify, masukkan API Credentials di file <code className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-200 font-mono">.env.local</code>:
              </p>
              <div className="p-3.5 rounded-2xl bg-black/60 border border-zinc-800 font-mono text-[11px] text-zinc-300 space-y-1">
                <div>SPOTIFY_CLIENT_ID=your_client_id_here</div>
                <div>SPOTIFY_CLIENT_SECRET=your_client_secret_here</div>
              </div>
              <div className="space-y-1 text-zinc-400">
                <p>1. Buka <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer" className="text-white underline font-semibold">developer.spotify.com/dashboard</a>.</p>
                <p>2. Login dengan akun Spotify kamu dan klik <strong>Create App</strong>.</p>
                <p>3. Salin <strong>Client ID</strong> dan <strong>Client Secret</strong> ke file <code>.env.local</code>.</p>
                <p>4. Fitur pencarian otomatis aktif tanpa perlu login ulang pengguna!</p>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setShowSetupModal(false)}
                className="px-5 py-2 rounded-xl bg-white text-black font-bold text-xs hover:bg-zinc-200 transition cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}


      {/* ─── MODAL 3: CREATE PLAYLIST MODAL ─────────────────────────── */}
      {showCreatePlaylistModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in-0">
          <div
            className={`w-full max-w-md rounded-3xl border p-6 space-y-4 shadow-2xl ${
              isDark ? "bg-[#18181f] border-zinc-800 text-white" : "bg-white border-zinc-200 text-zinc-900"
            }`}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">Buat Playlist Baru</h3>
              </div>
              <button
                onClick={() => setShowCreatePlaylistModal(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Create new playlist form */}
            <form onSubmit={handleCreatePlaylist} className="space-y-3 pt-2">
              <input
                type="text"
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                placeholder="Nama playlist (contoh: Lagu Santai)"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900/90 px-3.5 py-2 text-xs outline-none focus:border-zinc-600 text-white placeholder-zinc-500"
                required
              />
              <input
                type="text"
                value={newPlaylistDesc}
                onChange={(e) => setNewPlaylistDesc(e.target.value)}
                placeholder="Deskripsi singkat (opsional)"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900/90 px-3.5 py-2 text-xs outline-none focus:border-zinc-600 text-white placeholder-zinc-500"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreatePlaylistModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold border border-zinc-800 hover:bg-zinc-800 transition cursor-pointer text-zinc-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-white text-black hover:bg-zinc-200 transition cursor-pointer"
                >
                  Simpan Playlist
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── ADD TO PLAYLIST / SUKA MODAL (Spotify-style) ────────────────────────── */}
      <AddToPlaylistModal
        track={addToPlaylistTrack}
        isOpen={addToPlaylistTrack !== null}
        onClose={() => {
          setAddToPlaylistTrack(null);
          setAddToPlaylistAnchor(null);
        }}
        anchorRect={addToPlaylistAnchor}
        isDark={isDark}
        likedSongs={likedSongs}
        localPlaylists={localPlaylists}
        onToggleLike={(t) => toggleLike(t as any)}
        onTogglePlaylistTrack={handleTogglePlaylistTrack}
        onCreatePlaylist={handleCreatePlaylistWithTrack}
      />

      {/* ─── IMPORT PLAYLIST SPOTIFY MODAL ────────────────────────────────────── */}
      <ImportPlaylistModal
        isOpen={showImportPlaylistModal}
        onClose={() => setShowImportPlaylistModal(false)}
        isDark={isDark}
        onImportSuccess={handleImportPlaylistSuccess}
      />

      {/* ─── FLOATING QUEUE TOAST NOTIFICATION ───────────────────────────────── */}
      {queueToast && (
        <div
          className={`fixed bottom-24 sm:bottom-28 left-1/2 -translate-x-1/2 z-50 pointer-events-none transition-all duration-200 ease-out transform ${
            isQueueToastVisible
              ? "opacity-100 translate-y-0 scale-100"
              : "opacity-0 translate-y-2 scale-95"
          }`}
        >
          <div
            className={`px-4 py-2 rounded-full text-xs font-semibold shadow-xl flex items-center gap-2 border transition-colors duration-150 ${
              isDark
                ? "bg-zinc-900/95 text-white border-white/15 shadow-black/60 backdrop-blur-md"
                : "bg-white/95 text-zinc-900 border-black/10 shadow-black/10 backdrop-blur-md"
            }`}
          >
            <svg className={`w-3.5 h-3.5 shrink-0 ${isDark ? "text-white" : "text-zinc-900"}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
            </svg>
            <span className="truncate max-w-[280px] sm:max-w-md">{queueToast}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default MusicWorkspace;
