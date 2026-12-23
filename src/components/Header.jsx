import React, { useState, useEffect, useRef } from 'react';
import { LANGUAGE_OPTIONS } from '../i18n/translations.js';

const RANGES = ['24h', '7d', '30d'];
const REFRESH_PRESETS = [0, 5, 15, 60];

function formatCountdown(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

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
  refreshIntervalMin,
  nextRefreshSec,
  onChangeRefreshInterval,
  isFullscreen,
  onToggleFullscreen,
  onLoadSample,
  onExportCsv,
  onOpenMethodology,
  t,
}) {
  const [clockStr, setClockStr] = useState('');
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [customMinInput, setCustomMinInput] = useState(
    refreshIntervalMin > 0 ? String(refreshIntervalMin) : ''
  );
  const popoverWrapRef = useRef(null);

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

  useEffect(() => {
    if (!popoverOpen) return undefined;
    const handleClickOutside = (e) => {
      if (popoverWrapRef.current && !popoverWrapRef.current.contains(e.target)) {
        setPopoverOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setPopoverOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [popoverOpen]);

  const handleFormSubmit = (e) => {
    e.preventDefault();
    onSubmit(queryInput);
  };

  const handleApplyCustom = (e) => {
    e.preventDefault();
    const parsed = Math.round(Number(customMinInput));
    if (!Number.isFinite(parsed) || parsed < 1) return;
    const clamped = Math.min(1440, parsed);
    setCustomMinInput(String(clamped));
    onChangeRefreshInterval(clamped);
    setPopoverOpen(false);
  };

  const autoLabel =
    refreshIntervalMin > 0 ? `Auto ${refreshIntervalMin}m` : t.autoRefreshOff;
  const countdownText =
    refreshIntervalMin > 0 && nextRefreshSec > 0 ? formatCountdown(nextRefreshSec) : '';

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
          <div className="auto-refresh-wrap" ref={popoverWrapRef}>
            <button
              id="auto-refresh-btn"
              type="button"
              className={`btn btn-xs ${refreshIntervalMin > 0 ? 'btn-active-soft' : ''}`}
              onClick={() => setPopoverOpen((v) => !v)}
              title={
                countdownText
                  ? `${autoLabel} · ${countdownText}`
                  : t.autoRefreshOff
              }
              aria-expanded={popoverOpen}
              aria-controls="auto-refresh-popover"
            >
              <span className="num-bidi">{autoLabel}</span>
            </button>

            {popoverOpen && (
              <div
                id="auto-refresh-popover"
                className="auto-refresh-popover"
                role="dialog"
                aria-label="Auto-refresh interval"
              >
                <div className="auto-preset-grid">
                  {REFRESH_PRESETS.map((min) => (
                    <button
                      key={min}
                      id={`auto-preset-${min}`}
                      type="button"
                      className={`btn btn-xs ${refreshIntervalMin === min ? 'btn-primary' : ''}`}
                      onClick={() => {
                        onChangeRefreshInterval(min);
                        setCustomMinInput(min > 0 ? String(min) : '');
                        setPopoverOpen(false);
                      }}
                    >
                      {min === 0 ? t.autoRefreshOffShort : `${min}m`}
                    </button>
                  ))}
                </div>
                <form className="auto-custom-form" onSubmit={handleApplyCustom}>
                  <input
                    id="auto-refresh-custom-input"
                    type="number"
                    min="1"
                    max="1440"
                    className="auto-custom-input mono"
                    value={customMinInput}
                    onChange={(e) => setCustomMinInput(e.target.value)}
                    placeholder={t.autoRefreshCustomPlaceholder}
                  />
                  <span className="auto-unit">{t.autoRefreshUnit}</span>
                  <button
                    id="auto-refresh-apply-btn"
                    type="submit"
                    className="btn btn-xs btn-primary"
                  >
                    {t.autoRefreshApply}
                  </button>
                </form>
                {countdownText && (
                  <div className="auto-countdown mono num-bidi">
                    ⏱ {countdownText}
                  </div>
                )}
              </div>
            )}
          </div>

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
