/**
 * Shared Web-standard HTTP handlers for /api/health and /api/monitor.
 * Imported directly by both Cloudflare Pages Functions (functions/api/*.js)
 * and the Vite dev middleware (vite.config.js) to guarantee full parity.
 */

import { analyzeMentions, normalizeLang } from './analyzer.js';
import { fetchLiveMentions } from './sources.js';
import { getSampleDataset } from './sampleDatasets.js';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const VALID_RANGES = new Set(['24h', '7d', '30d']);
const VALID_CHANNELS = new Set(['news', 'social', 'forum']);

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
      timestamp: new Date().toISOString(),
    },
    200,
    'no-store'
  );
}

export async function handleMonitorRequest(request, { runtime = 'cloudflare-pages' } = {}) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const url = new URL(request.url);
  const rawQuery = (url.searchParams.get('q') || '').trim().slice(0, 120);
  const lang = normalizeLang(url.searchParams.get('lang') || 'en');
  const rawRange = (url.searchParams.get('range') || '7d').trim().toLowerCase();
  const range = VALID_RANGES.has(rawRange) ? rawRange : '7d';
  const rawChannels = (url.searchParams.get('channels') || 'all').trim().toLowerCase();
  const demo = url.searchParams.get('demo') === '1' || url.searchParams.get('demo') === 'true';

  if (!demo && !rawQuery) {
    return jsonResponse(
      { ok: false, error: 'Missing required query parameter "q".' },
      400,
      'no-store'
    );
  }

  let selectedChannels = ['news', 'social', 'forum'];
  if (rawChannels && rawChannels !== 'all') {
    const parsed = rawChannels
      .split(',')
      .map((s) => s.trim())
      .filter((s) => VALID_CHANNELS.has(s));
    if (parsed.length > 0) {
      selectedChannels = Array.from(new Set(parsed));
    }
  }

  const startedAt = Date.now();
  let mode = 'live';
  let mentions = [];
  let sourceStatus = [];
  let activeQuery = rawQuery;

  if (demo) {
    mode = 'sample';
    const sample = getSampleDataset(lang, rawQuery);
    activeQuery = sample.query;
    const chSet = new Set(selectedChannels);
    mentions = sample.mentions.filter((m) => chSet.has(m.channel));
    sourceStatus = sample.sourceStatus.filter((s) => chSet.has(s.channel));
  } else {
    const live = await fetchLiveMentions({
      query: rawQuery,
      lang,
      range,
      channels: selectedChannels,
    });
    mentions = live.mentions;
    sourceStatus = live.sourceStatus;
  }

  const analysis = analyzeMentions(mentions, activeQuery, lang, range);
  const latencyMs = Date.now() - startedAt;

  return jsonResponse({
    ok: true,
    mode,
    runtime,
    query: activeQuery,
    lang,
    range,
    channels: selectedChannels,
    latencyMs,
    generatedAt: new Date().toISOString(),
    sourceStatus,
    ...analysis,
  });
}
