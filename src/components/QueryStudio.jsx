import React from 'react';
import { LANGUAGE_OPTIONS, TRENDING_PRESETS } from '../i18n/translations.js';

const RANGES = ['24h', '7d', '30d'];
const CHANNEL_OPTIONS = [
  { id: 'all', key: 'channelAll' },
  { id: 'news', key: 'channelNews' },
  { id: 'social', key: 'channelSocial' },
  { id: 'forum', key: 'channelForum' },
];

export default function QueryStudio({
  uiLang,
  queryInput,
  onQueryInputChange,
  onSubmit,
  onSelectPreset,
  onLoadSample,
  range,
  onRangeChange,
  sourceLangMode,
  onSourceLangModeChange,
  channelFilter,
  onChannelFilterChange,
  loading,
  data,
  t,
}) {
  const presets = TRENDING_PRESETS[uiLang] || TRENDING_PRESETS.en;

  const handleFormSubmit = (e) => {
    e.preventDefault();
    onSubmit(queryInput);
  };

  return (
    <section className="panel query-studio" aria-label="Monitoring Query Studio">
      <form className="query-form" onSubmit={handleFormSubmit}>
        <div className="query-input-wrap">
          <svg
            className="query-icon"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <circle cx="9" cy="9" r="6" />
            <path d="M13.5 13.5L17.5 17.5" strokeLinecap="round" />
          </svg>
          <input
            id="keyword-input"
            type="text"
            className="query-input"
            value={queryInput}
            onChange={(e) => onQueryInputChange(e.target.value)}
            placeholder={t.searchPlaceholder}
            autoComplete="off"
          />
        </div>
        <button
          id="monitor-submit-btn"
          type="submit"
          className="btn btn-primary query-submit"
          disabled={loading || !queryInput.trim()}
        >
          {loading ? t.analyzingBtn : t.monitorBtn}
        </button>
      </form>

      <div className="studio-controls-row">
        <div className="control-groups">
          <div className="control-group">
            <span className="control-label">{t.timeRange}</span>
            <div className="pill-group" role="group" aria-label={t.timeRange}>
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
          </div>

          <div className="control-group">
            <label htmlFor="source-lang-select" className="control-label">
              {t.monitorLang}
            </label>
            <select
              id="source-lang-select"
              className="studio-select"
              value={sourceLangMode}
              onChange={(e) => onSourceLangModeChange(e.target.value)}
            >
              <option value="auto">{t.autoLang}</option>
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.nativeName}
                </option>
              ))}
            </select>
          </div>

          <div className="control-group">
            <span className="control-label">{t.channels}</span>
            <div className="pill-group" role="group" aria-label={t.channels}>
              {CHANNEL_OPTIONS.map((ch) => (
                <button
                  key={ch.id}
                  id={`channel-pill-${ch.id}`}
                  type="button"
                  className={`pill-btn ${channelFilter === ch.id ? 'active' : ''}`}
                  onClick={() => onChannelFilterChange(ch.id)}
                >
                  {t[ch.key]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <button
          id="load-sample-btn"
          type="button"
          className="btn btn-sm"
          onClick={onLoadSample}
          disabled={loading}
        >
          {t.loadSample}
        </button>
      </div>

      <div className="preset-row">
        <span className="control-label">{t.trendingLabel}</span>
        {presets.map((topic, idx) => (
          <button
            key={topic}
            id={`preset-chip-${idx}`}
            type="button"
            className="preset-chip"
            onClick={() => onSelectPreset(topic)}
            disabled={loading}
          >
            {topic}
          </button>
        ))}
      </div>

      {loading && <div className="loading-bar" role="progressbar" aria-label="Scanning live sources" />}

      {data && (
        <div className="telemetry-bar">
          <div className="telemetry-sources">
            <span
              id="data-mode-badge"
              className={`source-badge ${data.mode === 'sample' ? 'sample' : ''}`}
            >
              <span className={`status-dot ${data.mode === 'sample' ? 'empty' : 'ok'}`} />
              {data.mode === 'sample' ? t.modeSample : t.modeLive}
            </span>
            {(data.sourceStatus || []).map((src) => (
              <span
                key={src.id}
                className="source-badge"
                title={src.error ? `${src.status}: ${src.error}` : `${src.count} items`}
              >
                <span className={`status-dot ${src.status}`} />
                {src.name}
                <span className="mono">({src.count})</span>
              </span>
            ))}
          </div>
          <div className="mono">
            {t.latencyLabel}: {data.latencyMs}ms · {t.updatedLabel}:{' '}
            {new Date(data.generatedAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </div>
        </div>
      )}
    </section>
  );
}
