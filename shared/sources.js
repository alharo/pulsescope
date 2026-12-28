/**
 * Zero-dependency, Cloudflare-Workers-native live media monitoring & social listening engine.
 *
 * Uses a bounded concurrency pool (max 5 simultaneous outbound connections, safely
 * under Cloudflare Workers' 6-connection limit) and cancels non-OK response bodies immediately.
 *
 * Live Social Strategy:
 * - YouTube: direct ytInitialData search (range-aware sp param + fallback without sp so local queries work).
 * - Instagram, Threads, X, Reddit, TikTok:
 *     1) Bluesky official public searchPosts API with `domain=` filter (instagram.com,
 *        threads.com/threads.net, x.com/twitter.com, reddit.com, tiktok.com) extracting both
 *        record.text and embed.external link cards.
 *     2) Exact-quoted Bing News RSS enrichment (strictly keeping items that truly reference that platform).
 *     3) Cross-platform URL/text reclassification on general Bluesky, HN, Lemmy, and Mastodon results.
 *     4) Optional direct web-index API enrichment if env.SERPER_API_KEY or env.BRAVE_API_KEY is configured.
 *        Fallback chain: Monid (MONID_API_KEY, $0 free pool) -> Tavily -> Exa -> SerpApi.
 * - News: Bing News RSS (+ opportunistic Google News RSS only when not running on Cloudflare edge).
 *
 * Canonical platforms (8):
 *   youtube, instagram, threads, x, reddit, tiktok, open_social, news
 */

import { normalizeLang } from './analyzer.js';

export const PLATFORMS = [
  'youtube',
  'instagram',
  'threads',
  'x',
  'reddit',
  'tiktok',
  'open_social',
  'news',
];

const PLATFORM_META = {
  youtube: { name: 'YouTube', channel: 'social' },
  instagram: { name: 'Instagram', channel: 'social' },
  threads: { name: 'Threads', channel: 'social' },
  x: { name: 'X', channel: 'social' },
  reddit: { name: 'Reddit', channel: 'social' },
  tiktok: { name: 'TikTok', channel: 'social' },
  open_social: { name: 'Social Web', channel: 'social' },
  news: { name: 'News', channel: 'news' },
};

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const LOCALE_CONFIG = {
  en: { gl: 'US', hl: 'en-US', ceid: 'US:en', mkt: 'en-US', acceptLang: 'en-US,en;q=0.9' },
  id: { gl: 'ID', hl: 'id', ceid: 'ID:id', mkt: 'id-ID', acceptLang: 'id-ID,id;q=0.9,en;q=0.6' },
  zh: { gl: 'CN', hl: 'zh-CN', ceid: 'CN:zh-Hans', mkt: 'zh-CN', acceptLang: 'zh-CN,zh;q=0.9,en;q=0.6' },
  es: { gl: 'MX', hl: 'es-419', ceid: 'MX:es-419', mkt: 'es-MX', acceptLang: 'es-419,es;q=0.9,en;q=0.6' },
  ar: { gl: 'EG', hl: 'ar', ceid: 'EG:ar', mkt: 'ar-SA', acceptLang: 'ar,en;q=0.6' },
  hi: { gl: 'IN', hl: 'hi', ceid: 'IN:hi', mkt: 'hi-IN', acceptLang: 'hi-IN,hi;q=0.9,en;q=0.6' },
};

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
};

/**
 * Decode XML/HTML named and numeric entities without DOMParser.
 */
export function decodeEntities(str) {
  if (!str) return '';
  return String(str)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-zA-Z]+);/g, (full, name) => NAMED_ENTITIES[name.toLowerCase()] ?? full);
}

/**
 * Strip HTML tags and normalize whitespace.
 */
export function stripHtml(str) {
  if (!str) return '';
  return decodeEntities(str)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strip Google News trailing " - SourceName" suffix so publisher names do not
 * pollute related-word heatmaps.
 */
export function stripSourceSuffix(title, sourceName) {
  if (!title) return '';
  const cleanTitle = String(title).trim();
  if (sourceName) {
    const cleanSrc = String(sourceName).trim();
    const separators = [' - ', ' | ', ' — ', ' – '];
    for (const sep of separators) {
      const suffix = `${sep}${cleanSrc}`;
      if (cleanTitle.toLowerCase().endsWith(suffix.toLowerCase())) {
        return cleanTitle.slice(0, -suffix.length).trim();
      }
    }
  }
  return cleanTitle
    .replace(/\s+[-—–]\s+[^-—–]{2,36}$/, (match) => {
      const tail = match.replace(/^\s+[-—–]\s+/, '').trim();
      return tail.split(/\s+/).length <= 5 ? '' : match;
    })
    .trim();
}

/**
 * Extract first matching XML tag inner text from an item block.
 */
function extractTag(block, tagName) {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  return m ? decodeEntities(m[1]).trim() : '';
}

/**
 * Zero-dependency RSS XML parser for Google News and Bing News feeds.
 */
export function parseRssItems(xmlText, { sourceFallback = 'News', stripGoogleSuffix = false } = {}) {
  if (!xmlText || !/<item[\s>]/i.test(xmlText)) return [];
  const blocks = xmlText.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) || [];
  const items = [];

  for (const block of blocks) {
    const rawTitle = stripHtml(extractTag(block, 'title'));
    const link = decodeEntities(extractTag(block, 'link')).trim();
    const pubDateRaw = extractTag(block, 'pubDate');
    const sourceTag = stripHtml(extractTag(block, 'source'));
    const newsSourceTag = stripHtml(extractTag(block, 'News:Source'));
    const source = sourceTag || newsSourceTag || sourceFallback;
    const title = stripGoogleSuffix ? stripSourceSuffix(rawTitle, source) : rawTitle;
    const rawDesc = extractTag(block, 'description');
    let snippet = stripHtml(rawDesc);

    if (stripGoogleSuffix && snippet) {
      const strippedSnippet = stripSourceSuffix(snippet, source);
      if (
        strippedSnippet.toLowerCase() === title.toLowerCase() ||
        strippedSnippet.length < title.length * 0.6
      ) {
        snippet = '';
      } else {
        snippet = strippedSnippet.slice(0, 220);
      }
    } else if (snippet.length > 220) {
      snippet = `${snippet.slice(0, 217).trim()}…`;
    }

    const parsedDate = pubDateRaw ? new Date(pubDateRaw) : new Date();
    const publishedAt = Number.isFinite(parsedDate.getTime())
      ? parsedDate.toISOString()
      : new Date().toISOString();

    if (!title) continue;
    items.push({
      title,
      snippet,
      url: /^https?:\/\//i.test(link) ? link : '',
      source: source || sourceFallback,
      publishedAt,
    });
  }
  return items;
}

/**
 * Truthfully classify an item into one of the 6 specific social platforms or 'news'
 * by inspecting its URL domain, source label, title, and snippet.
 */
export function classifyMentionPlatform(item) {
  const url = String(item?.url || '').toLowerCase();
  const src = String(item?.source || '').toLowerCase();
  const text = `${item?.title || ''} ${item?.snippet || ''} ${src}`.toLowerCase();

  if (/(?:youtube\.com|youtu\.be)/.test(url) || /\byoutube\b|\byoutuber\b/.test(text)) return 'youtube';
  if (/tiktok\.com/.test(url) || /\btiktok\b|\btiktoker\b/.test(text)) return 'tiktok';
  if (
    /instagram\.com/.test(url) ||
    /\binstagram\b|\big reels?\b|\bakun ig\b|\bmedsos ig\b|\big story\b|\binstastory\b|\breels?\s+instagram\b/.test(text)
  ) {
    return 'instagram';
  }
  const hasTechThreads = /\b(?:cpu|core|worker|multi|sewing|screw|pipe)[-\s]+threads\b/.test(text);
  if (
    /threads\.(?:net|com)/.test(url) ||
    /\bmeta threads\b|\bon threads\b|\bdi threads\b|\bthreads app\b|\bakun threads\b|\bthreads\s+@/.test(text) ||
    (/\bthreads\b/.test(text) && !hasTechThreads)
  ) {
    return 'threads';
  }
  if (/reddit\.com/.test(url) || /\breddit\b|\bsubreddit\b|\br\/[a-z0-9_]+\b/.test(text)) return 'reddit';
  if (
    /(?:^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/)/.test(url) ||
    /\btwitter\b|\btweet(?:ed|s)?\b|\bon x\b|\bdi x\b|\bpost(?:ing)? di x\b|\bmedia sosial x\b|\bplatform x\b|\bakun x\b|\bnetizen x\b|\bwarganet x\b|\bcuitan\b|\butasan\b/.test(text)
  ) {
    return 'x';
  }
  return 'news';
}

/**
 * Convert relative published text (e.g. "2 days ago", "3 jam yang lalu", "5h ago") to ISO.
 */
function parseRelativeTimeToIso(relStr) {
  const now = Date.now();
  if (!relStr) return new Date(now).toISOString();
  const s = String(relStr).toLowerCase();
  const m = s.match(/(\d+)/);
  if (!m) return new Date(now).toISOString();
  const num = Number(m[1]);
  let ms = num * 3600 * 1000;
  if (/min|menit|分钟|minuto|دقيق|मिनट|\bm\b/.test(s)) ms = num * 60 * 1000;
  else if (/hour|hr|jam|小时|hora|ساع|घंट|\bh\b/.test(s)) ms = num * 3600 * 1000;
  else if (/day|hari|天|día|dia|يوم|दिन|\bd\b/.test(s)) ms = num * 86400 * 1000;
  else if (/week|minggu|周|semana|أسبوع|सप्ताह|\bw\b/.test(s)) ms = num * 7 * 86400 * 1000;
  else if (/month|bulan|个月|mes|شهر|महीन|\bmo\b/.test(s)) ms = num * 30 * 86400 * 1000;
  else if (/year|tahun|年|año|ano|سنة|साल|\by\b/.test(s)) ms = num * 365 * 86400 * 1000;
  return new Date(Math.max(0, now - ms)).toISOString();
}

/**
 * Extract videoRenderer objects from YouTube's ytInitialData JSON safely.
 */
export function parseYouTubeInitialData(htmlOrJson, lang = 'en', limit = 16) {
  let data = null;
  if (typeof htmlOrJson === 'string') {
    const match = htmlOrJson.match(/var\s+ytInitialData\s*=\s*(\{[\s\S]*?\});\s*<\/script>/);
    if (!match) return [];
    try {
      data = JSON.parse(match[1]);
    } catch {
      return [];
    }
  } else if (htmlOrJson && typeof htmlOrJson === 'object') {
    data = htmlOrJson;
  }
  if (!data) return [];

  const found = [];
  const stack = [data];
  let visited = 0;
  while (stack.length > 0 && found.length < limit && visited < 4000) {
    visited += 1;
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (node.videoRenderer && node.videoRenderer.videoId) {
      const vr = node.videoRenderer;
      const title = (vr.title?.runs || []).map((r) => r.text || '').join('').trim();
      const channelName = (vr.ownerText?.runs || vr.longBylineText?.runs || [])
        .map((r) => r.text || '')
        .join('')
        .trim();
      const snippet = (vr.detailedMetadataSnippets?.[0]?.snippetText?.runs || [])
        .map((r) => r.text || '')
        .join('')
        .trim()
        .slice(0, 220);
      const pubText = vr.publishedTimeText?.simpleText || '';
      if (title) {
        found.push({
          id: `yt-${vr.videoId}`,
          title,
          snippet,
          url: `https://www.youtube.com/watch?v=${vr.videoId}`,
          source: channelName ? `YouTube · ${channelName}` : 'YouTube',
          platform: 'youtube',
          channel: 'social',
          publishedAt: parseRelativeTimeToIso(pubText),
          lang,
        });
      }
      continue;
    }
    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i--) stack.push(node[i]);
    } else {
      const keys = Object.keys(node);
      for (let i = keys.length - 1; i >= 0; i--) {
        const val = node[keys[i]];
        if (val && typeof val === 'object') stack.push(val);
      }
    }
  }
  return found;
}

/**
 * Parse a Bluesky AppView post object, extracting both `record.text` and
 * `embed.external` (or `embed.media.external`) card title/description/uri
 * so link-only cross-posts from Instagram, Threads, X, Reddit, and TikTok
 * produce clean, rich titles and outbound links.
 */
export function parseBlueskyPost(p, lang = 'en', forcedPlatform = null) {
  if (!p) return null;
  const text = stripHtml(p?.record?.text || '');
  const ext =
    p?.embed?.external ||
    p?.embed?.media?.external ||
    p?.record?.embed?.external ||
    p?.record?.embed?.media?.external ||
    null;
  const extTitle = stripHtml(ext?.title || '');
  const extDesc = stripHtml(ext?.description || '');
  const extUri = typeof ext?.uri === 'string' && /^https?:\/\//i.test(ext.uri) ? ext.uri : '';

  const handle = p?.author?.handle || 'bsky.social';
  const rkey = String(p?.uri || '').split('/').pop() || '';
  const bskyUrl = rkey ? `https://bsky.app/profile/${handle}/post/${rkey}` : '';

  const isBareUrlText = /^https?:\/\/\S+$/i.test(text) || /^www\.\S+\.\S+$/i.test(text) || text.length < 10;
  let title = '';
  let snippet = '';

  if (extTitle && isBareUrlText) {
    title = extTitle;
    snippet = extDesc || '';
  } else if (text && extTitle && !text.toLowerCase().includes(extTitle.toLowerCase().slice(0, 20))) {
    title = text.length > 118 ? `${text.slice(0, 115).trim()}…` : text;
    snippet = `${extTitle}${extDesc ? ` — ${extDesc}` : ''}`.slice(0, 220);
  } else {
    const primary = text || extTitle || extDesc;
    if (!primary || primary.length < 10) return null;
    title = primary.length > 118 ? `${primary.slice(0, 115).trim()}…` : primary;
    snippet = primary.length > 118 ? primary.slice(0, 220) : extDesc;
  }

  // Strip trailing noisy ellipsis-only bare links at start of title
  if (!title || title.length < 6) return null;

  const classified = forcedPlatform || classifyMentionPlatform({ title, snippet, url: extUri || bskyUrl, source: handle });
  const platform = classified === 'news' ? (forcedPlatform || 'open_social') : classified;
  const meta = PLATFORM_META[platform] || PLATFORM_META.open_social;

  return {
    id: `bsky-${platform}-${p?.cid || rkey || Math.random().toString(36).slice(2, 8)}`,
    title: title.slice(0, 160),
    snippet: snippet.slice(0, 220),
    url: forcedPlatform && extUri ? extUri : extUri && platform !== 'open_social' ? extUri : bskyUrl,
    source: platform === 'open_social' ? `Bluesky (@${handle})` : `${meta.name} · @${handle}`,
    platform,
    channel: 'social',
    publishedAt: p?.record?.createdAt || p?.indexedAt || new Date().toISOString(),
    lang,
  };
}

/**
 * Fetch wrapper with AbortController timeout and immediate body cleanup on error status.
 */
async function fetchWithTimeout(
  url,
  {
    method = 'GET',
    body = undefined,
    timeoutMs = 4500,
    accept = 'application/json, application/xml, text/xml, */*',
    acceptLang = 'en-US,en;q=0.9',
    extraHeaders = {},
  } = {}
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      body,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: accept,
        'Accept-Language': acceptLang,
        ...extraHeaders,
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      try {
        await res.body?.cancel?.();
      } catch {
        // ignore cancel failure
      }
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Run async task functions with bounded concurrency (default 5) so Cloudflare Workers'
 * 6-simultaneous-connection limit is never exhausted.
 */
async function runWithConcurrency(tasks, limit = 5) {
  const results = new Array(tasks.length);
  let nextIdx = 0;

  async function worker() {
    while (nextIdx < tasks.length) {
      const current = nextIdx;
      nextIdx += 1;
      try {
        const value = await tasks[current].run();
        results[current] = { status: 'fulfilled', value };
      } catch (reason) {
        results[current] = { status: 'rejected', reason };
      }
    }
  }

  const workers = Array.from({ length: Math.min(limit, tasks.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

function getYouTubeSpParam(range) {
  if (range === '24h') return 'EgIIAg%253D%253D';
  if (range === '30d') return 'EgIIBA%253D%253D';
  return 'EgIIAw%253D%253D'; // 7d (this week)
}

function getGoogleWhenToken(range) {
  if (range === '24h') return '1d';
  if (range === '30d') return '30d';
  return '7d';
}

function getRangeCutoffMs(range) {
  const now = Date.now();
  if (range === '24h') return now - 24 * 3600 * 1000;
  if (range === '30d') return now - 30 * 86400 * 1000;
  return now - 7 * 86400 * 1000;
}

function getRangeMaxAgeMs(range) {
  if (range === '24h') return 36 * 3600 * 1000;
  if (range === '30d') return 32 * 86400 * 1000;
  return 8 * 86400 * 1000;
}

/**
 * Strictly keep mentions whose publishedAt falls inside the selected time window
 * (with small rounding slack for RSS/UTC skew) and sort newest-first.
 */
export function filterMentionsByRange(items, range = '7d', nowMs = Date.now()) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const minTs = nowMs - getRangeMaxAgeMs(range);
  const maxTs = nowMs + 24 * 3600 * 1000;
  return items
    .filter((item) => {
      const ts = Date.parse(item?.publishedAt);
      return Number.isFinite(ts) && ts >= minTs && ts <= maxTs;
    })
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
}

/**
 * Build Bing News RSS `qft` freshness parameter keeping the literal `+` separator.
 */
export function getBingFreshnessQftParam(range = '7d') {
  if (range === '24h') return 'interval%3D%227%22+sortbydate%3D%221%22';
  if (range === '30d') return 'interval%3D%229%22+sortbydate%3D%221%22';
  return 'interval%3D%228%22+sortbydate%3D%221%22';
}

function getSerperTbs(range) {
  if (range === '24h') return 'qdr:d';
  if (range === '30d') return 'qdr:m';
  return 'qdr:w';
}

function getBraveFreshness(range) {
  if (range === '24h') return 'pd';
  if (range === '30d') return 'pm';
  return 'pw';
}

/**
 * Check whether an RSS item genuinely mentions the searched query tokens
 * (guards against Bing News soft-matching off-topic social articles).
 */
export function matchesQueryTokens(item, query) {
  const haystack = `${item?.title || ''} ${item?.snippet || ''} ${item?.url || ''}`.toLowerCase();
  const rawQuery = String(query || '').toLowerCase().trim();
  if (!rawQuery) return true;
  const compactQuery = rawQuery.replace(/[\s\-_#+"']+/g, '');
  const parts = rawQuery.match(/[\p{L}\p{N}]+/gu) || [];
  let tokens = parts.filter((tok) => {
    const isNonLatin = /[^\u0000-\u024F]/.test(tok);
    return isNonLatin ? tok.length >= 2 : tok.length >= 3;
  });
  if (tokens.length === 0) {
    tokens = parts.filter((tok) => tok.length >= 2);
  }
  if (tokens.length === 0) return true;

  if (tokens.length >= 2 && compactQuery.length >= 4 && haystack.includes(compactQuery)) {
    return true;
  }

  let matched = 0;
  for (const tok of tokens) {
    const isLatin = /^[\u0000-\u024F]+$/.test(tok);
    if (
      haystack.includes(tok) ||
      (isLatin && tok.length >= 5 && tok.endsWith('s') && haystack.includes(tok.slice(0, -1)))
    ) {
      matched += 1;
    }
  }
  return tokens.length <= 1 ? matched >= 1 : matched >= Math.ceil(tokens.length / 2);
}

function buildMastodonTag(query) {
  const compact = String(query || '')
    .trim()
    .replace(/^#/, '')
    .replace(/[\s\-_]+/g, '')
    .replace(/[^\p{L}\p{N}]/gu, '');
  if (compact.length >= 2 && compact.length <= 32) return compact.toLowerCase();
  const firstWord = String(query || '')
    .trim()
    .split(/\s+/)[0]
    .replace(/[^\p{L}\p{N}]/gu, '');
  return firstWord.length >= 2 ? firstWord.toLowerCase() : '';
}

async function fetchYouTubeDirect(query, lang, range) {
  const loc = LOCALE_CONFIG[lang] || LOCALE_CONFIG.en;
  const sp = getYouTubeSpParam(range);
  const fetchPage = async (url) => {
    const html = await fetchWithTimeout(url, {
      timeoutMs: 4500,
      accept: 'text/html,application/xhtml+xml,*/*',
      acceptLang: loc.acceptLang,
    });
    return parseYouTubeInitialData(html, lang, 16);
  };

  let items = await fetchPage(
    `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=${sp}`
  );
  // Fallback without time filter so local/niche keywords return recent matches not surfaced by sp
  if (items.length < 4) {
    const wider = await fetchPage(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`
    );
    const seen = new Set(items.map((x) => x.id));
    for (const w of wider) {
      if (!seen.has(w.id)) items.push(w);
      if (items.length >= 16) break;
    }
  }
  return filterMentionsByRange(items, range);
}

async function fetchBlueskyByDomain(query, lang, domains, platformKey, limit = 10, textKeyword = '', range = '7d') {
  const sinceIso = new Date(getRangeCutoffMs(range)).toISOString();
  const results = [];
  const seen = new Set();
  const addPost = (p, forced) => {
    const parsed = parseBlueskyPost(p, lang, forced);
    if (!parsed) return;
    if (forced === null && parsed.platform !== platformKey) return;
    if (filterMentionsByRange([parsed], range).length === 0) return;
    const key = parsed.title.toLowerCase().slice(0, 60);
    if (seen.has(key)) return;
    seen.add(key);
    results.push(parsed);
  };

  for (const dom of domains) {
    const url =
      `https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=${encodeURIComponent(query)}` +
      `&domain=${encodeURIComponent(dom)}&sort=latest&since=${encodeURIComponent(sinceIso)}&limit=${limit}`;
    const text = await fetchWithTimeout(url, { timeoutMs: 3800, accept: 'application/json' });
    const data = JSON.parse(text);
    const posts = Array.isArray(data?.posts) ? data.posts : [];
    for (const p of posts) {
      addPost(p, platformKey);
      if (results.length >= limit) break;
    }
    if (results.length >= 4) break;
  }

  // Fallback text search on Bluesky (strictly verified against platformKey) when domain links are sparse
  if (results.length < 2 && textKeyword) {
    try {
      const fbUrl =
        `https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=${encodeURIComponent(`${query} ${textKeyword}`)}` +
        `&sort=latest&since=${encodeURIComponent(sinceIso)}&limit=${limit}`;
      const text = await fetchWithTimeout(fbUrl, { timeoutMs: 3200, accept: 'application/json' });
      const data = JSON.parse(text);
      const posts = Array.isArray(data?.posts) ? data.posts : [];
      for (const p of posts) {
        addPost(p, null);
        if (results.length >= limit) break;
      }
    } catch {
      // ignore optional fallback error
    }
  }

  return filterMentionsByRange(results, range);
}

async function fetchBlueskyGeneral(query, lang, range = '7d') {
  const sinceIso = new Date(getRangeCutoffMs(range)).toISOString();
  const url =
    `https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=${encodeURIComponent(query)}` +
    `&sort=latest&since=${encodeURIComponent(sinceIso)}&limit=18`;
  const text = await fetchWithTimeout(url, { timeoutMs: 3800, accept: 'application/json' });
  const data = JSON.parse(text);
  const posts = Array.isArray(data?.posts) ? data.posts : [];
  const parsed = posts.map((p) => parseBlueskyPost(p, lang, null)).filter(Boolean);
  return filterMentionsByRange(parsed, range).slice(0, 16);
}

async function fetchBingNewsMain(query, lang, range = '7d') {
  const loc = LOCALE_CONFIG[lang] || LOCALE_CONFIG.en;
  const qft = getBingFreshnessQftParam(range);
  const tryFetch = async (mkt) => {
    const url = `https://www.bing.com/news/search?q=${encodeURIComponent(query)}&format=rss&mkt=${mkt}&qft=${qft}`;
    const xml = await fetchWithTimeout(url, { timeoutMs: 4200, accept: 'application/xml,text/xml,*/*' });
    return parseRssItems(xml, { sourceFallback: 'Bing News', stripGoogleSuffix: false });
  };
  let parsed = await tryFetch(loc.mkt);
  if (parsed.length === 0 && loc.mkt !== 'en-US') {
    parsed = await tryFetch('en-US');
  }
  return filterMentionsByRange(parsed, range).slice(0, 14).map((item, i) => {
    const classified = classifyMentionPlatform(item);
    return {
      ...item,
      id: `bn-${i + 1}`,
      platform: classified,
      channel: classified === 'news' ? 'news' : 'social',
      lang,
    };
  });
}

function getBingPlatformTerms(platformKey, lang) {
  if (platformKey === 'x') return lang === 'id' ? ['Twitter', 'media sosial X'] : ['Twitter'];
  if (platformKey === 'instagram') return ['Instagram'];
  if (platformKey === 'threads') return ['Threads'];
  if (platformKey === 'reddit') return ['Reddit'];
  if (platformKey === 'tiktok') return ['TikTok'];
  return [PLATFORM_META[platformKey]?.name || platformKey];
}

async function fetchBingNewsQuotedPlatform(query, lang, platformKey, platformTerms, range = '7d') {
  const loc = LOCALE_CONFIG[lang] || LOCALE_CONFIG.en;
  const qft = getBingFreshnessQftParam(range);
  const terms = Array.isArray(platformTerms)
    ? platformTerms
    : platformTerms
      ? [platformTerms]
      : getBingPlatformTerms(platformKey, lang);
  const seen = new Set();
  const matched = [];

  const queryOne = async (term, mkt) => {
    const qExpr = `${query} "${term}"`;
    const url = `https://www.bing.com/news/search?q=${encodeURIComponent(qExpr)}&format=rss&mkt=${mkt}&qft=${qft}`;
    const xml = await fetchWithTimeout(url, { timeoutMs: 3800, accept: 'application/xml,text/xml,*/*' });
    const parsed = parseRssItems(xml, { sourceFallback: term, stripGoogleSuffix: false });
    // Strictly keep recent items that genuinely mention both the query and the requested platform
    for (const item of parsed) {
      if (filterMentionsByRange([item], range).length === 0) continue;
      if (!matchesQueryTokens(item, query)) continue;
      if (classifyMentionPlatform(item) !== platformKey) continue;
      const key = item.title.toLowerCase().slice(0, 60);
      if (seen.has(key)) continue;
      seen.add(key);
      matched.push({
        ...item,
        id: `bn-${platformKey}-${matched.length + 1}`,
        platform: platformKey,
        channel: 'social',
        source: item.source ? `${PLATFORM_META[platformKey].name} · ${item.source}` : PLATFORM_META[platformKey].name,
        lang,
      });
      if (matched.length >= 8) break;
    }
  };

  for (const term of terms) {
    try {
      await queryOne(term, loc.mkt);
    } catch {
      // continue trying secondary term/market
    }
    if (matched.length >= 3) break;
  }

  if (matched.length === 0 && loc.mkt !== 'en-US') {
    try {
      await queryOne(terms[0], 'en-US');
    } catch {
      // ignore fallback market error
    }
  }

  return filterMentionsByRange(matched, range).slice(0, 8);
}

async function fetchHackerNews(query, range) {
  const minSec = Math.floor(getRangeCutoffMs(range) / 1000);
  const url =
    `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(query)}` +
    `&tags=(story,comment)&numericFilters=created_at_i>${minSec}&hitsPerPage=16`;
  const text = await fetchWithTimeout(url, { timeoutMs: 3500, accept: 'application/json' });
  const data = JSON.parse(text);
  const hits = Array.isArray(data?.hits) ? data.hits : [];
  return hits
    .map((hit, i) => {
      const isComment = !hit.title && Boolean(hit.comment_text);
      const title = isComment
        ? hit.story_title || stripHtml(hit.comment_text).slice(0, 118)
        : hit.title || '';
      const snippet = isComment
        ? stripHtml(hit.comment_text).slice(0, 220)
        : stripHtml(hit.story_text || '').slice(0, 220);
      if (!title) return null;
      const itemUrl = hit.url || `https://news.ycombinator.com/item?id=${hit.story_id || hit.objectID}`;
      const classified = classifyMentionPlatform({ title, snippet, url: itemUrl, source: 'Hacker News' });
      const platform = classified === 'news' ? 'open_social' : classified;
      return {
        id: `hn-${hit.objectID || i + 1}`,
        title,
        snippet,
        url: itemUrl,
        source: platform === 'open_social' ? 'Hacker News' : `${PLATFORM_META[platform].name} · HN`,
        platform,
        channel: 'social',
        publishedAt: hit.created_at || new Date().toISOString(),
        lang: 'en',
      };
    })
    .filter(Boolean)
    .slice(0, 14);
}

async function fetchLemmy(query, range) {
  const url = `https://lemmy.world/api/v3/search?q=${encodeURIComponent(query)}&type_=Posts&sort=New&limit=12`;
  const text = await fetchWithTimeout(url, { timeoutMs: 3500, accept: 'application/json' });
  const data = JSON.parse(text);
  const posts = Array.isArray(data?.posts) ? data.posts : [];
  const parsed = posts
    .map((entry, i) => {
      const p = entry?.post;
      if (!p?.name) return null;
      const pubDate = p.published ? new Date(p.published) : new Date();
      const title = stripHtml(p.name);
      const snippet = stripHtml(p.body || '').slice(0, 220);
      const itemUrl = p.ap_id || p.url || `https://lemmy.world/post/${p.id}`;
      const classified = classifyMentionPlatform({ title, snippet, url: p.url || itemUrl, source: 'Lemmy' });
      const platform = classified === 'news' ? 'open_social' : classified;
      const communityName = entry?.community?.name ? `Lemmy · ${entry.community.name}` : 'Lemmy';
      return {
        id: `lm-${p.id || i + 1}`,
        title,
        snippet,
        url: itemUrl,
        source: platform === 'open_social' ? communityName : `${PLATFORM_META[platform].name} · Lemmy`,
        platform,
        channel: 'social',
        publishedAt: Number.isFinite(pubDate.getTime()) ? pubDate.toISOString() : new Date().toISOString(),
        lang: 'en',
      };
    })
    .filter(Boolean);
  return filterMentionsByRange(parsed, range).slice(0, 10);
}

async function fetchMastodon(query, lang, range = '7d') {
  const tag = buildMastodonTag(query);
  if (!tag) return [];
  const url = `https://mastodon.social/api/v1/timelines/tag/${encodeURIComponent(tag)}?limit=12`;
  const text = await fetchWithTimeout(url, { timeoutMs: 3500, accept: 'application/json' });
  const statuses = JSON.parse(text);
  if (!Array.isArray(statuses)) return [];
  const parsed = statuses
    .map((st, i) => {
      const content = stripHtml(st?.content || '');
      if (!content || content.length < 18) return null;
      const author = st?.account?.acct || st?.account?.username || 'mastodon';
      const title = content.length > 118 ? `${content.slice(0, 115).trim()}…` : content;
      const snippet = content.length > 118 ? content.slice(0, 220) : '';
      const classified = classifyMentionPlatform({ title, snippet, url: st.url || '', source: author });
      const platform = classified === 'news' ? 'open_social' : classified;
      return {
        id: `ms-${st.id || i + 1}`,
        title,
        snippet,
        url: st.url || '',
        source: platform === 'open_social' ? `Mastodon (@${author})` : `${PLATFORM_META[platform].name} · @${author}`,
        platform,
        channel: 'social',
        publishedAt: st.created_at || new Date().toISOString(),
        lang: st.language || lang,
      };
    })
    .filter(Boolean);
  return filterMentionsByRange(parsed, range).slice(0, 10);
}

function parseFlexibleDateToIso(rawDate) {
  if (!rawDate) return new Date().toISOString();
  const parsed = Date.parse(rawDate);
  if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
  if (/\d/.test(String(rawDate))) return parseRelativeTimeToIso(rawDate);
  return new Date().toISOString();
}

async function fetchSerperSite(query, lang, siteExpr, platformKey, apiKey, range = '7d') {
  const text = await fetchWithTimeout('https://google.serper.dev/search', {
    method: 'POST',
    timeoutMs: 4000,
    accept: 'application/json',
    extraHeaders: { 'X-API-KEY': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      q: `${siteExpr} ${query}`,
      num: 10,
      tbs: getSerperTbs(range),
      gl: (LOCALE_CONFIG[lang] || LOCALE_CONFIG.en).gl.toLowerCase(),
      hl: (LOCALE_CONFIG[lang] || LOCALE_CONFIG.en).hl.split('-')[0],
    }),
  });
  const data = JSON.parse(text);
  const organic = Array.isArray(data?.organic) ? data.organic : [];
  const items = organic
    .map((it, i) => ({
      id: `serp-${platformKey}-${i + 1}`,
      title: stripHtml(it.title || ''),
      snippet: stripHtml(it.snippet || '').slice(0, 220),
      url: it.link || '',
      source: PLATFORM_META[platformKey].name,
      platform: platformKey,
      channel: 'social',
      publishedAt: parseFlexibleDateToIso(it.date),
      lang,
    }))
    .filter((x) => x.title);
  return filterMentionsByRange(items, range);
}

async function fetchMonidFreeSearchSite(query, lang, includeDomains, platformKey, apiKey, range = '7d') {
  const recencyMinutes = { '24h': 1440, '7d': 10080, '30d': 43200 }[range] || 10080;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  let text;
  try {
    const res = await fetch('https://api.monid.ai/v1/run', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        provider: 'tinyfish',
        endpoint: '/free/search',
        maxCost: 0,
        input: {
          queryParams: {
            query,
            include_domains: includeDomains.join(','),
            recency_minutes: String(recencyMinutes),
          },
        },
      }),
      signal: controller.signal,
    });
    text = await res.text();
    if (!res.ok) {
      let detail = '';
      try {
        const errJson = JSON.parse(text);
        const msg = errJson?.message || errJson?.error || errJson?.errorCode;
        detail = msg ? `: ${String(msg).slice(0, 140)}` : '';
      } catch {
        /* ignore non-JSON body */
      }
      throw new Error(`HTTP ${res.status}${detail}`);
    }
  } finally {
    clearTimeout(timer);
  }
  const data = JSON.parse(text);
  if (data?.status === 'BLOCKED' || data?.status === 'FAILED') {
    throw new Error(String(data?.error || data?.message || data.status).slice(0, 140));
  }
  const out = data?.output ?? data?.result ?? data;
  const results = Array.isArray(out)
    ? out
    : Array.isArray(out?.results)
      ? out.results
      : Array.isArray(out?.data?.results)
        ? out.data.results
        : Array.isArray(out?.items)
          ? out.items
          : [];
  const items = results
    .map((it, i) => ({
      id: `monid-${platformKey}-${i + 1}`,
      title: stripHtml(it.title || it.name || ''),
      snippet: stripHtml(it.snippet || it.description || it.content || it.text || '').slice(0, 220),
      url: it.url || it.link || '',
      source: PLATFORM_META[platformKey].name,
      platform: platformKey,
      channel: 'social',
      publishedAt: parseFlexibleDateToIso(
        it.published_date || it.publishedAt || it.date || it.created_at
      ),
      lang,
    }))
    .filter((x) => x.title);
  return filterMentionsByRange(items, range);
}

async function fetchTavilySite(query, lang, includeDomains, platformKey, apiKey, range = '7d') {
  const timeRange = { '24h': 'day', '7d': 'week', '30d': 'month' }[range] || 'week';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  let text;
  try {
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        query,
        search_depth: 'basic',
        max_results: 10,
        time_range: timeRange,
        include_domains: includeDomains,
        include_published_date: true,
        include_answer: false,
        include_raw_content: false,
        include_images: false,
      }),
      signal: controller.signal,
    });
    text = await res.text();
    if (!res.ok) {
      let detail = '';
      try {
        const errJson = JSON.parse(text);
        const msg = errJson?.detail?.error || errJson?.detail || errJson?.error || errJson?.message;
        detail = msg ? `: ${String(msg).slice(0, 140)}` : '';
      } catch {
        /* ignore non-JSON body */
      }
      throw new Error(`HTTP ${res.status}${detail}`);
    }
  } finally {
    clearTimeout(timer);
  }
  const data = JSON.parse(text);
  const results = Array.isArray(data?.results) ? data.results : [];
  const items = results
    .map((it, i) => ({
      id: `tavily-${platformKey}-${i + 1}`,
      title: stripHtml(it.title || ''),
      snippet: stripHtml(it.content || '').slice(0, 220),
      url: it.url || '',
      source: PLATFORM_META[platformKey].name,
      platform: platformKey,
      channel: 'social',
      publishedAt: parseFlexibleDateToIso(it.published_date),
      lang,
    }))
    .filter((x) => x.title);
  return filterMentionsByRange(items, range);
}

async function fetchExaSite(query, lang, includeDomains, platformKey, apiKey, range = '7d') {
  const days = { '24h': 1, '7d': 7, '30d': 30 }[range] || 7;
  const startPublishedDate = new Date(Date.now() - days * 86400_000).toISOString();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  let text;
  try {
    const res = await fetch('https://api.exa.ai/search', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
      },
      body: JSON.stringify({
        query,
        type: 'auto',
        numResults: 10,
        includeDomains,
        startPublishedDate,
        contents: { highlights: { maxCharacters: 240 } },
      }),
      signal: controller.signal,
    });
    text = await res.text();
    if (!res.ok) {
      let detail = '';
      try {
        const errJson = JSON.parse(text);
        const msg = errJson?.error || errJson?.message;
        detail = msg ? `: ${String(msg).slice(0, 140)}` : '';
      } catch {
        /* ignore non-JSON body */
      }
      throw new Error(`HTTP ${res.status}${detail}`);
    }
  } finally {
    clearTimeout(timer);
  }
  const data = JSON.parse(text);
  const results = Array.isArray(data?.results) ? data.results : [];
  const items = results
    .map((it, i) => {
      const highlight = Array.isArray(it.highlights) ? it.highlights.join(' ') : it.text || '';
      return {
        id: `exa-${platformKey}-${i + 1}`,
        title: stripHtml(it.title || ''),
        snippet: stripHtml(highlight).slice(0, 220),
        url: it.url || '',
        source: PLATFORM_META[platformKey].name,
        platform: platformKey,
        channel: 'social',
        publishedAt: parseFlexibleDateToIso(it.publishedDate),
        lang,
      };
    })
    .filter((x) => x.title);
  return filterMentionsByRange(items, range);
}

async function fetchSerpApiSite(query, lang, siteExpr, platformKey, apiKey, range = '7d') {
  const locale = LOCALE_CONFIG[lang] || LOCALE_CONFIG.en;
  const params = new URLSearchParams({
    engine: 'google',
    q: `${siteExpr} ${query}`,
    num: '10',
    tbs: getSerperTbs(range),
    gl: locale.gl.toLowerCase(),
    hl: locale.hl.split('-')[0],
    api_key: apiKey,
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  let text;
  try {
    const res = await fetch(`https://serpapi.com/search.json?${params.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    text = await res.text();
    if (!res.ok) {
      let detail = '';
      try {
        const errJson = JSON.parse(text);
        const msg = errJson?.error || errJson?.message;
        detail = msg ? `: ${String(msg).slice(0, 140)}` : '';
      } catch {
        /* ignore non-JSON body */
      }
      throw new Error(`HTTP ${res.status}${detail}`);
    }
  } finally {
    clearTimeout(timer);
  }
  const data = JSON.parse(text);
  if (data?.error) {
    throw new Error(String(data.error).slice(0, 140));
  }
  const organic = Array.isArray(data?.organic_results) ? data.organic_results : [];
  const items = organic
    .map((it, i) => ({
      id: `serpapi-${platformKey}-${i + 1}`,
      title: stripHtml(it.title || ''),
      snippet: stripHtml(it.snippet || '').slice(0, 220),
      url: it.link || '',
      source: PLATFORM_META[platformKey].name,
      platform: platformKey,
      channel: 'social',
      publishedAt: parseFlexibleDateToIso(it.date),
      lang,
    }))
    .filter((x) => x.title);
  return filterMentionsByRange(items, range);
}

async function fetchBraveSite(query, lang, siteExpr, platformKey, apiKey, range = '7d') {
  const freshness = getBraveFreshness(range);
  const url =
    `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(`${siteExpr} ${query}`)}` +
    `&count=10&freshness=${freshness}`;
  const text = await fetchWithTimeout(url, {
    timeoutMs: 4000,
    accept: 'application/json',
    extraHeaders: { 'X-Subscription-Token': apiKey },
  });
  const data = JSON.parse(text);
  const results = Array.isArray(data?.web?.results) ? data.web.results : [];
  const items = results
    .map((it, i) => ({
      id: `brave-${platformKey}-${i + 1}`,
      title: stripHtml(it.title || ''),
      snippet: stripHtml(it.description || '').slice(0, 220),
      url: it.url || '',
      source: PLATFORM_META[platformKey].name,
      platform: platformKey,
      channel: 'social',
      publishedAt: parseFlexibleDateToIso(it.page_age || it.age),
      lang,
    }))
    .filter((x) => x.title);
  return filterMentionsByRange(items, range);
}

async function fetchGoogleNewsOpportunistic(queryExpr, lang, limit, idPrefix, range = '7d') {
  const loc = LOCALE_CONFIG[lang] || LOCALE_CONFIG.en;
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(queryExpr)}&hl=${loc.hl}&gl=${loc.gl}&ceid=${loc.ceid}`;
  const xml = await fetchWithTimeout(url, {
    timeoutMs: 2500,
    accept: 'application/rss+xml, application/xml, text/xml, */*',
    acceptLang: loc.acceptLang,
  });
  const parsed = parseRssItems(xml, { sourceFallback: 'News', stripGoogleSuffix: true });
  return filterMentionsByRange(parsed, range).slice(0, limit).map((item, i) => {
    const plat = classifyMentionPlatform(item);
    return {
      ...item,
      id: `${idPrefix}-${i + 1}`,
      platform: plat,
      channel: plat === 'news' ? 'news' : 'social',
      source: plat !== 'news' && item.source ? `${PLATFORM_META[plat].name} · ${item.source}` : item.source,
      lang,
    };
  });
}

async function fetchGoogleNewsSite(query, lang, domain, platformKey, range = '7d', timeoutMs = 2500) {
  const loc = LOCALE_CONFIG[lang] || LOCALE_CONFIG.en;
  const whenToken = getGoogleWhenToken(range);
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`site:${domain} ${query} when:${whenToken}`)}&hl=${loc.hl}&gl=${loc.gl}&ceid=${loc.ceid}`;
  const xml = await fetchWithTimeout(url, {
    timeoutMs,
    accept: 'application/rss+xml, application/xml, text/xml, */*',
    acceptLang: loc.acceptLang,
  });
  const parsed = parseRssItems(xml, {
    sourceFallback: PLATFORM_META[platformKey].name,
    stripGoogleSuffix: true,
  });
  return filterMentionsByRange(parsed, range).slice(0, 10).map((item, i) => ({
    ...item,
    id: `gnsite-${platformKey}-${i + 1}`,
    platform: platformKey,
    channel: 'social',
    source: PLATFORM_META[platformKey].name,
    lang,
  }));
}

/**
 * Deduplicate mentions globally by normalized title, preserving highest-priority attribution:
 * 6 specific social platforms > open_social > news, breaking ties newest-first.
 */
export function deduplicateByPriority(items) {
  const priority = {
    youtube: 1,
    instagram: 1,
    threads: 1,
    x: 1,
    reddit: 1,
    tiktok: 1,
    open_social: 2,
    news: 3,
  };
  const sorted = [...items].sort((a, b) => {
    const pDiff = (priority[a.platform] || 9) - (priority[b.platform] || 9);
    if (pDiff !== 0) return pDiff;
    return (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0);
  });
  const seen = new Set();
  const unique = [];
  for (const item of sorted) {
    const key = String(item.title || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '')
      .slice(0, 64);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }
  return unique;
}

/**
 * Run a fast supplementary Bing News quoted-platform pass for missing social platforms
 * when Auto corpus-language detection discovers the corpus language differs from initialLang.
 */
export async function fetchSupplementaryBingSocial(query, lang = 'id', missingPlatforms = [], range = '7d') {
  const normLang = normalizeLang(lang);
  const targets = missingPlatforms.filter((p) =>
    ['instagram', 'threads', 'x', 'reddit', 'tiktok'].includes(p)
  );
  if (targets.length === 0) return { mentions: [], providerStatus: [] };

  const tasks = targets.map((p) => ({
    id: `bing-supp-${p}`,
    label: `Bing Supp ${PLATFORM_META[p].name}`,
    run: () => fetchBingNewsQuotedPlatform(query, normLang, p, getBingPlatformTerms(p, normLang), range),
  }));

  const settled = await runWithConcurrency(tasks, 4);
  const mentions = [];
  const providerStatus = [];
  for (let i = 0; i < tasks.length; i++) {
    const t = tasks[i];
    const res = settled[i];
    if (res.status === 'fulfilled') {
      const list = Array.isArray(res.value) ? res.value : [];
      mentions.push(...list);
      providerStatus.push({ id: t.id, name: t.label, status: list.length > 0 ? 'ok' : 'empty', count: list.length });
    } else {
      providerStatus.push({
        id: t.id,
        name: t.label,
        status: 'error',
        count: 0,
        error: res.reason?.name === 'AbortError' ? 'timeout' : String(res.reason?.message || 'error'),
      });
    }
  }
  return { mentions: filterMentionsByRange(mentions, range), providerStatus };
}

/**
 * Aggregate live mentions across Cloudflare-edge-safe direct sources using bounded concurrency.
 */
export async function fetchLiveMentions({
  query,
  lang = 'en',
  range = '7d',
  platforms = PLATFORMS,
  runtime = 'cloudflare-pages',
  env = {},
}) {
  // Ops switch: simulate paid search outage or force a specific fallback (tavily|exa|serpapi) for testing.
  const forcedFallback = String(env?.FORCE_FALLBACK || '').trim().toLowerCase();
  if (env?.DISABLE_PAID_SEARCH || forcedFallback) {
    env = { ...env, SERPER_API_KEY: undefined, BRAVE_API_KEY: undefined };
  }
  const normLang = normalizeLang(lang);
  const whenToken = getGoogleWhenToken(range);
  const allowed = new Set(platforms);
  const isEdge = runtime === 'cloudflare-pages';

  const tasks = [
    { id: 'youtube-direct', label: 'YouTube Search', run: () => fetchYouTubeDirect(query, normLang, range) },
    { id: 'bsky-instagram', label: 'Bluesky IG', run: () => fetchBlueskyByDomain(query, normLang, ['instagram.com'], 'instagram', 10, 'instagram', range) },
    { id: 'bsky-threads', label: 'Bluesky Threads', run: () => fetchBlueskyByDomain(query, normLang, ['threads.com', 'threads.net'], 'threads', 10, 'threads', range) },
    { id: 'bsky-x', label: 'Bluesky X', run: () => fetchBlueskyByDomain(query, normLang, ['x.com', 'twitter.com'], 'x', 10, 'twitter', range) },
    { id: 'bsky-reddit', label: 'Bluesky Reddit', run: () => fetchBlueskyByDomain(query, normLang, ['reddit.com'], 'reddit', 10, 'reddit', range) },
    { id: 'bsky-tiktok', label: 'Bluesky TikTok', run: () => fetchBlueskyByDomain(query, normLang, ['tiktok.com'], 'tiktok', 10, 'tiktok', range) },
    { id: 'bluesky', label: 'Bluesky', run: () => fetchBlueskyGeneral(query, normLang, range) },
    { id: 'bing-news', label: 'Bing News', run: () => fetchBingNewsMain(query, normLang, range) },
    { id: 'bing-instagram', label: 'Bing IG', run: () => fetchBingNewsQuotedPlatform(query, normLang, 'instagram', getBingPlatformTerms('instagram', normLang), range) },
    { id: 'bing-threads', label: 'Bing Threads', run: () => fetchBingNewsQuotedPlatform(query, normLang, 'threads', getBingPlatformTerms('threads', normLang), range) },
    { id: 'bing-twitter', label: 'Bing X', run: () => fetchBingNewsQuotedPlatform(query, normLang, 'x', getBingPlatformTerms('x', normLang), range) },
    { id: 'bing-reddit', label: 'Bing Reddit', run: () => fetchBingNewsQuotedPlatform(query, normLang, 'reddit', getBingPlatformTerms('reddit', normLang), range) },
    { id: 'bing-tiktok', label: 'Bing TikTok', run: () => fetchBingNewsQuotedPlatform(query, normLang, 'tiktok', getBingPlatformTerms('tiktok', normLang), range) },
    { id: 'hn', label: 'Hacker News', run: () => fetchHackerNews(query, range) },
    { id: 'lemmy', label: 'Lemmy', run: () => fetchLemmy(query, range) },
    { id: 'mastodon', label: 'Mastodon', run: () => fetchMastodon(query, normLang, range) },
  ];

  // Optional direct search API keys (when configured in Cloudflare Pages Environment Variables)
  const siteSpecs = [
    { key: 'instagram', site: 'site:instagram.com' },
    { key: 'threads', site: '(site:threads.net OR site:threads.com)' },
    { key: 'x', site: 'site:x.com' },
    { key: 'reddit', site: 'site:reddit.com' },
    { key: 'tiktok', site: 'site:tiktok.com' },
  ];
  if (env?.SERPER_API_KEY) {
    for (const s of siteSpecs) {
      tasks.push({
        id: `serper-${s.key}`,
        label: `Serper ${PLATFORM_META[s.key].name}`,
        run: () => fetchSerperSite(query, normLang, s.site, s.key, env.SERPER_API_KEY, range),
      });
    }
  } else if (env?.BRAVE_API_KEY) {
    for (const s of siteSpecs) {
      tasks.push({
        id: `brave-${s.key}`,
        label: `Brave ${PLATFORM_META[s.key].name}`,
        run: () => fetchBraveSite(query, normLang, s.site, s.key, env.BRAVE_API_KEY, range),
      });
    }
  }

  // Only attempt broad Google News RSS outside Cloudflare edge (edge POPs often return 503/timeout)
  if (!isEdge) {
    tasks.push({
      id: 'gn-social',
      label: 'Google News Social',
      run: () =>
        fetchGoogleNewsOpportunistic(
          `${query} (Instagram OR Threads OR Twitter OR Reddit OR TikTok) when:${whenToken}`,
          normLang,
          20,
          'gns',
          range
        ),
    });
    tasks.push({
      id: 'gn-news',
      label: 'Google News',
      run: () => fetchGoogleNewsOpportunistic(`${query} when:${whenToken}`, normLang, 18, 'gn', range),
    });
  }

  // Phase 1: Max 5 concurrent sockets keeps Cloudflare Workers under its 6-connection ceiling
  const settled = await runWithConcurrency(tasks, 5);

  const collected = [];
  const providerStatus = [];

  for (let i = 0; i < tasks.length; i++) {
    const t = tasks[i];
    const res = settled[i];
    if (res.status === 'fulfilled') {
      const list = Array.isArray(res.value) ? res.value : [];
      collected.push(...list);
      providerStatus.push({ id: t.id, name: t.label, status: list.length > 0 ? 'ok' : 'empty', count: list.length });
    } else {
      providerStatus.push({
        id: t.id,
        name: t.label,
        status: 'error',
        count: 0,
        error: res.reason?.name === 'AbortError' ? 'timeout' : String(res.reason?.message || 'error'),
      });
    }
  }

  let deduped = filterMentionsByRange(
    deduplicateByPriority(collected).filter((m) => allowed.has(m.platform)),
    range
  );

  // Phase 2: Opportunistic Google News site: canary for sparse social platforms (< 3 fresh items)
  const sparseSocial = ['instagram', 'threads', 'x', 'reddit', 'tiktok']
    .filter((p) => allowed.has(p))
    .map((p) => ({
      platform: p,
      count: deduped.filter((m) => m.platform === p).length,
    }))
    .filter((x) => x.count < 3)
    .sort((a, b) => a.count - b.count)
    .map((x) => x.platform);

  // Phase 1.5: Monthly-free fallback chain (Tavily -> Exa -> SerpApi) when no primary search
  // key is configured or all primary calls failed (e.g. Serper credits exhausted).
  // Stops on the first healthy fallback provider so we don't burn credits across multiple APIs.
  const fallbackDomains = {
    instagram: ['instagram.com'],
    threads: ['threads.net', 'threads.com'],
    x: ['x.com', 'twitter.com'],
    reddit: ['reddit.com'],
    tiktok: ['tiktok.com'],
  };
  const fallbackSites = {
    instagram: 'site:instagram.com',
    threads: '(site:threads.net OR site:threads.com)',
    x: 'site:x.com',
    reddit: 'site:reddit.com',
    tiktok: 'site:tiktok.com',
  };
  const fallbackChain = [
    env?.MONID_API_KEY
      ? {
          key: 'monid',
          label: 'Monid Free',
          runPlatform: (p) => fetchMonidFreeSearchSite(query, normLang, fallbackDomains[p], p, env.MONID_API_KEY, range),
        }
      : null,
    env?.TAVILY_API_KEY
      ? {
          key: 'tavily',
          label: 'Tavily',
          runPlatform: (p) => fetchTavilySite(query, normLang, fallbackDomains[p], p, env.TAVILY_API_KEY, range),
        }
      : null,
    env?.EXA_API_KEY
      ? {
          key: 'exa',
          label: 'Exa',
          runPlatform: (p) => fetchExaSite(query, normLang, fallbackDomains[p], p, env.EXA_API_KEY, range),
        }
      : null,
    env?.SERPAPI_API_KEY
      ? {
          key: 'serpapi',
          label: 'SerpApi',
          runPlatform: (p) => fetchSerpApiSite(query, normLang, fallbackSites[p], p, env.SERPAPI_API_KEY, range),
        }
      : null,
  ]
    .filter(Boolean)
    .filter((fb) => !forcedFallback || fb.key === forcedFallback);

  const hasAnyFallback = fallbackChain.length > 0;
  const paidStatuses = providerStatus.filter((p) => /^(serper|brave)-/.test(p.id));
  const paidDown =
    paidStatuses.length === 0
      ? !env?.SERPER_API_KEY && !env?.BRAVE_API_KEY
      : paidStatuses.every((p) => p.status === 'error');

  if (hasAnyFallback && paidDown && sparseSocial.length > 0) {
    for (const fb of fallbackChain) {
      const fbTasks = sparseSocial.map((p) => ({
        id: `${fb.key}-${p}`,
        label: `${fb.label} ${PLATFORM_META[p].name}`,
        run: () => fb.runPlatform(p),
      }));
      const fbSettled = await runWithConcurrency(fbTasks, 3);
      let allErrored = true;
      fbTasks.forEach((t, i) => {
        const r = fbSettled[i];
        if (r.status === 'fulfilled') {
          allErrored = false;
          const list = Array.isArray(r.value) ? r.value : [];
          collected.push(...list);
          providerStatus.push({ id: t.id, name: t.label, status: list.length > 0 ? 'ok' : 'empty', count: list.length });
        } else {
          providerStatus.push({
            id: t.id,
            name: t.label,
            status: 'error',
            count: 0,
            error: r.reason?.name === 'AbortError' ? 'timeout' : String(r.reason?.message || 'error'),
          });
        }
      });
      deduped = filterMentionsByRange(
        deduplicateByPriority(collected).filter((m) => allowed.has(m.platform)),
        range
      );
      // If this fallback provider responded without failing across all platforms, stop here.
      if (!allErrored) break;
    }
  }

  if (sparseSocial.length > 0 && !hasAnyFallback && !env?.SERPER_API_KEY && !env?.BRAVE_API_KEY) {
    const domainMap = {
      instagram: 'instagram.com',
      threads: 'threads.com',
      x: 'x.com',
      reddit: 'reddit.com',
      tiktok: 'tiktok.com',
    };
    const firstPlat = sparseSocial[0];
    const canaryTimeoutMs = isEdge ? 1200 : 2500;
    let canaryOk = false;
    try {
      const canaryItems = await fetchGoogleNewsSite(query, normLang, domainMap[firstPlat], firstPlat, range, canaryTimeoutMs);
      canaryOk = true;
      if (canaryItems.length > 0) collected.push(...canaryItems);
      providerStatus.push({
        id: `gn-site-${firstPlat}`,
        name: `Google News ${PLATFORM_META[firstPlat].name}`,
        status: canaryItems.length > 0 ? 'ok' : 'empty',
        count: canaryItems.length,
      });
    } catch (err) {
      providerStatus.push({
        id: 'gn-site-canary',
        name: 'Google News Site Canary',
        status: 'error',
        count: 0,
        error: err?.name === 'AbortError' ? 'timeout' : String(err?.message || 'error'),
      });
    }

    if (canaryOk && sparseSocial.length > 1) {
      const restTasks = sparseSocial.slice(1).map((p) => ({
        id: `gn-site-${p}`,
        label: `Google News ${PLATFORM_META[p].name}`,
        run: () => fetchGoogleNewsSite(query, normLang, domainMap[p], p, range, 2800),
      }));
      // Limit concurrency to 2 to avoid Google News RSS 429 burst throttling
      const restSettled = await runWithConcurrency(restTasks, 2);
      for (let i = 0; i < restTasks.length; i++) {
        const t = restTasks[i];
        const res = restSettled[i];
        if (res.status === 'fulfilled') {
          const list = Array.isArray(res.value) ? res.value : [];
          if (list.length > 0) collected.push(...list);
          providerStatus.push({ id: t.id, name: t.label, status: list.length > 0 ? 'ok' : 'empty', count: list.length });
        } else {
          providerStatus.push({
            id: t.id,
            name: t.label,
            status: 'error',
            count: 0,
            error: res.reason?.name === 'AbortError' ? 'timeout' : String(res.reason?.message || 'error'),
          });
        }
      }
    }
    if (canaryOk) {
      deduped = filterMentionsByRange(
        deduplicateByPriority(collected).filter((m) => allowed.has(m.platform)),
        range
      );
    }
  }

  const sourceStatus = PLATFORMS.filter((p) => allowed.has(p)).map((p) => {
    const count = deduped.filter((m) => m.platform === p).length;
    return {
      id: p,
      name: PLATFORM_META[p].name,
      platform: p,
      channel: PLATFORM_META[p].channel,
      status: count > 0 ? 'ok' : 'empty',
      count,
    };
  });

  return { mentions: deduped, sourceStatus, providerStatus };
}
