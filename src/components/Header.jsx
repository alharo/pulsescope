import React, { useState, useEffect } from 'react';
import { LANGUAGE_OPTIONS } from '../i18n/translations.js';

const RANGES = ['24h', '7d', '30d'];

export default function Header({
  lang,
  onLangChange,
  sourceLangMode,
  onSourceLangModeChange,
  queryInput,
  onQueryInputChange,
  onSubmit,
  range,
  onRangeChange,
  loading,
  hasData,
  autoRefresh,
  onToggleAutoRefresh,
  isFullscreen,
  onToggleFullscreen,
  onLoadSample,
  onExportCsv,
  onOpenMethodology,
  t,
}) {
  const [clockStr, setClockStr] = useState('');

  useEffect(() => {
    const updateClock = () => {
      setClockStr(
        new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        })
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 15000);
    return () => clearInterval(timer);
  }, []);

  const handleFormSubmit = (e) => {
    e.preventDefault();
    onSubmit(queryInput);
  };

  return (
    <header className="tv-header">
      <div className="tv-brand">
        <svg className="brand-mark" viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <rect width="36" height="36" rx="8" fill="#1B4D7A" />
          <rect x="6.5" y="6.5" width="6.2" height="6.2" rx="1.4" fill="#E11D48" />
          <rect x="14.9" y="6.5" width="6.2" height="6.2" rx="1.4" fill="#94A3B8" />
          <rect x="23.3" y="6.5" width="6.2" height="6.2" rx="1.4" fill="#10B981" />
          <rect x="6.5" y="14.9" width="6.2" height="6.2" rx="1.4" fill="#FDA4AF" />
          <rect x="14.9" y="14.9" width="6.2" height="6.2" rx="1.4" fill="#10B981" />
          <rect x="23.3" y="14.9" width="6.2" height="6.2" rx="1.4" fill="#0F766E" />
          <rect x="6.5" y="23.3" width="6.2" height="6.2" rx="1.4" fill="#64748B" />
          <rect x="14.9" y="23.3" width="6.2" height="6.2" rx="1.4" fill="#BE123C" />
          <rect x="23.3" y="23.3" width="6.2" height="6.2" rx="1.4" fill="#CBD5E1" />
        </svg>
        <div className="tv-brand-text">
          <h1 className="brand-title">PulseScope</h1>
          <span className="tv-clock mono num-bidi">{clockStr}</span>
        </div>
      </div>

      <form className="tv-search-form" onSubmit={handleFormSubmit}>
        <input
          id="keyword-input"
          type="text"
          className="tv-search-input"
          value={queryInput}
          onChange={(e) => onQueryInputChange(e.target.value)}
          placeholder={t.searchPlaceholder}
          autoComplete="off"
        />
        <div className="pill-group" role="group" aria-label="Time window">
          {RANGES.map((r) => (
            <button
              key={r}
              id={`range-btn-${r}`}
              type="button"
              className={`pill-btn mono ${range === r ? 'active' : ''}`}
              onClick={() => onRangeChange(r)}
            >
              {r}
            </button>
          ))}
        </div>
        <select
          id="source-lang-select"
          className="tv-select"
          value={sourceLangMode}
          onChange={(e) => onSourceLangModeChange(e.target.value)}
          aria-label="Source language"
        >
          <option value="auto">{t.autoLang}</option>
          {LANGUAGE_OPTIONS.map((opt) => (
            <option key={opt.code} value={opt.code}>
              {opt.label}
            </option>
          ))}
        </select>
        <button
          id="monitor-submit-btn"
          type="submit"
          className="btn btn-primary btn-xs"
          disabled={loading || !queryInput.trim()}
        >
          {loading ? t.analyzingBtn : t.monitorBtn}
        </button>
      </form>

      <div className="tv-controls">
        <nav className="lang-switcher" aria-label="Interface language">
          {LANGUAGE_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              id={`lang-btn-${opt.code}`}
              type="button"
              className={`lang-btn ${lang === opt.code ? 'active' : ''}`}
              onClick={() => onLangChange(opt.code)}
              title={opt.nativeName}
              aria-pressed={lang === opt.code}
            >
              {opt.label}
            </button>
          ))}
        </nav>

        <div className="tv-action-row">
          <button
            id="auto-refresh-btn"
            type="button"
            className={`btn btn-xs ${autoRefresh ? 'btn-active-soft' : ''}`}
            onClick={onToggleAutoRefresh}
            title="Auto-refresh every 5 minutes for TV wall"
          >
            {autoRefresh ? t.autoRefreshOn : t.autoRefreshOff}
          </button>
          <button
            id="tv-fullscreen-btn"
            type="button"
            className="btn btn-xs"
            onClick={onToggleFullscreen}
            title={isFullscreen ? t.fullscreenExit : t.fullscreenEnter}
            aria-label={isFullscreen ? t.fullscreenExit : t.fullscreenEnter}
          >
            {isFullscreen ? '⤢' : '⛶'}
          </button>
          <button
            id="load-sample-btn"
            type="button"
            className="btn btn-xs"
            onClick={onLoadSample}
            disabled={loading}
          >
            {t.sampleBtn}
          </button>
          <button
            id="export-csv-btn"
            type="button"
            className="btn btn-xs"
            onClick={onExportCsv}
            disabled={!hasData}
          >
            {t.exportCsv}
          </button>
          <button
            id="open-methodology-btn"
            type="button"
            className="btn btn-xs btn-ghost"
            onClick={onOpenMethodology}
          >
            {t.methodologyBtn}
          </button>
        </div>
      </div>
    </header>
  );
}
