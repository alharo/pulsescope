/**
 * Zero-dependency live media monitoring & social listening connectors
 * covering 6 social media platforms (YouTube, Instagram, Threads, X, Reddit, TikTok)
 * plus mainstream News Portals (Google News RSS + Bing News RSS).
 *
 * Uses strictly Web-standard APIs (fetch, AbortController) for Cloudflare Pages Functions parity
 * and stays within 8 concurrent subrequests per scan.
 */

import { normalizeLang } from './analyzer.js';

export const PLATFORMS = ['youtube', 'instagram', 'threads', 'x', 'reddit', 'tiktok', 'news'];

const PLATFORM_META = {
  youtube: { name: 'YouTube', channel: 'social' },
  instagram: { name: 'Instagram', channel: 'social' },
  threads: { name: 'Threads', channel: 'social' },
  x: { name: 'X', channel: 'social' },
  reddit: { name: 'Reddit', channel: 'social' },
  tiktok: { name: 'TikTok', channel: 'social' },
  news: { name: 'News', channel: 'news' },
};

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const LOCALE_CONFIG = {
  en: { gl: 'US', hl: 'en-US', ceid: 'US:en', mkt: 'en-US' },
  id: { gl: 'ID', hl: 'id', ceid: 'ID:id', mkt: 'id-ID' },
  zh: { gl: 'CN', hl: 'zh-CN', ceid: 'CN:zh-Hans', mkt: 'zh-CN' },
  es: { gl: 'MX', hl: 'es-419', ceid: 'MX:es-419', mkt: 'es-MX' },
  ar: { gl: 'EG', hl: 'ar', ceid: 'EG:ar', mkt: 'ar-SA' },
  hi: { gl: 'IN', hl: 'hi', ceid: 'IN:hi', mkt: 'hi-IN' },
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
 * Fetch wrapper with AbortController timeout.
 */
async function fetchWithTimeout(url, timeoutMs = 6500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/xml, text/xml, application/json, */*',
      },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function getGoogleWhenToken(range) {
  if (range === '24h') return '1d';
  if (range === '30d') return '30d';
  return '7d';
}

/**
 * Query Google News RSS for a scoped query expression and locale.
 */
async function fetchGoogleNewsRss({ queryExpr, lang, limit, platform, sourcePrefix, idPrefix }) {
  const loc = LOCALE_CONFIG[lang] || LOCALE_CONFIG.en;
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(queryExpr)}&hl=${loc.hl}&gl=${loc.gl}&ceid=${loc.ceid}`;
  const xml = await fetchWithTimeout(url, 6500);
  const meta = PLATFORM_META[platform] || PLATFORM_META.news;
  const parsed = parseRssItems(xml, {
    sourceFallback: sourcePrefix || meta.name,
    stripGoogleSuffix: true,
  });

  return parsed.slice(0, limit).map((item, i) => ({
    ...item,
    id: `${idPrefix}-${i + 1}`,
    platform,
    channel: meta.channel,
    source:
      platform === 'youtube'
        ? 'YouTube'
        : item.source && item.source !== meta.name
          ? `${meta.name} · ${item.source}`
          : meta.name,
    lang,
  }));
}

function buildSocialQuery(platform, query, whenToken) {
  switch (platform) {
    case 'youtube':
      return `${query} site:youtube.com when:${whenToken}`;
    case 'instagram':
      return `${query} Instagram when:${whenToken}`;
    case 'threads':
      return `${query} ("Meta Threads" OR "Threads app" OR "on Threads" OR "di Threads" OR Threads) when:${whenToken}`;
    case 'x':
      return `${query} ("on X" OR Twitter OR tweet OR "di X") when:${whenToken}`;
    case 'reddit':
      return `${query} (Reddit OR subreddit) when:${whenToken}`;
    case 'tiktok':
      return `${query} TikTok when:${whenToken}`;
    default:
      return `${query} when:${whenToken}`;
  }
}

async function fetchBingNews(query, lang) {
  const loc = LOCALE_CONFIG[lang] || LOCALE_CONFIG.en;
  const url = `https://www.bing.com/news/search?q=${encodeURIComponent(query)}&format=rss&mkt=${loc.mkt}`;
  const xml = await fetchWithTimeout(url, 6000);
  const parsed = parseRssItems(xml, { sourceFallback: 'Bing News', stripGoogleSuffix: false });
  return parsed.slice(0, 12).map((item, i) => ({
    ...item,
    id: `bn-${i + 1}`,
    platform: 'news',
    channel: 'news',
    lang,
  }));
}

async function fetchRedditWithFallback(query, lang, whenToken) {
  const primary = await fetchGoogleNewsRss({
    queryExpr: buildSocialQuery('reddit', query, whenToken),
    lang,
    limit: 16,
    platform: 'reddit',
    idPrefix: 'rd',
  });
  if (primary.length > 0) {
    return primary;
  }
  // Widen window to 30d (and EN locale for non-EN queries if still sparse)
  const widened = whenToken !== '30d'
    ? await fetchGoogleNewsRss({
        queryExpr: buildSocialQuery('reddit', query, '30d'),
        lang,
        limit: 16,
        platform: 'reddit',
        idPrefix: 'rd-30d',
      })
    : [];
  if (widened.length > 0 || lang === 'en') {
    return widened;
  }
  return await fetchGoogleNewsRss({
    queryExpr: buildSocialQuery('reddit', query, '30d'),
    lang: 'en',
    limit: 12,
    platform: 'reddit',
    idPrefix: 'rd-en',
  });
}

/**
 * Deduplicate mentions globally by normalized title, preserving the first occurrence.
 * Social platform results are ordered before general news so platform attribution is kept.
 */
function deduplicateByPlatformPriority(items) {
  const seen = new Set();
  const unique = [];
  for (const item of items) {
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
 * Aggregate live mentions across YouTube, Instagram, Threads, X, Reddit, TikTok, and News.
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
  const tasks = [];

  const socialLimits = {
    youtube: 18,
    instagram: 16,
    threads: 14,
    x: 18,
    tiktok: 16,
  };

  for (const plat of ['youtube', 'instagram', 'threads', 'x', 'reddit', 'tiktok']) {
    if (!allowed.has(plat)) continue;
    if (plat === 'reddit') {
      tasks.push({
        id: 'reddit',
        name: 'Reddit',
        platform: 'reddit',
        channel: 'social',
        run: () => fetchRedditWithFallback(query, normLang, whenToken),
      });
    } else {
      tasks.push({
        id: plat,
        name: PLATFORM_META[plat].name,
        platform: plat,
        channel: 'social',
        run: () =>
          fetchGoogleNewsRss({
            queryExpr: buildSocialQuery(plat, query, whenToken),
            lang: normLang,
            limit: socialLimits[plat],
            platform: plat,
            idPrefix: plat.slice(0, 2),
          }),
      });
    }
  }

  if (allowed.has('news')) {
    tasks.push({
      id: 'google-news',
      name: 'Google News',
      platform: 'news',
      channel: 'news',
      run: () =>
        fetchGoogleNewsRss({
          queryExpr: `${query} when:${whenToken}`,
          lang: normLang,
          limit: 30,
          platform: 'news',
          sourcePrefix: 'News',
          idPrefix: 'gn',
        }),
    });
    tasks.push({
      id: 'bing-news',
      name: 'Bing News',
      platform: 'news',
      channel: 'news',
      run: () => fetchBingNews(query, normLang),
    });
  }

  const settled = await Promise.allSettled(tasks.map((t) => t.run()));
  const orderedSocial = [];
  const orderedNews = [];
  const perPlatformCount = new Map(PLATFORMS.map((p) => [p, 0]));
  const perPlatformStatus = new Map(PLATFORMS.map((p) => [p, 'empty']));
  const perPlatformError = new Map();

  for (let i = 0; i < tasks.length; i++) {
    const t = tasks[i];
    const res = settled[i];
    if (res.status === 'fulfilled') {
      const list = Array.isArray(res.value) ? res.value : [];
      if (t.platform === 'news') orderedNews.push(...list);
      else orderedSocial.push(...list);
      perPlatformCount.set(t.platform, (perPlatformCount.get(t.platform) || 0) + list.length);
      if (list.length > 0) perPlatformStatus.set(t.platform, 'ok');
    } else {
      if (perPlatformStatus.get(t.platform) !== 'ok') {
        perPlatformStatus.set(t.platform, 'error');
        perPlatformError.set(
          t.platform,
          res.reason?.name === 'AbortError' ? 'timeout' : String(res.reason?.message || 'error')
        );
      }
    }
  }

  const mentions = deduplicateByPlatformPriority([...orderedSocial, ...orderedNews]);

  const sourceStatus = PLATFORMS.filter((p) => allowed.has(p)).map((p) => {
    const finalCount = mentions.filter((m) => m.platform === p).length;
    const rawCount = perPlatformCount.get(p) || 0;
    const st = finalCount > 0 || rawCount > 0 ? 'ok' : perPlatformStatus.get(p) || 'empty';
    return {
      id: p,
      name: PLATFORM_META[p].name,
      platform: p,
      channel: PLATFORM_META[p].channel,
      status: st,
      count: finalCount,
      ...(perPlatformError.has(p) && st === 'error' ? { error: perPlatformError.get(p) } : {}),
    };
  });

  return { mentions, sourceStatus };
}
