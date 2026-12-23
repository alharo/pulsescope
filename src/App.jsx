import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { getTranslation, LANGUAGE_OPTIONS, TRENDING_PRESETS } from './i18n/translations.js';
import { exportReportCsv } from './utils/exportData.js';
import Header from './components/Header.jsx';
import KpiStrip from './components/KpiStrip.jsx';
import SentimentHeatmap from './components/SentimentHeatmap.jsx';
import TrendTimeline from './components/TrendTimeline.jsx';
import PlatformSentiment from './components/PlatformSentiment.jsx';
import MentionFeed from './components/MentionFeed.jsx';
import MethodologyDrawer from './components/MethodologyDrawer.jsx';
import { PLATFORM_DISPLAY } from './components/PlatformIcon.jsx';

const REFRESH_STORAGE_KEY = 'pulsescope.refreshMin';
const THEME_STORAGE_KEY = 'pulsescope.theme';

function readStoredRefreshMin() {
  try {
    const raw = window.localStorage.getItem(REFRESH_STORAGE_KEY);
    if (!raw) return 0;
    const n = Math.round(Number(raw));
    if (Number.isFinite(n) && n >= 1 && n <= 1440) return n;
    return 0;
  } catch {
    return 0;
  }
}

function readStoredTheme() {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
    return 'light';
  } catch {
    return 'light';
  }
}

function readSystemDark() {
  try {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  } catch {
    return false;
  }
}

export default function App() {
  const [uiLang, setUiLang] = useState('en');
  const [sourceLangMode, setSourceLangMode] = useState('auto');
  const [queryInput, setQueryInput] = useState('Electric Vehicles');
  const [activeQuery, setActiveQuery] = useState('Electric Vehicles');
  const [previousQuery, setPreviousQuery] = useState('');
  const [range, setRange] = useState('7d');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [selectedTerm, setSelectedTerm] = useState(null);
  const [selectedCellFilter, setSelectedCellFilter] = useState(null);
  const [selectedPlatform, setSelectedPlatform] = useState(null);
  const [sentimentFilter, setSentimentFilter] = useState('all');
  const [feedSearch, setFeedSearch] = useState('');

  const [refreshIntervalMin, setRefreshIntervalMin] = useState(readStoredRefreshMin);
  const [nextRefreshSec, setNextRefreshSec] = useState(() => readStoredRefreshMin() * 60);
  const [themePreference, setThemePreference] = useState(readStoredTheme);
  const [systemDark, setSystemDark] = useState(readSystemDark);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState('heatmap');

  const abortRef = useRef(null);
  const t = useMemo(() => getTranslation(uiLang), [uiLang]);
  const effectiveSourceLang = sourceLangMode === 'auto' ? uiLang : sourceLangMode;
  const resolvedTheme = themePreference === 'system' ? (systemDark ? 'dark' : 'light') : themePreference;

  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => setSystemDark(Boolean(e.matches));
    setSystemDark(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', resolvedTheme === 'dark' ? '#0B111B' : '#F6F5F0');
    }
  }, [resolvedTheme]);

  const handleChangeTheme = useCallback((nextPref) => {
    const clean = nextPref === 'dark' || nextPref === 'system' ? nextPref : 'light';
    setThemePreference(clean);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, clean);
    } catch {
      // ignore storage quota errors
    }
  }, []);

  useEffect(() => {
    const meta = LANGUAGE_OPTIONS.find((opt) => opt.code === uiLang) || LANGUAGE_OPTIONS[0];
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.dir;
  }, [uiLang]);

  useEffect(() => {
    const handleFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const clearAllFilters = useCallback(() => {
    setSelectedTerm(null);
    setSelectedCellFilter(null);
    setSelectedPlatform(null);
    setSentimentFilter('all');
    setFeedSearch('');
  }, []);

  const runMonitor = useCallback(async ({ query, lang, uiLangParam, winRange, demo = false }) => {
    const trimmed = String(query || '').trim();
    if (!demo && !trimmed) return;

    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError('');
    setSelectedTerm(null);
    setSelectedCellFilter(null);
    setSelectedPlatform(null);

    const requestLang = demo ? (lang === 'auto' ? uiLangParam || 'en' : lang) : lang;

    try {
      const params = new URLSearchParams({ q: trimmed, lang: requestLang, range: winRange });
      if (!demo && uiLangParam) params.set('uiLang', uiLangParam);
      if (demo) params.set('demo', '1');

      const res = await fetch(`/api/monitor?${params.toString()}`, {
        signal: controller.signal,
      });
      const rawText = await res.text();
      let payload = null;
      try {
        payload = JSON.parse(rawText);
      } catch {
        throw new Error(`HTTP ${res.status}: ${rawText.slice(0, 100) || 'Invalid response'}`);
      }
      if (!res.ok || !payload?.ok) {
        throw new Error(payload?.error || `HTTP ${res.status}`);
      }
      setData(payload);
      setActiveQuery(payload.query || trimmed);
    } catch (err) {
      if (err.name === 'AbortError') return;
      if (demo) {
        try {
          const [{ getSampleDataset }, { analyzeMentions }] = await Promise.all([
            import('../shared/sampleDatasets.js'),
            import('../shared/analyzer.js'),
          ]);
          const startedAt = Date.now();
          const sample = getSampleDataset(requestLang, trimmed);
          const analysis = analyzeMentions(sample.mentions, sample.query, requestLang, winRange);
          setData({
            ok: true,
            mode: 'sample',
            runtime: 'client-fallback',
            query: sample.query,
            lang: requestLang,
            range: winRange,
            latencyMs: Date.now() - startedAt,
            generatedAt: new Date().toISOString(),
            sourceStatus: sample.sourceStatus,
            ...analysis,
          });
          setActiveQuery(sample.query);
          setError('');
          return;
        } catch {
          // Fall through to error message
        }
      }
      setError(err.message || 'Request failed');
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
      }
    }
  }, []);

  // Initial live load
  useEffect(() => {
    runMonitor({ query: 'Electric Vehicles', lang: 'auto', uiLangParam: 'en', winRange: '7d' });
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, [runMonitor]);

  // Customizable TV/LED wall auto-refresh interval + countdown ticker
  const handleChangeRefreshInterval = useCallback((nextMin) => {
    const clean = Math.max(0, Math.min(1440, Math.round(Number(nextMin) || 0)));
    setRefreshIntervalMin(clean);
    setNextRefreshSec(clean * 60);
    try {
      window.localStorage.setItem(REFRESH_STORAGE_KEY, String(clean));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  useEffect(() => {
    if (refreshIntervalMin <= 0) {
      setNextRefreshSec(0);
      return undefined;
    }
    setNextRefreshSec(refreshIntervalMin * 60);
    const tick = setInterval(() => {
      setNextRefreshSec((prev) => {
        if (prev <= 1) {
          runMonitor({
            query: activeQuery || queryInput,
            lang: data?.mode === 'sample' ? effectiveSourceLang : sourceLangMode,
            uiLangParam: uiLang,
            winRange: range,
            demo: data?.mode === 'sample',
          });
          return refreshIntervalMin * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(tick);
  }, [refreshIntervalMin, activeQuery, queryInput, effectiveSourceLang, sourceLangMode, uiLang, range, data?.mode, runMonitor]);

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be restricted in embedded preview
    }
  };

  const handleSubmit = (rawQuery) => {
    const q = String(rawQuery || '').trim();
    if (!q) return;
    if (q.toLowerCase() !== activeQuery.toLowerCase()) {
      setPreviousQuery('');
    }
    setActiveQuery(q);
    if (refreshIntervalMin > 0) setNextRefreshSec(refreshIntervalMin * 60);
    runMonitor({ query: q, lang: sourceLangMode, uiLangParam: uiLang, winRange: range });
  };

  const handleSelectPhrase = (phraseText) => {
    const q = String(phraseText || '').trim();
    if (!q) return;
    if (activeQuery && activeQuery.toLowerCase() !== q.toLowerCase()) {
      setPreviousQuery(activeQuery);
    }
    setQueryInput(q);
    setActiveQuery(q);
    if (refreshIntervalMin > 0) setNextRefreshSec(refreshIntervalMin * 60);
    runMonitor({ query: q, lang: sourceLangMode, uiLangParam: uiLang, winRange: range });
  };

  const handleReturnPrevious = () => {
    if (!previousQuery) return;
    const prev = previousQuery;
    setPreviousQuery('');
    setQueryInput(prev);
    setActiveQuery(prev);
    if (refreshIntervalMin > 0) setNextRefreshSec(refreshIntervalMin * 60);
    runMonitor({ query: prev, lang: sourceLangMode, uiLangParam: uiLang, winRange: range });
  };

  const handleRangeChange = (nextRange) => {
    setRange(nextRange);
    if (refreshIntervalMin > 0) setNextRefreshSec(refreshIntervalMin * 60);
    runMonitor({
      query: activeQuery || queryInput,
      lang: data?.mode === 'sample' ? effectiveSourceLang : sourceLangMode,
      uiLangParam: uiLang,
      winRange: nextRange,
      demo: data?.mode === 'sample',
    });
  };

  const handleSourceLangModeChange = (nextMode) => {
    setSourceLangMode(nextMode);
    if (refreshIntervalMin > 0) setNextRefreshSec(refreshIntervalMin * 60);
    runMonitor({
      query: activeQuery || queryInput,
      lang: data?.mode === 'sample' ? (nextMode === 'auto' ? uiLang : nextMode) : nextMode,
      uiLangParam: uiLang,
      winRange: range,
      demo: data?.mode === 'sample',
    });
  };

  const handleLoadSample = () => {
    const sampleQuery = TRENDING_PRESETS[effectiveSourceLang]?.[0] || activeQuery;
    setPreviousQuery('');
    setQueryInput(sampleQuery);
    setActiveQuery(sampleQuery);
    runMonitor({ query: sampleQuery, lang: effectiveSourceLang, uiLangParam: uiLang, winRange: range, demo: true });
  };

  const handleSelectHeatmapTerm = (item) => {
    if (selectedTerm?.key === item.key && !selectedCellFilter) {
      setSelectedTerm(null);
      return;
    }
    setSelectedCellFilter(null);
    setSelectedTerm(item);
    if (typeof window !== 'undefined' && window.innerWidth <= 767) setMobileTab('feed');
  };

  const handleSelectMatrixCell = (cellFilter) => {
    if (
      selectedCellFilter &&
      selectedCellFilter.termKey === cellFilter.termKey &&
      selectedCellFilter.field === cellFilter.field
    ) {
      setSelectedCellFilter(null);
      return;
    }
    setSelectedTerm(null);
    setSelectedCellFilter(cellFilter);
    if (typeof window !== 'undefined' && window.innerWidth <= 767) setMobileTab('feed');
  };

  const handleSelectPlatform = (platformKey) => {
    setSelectedPlatform((prev) => {
      const next = prev === platformKey ? null : platformKey;
      if (next && typeof window !== 'undefined' && window.innerWidth <= 767) setMobileTab('feed');
      return next;
    });
  };

  const filteredMentions = useMemo(() => {
    let list = Array.isArray(data?.mentions) ? data.mentions : [];

    if (selectedPlatform) {
      list = list.filter((m) => m.platform === selectedPlatform);
    }

    if (sentimentFilter !== 'all') {
      list = list.filter((m) => m.sentiment === sentimentFilter);
    }

    if (selectedCellFilter) {
      const tk = selectedCellFilter.termKey.toLowerCase();
      const termLower = selectedCellFilter.term.toLowerCase();
      list = list.filter((m) => {
        const hasTerm =
          (m.termKeys || []).includes(tk) ||
          `${m.title} ${m.snippet}`.toLowerCase().includes(termLower);
        if (!hasTerm) return false;
        if (selectedCellFilter.kind === 'sentiment') {
          return m.sentiment === selectedCellFilter.field;
        }
        return m.platform === selectedCellFilter.field;
      });
    } else if (selectedTerm) {
      const tk = selectedTerm.key.toLowerCase();
      const termLower = selectedTerm.term.toLowerCase();
      list = list.filter(
        (m) =>
          (m.termKeys || []).includes(tk) ||
          `${m.title} ${m.snippet}`.toLowerCase().includes(termLower)
      );
    }

    if (feedSearch.trim()) {
      const needle = feedSearch.trim().toLowerCase();
      list = list.filter((m) =>
        `${m.title} ${m.snippet} ${m.source}`.toLowerCase().includes(needle)
      );
    }

    return list;
  }, [data, selectedPlatform, sentimentFilter, selectedTerm, selectedCellFilter, feedSearch]);

  const dynamicPhrases = useMemo(() => {
    const dp = Array.isArray(data?.relatedPhrases) ? data.relatedPhrases : [];
    if (dp.length > 0) return dp.slice(0, 6);
    const fallback = TRENDING_PRESETS[uiLang] || TRENDING_PRESETS.en;
    return fallback.map((phrase) => ({ phrase, count: 0, netSentiment: 0, dominant: 'neutral', isPreset: true }));
  }, [data, uiLang]);

  const activePlatformLabel = selectedPlatform
    ? selectedPlatform === 'news'
      ? t.newsPlatform
      : selectedPlatform === 'open_social'
        ? t.openSocialPlatform
        : PLATFORM_DISPLAY[selectedPlatform]?.label || selectedPlatform
    : '';

  return (
    <div className="tv-wall">
      <Header
        lang={uiLang}
        onLangChange={setUiLang}
        sourceLangMode={sourceLangMode}
        onSourceLangModeChange={handleSourceLangModeChange}
        queryInput={queryInput}
        onQueryInputChange={setQueryInput}
        onSubmit={handleSubmit}
        range={range}
        onRangeChange={handleRangeChange}
        loading={loading}
        hasData={Boolean(data)}
        refreshIntervalMin={refreshIntervalMin}
        nextRefreshSec={nextRefreshSec}
        onChangeRefreshInterval={handleChangeRefreshInterval}
        themePreference={themePreference}
        resolvedTheme={resolvedTheme}
        onChangeTheme={handleChangeTheme}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        onLoadSample={handleLoadSample}
        onExportCsv={() => exportReportCsv(data, filteredMentions)}
        onOpenMethodology={() => setDrawerOpen(true)}
        t={t}
      />

      <div className="tv-substrip">
        <div className="preset-row" id="dynamic-phrases-bar">
          {previousQuery && (
            <button
              id="phrase-back-btn"
              type="button"
              className="preset-chip preset-back"
              onClick={handleReturnPrevious}
              disabled={loading}
              title={t.backToQuery}
            >
              ← <span dir="auto">{previousQuery}</span>
            </button>
          )}
          <span className="substrip-label">{t.relatedTopicsLabel}</span>
          {dynamicPhrases.map((item, idx) => (
            <button
              key={`${item.phrase}-${idx}`}
              id={`preset-chip-${idx}`}
              type="button"
              className={`preset-chip ${activeQuery.toLowerCase() === item.phrase.toLowerCase() ? 'active' : ''}`}
              onClick={() => handleSelectPhrase(item.phrase)}
              disabled={loading}
              title={
                item.count > 0
                  ? `${item.phrase} (${item.count}, ${item.netSentiment > 0 ? '+' : ''}${item.netSentiment})`
                  : item.phrase
              }
            >
              {!item.isPreset && (
                <i className={`preset-dot ${item.dominant}`} aria-hidden="true" />
              )}
              <span dir="auto">{item.phrase}</span>
            </button>
          ))}
        </div>

        <div className="substrip-status mono">
          {selectedPlatform && (
            <span className="active-filter-chip">
              {activePlatformLabel}
              <button
                type="button"
                className="chip-clear-btn"
                onClick={() => setSelectedPlatform(null)}
                aria-label={t.clearFilter}
              >
                ×
              </button>
            </span>
          )}
          {loading && <span className="pulse-pill">{t.analyzingBtn}</span>}
          {data && (
            <>
              <span
                id="data-mode-badge"
                className={`mode-pill ${data.mode === 'sample' ? 'sample' : 'live'}`}
              >
                <i className={`status-dot ${data.mode === 'sample' ? 'empty' : 'ok'}`} />
                {data.mode === 'sample' ? t.modeSample : t.modeLive}
              </span>
              <span className="latency-text">{data.latencyMs}ms</span>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="error-strip" role="alert">
          <span>
            {t.errorPrefix} {error}
          </span>
          <div style={{ display: 'flex', gap: '0.4rem' }}>
            <button
              type="button"
              className="btn btn-xs"
              onClick={() => handleSubmit(activeQuery || queryInput)}
            >
              {t.retry}
            </button>
            <button type="button" className="btn btn-xs btn-primary" onClick={handleLoadSample}>
              {t.sampleBtn}
            </button>
          </div>
        </div>
      )}

      {data && (
        <main className="tv-main">
          <KpiStrip
            summary={data.summary}
            alert={data.alert}
            platforms={data.platforms}
            uiLang={uiLang}
            t={t}
          />

          <div className="tv-grid" data-mobile-tab={mobileTab}>
            <div className="tv-col">
              <SentimentHeatmap
                relatedWords={data.relatedWords}
                coOccurrence={data.coOccurrence}
                selectedTerm={selectedTerm}
                selectedCellFilter={selectedCellFilter}
                onSelectTerm={handleSelectHeatmapTerm}
                onSelectMatrixCell={handleSelectMatrixCell}
                onClearTermFilter={clearAllFilters}
                theme={resolvedTheme}
                t={t}
              />
              <TrendTimeline timeline={data.timeline} t={t} />
            </div>

            <div className="tv-col">
              <PlatformSentiment
                platforms={data.platforms}
                selectedPlatform={selectedPlatform}
                onSelectPlatform={handleSelectPlatform}
                t={t}
              />
              <MentionFeed
                mentions={filteredMentions}
                totalCount={data.summary?.totalMentions || 0}
                sentimentFilter={sentimentFilter}
                onSentimentFilterChange={setSentimentFilter}
                feedSearch={feedSearch}
                onFeedSearchChange={setFeedSearch}
                selectedTerm={selectedTerm}
                selectedCellFilter={selectedCellFilter}
                selectedPlatform={selectedPlatform}
                onClearFilters={clearAllFilters}
                onLoadSample={handleLoadSample}
                t={t}
              />
            </div>
          </div>

          <nav className="mobile-tab-bar" aria-label="Dashboard sections">
            {[
              { id: 'heatmap', label: t.mobileTabHeatmap || 'Heatmap', icon: '▦' },
              {
                id: 'feed',
                label: t.mobileTabFeed || 'Feed',
                icon: '☰',
                badge: filteredMentions.length,
              },
              { id: 'platforms', label: t.mobileTabPlatforms || 'Platforms', icon: '◫' },
              { id: 'trend', label: t.mobileTabTrend || 'Trend', icon: '⟋' },
            ].map((tab) => (
              <button
                key={tab.id}
                id={`mobile-tab-${tab.id}`}
                type="button"
                className={`mobile-tab-btn ${mobileTab === tab.id ? 'active' : ''}`}
                onClick={() => setMobileTab(tab.id)}
                aria-pressed={mobileTab === tab.id}
              >
                <span className="mobile-tab-icon" aria-hidden="true">{tab.icon}</span>
                <span className="mobile-tab-label">{tab.label}</span>
                {typeof tab.badge === 'number' && (
                  <span className="mobile-tab-badge mono">{tab.badge}</span>
                )}
              </button>
            ))}
          </nav>
        </main>
      )}

      <MethodologyDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        t={t}
      />
    </div>
  );
}
