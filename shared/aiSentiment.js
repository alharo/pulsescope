/**
 * Contextual batch sentiment scoring powered by Cloudflare Workers AI (free tier: 10,000 Neurons/day).
 * Evaluates mentions relative to the monitored brand/topic so CSR disaster-relief, idioms,
 * and sarcasm are scored accurately. Falls back silently to the rule-based lexicon if
 * env.AI is absent, times out, or hits daily quota.
 */

export const WORKERS_AI_MODEL = '@cf/meta/llama-3.1-8b-instruct-fp8-fast';

function clampScore(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Number(Math.max(-1, Math.min(1, n)).toFixed(3));
}

export function labelFromScore(score) {
  if (score >= 0.15) return 'positive';
  if (score <= -0.15) return 'negative';
  return 'neutral';
}

/**
 * Extract a JSON array of { i, s } entries from raw LLM text output.
 */
export function parseBatchSentimentJson(rawText) {
  if (!rawText) return [];
  const text = typeof rawText === 'string' ? rawText : JSON.stringify(rawText);
  const start = text.indexOf('[');
  const end = text.lastIndexOf(']');
  if (start === -1 || end === -1 || end <= start) return [];
  try {
    const parsed = JSON.parse(text.slice(start, end + 1));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((entry) => {
        if (!entry || typeof entry !== 'object') return null;
        const idx = Number(entry.i ?? entry.index ?? entry.id);
        const s = clampScore(entry.s ?? entry.score);
        if (!Number.isInteger(idx) || idx < 0 || s === null) return null;
        return { i: idx, s };
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Score up to `maxItems` mentions in a single fast Workers AI call.
 */
export async function scoreMentionsWithWorkersAI(
  mentions,
  query,
  aiBinding,
  { maxItems = 50, timeoutMs = 6500, model = WORKERS_AI_MODEL } = {}
) {
  if (!aiBinding || typeof aiBinding.run !== 'function') {
    return {
      overrides: null,
      status: { enabled: false, model, scoredCount: 0, fallback: true, reason: 'no-binding' },
    };
  }
  if (!Array.isArray(mentions) || mentions.length === 0) {
    return {
      overrides: null,
      status: { enabled: true, model, scoredCount: 0, fallback: false },
    };
  }

  const startedAt = Date.now();
  const batch = mentions.slice(0, maxItems);
  const lines = batch.map((m, idx) => {
    const title = String(m.title || '').replace(/\s+/g, ' ').trim().slice(0, 110);
    const snippet = String(m.snippet || '').replace(/\s+/g, ' ').trim().slice(0, 70);
    return snippet ? `${idx}: ${title} — ${snippet}` : `${idx}: ${title}`;
  });

  const systemPrompt =
    'You are a multilingual media-monitoring sentiment analyst. ' +
    'Score each numbered item from -1.0 (very negative) to +1.0 (very positive), or 0.0 (neutral), ' +
    'specifically reflecting sentiment TOWARD the monitored topic/brand. ' +
    'Rules: CSR, disaster relief, scholarships, awards, praise, or additive idioms ("not only X", "tak hanya X") are POSITIVE (+0.3 to +0.8). ' +
    'Complaints, scandals, outages, protests, criticism, or sarcasm are NEGATIVE (-0.3 to -0.9). ' +
    'Purely factual neutral headlines are 0.0. ' +
    'Return ONLY a compact JSON array [{"i":0,"s":0.5},...] with one entry per item and NO extra text.';

  const userPrompt = `Monitored topic: "${String(query || '').slice(0, 80)}"\nItems:\n${lines.join('\n')}`;

  try {
    const aiPromise = aiBinding.run(model, {
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.1,
      max_tokens: Math.min(1200, batch.length * 18 + 64),
    });

    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('timeout')), timeoutMs)
    );

    const result = await Promise.race([aiPromise, timeoutPromise]);
    const rawOutput =
      typeof result === 'string'
        ? result
        : result?.response ?? result?.choices?.[0]?.message?.content ?? '';

    const parsed = parseBatchSentimentJson(rawOutput);
    if (parsed.length === 0) {
      return {
        overrides: null,
        status: {
          enabled: true,
          model,
          scoredCount: 0,
          latencyMs: Date.now() - startedAt,
          fallback: true,
          reason: 'unparseable-output',
        },
      };
    }

    const overrides = new Map();
    for (const { i, s } of parsed) {
      if (i >= 0 && i < batch.length) {
        const item = batch[i];
        const key = item.id || `m-${i + 1}`;
        overrides.set(key, { score: s, label: labelFromScore(s) });
      }
    }

    return {
      overrides: overrides.size > 0 ? overrides : null,
      status: {
        enabled: true,
        model,
        scoredCount: overrides.size,
        latencyMs: Date.now() - startedAt,
        fallback: overrides.size === 0,
      },
    };
  } catch (err) {
    return {
      overrides: null,
      status: {
        enabled: true,
        model,
        scoredCount: 0,
        latencyMs: Date.now() - startedAt,
        fallback: true,
        reason: String(err?.message || 'error').slice(0, 120),
      },
    };
  }
}
