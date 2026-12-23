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

export default function App() {
  const [uiLang, setUiLang] = useState('en');
  const [sourceLangMode, setSourceLangMode] = useState('auto');
  const [queryInput, setQueryInput] = useState('Electric Vehicles');
  const [activeQuery, setActiveQuery] = useState('Electric Vehicles');
  const [range, setRange] = useState('7d');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [selectedTerm, setSelectedTerm] = useState(null);
  const [selectedCellFilter, setSelectedCellFilter] = useState(null);
  const [selectedPlatform, setSelectedPlatform] = useState(null);
  const [sentimentFilter, setSentimentFilter] = useState('all');
  const [feedSearch, setFeedSearch] = useState('');

  const [autoRefresh, setAutoRefresh] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const abortRef = useRef(null);
  const t = useMemo(() => getTranslation(uiLang), [uiLang]);
  const presets = TRENDING_PRESETS[uiLang] || TRENDING_PRESETS.en;
  const effectiveSourceLang = sourceLangMode === 'auto' ? uiLang : sourceLangMode;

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

  const runMonitor = useCallback(async ({ query, lang, winRange, demo = false }) => {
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

    try {
      const params = new URLSearchParams({ q: trimmed, lang, range: winRange });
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
          const sample = getSampleDataset(lang, trimmed);
          const analysis = analyzeMentions(sample.mentions, sample.query, lang, winRange);
          setData({
            ok: true,
            mode: 'sample',
            runtime: 'client-fallback',
            query: sample.query,
            lang,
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
    runMonitor({ query: 'Electric Vehicles', lang: 'en', winRange: '7d' });
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, [runMonitor]);

  // Optional 5-minute TV/LED wall auto-refresh
  useEffect(() => {
    if (!autoRefresh) return undefined;
    const timer = setInterval(() => {
      runMonitor({
        query: activeQuery || queryInput,
        lang: effectiveSourceLang,
        winRange: range,
        demo: data?.mode === 'sample',
      });
    }, 5 * 60 * 1000);
    return () => clearInterval(timer);
  }, [autoRefresh, activeQuery, queryInput, effectiveSourceLang, range, data?.mode, runMonitor]);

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
    setActiveQuery(q);
    runMonitor({ query: q, lang: effectiveSourceLang, winRange: range });
  };

  const handleSelectPreset = (topic) => {
    setQueryInput(topic);
    setActiveQuery(topic);
    runMonitor({ query: topic, lang: effectiveSourceLang, winRange: range });
  };

  const handleRangeChange = (nextRange) => {
    setRange(nextRange);
    runMonitor({
      query: activeQuery || queryInput,
      lang: effectiveSourceLang,
      winRange: nextRange,
      demo: data?.mode === 'sample',
    });
  };

  const handleSourceLangModeChange = (nextMode) => {
    setSourceLangMode(nextMode);
    const nextLang = nextMode === 'auto' ? uiLang : nextMode;
    runMonitor({
      query: activeQuery || queryInput,
      lang: nextLang,
      winRange: range,
      demo: data?.mode === 'sample',
    });
  };

  const handleLoadSample = () => {
    const sampleQuery = TRENDING_PRESETS[effectiveSourceLang]?.[0] || activeQuery;
    setQueryInput(sampleQuery);
    setActiveQuery(sampleQuery);
    runMonitor({ query: sampleQuery, lang: effectiveSourceLang, winRange: range, demo: true });
  };

  const handleSelectHeatmapTerm = (item) => {
    if (selectedTerm?.key === item.key && !selectedCellFilter) {
      setSelectedTerm(null);
      return;
    }
    setSelectedCellFilter(null);
    setSelectedTerm(item);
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
  };

  const handleSelectPlatform = (platformKey) => {
    setSelectedPlatform((prev) => (prev === platformKey ? null : platformKey));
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
        autoRefresh={autoRefresh}
        onToggleAutoRefresh={() => setAutoRefresh((v) => !v)}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        onLoadSample={handleLoadSample}
        onExportCsv={() => exportReportCsv(data, filteredMentions)}
        onOpenMethodology={() => setDrawerOpen(true)}
        t={t}
      />

      <div className="tv-substrip">
        <div className="preset-row">
          {presets.map((topic, idx) => (
            <button
              key={topic}
              id={`preset-chip-${idx}`}
              type="button"
              className={`preset-chip ${activeQuery.toLowerCase() === topic.toLowerCase() ? 'active' : ''}`}
              onClick={() => handleSelectPreset(topic)}
              disabled={loading}
            >
              {topic}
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

          <div className="tv-grid">
            <div className="tv-col">
              <SentimentHeatmap
                relatedWords={data.relatedWords}
                coOccurrence={data.coOccurrence}
                selectedTerm={selectedTerm}
                selectedCellFilter={selectedCellFilter}
                onSelectTerm={handleSelectHeatmapTerm}
                onSelectMatrixCell={handleSelectMatrixCell}
                onClearTermFilter={clearAllFilters}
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
