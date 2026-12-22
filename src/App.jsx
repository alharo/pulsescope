import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { getTranslation, LANGUAGE_OPTIONS, TRENDING_PRESETS } from './i18n/translations.js';
import { exportReportCsv, exportReportJson } from './utils/exportData.js';
import Header from './components/Header.jsx';
import QueryStudio from './components/QueryStudio.jsx';
import CrisisBanner from './components/CrisisBanner.jsx';
import KpiStrip from './components/KpiStrip.jsx';
import SentimentHeatmap from './components/SentimentHeatmap.jsx';
import TrendTimeline from './components/TrendTimeline.jsx';
import ChannelBreakdown from './components/ChannelBreakdown.jsx';
import MentionFeed from './components/MentionFeed.jsx';
import ReferenceDrawer from './components/ReferenceDrawer.jsx';

export default function App() {
  const [uiLang, setUiLang] = useState('en');
  const [sourceLangMode, setSourceLangMode] = useState('auto');
  const [queryInput, setQueryInput] = useState('Electric Vehicles');
  const [activeQuery, setActiveQuery] = useState('Electric Vehicles');
  const [range, setRange] = useState('7d');
  const [channelFilter, setChannelFilter] = useState('all');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [selectedTerm, setSelectedTerm] = useState(null);
  const [selectedCellFilter, setSelectedCellFilter] = useState(null);
  const [sentimentFilter, setSentimentFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [feedSearch, setFeedSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(14);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const abortRef = useRef(null);
  const t = useMemo(() => getTranslation(uiLang), [uiLang]);

  const effectiveSourceLang = sourceLangMode === 'auto' ? uiLang : sourceLangMode;

  // Keep <html lang="" dir=""> synchronized for Arabic RTL and multilingual font selection
  useEffect(() => {
    const meta = LANGUAGE_OPTIONS.find((opt) => opt.code === uiLang) || LANGUAGE_OPTIONS[0];
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.dir;
  }, [uiLang]);

  const clearItemFilters = useCallback(() => {
    setSelectedTerm(null);
    setSelectedCellFilter(null);
    setSentimentFilter('all');
    setFeedSearch('');
    setVisibleCount(14);
  }, []);

  const runMonitor = useCallback(
    async ({ query, lang, winRange, channels, demo = false }) => {
      const trimmed = String(query || '').trim();
      if (!demo && !trimmed) return;

      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setError('');
      setSelectedTerm(null);
      setSelectedCellFilter(null);
      setVisibleCount(14);

      try {
        const params = new URLSearchParams({
          q: trimmed,
          lang,
          range: winRange,
          channels,
        });
        if (demo) params.set('demo', '1');

        const res = await fetch(`/api/monitor?${params.toString()}`, {
          signal: controller.signal,
        });
        const rawText = await res.text();
        let payload = null;
        try {
          payload = JSON.parse(rawText);
        } catch {
          throw new Error(`HTTP ${res.status}: ${rawText.slice(0, 120) || 'Invalid server response'}`);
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
            const selectedChannels =
              channels && channels !== 'all'
                ? channels.split(',').map((s) => s.trim()).filter(Boolean)
                : ['news', 'social', 'forum'];
            const chSet = new Set(selectedChannels);
            const filteredSample = sample.mentions.filter((m) => chSet.has(m.channel));
            const analysis = analyzeMentions(filteredSample, sample.query, lang, winRange);
            setData({
              ok: true,
              mode: 'sample',
              runtime: 'client-fallback',
              query: sample.query,
              lang,
              range: winRange,
              channels: selectedChannels,
              latencyMs: Date.now() - startedAt,
              generatedAt: new Date().toISOString(),
              sourceStatus: sample.sourceStatus.filter((s) => chSet.has(s.channel)),
              ...analysis,
            });
            setActiveQuery(sample.query);
            setError('');
            return;
          } catch {
            // Fall through to showing original error
          }
        }
        setError(err.message || 'Request failed');
      } finally {
        if (abortRef.current === controller) {
          setLoading(false);
        }
      }
    },
    []
  );

  // Initial live scan on mount
  useEffect(() => {
    runMonitor({
      query: 'Electric Vehicles',
      lang: 'en',
      winRange: '7d',
      channels: 'all',
    });
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, [runMonitor]);

  const handleUiLangChange = (nextLang) => {
    setUiLang(nextLang);
  };

  const handleSubmit = (rawQuery) => {
    const q = String(rawQuery || '').trim();
    if (!q) return;
    setActiveQuery(q);
    runMonitor({
      query: q,
      lang: effectiveSourceLang,
      winRange: range,
      channels: channelFilter,
    });
  };

  const handleSelectPreset = (topic) => {
    setQueryInput(topic);
    setActiveQuery(topic);
    runMonitor({
      query: topic,
      lang: effectiveSourceLang,
      winRange: range,
      channels: channelFilter,
    });
  };

  const handleRangeChange = (nextRange) => {
    setRange(nextRange);
    runMonitor({
      query: activeQuery || queryInput,
      lang: effectiveSourceLang,
      winRange: nextRange,
      channels: channelFilter,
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
      channels: channelFilter,
      demo: data?.mode === 'sample',
    });
  };

  const handleChannelFilterChange = (nextChannel) => {
    setChannelFilter(nextChannel);
    runMonitor({
      query: activeQuery || queryInput,
      lang: effectiveSourceLang,
      winRange: range,
      channels: nextChannel,
      demo: data?.mode === 'sample',
    });
  };

  const handleLoadSample = () => {
    const sampleQuery = TRENDING_PRESETS[effectiveSourceLang]?.[0] || activeQuery;
    setQueryInput(sampleQuery);
    setActiveQuery(sampleQuery);
    runMonitor({
      query: sampleQuery,
      lang: effectiveSourceLang,
      winRange: range,
      channels: channelFilter,
      demo: true,
    });
  };

  const handleSelectHeatmapTerm = (item) => {
    if (selectedTerm?.key === item.key && !selectedCellFilter) {
      setSelectedTerm(null);
      return;
    }
    setSelectedCellFilter(null);
    setSelectedTerm(item);
    setVisibleCount(14);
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
    setVisibleCount(14);
  };

  const handleClickTag = (termText) => {
    const match = (data?.relatedWords || []).find(
      (w) => w.term.toLowerCase() === termText.toLowerCase() || w.key === termText.toLowerCase()
    );
    if (match) {
      handleSelectHeatmapTerm(match);
    } else {
      setFeedSearch(termText);
    }
  };

  const filteredMentions = useMemo(() => {
    let list = Array.isArray(data?.mentions) ? [...data.mentions] : [];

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
        return m.channel === selectedCellFilter.field;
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

    if (sortBy === 'negative') {
      list.sort((a, b) => a.score - b.score);
    } else if (sortBy === 'positive') {
      list.sort((a, b) => b.score - a.score);
    } else {
      list.sort(
        (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
      );
    }

    return list;
  }, [data, sentimentFilter, selectedTerm, selectedCellFilter, feedSearch, sortBy]);

  return (
    <div className="app-shell">
      <Header
        lang={uiLang}
        onLangChange={handleUiLangChange}
        t={t}
        hasData={Boolean(data)}
        onExportCsv={() => exportReportCsv(data, filteredMentions)}
        onExportJson={() => exportReportJson(data)}
        onOpenDrawer={() => setDrawerOpen(true)}
      />

      <main className="container app-main">
        <QueryStudio
          uiLang={uiLang}
          queryInput={queryInput}
          onQueryInputChange={setQueryInput}
          onSubmit={handleSubmit}
          onSelectPreset={handleSelectPreset}
          onLoadSample={handleLoadSample}
          range={range}
          onRangeChange={handleRangeChange}
          sourceLangMode={sourceLangMode}
          onSourceLangModeChange={handleSourceLangModeChange}
          channelFilter={channelFilter}
          onChannelFilterChange={handleChannelFilterChange}
          loading={loading}
          data={data}
          t={t}
        />

        {error && (
          <div className="error-box" role="alert">
            <span>
              {t.errorPrefix} {error}
            </span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => handleSubmit(activeQuery || queryInput)}
              >
                {t.retry}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={handleLoadSample}
              >
                {t.loadSample}
              </button>
            </div>
          </div>
        )}

        {data && (
          <>
            <CrisisBanner alert={data.alert} uiLang={uiLang} t={t} />
            <KpiStrip summary={data.summary} alert={data.alert} t={t} />
            <SentimentHeatmap
              relatedWords={data.relatedWords}
              coOccurrence={data.coOccurrence}
              selectedTerm={selectedTerm}
              selectedCellFilter={selectedCellFilter}
              onSelectTerm={handleSelectHeatmapTerm}
              onSelectMatrixCell={handleSelectMatrixCell}
              onClearTermFilter={clearItemFilters}
              t={t}
            />

            <div className="analytics-row">
              <TrendTimeline timeline={data.timeline} t={t} />
              <ChannelBreakdown
                channels={data.channels}
                topSources={data.topSources}
                t={t}
              />
            </div>

            <MentionFeed
              mentions={filteredMentions}
              totalCount={data.summary?.totalMentions || 0}
              visibleCount={visibleCount}
              onShowMore={() => setVisibleCount((c) => c + 14)}
              sentimentFilter={sentimentFilter}
              onSentimentFilterChange={setSentimentFilter}
              sortBy={sortBy}
              onSortByChange={setSortBy}
              feedSearch={feedSearch}
              onFeedSearchChange={setFeedSearch}
              selectedTerm={selectedTerm}
              selectedCellFilter={selectedCellFilter}
              onClearTermFilter={clearItemFilters}
              onClickTag={handleClickTag}
              onLoadSample={handleLoadSample}
              t={t}
            />
          </>
        )}
      </main>

      <footer className="app-footer">
        <div className="container footer-inner">
          <span>{t.footerLeft}</span>
          <span>{t.footerRight}</span>
        </div>
      </footer>

      <ReferenceDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        t={t}
      />
    </div>
  );
}
