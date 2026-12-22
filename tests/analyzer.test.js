import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeSentiment,
  analyzeMentions,
  normalizeText,
  tokenize,
} from '../shared/analyzer.js';
import { parseRssItems, stripSourceSuffix, decodeEntities } from '../shared/sources.js';

test('English sentiment scoring and negation handling', () => {
  const pos = analyzeSentiment('Record breakthrough and strong growth boost EV adoption', 'en');
  assert.equal(pos.label, 'positive');
  assert.ok(pos.score > 0.35, `Expected strong positive score, got ${pos.score}`);

  const neg = analyzeSentiment('Severe outage, recall defect, and lawsuits spark backlash', 'en');
  assert.equal(neg.label, 'negative');
  assert.ok(neg.score < -0.35, `Expected strong negative score, got ${neg.score}`);

  const negated = analyzeSentiment('The rollout is not good and not reliable at all', 'en');
  assert.equal(negated.label, 'negative', `Negated positive should flip negative, got ${negated.score}`);

  const neutral = analyzeSentiment('The committee met on Tuesday to schedule the next briefing', 'en');
  assert.equal(neutral.label, 'neutral');
});

test('Indonesian sentiment scoring covers formal news and social slang', () => {
  const formalPos = analyzeSentiment('Inovasi baterai baru dorong pertumbuhan dan efisiensi', 'id');
  assert.equal(formalPos.label, 'positive');

  const slangPos = analyzeSentiment('Mantap banget cuan gokil keren performa motor ini', 'id');
  assert.equal(slangPos.label, 'positive');

  const formalNeg = analyzeSentiment('Keluhan konsumen melonjak akibat krisis dan kegagalan layanan', 'id');
  assert.equal(formalNeg.label, 'negative');

  const slangNeg = analyzeSentiment('Layanan ribet parah zonk ampas banget bikin nyesel', 'id');
  assert.equal(slangNeg.label, 'negative');

  const negFlip = analyzeSentiment('Produk ini tidak aman dan belum stabil', 'id');
  assert.equal(negFlip.label, 'negative');
});

test('Mandarin sentiment and compound/n-gram extraction', () => {
  const pos = analyzeSentiment('固态电池技术重大突破，创新推动销量强劲增长', 'zh');
  assert.equal(pos.label, 'positive');

  const neg = analyzeSentiment('价格战引发严重亏损与用户投诉，售后出现故障', 'zh');
  assert.equal(neg.label, 'negative');

  const negated = analyzeSentiment('这款车并不安全，续航表现也不满意', 'zh');
  assert.equal(negated.label, 'negative');

  const toks = tokenize('新能源汽车固态电池充电桩建设加速', 'zh');
  assert.ok(toks.includes('新能源汽车'), `Expected compound 新能源汽车 in ${toks}`);
  assert.ok(toks.includes('固态电池'), `Expected compound 固态电池 in ${toks}`);
  assert.ok(toks.includes('充电桩'), `Expected compound 充电桩 in ${toks}`);
});

test('Spanish, Arabic (normalized), and Hindi (Devanagari combining marks)', () => {
  const esPos = analyzeSentiment('Avance histórico y fuerte crecimiento sostenible', 'es');
  assert.equal(esPos.label, 'positive');

  const esNeg = analyzeSentiment('Crisis grave, despidos y quejas por retrasos', 'es');
  assert.equal(esNeg.label, 'negative');

  const arNorm = normalizeText('الذَّكَاءُ الإِصْطِنَاعِيُّ فُرْصَةٌ نَاجِحَةٌ', 'ar');
  assert.ok(!/[\u064B-\u065F]/.test(arNorm), 'Diacritics should be stripped');
  const arPos = analyzeSentiment('ابتكار رائع ونمو قياسي وأرباح قوية في الذكاء الاصطناعي', 'ar');
  assert.equal(arPos.label, 'positive');
  const arNeg = analyzeSentiment('أزمة حادة وخسائر ومخاوف من احتيال وتسريب أمني', 'ar');
  assert.equal(arNeg.label, 'negative');

  const hiToks = tokenize('इलेक्ट्रिक वाहनों की बैटरी तकनीक में शानदार सुधार', 'hi');
  assert.ok(hiToks.includes('बैटरी'), `Expected Devanagari token बैटरी with matra preserved in ${hiToks}`);
  const hiPos = analyzeSentiment('नई तकनीक से शानदार सुधार और रिकॉर्ड उछाल', 'hi');
  assert.equal(hiPos.label, 'positive');
  const hiNeg = analyzeSentiment('संकट, घोटाला, भारी गिरावट और यात्रियों की नाराजगी', 'hi');
  assert.equal(hiNeg.label, 'negative');
});

test('Related-word heatmap excludes query terms, computes symmetric co-occurrence, timeline, and crisis alert', () => {
  const now = Date.now();
  const mentions = [
    { id: '1', title: 'Electric vehicle battery fire triggers recall scandal', snippet: 'Battery safety lawsuit deepens crisis', source: 'OutletA', channel: 'news', publishedAt: new Date(now - 1 * 3600e3).toISOString() },
    { id: '2', title: 'Recall expands after battery overheating defect complaint', snippet: 'Battery outage crisis hurts buyers', source: 'OutletB', channel: 'social', publishedAt: new Date(now - 2 * 3600e3).toISOString() },
    { id: '3', title: 'Angry backlash over battery recall delays and failure', snippet: 'Drivers furious about safety risks', source: 'OutletC', channel: 'forum', publishedAt: new Date(now - 3 * 3600e3).toISOString() },
    { id: '4', title: 'Battery warranty crisis causes sharp stock plunge', snippet: 'Recall losses continue to worsen', source: 'OutletA', channel: 'news', publishedAt: new Date(now - 4 * 3600e3).toISOString() },
    { id: '5', title: 'New charging hub innovation earns strong driver praise', snippet: 'Fast reliable charging wins support', source: 'OutletD', channel: 'news', publishedAt: new Date(now - 72 * 3600e3).toISOString() },
  ];

  const result = analyzeMentions(mentions, 'electric vehicle', 'en', '7d');
  assert.equal(result.summary.totalMentions, 5);
  assert.equal(result.summary.negativeCount, 4);
  assert.equal(result.summary.positiveCount, 1);
  assert.equal(result.alert.level, 'critical');

  // Query tokens must be excluded
  const wordKeys = result.relatedWords.map((w) => w.key);
  assert.ok(!wordKeys.includes('electric'), 'Query word electric must be excluded');
  assert.ok(!wordKeys.includes('vehicle'), 'Query word vehicle must be excluded');
  assert.ok(wordKeys.includes('battery'), 'Related word battery should appear');
  assert.ok(wordKeys.includes('recall'), 'Related word recall should appear');

  // Co-occurrence symmetry check
  const { terms, cells } = result.coOccurrence;
  const size = terms.length;
  assert.equal(cells.length, size * size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const a = cells.find((x) => x.row === r && x.col === c);
      const b = cells.find((x) => x.row === c && x.col === r);
      assert.equal(a.count, b.count, `Co-occurrence must be symmetric at (${r},${c})`);
    }
  }

  // Timeline bucket count
  assert.equal(result.timeline.length, 7);
  const timelineSum = result.timeline.reduce((acc, b) => acc + b.total, 0);
  assert.equal(timelineSum, 5);
});

test('RSS XML parser decodes entities and strips Google News publisher suffix', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0"><channel>
    <item>
      <title>EV Sales &amp; Innovation Hit Record &#8212; Major Growth - Kompas.com</title>
      <link>https://news.google.com/rss/articles/abc123</link>
      <pubDate>Mon, 21 Dec 2026 08:00:00 GMT</pubDate>
      <source url="https://kompas.com">Kompas.com</source>
      <description><![CDATA[<a href="https://example.com">EV Sales &amp; Innovation</a> Hit Record — Major Growth - Kompas.com]]></description>
    </item>
  </channel></rss>`;

  assert.equal(decodeEntities('A &amp; B &#39;C&#39;'), "A & B 'C'");
  assert.equal(stripSourceSuffix('Berita Ekonomi - Detikcom', 'Detikcom'), 'Berita Ekonomi');

  const items = parseRssItems(xml, { sourceFallback: 'Google News', stripGoogleSuffix: true });
  assert.equal(items.length, 1);
  assert.equal(items[0].source, 'Kompas.com');
  assert.ok(!items[0].title.includes('Kompas.com'), `Title should strip source suffix: ${items[0].title}`);
  assert.ok(items[0].title.includes('&'), 'Entity should be decoded');
  assert.equal(items[0].snippet, '', 'Duplicate Google News snippet should be cleared');
});
