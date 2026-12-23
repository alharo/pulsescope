/**
 * Zero-dependency, Cloudflare-Workers-native live media monitoring & social listening engine.
 *
 * Uses a concurrency-limited worker pool (max 4 simultaneous outbound connections, staying
 * safely under Cloudflare Workers' 6-connection limit) and cancels non-OK response bodies
 * immediately so sockets never stall.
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
  if (/instagram\.com/.test(url) || /\binstagram\b|\big reels?\b/.test(text)) return 'instagram';
  if (/threads\.(?:net|com)/.test(url) || /\bmeta threads\b|\bon threads\b|\bdi threads\b|\bthreads app\b|\bthreads\b/.test(text)) {
    return 'threads';
  }
  if (/reddit\.com/.test(url) || /\breddit\b|\bsubreddit\b|\br\/[a-z0-9_]+\b/.test(text)) return 'reddit';
  if (/(?:^https?:\/\/(?:www\.)?(?:x|twitter)\.com\/)/.test(url) || /\btwitter\b|\btweet(?:ed|s)?\b|\bon x\b|\bdi x\b/.test(text)) {
    return 'x';
  }
  return 'news';
}

/**
 * Convert YouTube relative published text (e.g. "2 days ago", "3 jam yang lalu", "5h ago")
 * into an ISO timestamp string.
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
 * Fetch wrapper with AbortController timeout and immediate body cleanup on error status.
 */
async function fetchWithTimeout(url, { timeoutMs = 4500, accept = 'application/json, application/xml, text/xml, */*', acceptLang = 'en-US,en;q=0.9' } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: accept,
        'Accept-Language': acceptLang,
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
 * Run async task functions with bounded concurrency (default 4) so Cloudflare Workers'
 * 6-simultaneous-connection limit is never exhausted.
 */
async function runWithConcurrency(tasks, limit = 4) {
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

async function fetchYouTubeDirect(query, lang) {
  const loc = LOCALE_CONFIG[lang] || LOCALE_CONFIG.en;
  // sp=CAISBAgCEAE%3D biases toward recent/relevant uploads
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=CAISBAgCEAE%3D`;
  const html = await fetchWithTimeout(url, {
    timeoutMs: 4500,
    accept: 'text/html,application/xhtml+xml,*/*',
    acceptLang: loc.acceptLang,
  });
  return parseYouTubeInitialData(html, lang, 16);
}

async function fetchBingNewsMain(query, lang) {
  const loc = LOCALE_CONFIG[lang] || LOCALE_CONFIG.en;
  const tryFetch = async (mkt) => {
    const url = `https://www.bing.com/news/search?q=${encodeURIComponent(query)}&format=rss&mkt=${mkt}`;
    const xml = await fetchWithTimeout(url, { timeoutMs: 4500, accept: 'application/xml,text/xml,*/*' });
    return parseRssItems(xml, { sourceFallback: 'Bing News', stripGoogleSuffix: false });
  };
  let parsed = await tryFetch(loc.mkt);
  if (parsed.length === 0 && loc.mkt !== 'en-US') {
    parsed = await tryFetch('en-US');
  }
  return parsed.slice(0, 14).map((item, i) => {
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

async function fetchBingNewsSocial(query, lang) {
  const loc = LOCALE_CONFIG[lang] || LOCALE_CONFIG.en;
  const socialExpr = `${query} (TikTok OR Instagram OR Reddit OR Twitter OR Threads OR YouTube)`;
  const url = `https://www.bing.com/news/search?q=${encodeURIComponent(socialExpr)}&format=rss&mkt=${loc.mkt}`;
  const xml = await fetchWithTimeout(url, { timeoutMs: 4500, accept: 'application/xml,text/xml,*/*' });
  const parsed = parseRssItems(xml, { sourceFallback: 'Social Coverage', stripGoogleSuffix: false });
  return parsed.slice(0, 16).map((item, i) => {
    const plat = classifyMentionPlatform(item);
    return {
      ...item,
      id: `bns-${i + 1}`,
      platform: plat,
      channel: plat === 'news' ? 'news' : 'social',
      source: plat !== 'news' && item.source ? `${PLATFORM_META[plat].name} · ${item.source}` : item.source,
      lang,
    };
  });
}

async function fetchBluesky(query, lang) {
  const url = `https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=${encodeURIComponent(query)}&limit=18`;
  const text = await fetchWithTimeout(url, { timeoutMs: 4000, accept: 'application/json' });
  const data = JSON.parse(text);
  const posts = Array.isArray(data?.posts) ? data.posts : [];
  return posts
    .map((p, i) => {
      const content = stripHtml(p?.record?.text || '');
      if (!content || content.length < 14) return null;
      const handle = p?.author?.handle || 'bsky.social';
      const rkey = String(p?.uri || '').split('/').pop() || '';
      const urlPost = rkey ? `https://bsky.app/profile/${handle}/post/${rkey}` : '';
      return {
        id: `bsky-${p?.cid || i + 1}`,
        title: content.length > 118 ? `${content.slice(0, 115).trim()}…` : content,
        snippet: content.length > 118 ? content.slice(0, 220) : '',
        url: urlPost,
        source: `Bluesky (@${handle})`,
        platform: 'open_social',
        channel: 'social',
        publishedAt: p?.record?.createdAt || p?.indexedAt || new Date().toISOString(),
        lang,
      };
    })
    .filter(Boolean)
    .slice(0, 16);
}

async function fetchHackerNews(query, range) {
  const minSec = Math.floor(getRangeCutoffMs(range) / 1000);
  const url =
    `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(query)}` +
    `&tags=(story,comment)&numericFilters=created_at_i>${minSec}&hitsPerPage=18`;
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
      return {
        id: `hn-${hit.objectID || i + 1}`,
        title,
        snippet,
        url: hit.url || `https://news.ycombinator.com/item?id=${hit.story_id || hit.objectID}`,
        source: isComment ? 'Hacker News' : 'Hacker News',
        platform: 'open_social',
        channel: 'social',
        publishedAt: hit.created_at || new Date().toISOString(),
        lang: 'en',
      };
    })
    .filter(Boolean)
    .slice(0, 14);
}

async function fetchLemmy(query, range) {
  const cutoffMs = getRangeCutoffMs(range);
  const url = `https://lemmy.world/api/v3/search?q=${encodeURIComponent(query)}&type_=Posts&sort=New&limit=12`;
  const text = await fetchWithTimeout(url, { timeoutMs: 3500, accept: 'application/json' });
  const data = JSON.parse(text);
  const posts = Array.isArray(data?.posts) ? data.posts : [];
  return posts
    .map((entry, i) => {
      const p = entry?.post;
      if (!p?.name) return null;
      const pubDate = p.published ? new Date(p.published) : new Date();
      if (Number.isFinite(pubDate.getTime()) && pubDate.getTime() < cutoffMs - 7 * 86400 * 1000) {
        return null;
      }
      const communityName = entry?.community?.name ? `Lemmy · ${entry.community.name}` : 'Lemmy';
      return {
        id: `lm-${p.id || i + 1}`,
        title: stripHtml(p.name),
        snippet: stripHtml(p.body || '').slice(0, 220),
        url: p.ap_id || p.url || `https://lemmy.world/post/${p.id}`,
        source: communityName,
        platform: 'open_social',
        channel: 'social',
        publishedAt: Number.isFinite(pubDate.getTime()) ? pubDate.toISOString() : new Date().toISOString(),
        lang: 'en',
      };
    })
    .filter(Boolean)
    .slice(0, 10);
}

async function fetchMastodon(query, lang) {
  const tag = buildMastodonTag(query);
  if (!tag) return [];
  const url = `https://mastodon.social/api/v1/timelines/tag/${encodeURIComponent(tag)}?limit=12`;
  const text = await fetchWithTimeout(url, { timeoutMs: 3500, accept: 'application/json' });
  const statuses = JSON.parse(text);
  if (!Array.isArray(statuses)) return [];
  return statuses
    .map((st, i) => {
      const content = stripHtml(st?.content || '');
      if (!content || content.length < 18) return null;
      const author = st?.account?.acct || st?.account?.username || 'mastodon';
      return {
        id: `ms-${st.id || i + 1}`,
        title: content.length > 118 ? `${content.slice(0, 115).trim()}…` : content,
        snippet: content.length > 118 ? content.slice(0, 220) : '',
        url: st.url || '',
        source: `Mastodon (@${author})`,
        platform: 'open_social',
        channel: 'social',
        publishedAt: st.created_at || new Date().toISOString(),
        lang: st.language || lang,
      };
    })
    .filter(Boolean)
    .slice(0, 10);
}

async function fetchGdelt(query, lang) {
  const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(query)}&mode=artlist&maxrecords=20&format=json`;
  const text = await fetchWithTimeout(url, { timeoutMs: 3000, accept: 'application/json' });
  const data = JSON.parse(text);
  const articles = Array.isArray(data?.articles) ? data.articles : [];
  return articles
    .map((a, i) => {
      if (!a?.title) return null;
      const rawDate = String(a.seendate || '');
      let iso = new Date().toISOString();
      const dm = rawDate.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
      if (dm) iso = `${dm[1]}-${dm[2]}-${dm[3]}T${dm[4]}:${dm[5]}:${dm[6]}Z`;
      const baseItem = {
        title: stripHtml(a.title),
        snippet: '',
        url: a.url || '',
        source: a.domain || 'GDELT News',
        publishedAt: iso,
        lang,
      };
      const plat = classifyMentionPlatform(baseItem);
      return {
        ...baseItem,
        id: `gd-${i + 1}`,
        platform: plat,
        channel: plat === 'news' ? 'news' : 'social',
      };
    })
    .filter(Boolean);
}

async function fetchGoogleNewsOpportunistic(queryExpr, lang, limit, idPrefix) {
  const loc = LOCALE_CONFIG[lang] || LOCALE_CONFIG.en;
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(queryExpr)}&hl=${loc.hl}&gl=${loc.gl}&ceid=${loc.ceid}`;
  // Tight 2500ms timeout so edge HTTP 503 / tarpits fail fast without stalling the response
  const xml = await fetchWithTimeout(url, {
    timeoutMs: 2500,
    accept: 'application/xml,text/xml,*/*',
    acceptLang: loc.acceptLang,
  });
  const parsed = parseRssItems(xml, { sourceFallback: 'News', stripGoogleSuffix: true });
  return parsed.slice(0, limit).map((item, i) => {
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

/**
 * Deduplicate mentions globally by normalized title, preserving highest-priority attribution:
 * 6 specific social platforms > open_social > news.
 */
function deduplicateByPriority(items) {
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
  const sorted = [...items].sort(
    (a, b) => (priority[a.platform] || 9) - (priority[b.platform] || 9)
  );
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
 * Aggregate live mentions across Cloudflare-edge-safe direct sources and opportunistic RSS
 * using bounded concurrency (max 4 simultaneous outbound connections).
 */
export async function fetchLiveMentions({
  query,
  lang = 'en',
  range = '7d',
  platforms = PLATFORMS,
}) {
  const normLang = normalizeLang(lang);
  const whenToken = getGoogleWhenToken(range);
  const allowed = new Set(platforms);

  const tasks = [
    { id: 'youtube-direct', label: 'YouTube Search', run: () => fetchYouTubeDirect(query, normLang) },
    { id: 'bluesky', label: 'Bluesky', run: () => fetchBluesky(query, normLang) },
    { id: 'bing-news', label: 'Bing News', run: () => fetchBingNewsMain(query, normLang) },
    { id: 'bing-social', label: 'Bing Social', run: () => fetchBingNewsSocial(query, normLang) },
    { id: 'hn', label: 'Hacker News', run: () => fetchHackerNews(query, range) },
    { id: 'lemmy', label: 'Lemmy', run: () => fetchLemmy(query, range) },
    { id: 'mastodon', label: 'Mastodon', run: () => fetchMastodon(query, normLang) },
    { id: 'gdelt', label: 'GDELT', run: () => fetchGdelt(query, normLang) },
    {
      id: 'gn-social',
      label: 'Google News Social',
      run: () =>
        fetchGoogleNewsOpportunistic(
          `${query} (Instagram OR Threads OR Twitter OR Reddit OR TikTok) when:${whenToken}`,
          normLang,
          24,
          'gns'
        ),
    },
    {
      id: 'gn-news',
      label: 'Google News',
      run: () => fetchGoogleNewsOpportunistic(`${query} when:${whenToken}`, normLang, 22, 'gn'),
    },
  ];

  // Execute with max 4 concurrent sockets so Cloudflare Workers never starves its 6-connection cap
  const settled = await runWithConcurrency(tasks, 4);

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

  const deduped = deduplicateByPriority(collected).filter((m) => allowed.has(m.platform));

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
