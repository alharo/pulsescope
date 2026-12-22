/**
 * Zero-dependency live media monitoring & social listening connectors.
 * Runs cleanly on both Cloudflare Pages Workers and Node 22 via Web fetch/AbortController.
 */

import { normalizeLang } from './analyzer.js';

const USER_AGENT =
  'Mozilla/5.0 (compatible; PulseScope/1.0; +https://pulsescope.pages.dev)';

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
  // Fallback: remove a short trailing " - Publisher" chunk
  return cleanTitle.replace(/\s+[-—–]\s+[^-—–]{2,36}$/, (match) => {
    const tail = match.replace(/^\s+[-—–]\s+/, '').trim();
    return tail.split(/\s+/).length <= 5 ? '' : match;
  }).trim();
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
export function parseRssItems(xmlText, { sourceFallback = 'News Portal', stripGoogleSuffix = false } = {}) {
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
    // Google News descriptions often repeat the headline + publisher name; remove exact duplicate
    if (stripGoogleSuffix && snippet) {
      const strippedSnippet = stripSourceSuffix(snippet, source);
      if (
        strippedSnippet.toLowerCase() === title.toLowerCase() ||
        strippedSnippet.length < title.length * 0.6
      ) {
        snippet = '';
      } else {
        snippet = strippedSnippet.slice(0, 260);
      }
    } else if (snippet.length > 260) {
      snippet = `${snippet.slice(0, 257).trim()}…`;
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
async function fetchWithTimeout(url, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json, application/xml, text/xml, */*',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function getRangeWindowStart(range) {
  const now = Date.now();
  if (range === '24h') return now - 24 * 3600 * 1000;
  if (range === '30d') return now - 30 * 86400 * 1000;
  return now - 7 * 86400 * 1000;
}

function getGoogleWhenToken(range) {
  if (range === '24h') return '1d';
  if (range === '30d') return '30d';
  return '7d';
}

async function fetchGoogleNews(query, lang, range) {
  const loc = LOCALE_CONFIG[lang] || LOCALE_CONFIG.en;
  const q = encodeURIComponent(`${query} when:${getGoogleWhenToken(range)}`);
  const url = `https://news.google.com/rss/search?q=${q}&hl=${loc.hl}&gl=${loc.gl}&ceid=${loc.ceid}`;
  const xml = await fetchWithTimeout(url, 6500);
  const parsed = parseRssItems(xml, { sourceFallback: 'Google News', stripGoogleSuffix: true });
  return parsed.slice(0, 45).map((item, i) => ({
    ...item,
    id: `gn-${i + 1}`,
    channel: 'news',
    lang,
  }));
}

async function fetchBingNews(query, lang) {
  const loc = LOCALE_CONFIG[lang] || LOCALE_CONFIG.en;
  const url = `https://www.bing.com/news/search?q=${encodeURIComponent(query)}&format=rss&mkt=${loc.mkt}`;
  const xml = await fetchWithTimeout(url, 6000);
  const parsed = parseRssItems(xml, { sourceFallback: 'Bing News', stripGoogleSuffix: false });
  return parsed.slice(0, 20).map((item, i) => ({
    ...item,
    id: `bn-${i + 1}`,
    channel: 'news',
    lang,
  }));
}

async function fetchHackerNews(query, range) {
  const minSec = Math.floor(getRangeWindowStart(range) / 1000);
  const url =
    `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(query)}` +
    `&tags=(story,comment)&numericFilters=created_at_i>${minSec}&hitsPerPage=25`;
  const text = await fetchWithTimeout(url, 6000);
  const data = JSON.parse(text);
  const hits = Array.isArray(data?.hits) ? data.hits : [];
  return hits
    .map((hit, i) => {
      const isComment = !hit.title && Boolean(hit.comment_text);
      const rawTitle = isComment
        ? hit.story_title || stripHtml(hit.comment_text).slice(0, 120)
        : hit.title || '';
      const snippet = isComment
        ? stripHtml(hit.comment_text).slice(0, 260)
        : stripHtml(hit.story_text || '').slice(0, 240);
      if (!rawTitle) return null;
      return {
        id: `hn-${hit.objectID || i + 1}`,
        title: rawTitle,
        snippet,
        url: hit.url || `https://news.ycombinator.com/item?id=${hit.story_id || hit.objectID}`,
        source: isComment ? 'Hacker News Comment' : 'Hacker News',
        channel: 'forum',
        publishedAt: hit.created_at || new Date().toISOString(),
        lang: 'en',
      };
    })
    .filter(Boolean)
    .slice(0, 22);
}

async function fetchLemmy(query, range) {
  const cutoffMs = getRangeWindowStart(range);
  const url = `https://lemmy.world/api/v3/search?q=${encodeURIComponent(query)}&type_=Posts&sort=New&limit=20`;
  const text = await fetchWithTimeout(url, 6000);
  const data = JSON.parse(text);
  const posts = Array.isArray(data?.posts) ? data.posts : [];
  return posts
    .map((entry, i) => {
      const p = entry?.post;
      if (!p?.name) return null;
      const pubDate = p.published ? new Date(p.published) : new Date();
      // Keep slightly wider tolerance if Lemmy has sparse recent matches
      if (Number.isFinite(pubDate.getTime()) && pubDate.getTime() < cutoffMs - 7 * 86400 * 1000) {
        return null;
      }
      const communityName = entry?.community?.name
        ? `Lemmy · ${entry.community.name}`
        : 'Lemmy';
      return {
        id: `lm-${p.id || i + 1}`,
        title: stripHtml(p.name),
        snippet: stripHtml(p.body || '').slice(0, 240),
        url: p.ap_id || p.url || `https://lemmy.world/post/${p.id}`,
        source: communityName,
        channel: 'forum',
        publishedAt: Number.isFinite(pubDate.getTime())
          ? pubDate.toISOString()
          : new Date().toISOString(),
        lang: 'en',
      };
    })
    .filter(Boolean)
    .slice(0, 15);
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

async function fetchMastodon(query, lang) {
  const tag = buildMastodonTag(query);
  if (!tag) return [];
  const url = `https://mastodon.social/api/v1/timelines/tag/${encodeURIComponent(tag)}?limit=20`;
  const text = await fetchWithTimeout(url, 6000);
  const statuses = JSON.parse(text);
  if (!Array.isArray(statuses)) return [];
  return statuses
    .map((st, i) => {
      const content = stripHtml(st?.content || '');
      if (!content || content.length < 18) return null;
      const author = st?.account?.acct || st?.account?.username || 'mastodon';
      return {
        id: `ms-${st.id || i + 1}`,
        title: content.length > 115 ? `${content.slice(0, 112).trim()}…` : content,
        snippet: content.length > 115 ? content.slice(0, 260) : '',
        url: st.url || '',
        source: `Mastodon (@${author})`,
        channel: 'social',
        publishedAt: st.created_at || new Date().toISOString(),
        lang: st.language || lang,
      };
    })
    .filter(Boolean)
    .slice(0, 18);
}

/**
 * Deduplicate mentions by normalized title key.
 */
function deduplicateMentions(items) {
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
 * Aggregate live mentions across news, social, and forum sources concurrently.
 */
export async function fetchLiveMentions({ query, lang = 'en', range = '7d', channels = ['news', 'social', 'forum'] }) {
  const normLang = normalizeLang(lang);
  const allowed = new Set(channels);
  const tasks = [];

  if (allowed.has('news')) {
    tasks.push({
      id: 'google-news',
      name: 'Google News RSS',
      channel: 'news',
      run: () => fetchGoogleNews(query, normLang, range),
    });
    tasks.push({
      id: 'bing-news',
      name: 'Bing News RSS',
      channel: 'news',
      run: () => fetchBingNews(query, normLang),
    });
  }

  if (allowed.has('forum')) {
    tasks.push({
      id: 'hacker-news',
      name: 'Hacker News',
      channel: 'forum',
      run: () => fetchHackerNews(query, range),
    });
    tasks.push({
      id: 'lemmy',
      name: 'Lemmy',
      channel: 'forum',
      run: () => fetchLemmy(query, range),
    });
  }

  if (allowed.has('social')) {
    tasks.push({
      id: 'mastodon',
      name: 'Mastodon',
      channel: 'social',
      run: () => fetchMastodon(query, normLang),
    });
  }

  const settled = await Promise.allSettled(tasks.map((t) => t.run()));
  const rawMentions = [];
  const sourceStatus = [];

  for (let i = 0; i < tasks.length; i++) {
    const t = tasks[i];
    const res = settled[i];
    if (res.status === 'fulfilled') {
      const count = Array.isArray(res.value) ? res.value.length : 0;
      rawMentions.push(...(res.value || []));
      sourceStatus.push({
        id: t.id,
        name: t.name,
        channel: t.channel,
        status: count > 0 ? 'ok' : 'empty',
        count,
      });
    } else {
      sourceStatus.push({
        id: t.id,
        name: t.name,
        channel: t.channel,
        status: 'error',
        count: 0,
        error: res.reason?.name === 'AbortError' ? 'timeout' : String(res.reason?.message || 'error'),
      });
    }
  }

  const mentions = deduplicateMentions(rawMentions);
  return { mentions, sourceStatus };
}
