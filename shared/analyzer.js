/**
 * Multilingual text normalization, tokenization (Latin, Indonesian, Spanish,
 * Arabic with diacritic folding, Devanagari with combining marks, and Mandarin
 * compound + filtered n-gram segmentation), sentiment scoring, related-word
 * heatmap aggregation, co-occurrence matrix, timeline bucketing, and crisis alerts.
 *
 * Uses strictly Web-standard APIs for Cloudflare Pages Functions compatibility.
 */

import {
  SENTIMENT_LEXICONS,
  NEGATIONS,
  INTENSIFIERS,
  STOPWORDS,
  BOILERPLATE_TERMS,
  ZH_COMPOUNDS,
  ZH_COMPOUND_SET,
  ZH_BOUNDARY_CHARS,
  SUPPORTED_LANGS,
} from './lexicons.js';

export const PLATFORMS = ['youtube', 'instagram', 'threads', 'x', 'reddit', 'tiktok', 'open_social', 'news'];

const CJK_RUN_RE = /[\u4e00-\u9fff]{2,}/g;
const UNICODE_WORD_RE = /[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}\p{N}]+)*/gu;
const ARABIC_DIACRITICS_RE = /[\u064B-\u065F\u0670\u0640]/g;
const SPANISH_ACCENTS_MAP = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ü: 'u', ñ: 'n' };

/**
 * Normalize raw language code to one of the 6 supported languages.
 */
export function normalizeLang(lang) {
  const clean = String(lang || 'en').trim().toLowerCase().slice(0, 2);
  return SUPPORTED_LANGS.includes(clean) ? clean : 'en';
}

const ID_QUERY_CUES = new Set([
  'pertamina', 'patra', 'niaga', 'jatimbalinus', 'sumbagut', 'sumbagsel',
  'jateng', 'jatim', 'jabar', 'jabodetabek', 'jakarta', 'surabaya', 'bandung',
  'bali', 'nusantara', 'indonesia', 'bbm', 'lpg', 'spbu', 'ojol', 'nataru',
  'pln', 'bumn', 'kemen', 'pemprov', 'pemkot', 'pilkada', 'rupiah',
  'mypertamina', 'pertalite', 'pertamax', 'subsidi', 'pangan', 'listrik', 'kendaraan',
]);

const ES_QUERY_CUES = new Set([
  'inteligencia', 'energia', 'renovable', 'electrico', 'electricos', 'electricas',
  'cambio', 'climatico', 'vehiculo', 'vehiculos', 'tecnologia', 'economia',
  'educacion', 'noticias',
]);

const SPANISH_CHAR_RE = /[áéíóúñ¿¡]/i;

/**
 * Detect likely language from a search query string using script checks and
 * lexicon/stopword/institutional cues.
 */
export function detectQueryLang(query, fallbackLang = 'en') {
  const q = String(query || '').trim();
  if (!q) return normalizeLang(fallbackLang);
  if (/[\u4e00-\u9fff]/.test(q)) return 'zh';
  if (/[\u0600-\u06ff]/.test(q)) return 'ar';
  if (/[\u0900-\u097f]/.test(q)) return 'hi';

  const tokens = q.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  let idScore = 0;
  let esScore = SPANISH_CHAR_RE.test(q) ? 2 : 0;
  let enScore = 0;

  for (const raw of tokens) {
    const t = raw.replace(/[áéíóúüñ]/g, (ch) => SPANISH_ACCENTS_MAP[ch] || ch);
    const inEn =
      STOPWORDS.en.has(raw) ||
      Object.prototype.hasOwnProperty.call(SENTIMENT_LEXICONS.en.positive, raw) ||
      Object.prototype.hasOwnProperty.call(SENTIMENT_LEXICONS.en.negative, raw);
    const inId =
      ID_QUERY_CUES.has(raw) ||
      STOPWORDS.id.has(raw) ||
      Object.prototype.hasOwnProperty.call(SENTIMENT_LEXICONS.id.positive, raw) ||
      Object.prototype.hasOwnProperty.call(SENTIMENT_LEXICONS.id.negative, raw);
    const inEs =
      ES_QUERY_CUES.has(t) ||
      STOPWORDS.es.has(t) ||
      Object.prototype.hasOwnProperty.call(SENTIMENT_LEXICONS.es.positive, t) ||
      Object.prototype.hasOwnProperty.call(SENTIMENT_LEXICONS.es.negative, t);

    if (ID_QUERY_CUES.has(raw)) {
      idScore += 2;
    } else if (ES_QUERY_CUES.has(t)) {
      esScore += 2;
    } else if (inId && !inEn && !inEs) {
      idScore += 1;
    } else if (inEs && !inEn && !inId) {
      esScore += 1;
    } else if (inEn && !inId && !inEs) {
      enScore += 1;
    }
  }

  if (idScore >= 1 && idScore > enScore && idScore >= esScore) return 'id';
  if (esScore >= 1 && esScore > enScore && esScore > idScore) return 'es';
  if (enScore >= 1 && enScore > idScore && enScore > esScore) return 'en';
  return normalizeLang(fallbackLang);
}

/**
 * Detect dominant language across fetched mentions + query so Indonesian or Spanish
 * corpora are properly analyzed even when UI language is English.
 */
export function detectCorpusLang(mentions = [], query = '', fallbackLang = 'en') {
  const sample = Array.isArray(mentions) ? mentions.slice(0, 40) : [];
  const combined = [
    String(query || ''),
    ...sample.map((m) => `${m?.title || ''} ${m?.snippet || ''}`),
  ].join(' ');

  if (!combined.trim()) return detectQueryLang(query, fallbackLang);

  const cjkCount = (combined.match(/[\u4e00-\u9fff]/g) || []).length;
  const arCount = (combined.match(/[\u0600-\u06ff]/g) || []).length;
  const hiCount = (combined.match(/[\u0900-\u097f]/g) || []).length;
  const latinCount = (combined.match(/[A-Za-z]/g) || []).length;

  const maxNonLatin = Math.max(cjkCount, arCount, hiCount);
  if (maxNonLatin >= 10 && maxNonLatin > latinCount * 0.2) {
    if (cjkCount === maxNonLatin) return 'zh';
    if (arCount === maxNonLatin) return 'ar';
    return 'hi';
  }

  const tokens = combined.toLowerCase().match(/[\p{L}]+/gu) || [];
  let idHits = 0;
  let esHits = 0;
  let enHits = 0;

  for (const raw of tokens) {
    if (raw.length < 2) continue;
    const t = raw.replace(/[áéíóúüñ]/g, (ch) => SPANISH_ACCENTS_MAP[ch] || ch);
    const inIdStop = STOPWORDS.id.has(raw);
    const inEsStop = STOPWORDS.es.has(t);
    const inEnStop = STOPWORDS.en.has(raw);

    if (inIdStop && !inEnStop && !inEsStop) idHits += 1;
    else if (inEsStop && !inEnStop && !inIdStop) esHits += 1;
    else if (inEnStop && !inIdStop && !inEsStop) enHits += 1;
  }

  if (idHits >= 4 && idHits >= enHits * 0.9 && idHits >= esHits) return 'id';
  if (esHits >= 4 && esHits > enHits * 1.1 && esHits > idHits) return 'es';
  return detectQueryLang(query, fallbackLang);
}

/**
 * Normalize text according to script rules (Unicode NFC, Arabic unification, etc.).
 */
export function normalizeText(text, lang = 'en') {
  if (!text) return '';
  let out = String(text).normalize('NFC');
  if (lang === 'ar' || /[\u0600-\u06ff]/.test(out)) {
    out = out
      .replace(ARABIC_DIACRITICS_RE, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي');
  }
  return out;
}

/**
 * Fold Spanish accents for lexicon matching while preserving display text separately.
 */
function foldToken(token, lang) {
  let t = token.toLowerCase();
  if (lang === 'es') {
    t = t.replace(/[áéíóúüñ]/g, (ch) => SPANISH_ACCENTS_MAP[ch] || ch);
  }
  if (lang === 'ar') {
    t = normalizeText(t, 'ar');
  }
  // Strip trailing English possessive
  if (t.endsWith("'s") || t.endsWith('’s')) {
    t = t.slice(0, -2);
  }
  return t;
}

/**
 * Strip common Arabic definite article prefix 'ال' for lexicon fallback matching.
 */
function stripArabicPrefix(token) {
  if (token.startsWith('وال') && token.length > 5) return token.slice(3);
  if (token.startsWith('بال') && token.length > 5) return token.slice(3);
  if (token.startsWith('لل') && token.length > 4) return token.slice(2);
  if (token.startsWith('ال') && token.length > 4) return token.slice(2);
  return token;
}

/**
 * Check if a string contains CJK Han characters.
 */
export function hasCJK(str) {
  return /[\u4e00-\u9fff]/.test(str || '');
}

/**
 * Extract Mandarin compounds plus stopword-filtered 2-3 char n-grams.
 * Subsumed 2-char n-grams are dropped when a covering compound or 3-char token exists.
 */
function extractChineseTerms(text) {
  const runs = text.match(CJK_RUN_RE) || [];
  const results = [];
  const compoundHits = new Set();

  for (const run of runs) {
    // 1. Dictionary compound matching (longest first)
    const matchedSpans = [];
    for (const compound of ZH_COMPOUNDS) {
      if (compound.length < 2 || compound.length > run.length) continue;
      let idx = run.indexOf(compound);
      while (idx !== -1) {
        matchedSpans.push([idx, idx + compound.length]);
        compoundHits.add(compound);
        results.push(compound);
        idx = run.indexOf(compound, idx + 1);
      }
    }

    // 2. Mask multi-char Chinese stopwords/boilerplate so n-grams never slice them
    const covered = new Uint8Array(run.length);
    for (const [s, e] of matchedSpans) {
      for (let i = s; i < e; i++) covered[i] = 1;
    }
    for (const sw of STOPWORDS.zh) {
      if (sw.length < 2 || sw.length > run.length) continue;
      let idx = run.indexOf(sw);
      while (idx !== -1) {
        for (let i = idx; i < idx + sw.length; i++) covered[i] = 1;
        idx = run.indexOf(sw, idx + 1);
      }
    }

    // 3. Fallback 2-char and 3-char n-grams from uncovered regions
    let segStart = -1;
    for (let i = 0; i <= run.length; i++) {
      const isUncovered = i < run.length && covered[i] === 0;
      if (isUncovered && segStart === -1) {
        segStart = i;
      } else if (!isUncovered && segStart !== -1) {
        const seg = run.slice(segStart, i);
        if (seg.length >= 2) {
          if (seg.length <= 3) {
            if (!isJunkZhGram(seg)) results.push(seg);
          } else {
            for (let k = 0; k <= seg.length - 3; k++) {
              const g3 = seg.slice(k, k + 3);
              if (!isJunkZhGram(g3)) results.push(g3);
            }
            for (let k = 0; k <= seg.length - 2; k++) {
              const g2 = seg.slice(k, k + 2);
              if (isJunkZhGram(g2)) continue;
              if (compoundHits.has(g2)) continue;
              results.push(g2);
            }
          }
        }
        segStart = -1;
      }
    }
  }
  return results;
}

function isJunkZhGram(gram) {
  if (gram.length < 2) return true;
  if (STOPWORDS.zh.has(gram)) return true;
  const first = gram[0];
  const last = gram[gram.length - 1];
  if (ZH_BOUNDARY_CHARS.has(first) || ZH_BOUNDARY_CHARS.has(last)) return true;
  if (gram.length === 2 && first === last) return true;
  return false;
}

/**
 * Tokenize text into normalized tokens preserving Devanagari combining marks,
 * Arabic normalized words, Latin/Indonesian/Spanish words, and Mandarin terms.
 */
export function tokenize(text, lang = 'en') {
  const norm = normalizeText(text, lang);
  if (!norm) return [];

  const tokens = [];
  const rawMatches = norm.match(UNICODE_WORD_RE) || [];

  for (const raw of rawMatches) {
    if (hasCJK(raw)) {
      const cjkTerms = extractChineseTerms(raw);
      for (const ct of cjkTerms) tokens.push(ct);
      // Also preserve embedded Latin acronyms inside mixed CJK text (e.g. "AI", "EV")
      const latinParts = raw.match(/[A-Za-z0-9]{2,}/g) || [];
      for (const lp of latinParts) tokens.push(lp.toLowerCase());
    } else {
      const folded = foldToken(raw, lang);
      if (folded.length >= 2) tokens.push(folded);
    }
  }
  return tokens;
}

/**
 * Lookup sentiment weight for a token in the active language with English fallback
 * (and Arabic prefix stripping).
 */
function lookupWeight(token, lang) {
  const activeLex = SENTIMENT_LEXICONS[lang] || SENTIMENT_LEXICONS.en;
  if (Object.prototype.hasOwnProperty.call(activeLex.positive, token)) {
    return activeLex.positive[token];
  }
  if (Object.prototype.hasOwnProperty.call(activeLex.negative, token)) {
    return activeLex.negative[token];
  }
  if (lang === 'ar') {
    const bare = stripArabicPrefix(token);
    if (bare !== token) {
      if (Object.prototype.hasOwnProperty.call(activeLex.positive, bare)) {
        return activeLex.positive[bare];
      }
      if (Object.prototype.hasOwnProperty.call(activeLex.negative, bare)) {
        return activeLex.negative[bare];
      }
    }
  }
  // English fallback for mixed-language tech/news/social text
  if (lang !== 'en' && /^[a-z0-9'-]+$/.test(token)) {
    if (Object.prototype.hasOwnProperty.call(SENTIMENT_LEXICONS.en.positive, token)) {
      return SENTIMENT_LEXICONS.en.positive[token];
    }
    if (Object.prototype.hasOwnProperty.call(SENTIMENT_LEXICONS.en.negative, token)) {
      return SENTIMENT_LEXICONS.en.negative[token];
    }
  }
  return 0;
}

/**
 * Score Mandarin text via direct longest-match substring scan against the
 * weighted ZH lexicon, respecting preceding negation and intensifier cues.
 */
function scoreChineseClauses(text) {
  const matched = [];
  let sum = 0;
  let hits = 0;
  const zhLex = SENTIMENT_LEXICONS.zh;
  const entries = [
    ...Object.entries(zhLex.positive).map(([term, w]) => ({ term, w })),
    ...Object.entries(zhLex.negative).map(([term, w]) => ({ term, w })),
  ].sort((a, b) => b.term.length - a.term.length);

  const used = new Uint8Array(text.length);
  for (const { term, w } of entries) {
    let idx = text.indexOf(term);
    while (idx !== -1) {
      let overlap = false;
      for (let i = idx; i < idx + term.length; i++) {
        if (used[i]) {
          overlap = true;
          break;
        }
      }
      if (!overlap) {
        for (let i = idx; i < idx + term.length; i++) used[i] = 1;
        const prefix = text.slice(Math.max(0, idx - 3), idx);
        const negated = NEGATIONS.zh.some((n) => prefix.includes(n));
        const intensified = INTENSIFIERS.zh.some((it) => prefix.includes(it));
        let score = w;
        if (intensified) score *= 1.35;
        if (negated) score *= -0.75;
        sum += score;
        hits += 1;
        matched.push({ term, score: Number(score.toFixed(2)), negated, intensified });
      }
      idx = text.indexOf(term, idx + 1);
    }
  }
  return { sum, hits, matched };
}

/**
 * Analyze sentiment of a text snippet in any supported language.
 * Returns normalized score in [-1, 1], label ('positive'|'neutral'|'negative'),
 * and matched sentiment terms for UI transparency.
 */
export function analyzeSentiment(text, lang = 'en') {
  const normLang = normalizeLang(lang);
  const norm = normalizeText(text, normLang);
  if (!norm.trim()) {
    return { score: 0, label: 'neutral', matchedTerms: [] };
  }

  let totalScore = 0;
  let hitCount = 0;
  const matchedTerms = [];

  // Mandarin clause scoring when CJK characters appear
  if (hasCJK(norm)) {
    const zhRes = scoreChineseClauses(norm);
    totalScore += zhRes.sum;
    hitCount += zhRes.hits;
    matchedTerms.push(...zhRes.matched);
  }

  // Whitespace / script token scoring
  const words = (norm.match(UNICODE_WORD_RE) || [])
    .filter((w) => !hasCJK(w))
    .map((w) => foldToken(w, normLang))
    .filter((w) => w.length >= 2);

  const negSet =
    NEGATIONS[normLang] instanceof Set ? NEGATIONS[normLang] : NEGATIONS.en;
  const intSet =
    INTENSIFIERS[normLang] instanceof Set ? INTENSIFIERS[normLang] : INTENSIFIERS.en;

  const ADDITIVE_NEG_LIMITERS = new Set([
    'hanya', 'cuma', 'cuman', 'sekadar', 'sekedar', 'melulu',
    'only', 'just', 'merely', 'simply',
    'solo', 'solamente', 'unicamente',
  ]);
  const RELIEF_ACTION_CUES = new Set([
    'bantu', 'membantu', 'bantuan', 'salurkan', 'menyalurkan', 'donasi',
    'kemanusiaan', 'kepedulian', 'peduli', 'santunan', 'pemulihan', 'meringankan',
    'tanggap', 'sigap', 'evakuasi',
    'aid', 'relief', 'donate', 'donation', 'humanitarian', 'rescue', 'charity',
  ]);
  const NATURAL_DISASTER_CONTEXT = new Set([
    'banjir', 'bencana', 'gempa', 'longsor', 'musibah', 'tsunami', 'badai',
    'kekeringan', 'erupsi', 'korban', 'terdampak', 'darurat', 'pengungsi',
    'flood', 'floods', 'flooding', 'disaster', 'earthquake', 'storm',
    'hurricane', 'wildfire', 'drought', 'victims', 'emergency',
  ]);
  const hasReliefContext = words.some((w) => RELIEF_ACTION_CUES.has(w));

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const weight = lookupWeight(word, normLang);
    if (!weight) continue;
    // In disaster-relief / CSR coverage, natural-disaster nouns describe the context being helped, not brand fault.
    if (hasReliefContext && weight < 0 && NATURAL_DISASTER_CONTEXT.has(word)) continue;

    // 2-token negation & intensifier lookback window
    const prev1 = i >= 1 ? words[i - 1] : '';
    const prev2 = i >= 2 ? words[i - 2] : '';
    const prev1IsNeg = negSet.has(prev1) || NEGATIONS.en.has(prev1);
    const prev2IsNeg =
      (negSet.has(prev2) || NEGATIONS.en.has(prev2)) && !ADDITIVE_NEG_LIMITERS.has(prev1);
    const negated = prev1IsNeg || prev2IsNeg;
    const intensified =
      intSet.has(prev1) ||
      intSet.has(prev2) ||
      INTENSIFIERS.en.has(prev1) ||
      INTENSIFIERS.en.has(prev2);

    let adj = weight;
    if (intensified) adj *= 1.35;
    if (negated) adj *= -0.75;

    totalScore += adj;
    hitCount += 1;
    matchedTerms.push({
      term: word,
      score: Number(adj.toFixed(2)),
      negated,
      intensified,
    });
  }

  // Smooth bounded normalization to [-1, +1]
  // Using tanh(totalScore / 3.8) rewards stronger/multiple signals without jumping to extremes on 1 weak word.
  const rawNormalized = hitCount === 0 ? 0 : Math.tanh(totalScore / 3.8);
  const score = Number(rawNormalized.toFixed(3));
  let label = 'neutral';
  if (score >= 0.12) label = 'positive';
  else if (score <= -0.12) label = 'negative';

  return {
    score,
    label,
    matchedTerms: matchedTerms.slice(0, 8),
  };
}

/**
 * Determine whether a token should be excluded from related-word extraction.
 */
function isExcludedTerm(term, queryTerms, lang) {
  if (!term) return true;
  const lower = term.toLowerCase();
  if (/^\d+$/.test(lower)) return true;
  if (BOILERPLATE_TERMS.has(lower)) return true;
  if (STOPWORDS[lang] instanceof Set && STOPWORDS[lang].has(lower)) return true;
  if (STOPWORDS.zh instanceof Set && STOPWORDS.zh.has(term)) return true;
  if (STOPWORDS.en.has(lower)) return true;
  if (lower !== 'indonesia' && STOPWORDS.id instanceof Set && STOPWORDS.id.has(lower)) return true;
  if (STOPWORDS.es instanceof Set && STOPWORDS.es.has(lower)) return true;
  if (STOPWORDS.ar instanceof Set && STOPWORDS.ar.has(term)) return true;
  if (STOPWORDS.hi instanceof Set && STOPWORDS.hi.has(term)) return true;
  if (!hasCJK(term) && term.length < 3) return true;
  if (hasCJK(term) && term.length < 2) return true;
  if (queryTerms.has(lower) || queryTerms.has(term)) return true;
  // Filter terms that are pure substrings of long query terms or vice versa in CJK
  for (const qt of queryTerms) {
    if (qt.length >= 2 && lower === qt) return true;
    if (hasCJK(term) && hasCJK(qt)) {
      if (term === qt || qt.includes(term) || term.includes(qt)) return true;
    }
    if (!hasCJK(term) && !hasCJK(qt) && qt.length >= 4) {
      if (lower === `${qt}s` || qt === `${lower}s` || lower === `${qt}es`) return true;
    }
  }
  return false;
}

/**
 * Format display form for a related term.
 */
function formatTermDisplay(term, lang) {
  if (hasCJK(term) || lang === 'ar' || lang === 'hi') return term;
  if (term.length <= 3 && ['ai', 'ev', 'evs', 'gdp', 'ipo', 'usb', 'gpu', 'api', 'nft', 'esg', 'ceo', 'roi', 'b2b'].includes(term)) {
    return term.toUpperCase();
  }
  return term;
}

/**
 * Extract unique related terms for a single mention (excluding query terms & boilerplate).
 */
function extractMentionTerms(mention, queryTerms, lang) {
  const combined = `${mention.title || ''} ${mention.snippet || ''}`;
  const rawTokens = tokenize(combined, lang);
  const seen = new Set();
  const filtered = [];

  for (const tok of rawTokens) {
    if (isExcludedTerm(tok, queryTerms, lang)) continue;
    // Also skip publisher name words to prevent news outlet pollution
    if (mention.sourceWords && mention.sourceWords.has(tok)) continue;
    if (!seen.has(tok)) {
      seen.add(tok);
      filtered.push(tok);
    }
  }

  // Collapse subsumed 2-char CJK n-grams when a 3+ char compound containing them exists in the same mention
  if (lang === 'zh' || filtered.some((t) => hasCJK(t))) {
    const longer = filtered.filter((t) => hasCJK(t) && (t.length >= 3 || ZH_COMPOUND_SET.has(t)));
    if (longer.length > 0) {
      return filtered.filter((t) => {
        if (!hasCJK(t) || t.length >= 3 || ZH_COMPOUND_SET.has(t)) return true;
        return !longer.some((lt) => lt.includes(t));
      });
    }
  }

  return filtered;
}

/**
 * Build a set of words from a publisher/source name so they don't crowd the heatmap.
 */
function getSourceWordSet(sourceName) {
  if (!sourceName) return new Set();
  const words = String(sourceName).toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  return new Set(words.filter((w) => w.length >= 3));
}

/**
 * Build time-bucketed sentiment timeline for 24h, 7d, or 30d.
 */
function buildTimeline(mentions, range = '7d') {
  const now = Date.now();
  const bucketCount = range === '24h' ? 8 : range === '30d' ? 15 : 7;
  const bucketMs =
    range === '24h'
      ? 3 * 3600 * 1000
      : range === '30d'
        ? 2 * 86400 * 1000
        : 86400 * 1000;

  const endTime = now;
  const startTime = endTime - bucketCount * bucketMs;
  const buckets = Array.from({ length: bucketCount }, (_, i) => {
    const t = new Date(startTime + (i + 1) * bucketMs);
    let label = '';
    if (range === '24h') {
      label = `${String(t.getUTCHours()).padStart(2, '0')}:00`;
    } else {
      label = `${t.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })} ${t.getUTCDate()}`;
    }
    return {
      key: `${range}-${i}`,
      timestamp: t.toISOString(),
      label,
      positive: 0,
      neutral: 0,
      negative: 0,
      total: 0,
      scoreSum: 0,
      avgScore: 0,
    };
  });

  for (const m of mentions) {
    const ts = new Date(m.publishedAt).getTime();
    const clamped = Number.isFinite(ts)
      ? Math.max(startTime, Math.min(endTime - 1, ts))
      : endTime - 1;
    const idx = Math.min(
      bucketCount - 1,
      Math.max(0, Math.floor((clamped - startTime) / bucketMs))
    );
    const b = buckets[idx];
    b[m.sentiment] += 1;
    b.total += 1;
    b.scoreSum += m.score;
  }

  return buckets.map(({ scoreSum, ...rest }) => ({
    ...rest,
    avgScore: rest.total > 0 ? Number((scoreSum / rest.total).toFixed(3)) : 0,
  }));
}

/**
 * Detect elevated negative sentiment or sudden mention spikes.
 */
function computeCrisisAlert(summary, timeline) {
  const { totalMentions, negativePct } = summary;
  const negativeRatio = totalMentions > 0 ? summary.negativeCount / totalMentions : 0;

  // Spike ratio: compare most recent bucket vs mean of prior active buckets
  let spikeRatio = 1;
  if (timeline.length >= 3) {
    const recent = timeline[timeline.length - 1].total;
    const prior = timeline.slice(0, -1).map((b) => b.total);
    const avgPrior = prior.reduce((a, b) => a + b, 0) / prior.length;
    if (avgPrior >= 1) {
      spikeRatio = Number((recent / avgPrior).toFixed(2));
    } else if (recent >= 5) {
      spikeRatio = 2.0;
    }
  }

  const reasons = [];
  const reasonCodes = [];
  let level = 'normal';

  if (totalMentions >= 4) {
    if (negativeRatio >= 0.45 || (negativeRatio >= 0.35 && spikeRatio >= 1.8)) {
      level = 'critical';
    } else if (negativeRatio >= 0.3 || spikeRatio >= 1.6) {
      level = 'elevated';
    }
  }

  if (negativeRatio >= 0.45) {
    reasons.push(`Negative share reached ${negativePct}% (threshold 45%)`);
    reasonCodes.push({ code: 'neg_critical', pct: negativePct });
  } else if (negativeRatio >= 0.3) {
    reasons.push(`Elevated negative share at ${negativePct}% (watch threshold 30%)`);
    reasonCodes.push({ code: 'neg_elevated', pct: negativePct });
  }
  if (spikeRatio >= 1.6 && totalMentions >= 4) {
    reasons.push(`Latest mention volume spiked ${spikeRatio}× above baseline`);
    reasonCodes.push({ code: 'spike', ratio: spikeRatio });
  }

  return {
    level,
    negativeRatio: Number(negativeRatio.toFixed(3)),
    negativePct,
    spikeRatio,
    reasons,
    reasonCodes,
  };
}

/**
 * Full analysis pipeline: enriches mentions with sentiment & matched terms,
 * aggregates related-word sentiment heatmap, 10x10 co-occurrence matrix,
 * timeline, channel breakdown, top sources, summary KPIs, and crisis alert.
 */
export function analyzeMentions(rawMentions, query, lang = 'en', range = '7d', options = {}) {
  const sentimentOverrides =
    options?.sentimentOverrides instanceof Map ? options.sentimentOverrides : null;
  const normLang = normalizeLang(lang);
  const queryNorm = normalizeText(query || '', normLang);
  const queryTerms = new Set(tokenize(queryNorm, normLang));
  // Include raw lowercased query words and compact hashtag forms (e.g. "electricvehicle")
  for (const qPart of queryNorm.toLowerCase().split(/[\s,+"']+/)) {
    if (qPart.length >= 2) queryTerms.add(qPart);
  }
  const compactQuery = queryNorm.toLowerCase().replace(/[\s\-_#]+/g, '');
  if (compactQuery.length >= 2) {
    queryTerms.add(compactQuery);
    queryTerms.add(`${compactQuery}s`);
  }

  const termStats = new Map();
  const channelCounts = {
    news: { channel: 'news', total: 0, positive: 0, neutral: 0, negative: 0, scoreSum: 0 },
    social: { channel: 'social', total: 0, positive: 0, neutral: 0, negative: 0, scoreSum: 0 },
    forum: { channel: 'forum', total: 0, positive: 0, neutral: 0, negative: 0, scoreSum: 0 },
  };
  const platformCounts = Object.fromEntries(
    PLATFORMS.map((p) => [
      p,
      { platform: p, total: 0, positive: 0, neutral: 0, negative: 0, scoreSum: 0 },
    ])
  );
  const sourceStats = new Map();

  let positiveCount = 0;
  let neutralCount = 0;
  let negativeCount = 0;
  let totalScoreSum = 0;

  const enriched = rawMentions.map((item, idx) => {
    const id = item.id || `m-${idx + 1}`;
    const fullText = `${item.title || ''}. ${item.snippet || ''}`;
    const lex = analyzeSentiment(fullText, normLang);
    const aiHit = sentimentOverrides?.get(id);
    const score = aiHit ? aiHit.score : lex.score;
    const label = aiHit ? aiHit.label : lex.label;
    const matchedTerms = lex.matchedTerms;
    const platform = PLATFORMS.includes(item.platform) ? item.platform : 'news';
    const channel = ['news', 'social', 'forum'].includes(item.channel)
      ? item.channel
      : platform === 'news'
        ? 'news'
        : 'social';

    if (label === 'positive') positiveCount += 1;
    else if (label === 'negative') negativeCount += 1;
    else neutralCount += 1;
    totalScoreSum += score;

    const ch = channelCounts[channel];
    ch.total += 1;
    ch[label] += 1;
    ch.scoreSum += score;

    const pl = platformCounts[platform];
    pl.total += 1;
    pl[label] += 1;
    pl.scoreSum += score;

    const srcName = (item.source || 'Unknown Source').trim();
    if (!sourceStats.has(srcName)) {
      sourceStats.set(srcName, {
        name: srcName,
        platform,
        channel,
        total: 0,
        positive: 0,
        neutral: 0,
        negative: 0,
        scoreSum: 0,
      });
    }
    const ss = sourceStats.get(srcName);
    ss.total += 1;
    ss[label] += 1;
    ss.scoreSum += score;

    const terms = extractMentionTerms(
      { ...item, sourceWords: getSourceWordSet(srcName) },
      queryTerms,
      normLang
    );

    for (const term of terms) {
      if (!termStats.has(term)) {
        termStats.set(term, {
          key: term,
          term: formatTermDisplay(term, normLang),
          count: 0,
          positive: 0,
          neutral: 0,
          negative: 0,
          scoreSum: 0,
          channels: { news: 0, social: 0, forum: 0 },
          platforms: Object.fromEntries(PLATFORMS.map((p) => [p, 0])),
          sampleIds: [],
        });
      }
      const st = termStats.get(term);
      st.count += 1;
      st[label] += 1;
      st.scoreSum += score;
      st.channels[channel] += 1;
      st.platforms[platform] += 1;
      if (st.sampleIds.length < 8) st.sampleIds.push(id);
    }

    return {
      id,
      title: item.title || '',
      snippet: item.snippet || '',
      url: item.url || '',
      source: srcName,
      platform,
      channel,
      publishedAt: item.publishedAt || new Date().toISOString(),
      lang: item.lang || normLang,
      sentiment: label,
      score,
      matchedTerms,
      terms: terms.slice(0, 12).map((t) => formatTermDisplay(t, normLang)),
      termKeys: terms,
    };
  });

  // Sort mentions newest first
  enriched.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

  // Rank related terms: prefer higher count, slight tie-break by sentiment strength
  const allRankedTerms = Array.from(termStats.values())
    .filter((t) => t.count >= (enriched.length >= 10 ? 2 : 1))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return Math.abs(b.scoreSum) - Math.abs(a.scoreSum);
    });

  // Fallback if fewer than 12 terms met count >= 2
  const sourceTermList =
    allRankedTerms.length >= 12
      ? allRankedTerms
      : Array.from(termStats.values()).sort((a, b) => b.count - a.count || Math.abs(b.scoreSum) - Math.abs(a.scoreSum));

  const relatedWords = sourceTermList.slice(0, 24).map((t) => {
    const avgScore = t.count > 0 ? Number((t.scoreSum / t.count).toFixed(3)) : 0;
    const balanceNet =
      t.count > 0 ? Math.round(((t.positive - t.negative) / t.count) * 100) : 0;
    const netSentiment =
      balanceNet !== 0 ? balanceNet : Math.round(avgScore * 100);
    let dominant = 'neutral';
    if (avgScore >= 0.12 || netSentiment >= 15) dominant = 'positive';
    else if (avgScore <= -0.12 || netSentiment <= -15) dominant = 'negative';
    return {
      key: t.key,
      term: t.term,
      count: t.count,
      positive: t.positive,
      neutral: t.neutral,
      negative: t.negative,
      avgScore,
      netSentiment,
      dominant,
      channels: t.channels,
      platforms: t.platforms,
      sampleIds: t.sampleIds,
    };
  });

  // Top 10x10 symmetric co-occurrence matrix
  const coTerms = relatedWords.slice(0, 10);
  const coKeys = coTerms.map((t) => t.key);
  const coIndex = new Map(coKeys.map((k, i) => [k, i]));
  const n = coTerms.length;
  const pairCount = Array.from({ length: n }, () => new Array(n).fill(0));
  const pairScore = Array.from({ length: n }, () => new Array(n).fill(0));

  for (const m of enriched) {
    const hits = [];
    for (const tk of m.termKeys) {
      const idx = coIndex.get(tk);
      if (idx !== undefined) hits.push(idx);
    }
    for (let i = 0; i < hits.length; i++) {
      const r = hits[i];
      pairCount[r][r] += 1;
      pairScore[r][r] += m.score;
      for (let j = i + 1; j < hits.length; j++) {
        const c = hits[j];
        pairCount[r][c] += 1;
        pairCount[c][r] += 1;
        pairScore[r][c] += m.score;
        pairScore[c][r] += m.score;
      }
    }
  }

  let maxOffDiag = 1;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (r !== c && pairCount[r][c] > maxOffDiag) {
        maxOffDiag = pairCount[r][c];
      }
    }
  }

  const coCells = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const count = pairCount[r][c];
      const avgScore = count > 0 ? Number((pairScore[r][c] / count).toFixed(3)) : 0;
      const intensity =
        r === c ? 1 : count > 0 ? Number((count / maxOffDiag).toFixed(3)) : 0;
      coCells.push({
        row: r,
        col: c,
        rowTerm: coTerms[r].term,
        colTerm: coTerms[c].term,
        rowKey: coTerms[r].key,
        colKey: coTerms[c].key,
        count,
        avgScore,
        intensity,
        isDiagonal: r === c,
      });
    }
  }

  const totalMentions = enriched.length;
  const pct = (val) => (totalMentions > 0 ? Math.round((val / totalMentions) * 100) : 0);
  const summary = {
    totalMentions,
    positiveCount,
    neutralCount,
    negativeCount,
    positivePct: pct(positiveCount),
    neutralPct: pct(neutralCount),
    negativePct: pct(negativeCount),
    netSentimentScore:
      totalMentions > 0 ? Math.round(((positiveCount - negativeCount) / totalMentions) * 100) : 0,
    avgScore: totalMentions > 0 ? Number((totalScoreSum / totalMentions).toFixed(3)) : 0,
    uniqueSources: sourceStats.size,
  };

  const timeline = buildTimeline(enriched, range);
  const alert = computeCrisisAlert(summary, timeline);

  const channels = Object.values(channelCounts).map(({ scoreSum, ...c }) => ({
    ...c,
    avgScore: c.total > 0 ? Number((scoreSum / c.total).toFixed(3)) : 0,
  }));

  const platforms = PLATFORMS.map((pKey) => {
    const { scoreSum, ...p } = platformCounts[pKey];
    const ppct = (v) => (p.total > 0 ? Math.round((v / p.total) * 100) : 0);
    return {
      ...p,
      positivePct: ppct(p.positive),
      neutralPct: ppct(p.neutral),
      negativePct: ppct(p.negative),
      avgScore: p.total > 0 ? Number((scoreSum / p.total).toFixed(3)) : 0,
      netSentiment: p.total > 0 ? Math.round(((p.positive - p.negative) / p.total) * 100) : 0,
    };
  });

  const topSources = Array.from(sourceStats.values())
    .sort((a, b) => b.total - a.total || Math.abs(b.scoreSum) - Math.abs(a.scoreSum))
    .slice(0, 10)
    .map(({ scoreSum, ...s }) => ({
      ...s,
      avgScore: s.total > 0 ? Number((scoreSum / s.total).toFixed(3)) : 0,
      netSentiment:
        s.total > 0 ? Math.round(((s.positive - s.negative) / s.total) * 100) : 0,
    }));

  const relatedPhrases = extractRelatedPhrases(enriched, relatedWords, queryNorm, normLang);

  return {
    summary,
    alert,
    relatedWords,
    relatedPhrases,
    coOccurrence: {
      terms: coTerms.map((t) => ({ key: t.key, term: t.term, count: t.count })),
      cells: coCells,
      maxOffDiag,
    },
    timeline,
    platforms,
    channels,
    topSources,
    mentions: enriched.map(({ termKeys, ...rest }) => ({
      ...rest,
      termKeys: termKeys.slice(0, 20),
    })),
  };
}

/**
 * Check if a token is ineligible to start or end a display phrase.
 */
function isPhraseStopToken(lower, lang) {
  if (!lower || lower.length < 2) return true;
  if (/^\d+$/.test(lower)) return true;
  if (BOILERPLATE_TERMS.has(lower)) return true;
  if (STOPWORDS.en.has(lower)) return true;
  if (lower !== 'indonesia' && STOPWORDS.id instanceof Set && STOPWORDS.id.has(lower)) return true;
  if (STOPWORDS.es instanceof Set && STOPWORDS.es.has(lower)) return true;
  if (STOPWORDS[lang] instanceof Set && STOPWORDS[lang].has(lower)) return true;
  return false;
}

/**
 * Title-case a single Latin phrase cleanly if it lacks existing uppercase letters.
 */
function formatPhraseDisplay(raw, lang) {
  if (hasCJK(raw) || lang === 'ar' || lang === 'hi') return raw;
  return raw
    .split(/\s+/)
    .map((word) => {
      if (/[A-Z]{2,}/.test(word)) return word;
      if (word.length <= 3 && ['ev', 'evs', 'ai', 'id', 'bbm', 'pln', 'spbu', 'spklu', 'uk', 'us', 'eu'].includes(word.toLowerCase())) {
        return word.toUpperCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

/**
 * Extract up to 6 dynamic, human-readable 2–3 word phrases most associated with the search query
 * from mention titles (with clean fallback to top relatedWords when fewer multi-word phrases repeat).
 */
function extractRelatedPhrases(enriched, relatedWords, queryNorm, lang) {
  const qLower = String(queryNorm || '').trim().toLowerCase();
  const qTokens = new Set(qLower.match(/[\p{L}\p{M}\p{N}]+/gu) || []);
  const compactQ = qLower.replace(/[\s\-_#]+/g, '');
  const phraseMap = new Map();

  for (const m of enriched) {
    const cleanTitle = String(m.title || '')
      .replace(/https?:\/\/\S+/gi, ' ')
      .replace(/www\.\S+/gi, ' ')
      .replace(/[|•·—–:!?()[\]"'“”‘’]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanTitle) continue;

    // For Mandarin/CJK text, reuse compound/n-gram extraction directly
    if (lang === 'zh' || hasCJK(cleanTitle)) {
      const seenInDoc = new Set();
      const cjkTokens = extractChineseTerms(cleanTitle);
      for (const ct of cjkTokens) {
        if (ct.length < 2) continue;
        if (qLower.includes(ct) || ct.includes(qLower)) continue;
        if (STOPWORDS.zh.has(ct) || seenInDoc.has(ct)) continue;
        seenInDoc.add(ct);
        if (!phraseMap.has(ct)) {
          phraseMap.set(ct, { phrase: ct, key: ct, words: [ct], count: 0, positive: 0, negative: 0, scoreSum: 0, isMulti: ct.length >= 3 });
        }
        const entry = phraseMap.get(ct);
        entry.count += 1;
        if (m.sentiment === 'positive') entry.positive += 1;
        else if (m.sentiment === 'negative') entry.negative += 1;
        entry.scoreSum += m.score;
      }
      continue;
    }

    const rawWords = cleanTitle.match(/[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}\p{N}]+)*/gu) || [];
    const seenInDoc = new Set();
    const srcLowerWords = new Set(
      String(m.source || '')
        .toLowerCase()
        .match(/[\p{L}\p{N}]+/gu) || []
    );

    for (const size of [3, 2]) {
      for (let i = 0; i <= rawWords.length - size; i++) {
        const slice = rawWords.slice(i, i + size);
        const lowers = slice.map((w) => foldToken(w, lang));
        const first = lowers[0];
        const last = lowers[lowers.length - 1];

        if (isPhraseStopToken(first, lang) || isPhraseStopToken(last, lang)) continue;
        if (lowers.some((lw) => BOILERPLATE_TERMS.has(lw) || /^https?/.test(lw) || /^\d+$/.test(lw))) continue;
        // Skip phrases whose words are all part of the publisher/source name
        if (lowers.every((lw) => srcLowerWords.has(lw) && lw.length >= 3)) continue;
        // Skip phrases made exclusively of query tokens or equal to compact query
        const key = lowers.join(' ');
        const compactKey = lowers.join('');
        if (key === qLower || compactKey === compactQ) continue;
        if (lowers.every((lw) => qTokens.has(lw))) continue;
        if (lowers.some((lw) => qLower.length >= 4 && qLower.includes(lw) && lw.length === qLower.length)) continue;
        // Skip 3-word phrases where middle word is also boilerplate
        if (size === 3 && (lowers[1].length < 2 || srcLowerWords.has(lowers[1]) && lowers[1].length >= 4)) continue;

        if (seenInDoc.has(key)) continue;
        seenInDoc.add(key);

        if (!phraseMap.has(key)) {
          const display = formatPhraseDisplay(slice.join(' '), lang);
          phraseMap.set(key, {
            phrase: display,
            key,
            words: lowers,
            count: 0,
            positive: 0,
            negative: 0,
            scoreSum: 0,
            isMulti: size >= 2,
          });
        }
        const entry = phraseMap.get(key);
        entry.count += 1;
        if (m.sentiment === 'positive') entry.positive += 1;
        else if (m.sentiment === 'negative') entry.negative += 1;
        entry.scoreSum += m.score;
      }
    }
  }

  // Rank multi-word phrases appearing in >= 2 mentions (3-word slightly preferred when tied on count)
  const candidates = Array.from(phraseMap.values())
    .filter((p) => p.count >= 2)
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      if (b.words.length !== a.words.length) return b.words.length - a.words.length;
      return Math.abs(b.scoreSum) - Math.abs(a.scoreSum);
    });

  const selected = [];
  const usedKeys = new Set();

  for (const cand of candidates) {
    // Collapse subsumed 2-word sub-phrase if an already-selected 3-word phrase covers >= 70% of its count
    const subsumed = selected.some(
      (sel) =>
        (sel.key.includes(cand.key) && sel.count >= cand.count * 0.7) ||
        (cand.key.includes(sel.key) && cand.count >= sel.count * 0.7)
    );
    if (subsumed) continue;
    selected.push(cand);
    usedKeys.add(cand.key);
    if (selected.length >= 6) break;
  }

  // Supplement up to 6 entries from top relatedWords without duplicating words already represented
  if (selected.length < 6) {
    const coveredTokens = new Set();
    for (const s of selected) {
      for (const w of s.words) coveredTokens.add(w);
    }
    for (const rw of relatedWords || []) {
      if (selected.length >= 6) break;
      const rwKey = String(rw.key || '').toLowerCase();
      if (!rwKey || usedKeys.has(rwKey) || coveredTokens.has(rwKey)) continue;
      if (qTokens.has(rwKey)) continue;
      selected.push({
        phrase: formatPhraseDisplay(rw.term, lang),
        key: rwKey,
        words: [rwKey],
        count: rw.count,
        positive: rw.positive,
        negative: rw.negative,
        scoreSum: rw.avgScore * rw.count,
        precomputed: rw,
      });
      coveredTokens.add(rwKey);
      usedKeys.add(rwKey);
    }
  }

  return selected.slice(0, 6).map((item) => {
    if (item.precomputed) {
      return {
        phrase: item.phrase,
        count: item.precomputed.count,
        netSentiment: item.precomputed.netSentiment,
        dominant: item.precomputed.dominant,
      };
    }
    const avgScore = item.count > 0 ? item.scoreSum / item.count : 0;
    const balanceNet =
      item.count > 0 ? Math.round(((item.positive - item.negative) / item.count) * 100) : 0;
    const netSentiment = balanceNet !== 0 ? balanceNet : Math.round(avgScore * 100);
    let dominant = 'neutral';
    if (avgScore >= 0.12 || netSentiment >= 15) dominant = 'positive';
    else if (avgScore <= -0.12 || netSentiment <= -15) dominant = 'negative';
    return {
      phrase: item.phrase,
      count: item.count,
      netSentiment,
      dominant,
    };
  });
}
