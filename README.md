# PulseScope

Minimalist single-screen **Media Monitoring & Social Listening** wall built for **TV / LED wall** displays with **React + Vite + Vanilla CSS** and **Cloudflare Pages Functions**.

Enter any issue, brand, or keyword to monitor sentiment (**Positive / Neutral / Negative**) across **YouTube, Instagram, Threads, X, Reddit, TikTok, and News Portals**, inspect related-word sentiment heatmaps, and track spike alerts on a single zero-scroll 16:9 screen.

## Features

- **Single-Screen TV / LED Wall Layout**: Locked to `100dvh` (`>= 1024px`) with no outer page scrollbar, inline search bar, live clock, **Auto-Refresh (5m)** toggle, and **TV Fullscreen** mode. Gracefully scrolls on narrow mobile/tablet viewports.
- **6 Social Media Platforms + News Portals** (`shared/sources.js`):
  - **YouTube**, **Instagram**, **Threads**, **X**, **Reddit**, **TikTok**, and **News Portals** (Google News RSS + Bing News RSS)
  - Zero API keys required, deduplicated with priority attribution to specific social platforms
  - Click any platform row in **Social & News Sentiment** to filter the live mention feed
  - Clearly labeled **Sample** mode for offline demos
- **6 Languages** (`EN`, `中文`, `ES`, `AR`, `HI`, `ID`):
  - Full UI + sentiment NLP lexicons across English, Mandarin, Spanish, Arabic (`dir="rtl"`), Hindi, and Indonesian (formal + slang)
- **3 Interactive Heatmap Views**:
  1. **Tiles** — Weighted related-word heat tiles shaded crimson → slate → emerald (`-100..+100`)
  2. **Matrix** — Term × Sentiment & Platform matrix (`+`, `·`, `-`, `YT`, `IG`, `TH`, `X`, `RD`, `TT`, `News`)
  3. **Co-Occur** — 10×10 symmetric co-occurrence matrix tinted by joint sentiment
- **Methodology Drawer**: Concise documentation covering multi-platform data collection, 6-language scoring, heatmap construction, and alert thresholds.
- **Export**: One-click CSV (UTF-8 BOM) export from the top bar.

## Development & Verification

```bash
npm install
npm test                    # Run unit tests
npm run dev                 # Local dev server with live /api/monitor parity
npm run build               # Production build -> dist/
npm run cf:build-functions  # Verify Cloudflare Pages Functions compilation
```

## Deploy to Cloudflare Pages (`*.pages.dev`)

- Configured via `wrangler.toml` and `.github/workflows/deploy-cloudflare-pages.yml` (`build command: npm run build`, `output directory: dist`).
- Push to `main` after setting `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in GitHub Actions secrets, or connect the repository directly under **Cloudflare Pages**.
