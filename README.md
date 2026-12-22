# PulseScope

Multilingual **Media Monitoring & Social Listening** web application built with **React + Vite + Vanilla CSS** and **Cloudflare Pages Functions** (deployable to `*.pages.dev`).

Enter any issue, brand, or keyword to aggregate live public mentions across news portals, microblogs, and forums, analyze sentiment (**positive / neutral / negative**), detect crisis spikes, and explore interactive **Related-Word Sentiment Heatmaps**.

## Key Features

- **6 Interface & Analysis Languages**:
  - **English (`en`)** — default
  - **Mandarin Chinese (`zh`)** — compound dictionary + filtered 2–3 char CJK n-gram segmentation
  - **Spanish (`es`)** — accent-folded sentiment matching
  - **Arabic (`ar`)** — full RTL layout (`dir="rtl"`) + diacritic & letter unification
  - **Hindi (`hi`)** — Devanagari combining-mark preservation
  - **Indonesian (`id`)** — formal news vocabulary + Indonesian social media slang
- **Interactive Related-Word Sentiment Heatmaps (3 Views)**:
  1. **Weighted Tile Heatmap** — Top 20 co-occurring terms shaded along a diverging crimson → slate → emerald heat scale by net sentiment and weighted by mention count, with micro Pos/Neu/Neg proportion bars.
  2. **Term × Sentiment & Channel Matrix** — Top 15 related terms crossed with sentiment (`Positive`, `Neutral`, `Negative`) and channel (`News`, `Social`, `Forums`); click any cell to filter mentions to that exact intersection.
  3. **10×10 Co-Occurrence Matrix** — Pairwise co-occurrence strength tinted by joint sentiment polarity.
- **Zero-Key Live Data Aggregation** (`shared/sources.js`):
  - Google News RSS (localized for all 6 languages)
  - Bing News RSS (localized)
  - Hacker News Algolia API
  - Lemmy Search API
  - Mastodon Public Tag Stream
  - Clearly-labeled **Sample Dataset** mode (`demo=1`) for offline demos — never silently mixed with live data.
- **Executive Intelligence**:
  - Crisis & Spike Alert banner (`Normal` / `Elevated` / `Critical`)
  - Net Sentiment Score (`-100..+100`), Sentiment Split bar, Stacked SVG Trend Timeline, Channel Breakdown & Top Sources
  - Filterable Mention Feed with term highlighting, sorting, pagination, and outbound links
  - One-click **CSV** (with UTF-8 BOM for CJK/Arabic/Devanagari) and **JSON** exports
  - **Platform Landscape & Methodology** drawer comparing Google Alerts, NoLimit, Qola & Aksara, Indonesia Indicator & dataxet:sonar, and Brand24 / Mentionlytics / Talkwalker

## Architecture

```text
pulsescope/
├── functions/api/          # Cloudflare Pages Functions (/api/monitor, /api/health)
├── shared/                 # Web-standard NLP, lexicons, RSS/social fetchers, API handler
│   ├── analyzer.js
│   ├── lexicons.js
│   ├── sources.js
│   ├── sampleDatasets.js
│   └── monitorHandler.js
├── src/                    # React + Vanilla CSS editorial light UI
│   ├── components/
│   ├── i18n/translations.js
│   └── utils/
├── tests/analyzer.test.js  # Node built-in test runner suite
├── vite.config.js          # Dev/preview middleware with full Cloudflare API parity
└── wrangler.toml           # Cloudflare Pages configuration
```

## Local Development & Verification

```bash
npm install
npm test                  # Run 6-language NLP, heatmap & RSS unit tests
npm run dev               # Start Vite dev server with live /api/monitor parity
npm run build             # Build production bundle into dist/
npm run cf:build-functions # Verify Cloudflare Pages Functions compilation
```

## Deploy to Cloudflare Pages (`*.pages.dev`)

### Option 1: Direct CLI Deployment

```bash
export CLOUDFLARE_API_TOKEN="<your-token>"
export CLOUDFLARE_ACCOUNT_ID="<your-account-id>"
npm run build
npx wrangler pages deploy dist --project-name pulsescope
```

### Option 2: GitHub Actions (Included)

Add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as repository secrets in GitHub. Every push to `main` runs tests, builds `dist/`, and deploys to Cloudflare Pages via `.github/workflows/deploy-cloudflare-pages.yml`.
