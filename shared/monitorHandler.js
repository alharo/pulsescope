/**
 * Shared Web-standard HTTP handlers for /api/health and /api/monitor.
 * Imported directly by both Cloudflare Pages Functions (functions/api/*.js)
 * and the Vite dev middleware (vite.config.js) to guarantee full parity.
 */

import { analyzeMentions, detectQueryLang, detectCorpusLang, normalizeLang, PLATFORMS } from './analyzer.js';
import { fetchLiveMentions, fetchSupplementaryBingSocial, deduplicateByPriority, filterMentionsByRange } from './sources.js';
import { getSampleDataset } from './sampleDatasets.js';
import { scoreMentionsWithWorkersAI } from './aiSentiment.js';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const VALID_RANGES = new Set(['24h', '7d', '30d']);
const VALID_PLATFORMS = new Set(PLATFORMS);
const SOCIAL_FIVE = ['instagram', 'threads', 'x', 'reddit', 'tiktok'];

function jsonResponse(payload, status = 200, cacheControl = 'public, max-age=180') {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cacheControl,
      ...CORS_HEADERS,
    },
  });
}

export async function handleHealthRequest(runtime = 'cloudflare-pages') {
  return jsonResponse(
    {
      ok: true,
      service: 'pulsescope',
      runtime,
      platforms: PLATFORMS,
      timestamp: new Date().toISOString(),
    },
    200,
    'no-store'
  );
}

export async function handleMonitorRequest(request, { runtime = 'cloudflare-pages', env = {} } = {}) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const url = new URL(request.url);
  const rawQuery = (url.searchParams.get('q') || '').trim().slice(0, 120);
  const rawLang = (url.searchParams.get('lang') || 'auto').trim().toLowerCase();
  const uiLang = normalizeLang(url.searchParams.get('uiLang') || 'en');
  const initialLang = rawLang === 'auto' ? detectQueryLang(rawQuery, uiLang) : normalizeLang(rawLang);
  let effectiveLang = initialLang;
  const rawRange = (url.searchParams.get('range') || '7d').trim().toLowerCase();
  const range = VALID_RANGES.has(rawRange) ? rawRange : '7d';
  const rawPlatforms = (url.searchParams.get('platforms') || 'all').trim().toLowerCase();
  const demo = url.searchParams.get('demo') === '1' || url.searchParams.get('demo') === 'true';

  if (!demo && !rawQuery) {
    return jsonResponse(
      { ok: false, error: 'Missing required query parameter "q".' },
      400,
      'no-store'
    );
  }

  let selectedPlatforms = [...PLATFORMS];
  if (rawPlatforms && rawPlatforms !== 'all') {
    const parsed = rawPlatforms
      .split(',')
      .map((s) => s.trim())
      .filter((s) => VALID_PLATFORMS.has(s));
    if (parsed.length > 0) {
      selectedPlatforms = Array.from(new Set(parsed));
    }
  }

  // Edge cache (Cloudflare Cache API) keyed on normalized params only, so auto-refresh
  // and multiple screens share one upstream fetch and don't burn paid search credits.
  const cacheTtlSec = Math.max(0, Number(env?.CACHE_TTL_SEC ?? 600));
  let edgeCache = null;
  let cacheKey = null;
  if (!demo && cacheTtlSec > 0 && typeof caches !== 'undefined' && caches.default) {
    edgeCache = caches.default;
    const ck = new URL('https://pulsescope-cache.internal/api/monitor');
    ck.searchParams.set('q', rawQuery.toLowerCase());
    ck.searchParams.set('lang', rawLang);
    ck.searchParams.set('uiLang', uiLang);
    ck.searchParams.set('range', range);
    ck.searchParams.set('platforms', [...selectedPlatforms].sort().join(','));
    cacheKey = new Request(ck.toString());
    try {
      const hit = await edgeCache.match(cacheKey);
      if (hit) {
        const res = new Response(hit.body, hit);
        res.headers.set('Cache-Control', 'public, max-age=60');
        res.headers.set('X-PulseScope-Cache', 'HIT');
        return res;
      }
    } catch {
      edgeCache = null;
    }
  }

  const startedAt = Date.now();
  let mode = 'live';
  let mentions = [];
  let sourceStatus = [];
  let providerStatus = [];
  let activeQuery = rawQuery;

  if (demo) {
    mode = 'sample';
    const sample = getSampleDataset(effectiveLang, rawQuery);
    activeQuery = sample.query;
    const pSet = new Set(selectedPlatforms);
    mentions = sample.mentions.filter((m) => pSet.has(m.platform));
    sourceStatus = sample.sourceStatus.filter((s) => pSet.has(s.platform));
  } else {
    const live = await fetchLiveMentions({
      query: rawQuery,
      lang: initialLang,
      range,
      platforms: selectedPlatforms,
      runtime,
      env,
    });
    mentions = live.mentions;
    sourceStatus = live.sourceStatus;
    providerStatus = live.providerStatus || [];

    if (rawLang === 'auto') {
      effectiveLang = detectCorpusLang(mentions, rawQuery, initialLang);
      if (effectiveLang !== initialLang) {
        const pSet = new Set(selectedPlatforms);
        const missing = SOCIAL_FIVE.filter(
          (p) => pSet.has(p) && !mentions.some((m) => m.platform === p)
        );
        if (missing.length > 0) {
          const supp = await fetchSupplementaryBingSocial(rawQuery, effectiveLang, missing, range);
          if (supp.mentions.length > 0) {
            mentions = filterMentionsByRange(
              deduplicateByPriority([...mentions, ...supp.mentions]).filter((m) =>
                pSet.has(m.platform)
              ),
              range
            );
            sourceStatus = sourceStatus.map((s) => {
              const count = mentions.filter((m) => m.platform === s.platform).length;
              return { ...s, status: count > 0 ? 'ok' : 'empty', count };
            });
          }
          providerStatus = [...providerStatus, ...supp.providerStatus];
        }
      }
    }
  }

  let aiStatus = { enabled: false, scoredCount: 0, fallback: true };
  let sentimentOverrides = null;
  if (!demo && env?.AI && mentions.length > 0) {
    const aiRes = await scoreMentionsWithWorkersAI(mentions, activeQuery, env.AI);
    sentimentOverrides = aiRes.overrides;
    aiStatus = aiRes.status;
  }

  const analysis = analyzeMentions(mentions, activeQuery, effectiveLang, range, {
    sentimentOverrides,
  });
  const latencyMs = Date.now() - startedAt;

  const response = jsonResponse({
    ok: true,
    mode,
    runtime,
    query: activeQuery,
    lang: effectiveLang,
    detectedLang: effectiveLang,
    range,
    platformsFilter: selectedPlatforms,
    latencyMs,
    generatedAt: new Date().toISOString(),
    aiStatus,
    sourceStatus,
    providerStatus,
    ...analysis,
  });

  if (edgeCache && cacheKey && mode === 'live' && mentions.length > 0) {
    try {
      const toStore = new Response(response.clone().body, response);
      toStore.headers.set('Cache-Control', `public, max-age=${cacheTtlSec}`);
      await edgeCache.put(cacheKey, toStore);
    } catch {
      /* cache is best-effort */
    }
    response.headers.set('X-PulseScope-Cache', 'MISS');
  }
  return response;
}
