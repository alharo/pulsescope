import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeSentiment,
  analyzeMentions,
  normalizeText,
  tokenize,
  PLATFORMS,
} from '../shared/analyzer.js';
import {
  parseRssItems,
  stripSourceSuffix,
  decodeEntities,
  classifyMentionPlatform,
  parseYouTubeInitialData,
  parseBlueskyPost,
} from '../shared/sources.js';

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
  assert.equal(analyzeSentiment('Inovasi baterai baru dorong pertumbuhan dan efisiensi', 'id').label, 'positive');
  assert.equal(analyzeSentiment('Mantap banget cuan gokil keren performa motor ini', 'id').label, 'positive');
  assert.equal(analyzeSentiment('Keluhan konsumen melonjak akibat krisis dan kegagalan layanan', 'id').label, 'negative');
  assert.equal(analyzeSentiment('Layanan ribet parah zonk ampas banget bikin nyesel', 'id').label, 'negative');
  assert.equal(analyzeSentiment('Produk ini tidak aman dan belum stabil', 'id').label, 'negative');
});

test('Mandarin sentiment and compound/n-gram extraction', () => {
  assert.equal(analyzeSentiment('固态电池技术重大突破，创新推动销量强劲增长', 'zh').label, 'positive');
  assert.equal(analyzeSentiment('价格战引发严重亏损与用户投诉，售后出现故障', 'zh').label, 'negative');
  assert.equal(analyzeSentiment('这款车并不安全，续航表现也不满意', 'zh').label, 'negative');

  const toks = tokenize('新能源汽车固态电池充电桩建设加速', 'zh');
  assert.ok(toks.includes('新能源汽车'));
  assert.ok(toks.includes('固态电池'));
  assert.ok(toks.includes('充电桩'));
});

test('Spanish, Arabic (normalized), and Hindi (Devanagari combining marks)', () => {
  assert.equal(analyzeSentiment('Avance histórico y fuerte crecimiento sostenible', 'es').label, 'positive');
  assert.equal(analyzeSentiment('Crisis grave, despidos y quejas por retrasos', 'es').label, 'negative');

  const arNorm = normalizeText('الذَّكَاءُ الإِصْطِنَاعِيُّ فُرْصَةٌ نَاجِحَةٌ', 'ar');
  assert.ok(!/[\u064B-\u065F]/.test(arNorm));
  assert.equal(analyzeSentiment('ابتكار رائع ونمو قياسي وأرباح قوية في الذكاء الاصطناعي', 'ar').label, 'positive');
  assert.equal(analyzeSentiment('أزمة حادة وخسائر ومخاوف من احتيال وتسريب أمني', 'ar').label, 'negative');

  const hiToks = tokenize('इलेक्ट्रिक वाहनों की बैटरी तकनीक में शानदार सुधार', 'hi');
  assert.ok(hiToks.includes('बैटरी'));
  assert.equal(analyzeSentiment('नई तकनीक से शानदार सुधार और रिकॉर्ड उछाल', 'hi').label, 'positive');
  assert.equal(analyzeSentiment('संकट, घोटाला, भारी गिरावट और यात्रियों की नाराजगी', 'hi').label, 'negative');
});

test('Related-word heatmap excludes query and social platform boilerplate, computes co-occurrence & crisis alert', () => {
  const now = Date.now();
  const mentions = [
    { id: '1', title: 'YouTube review: electric vehicle battery recall scandal on TikTok', snippet: 'Battery safety crisis on Reddit and Twitter', source: 'YouTube', platform: 'youtube', publishedAt: new Date(now - 1 * 3600e3).toISOString() },
    { id: '2', title: 'Instagram post shows battery overheating recall defect', snippet: 'Threads users complain about battery crisis', source: 'Instagram', platform: 'instagram', publishedAt: new Date(now - 2 * 3600e3).toISOString() },
    { id: '3', title: 'Angry backlash on Threads over battery recall delays', snippet: 'Drivers furious about safety failure', source: 'Threads', platform: 'threads', publishedAt: new Date(now - 3 * 3600e3).toISOString() },
    { id: '4', title: 'X viral thread exposes battery warranty crisis and losses', snippet: 'Recall plunges demand', source: 'X', platform: 'x', publishedAt: new Date(now - 4 * 3600e3).toISOString() },
    { id: '5', title: 'Reddit subreddit debate on battery recall costs', snippet: 'Warranty problem hurts owners', source: 'Reddit', platform: 'reddit', publishedAt: new Date(now - 5 * 3600e3).toISOString() },
    { id: '6', title: 'TikTok creator praises fast charging battery innovation', snippet: 'Reliable charging wins strong support', source: 'TikTok', platform: 'tiktok', publishedAt: new Date(now - 6 * 3600e3).toISOString() },
    { id: '7', title: 'News report: charging hub expansion creates clean jobs', snippet: 'Growth boosts adoption across cities', source: 'Global News', platform: 'news', publishedAt: new Date(now - 72 * 3600e3).toISOString() },
    { id: '8', title: 'Bluesky discussion on home charging tariffs and battery savings', snippet: 'Community shares charging tips', source: 'Bluesky (@ev)', platform: 'open_social', publishedAt: new Date(now - 8 * 3600e3).toISOString() },
  ];

  const result = analyzeMentions(mentions, 'electric vehicle', 'en', '7d');
  assert.equal(result.summary.totalMentions, 8);
  assert.equal(result.alert.level, 'critical');

  // Verify all 8 canonical platforms are present with counts summing to total
  assert.deepEqual(result.platforms.map((p) => p.platform), PLATFORMS);
  assert.equal(result.platforms.reduce((s, p) => s + p.total, 0), 8);
  for (const p of result.platforms) {
    assert.equal(p.total, 1, `Expected 1 mention for platform ${p.platform}`);
  }

  // Verify query tokens and platform names are excluded from relatedWords
  const wordKeys = result.relatedWords.map((w) => w.key);
  for (const banned of ['electric', 'vehicle', 'youtube', 'instagram', 'threads', 'twitter', 'reddit', 'tiktok', 'subreddit', 'viral']) {
    assert.ok(!wordKeys.includes(banned), `Expected "${banned}" to be excluded from relatedWords`);
  }
  assert.ok(wordKeys.includes('battery'));
  assert.ok(wordKeys.includes('recall'));

  // Per-term platform tracking exists
  const batteryWord = result.relatedWords.find((w) => w.key === 'battery');
  assert.equal(batteryWord.platforms.youtube, 1);
  assert.equal(batteryWord.platforms.tiktok, 1);

  // Co-occurrence symmetry check
  const { terms, cells } = result.coOccurrence;
  const size = terms.length;
  assert.equal(cells.length, size * size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const a = cells.find((x) => x.row === r && x.col === c);
      const b = cells.find((x) => x.row === c && x.col === r);
      assert.equal(a.count, b.count);
    }
  }

  assert.equal(result.timeline.length, 7);
  assert.equal(result.timeline.reduce((acc, b) => acc + b.total, 0), 8);
});

test('classifyMentionPlatform and parseYouTubeInitialData extract accurate platforms', () => {
  assert.equal(classifyMentionPlatform({ title: 'Viral video on TikTok shows new EV', url: 'https://example.com/a' }), 'tiktok');
  assert.equal(classifyMentionPlatform({ title: 'Post on Instagram draws praise', url: 'https://example.com/b' }), 'instagram');
  assert.equal(classifyMentionPlatform({ title: 'Debate on Threads app about price', url: 'https://example.com/c' }), 'threads');
  assert.equal(classifyMentionPlatform({ title: 'Owners on r/electricvehicles compare range', url: 'https://example.com/d' }), 'reddit');
  assert.equal(classifyMentionPlatform({ title: 'Announcement tweeted on X today', url: 'https://example.com/e' }), 'x');
  assert.equal(classifyMentionPlatform({ title: 'Review clip', url: 'https://www.youtube.com/watch?v=abc' }), 'youtube');
  assert.equal(classifyMentionPlatform({ title: 'Quarterly earnings beat expectations', url: 'https://reuters.com/story' }), 'news');

  const fakeYt = {
    contents: {
      section: [
        {
          videoRenderer: {
            videoId: 'abc123XYZ',
            title: { runs: [{ text: 'Solid State Battery Test' }] },
            ownerText: { runs: [{ text: 'AutoLab' }] },
            publishedTimeText: { simpleText: '2 days ago' },
            detailedMetadataSnippets: [{ snippetText: { runs: [{ text: 'Fast charging review' }] } }],
          },
        },
      ],
    },
  };
  const ytItems = parseYouTubeInitialData(fakeYt, 'en', 5);
  assert.equal(ytItems.length, 1);
  assert.equal(ytItems[0].platform, 'youtube');
  assert.equal(ytItems[0].url, 'https://www.youtube.com/watch?v=abc123XYZ');
  assert.equal(ytItems[0].source, 'YouTube · AutoLab');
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
  assert.ok(!items[0].title.includes('Kompas.com'));
  assert.ok(items[0].title.includes('&'));
  assert.equal(items[0].snippet, '');
});

test('relatedPhrases extracts multi-word phrases and excludes search query', () => {
  const now = new Date().toISOString();
  const mentions = [
    { id: '1', title: 'Pertamina Patra Niaga siagakan SPBU Siaga di Jatimbalinus', snippet: 'Pasokan BBM aman jelang libur Nataru', source: 'Radar Bali', platform: 'news', publishedAt: now },
    { id: '2', title: 'Pertamina Patra Niaga perkuat pengawasan energi di Jatimbalinus', snippet: 'SPBU Siaga 24 jam', source: 'Tribun Bali', platform: 'news', publishedAt: now },
    { id: '3', title: '647 SPBU Siaga 24 jam di Jatimbalinus selama libur Nataru', snippet: 'Pertamina Patra Niaga siap', source: 'Radar Madiun', platform: 'news', publishedAt: now },
    { id: '4', title: 'Konsumsi BBM naik saat libur Nataru di Jatimbalinus', snippet: 'Pasokan aman', source: 'YouTube', platform: 'youtube', publishedAt: now },
  ];
  const res = analyzeMentions(mentions, 'Jatimbalinus', 'id', '7d');
  assert.ok(Array.isArray(res.relatedPhrases) && res.relatedPhrases.length >= 2);
  const phraseLower = res.relatedPhrases.map((p) => p.phrase.toLowerCase());
  assert.ok(!phraseLower.includes('jatimbalinus'), 'Search query itself must be excluded');
  assert.ok(
    phraseLower.some((p) => p.includes('pertamina patra niaga')),
    `Expected Pertamina Patra Niaga in ${phraseLower}`
  );
  assert.ok(
    phraseLower.some((p) => p.includes('spbu siaga') || p.includes('libur nataru')),
    `Expected SPBU Siaga or Libur Nataru in ${phraseLower}`
  );
});

test('parseBlueskyPost extracts embed.external title and URL for social domain links', () => {
  const post = {
    uri: 'at://did:plc:123/app.bsky.feed.post/abc999',
    cid: 'bafy123',
    author: { handle: 'evnews.bsky.social' },
    record: {
      text: 'www.threads.com/share/_rfAK9...',
      createdAt: '2026-12-22T10:00:00Z',
    },
    embed: {
      external: {
        uri: 'https://www.threads.com/share/_rfAK9yNk',
        title: 'Electric Vehicle Fast Charging Debate on Threads',
        description: 'Drivers share range results in cold weather.',
      },
    },
  };
  const parsed = parseBlueskyPost(post, 'en', 'threads');
  assert.ok(parsed);
  assert.equal(parsed.platform, 'threads');
  assert.equal(parsed.url, 'https://www.threads.com/share/_rfAK9yNk');
  assert.equal(parsed.title, 'Electric Vehicle Fast Charging Debate on Threads');
  assert.ok(parsed.snippet.includes('cold weather'));
});
