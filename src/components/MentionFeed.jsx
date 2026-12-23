import React from 'react';
import PlatformIcon, { PLATFORM_DISPLAY } from './PlatformIcon.jsx';

function formatRelativeTime(iso) {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffMin = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'now';
  if (diffMin < 60) return `${diffMin}m`;
  const diffH = Math.round(diffMin / 60);
  if (diffH < 24) return `${diffH}h`;
  return `${Math.round(diffH / 24)}d`;
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function HighlightedText({ text, highlightTerm }) {
  if (!text) return null;
  if (!highlightTerm) return <>{text}</>;
  const regex = new RegExp(`(${escapeRegExp(highlightTerm)})`, 'gi');
  const parts = String(text).split(regex);
  return (
    <>
      {parts.map((part, idx) =>
        part.toLowerCase() === highlightTerm.toLowerCase() ? (
          <mark key={idx} className="term-highlight">
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  );
}

export default function MentionFeed({
  mentions = [],
  totalCount = 0,
  sentimentFilter,
  onSentimentFilterChange,
  feedSearch,
  onFeedSearchChange,
  selectedTerm,
  selectedCellFilter,
  selectedPlatform,
  onClearFilters,
  onLoadSample,
  t,
}) {
  const highlightTerm = selectedCellFilter?.term || selectedTerm?.term || '';
  const hasFilter = Boolean(
    selectedTerm || selectedCellFilter || selectedPlatform || sentimentFilter !== 'all' || feedSearch
  );

  return (
    <section className="panel feed-panel" aria-label={t.feedTitle}>
      <div className="panel-head-compact">
        <div className="feed-title-wrap">
          <h2 className="panel-title">{t.feedTitle}</h2>
          <span className="mono feed-count">
            {mentions.length}/{totalCount}
          </span>
        </div>

        <div className="feed-controls-compact">
          <div className="pill-group" role="group" aria-label="Sentiment filter">
            {[
              { id: 'all', label: t.allSentiments },
              { id: 'positive', label: '+' },
              { id: 'neutral', label: '·' },
              { id: 'negative', label: '-' },
            ].map((opt) => (
              <button
                key={opt.id}
                id={`feed-sent-${opt.id}`}
                type="button"
                className={`pill-btn ${opt.id !== 'all' ? 'mono' : ''} ${sentimentFilter === opt.id ? 'active' : ''}`}
                onClick={() => onSentimentFilterChange(opt.id)}
                title={
                  opt.id === 'positive'
                    ? t.positive
                    : opt.id === 'neutral'
                      ? t.neutral
                      : opt.id === 'negative'
                        ? t.negative
                        : t.allSentiments
                }
              >
                {opt.label}
              </button>
            ))}
          </div>
          <input
            id="feed-search-input"
            type="search"
            className="feed-search"
            value={feedSearch}
            onChange={(e) => onFeedSearchChange(e.target.value)}
            placeholder={t.feedSearchPlaceholder}
          />
          {hasFilter && (
            <button
              type="button"
              className="btn btn-xs"
              onClick={onClearFilters}
              aria-label={t.clearFilter}
            >
              ×
            </button>
          )}
        </div>
      </div>

      <div className="feed-scroll">
        {mentions.length === 0 ? (
          <div className="empty-state-compact">
            <p style={{ fontWeight: 600, color: 'var(--ink-primary)', margin: '0 0 0.2rem' }}>
              {t.emptyTitle}
            </p>
            <p style={{ margin: '0 0 0.55rem' }}>{t.emptyDesc}</p>
            <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'center' }}>
              <button type="button" className="btn btn-xs" onClick={onClearFilters}>
                {t.clearFilter}
              </button>
              <button type="button" className="btn btn-xs btn-primary" onClick={onLoadSample}>
                {t.sampleBtn}
              </button>
            </div>
          </div>
        ) : (
          <div className="mention-list">
            {mentions.slice(0, 60).map((m) => {
              const pMeta = PLATFORM_DISPLAY[m.platform] || { label: m.platform || 'News' };
              const pLabel =
                m.platform === 'news'
                  ? t.newsPlatform
                  : m.platform === 'open_social'
                    ? t.openSocialPlatform
                    : pMeta.label;
              const scoreSign = m.score > 0 ? '+' : '';
              return (
                <article key={m.id} className="mention-item">
                  <div className="mention-meta">
                    <span className="platform-chip">
                      <PlatformIcon platform={m.platform} size={11} />
                      <span>{pLabel}</span>
                    </span>
                    <span className={`sentiment-pill ${m.sentiment} mono`}>
                      <span className="num-bidi">
                        {scoreSign}
                        {m.score.toFixed(2)}
                      </span>
                    </span>
                    <span className="mention-time mono num-bidi">
                      {formatRelativeTime(m.publishedAt)}
                    </span>
                  </div>
                  <h3 className="mention-title" dir="auto">
                    {m.url ? (
                      <a href={m.url} target="_blank" rel="noopener noreferrer">
                        <HighlightedText text={m.title} highlightTerm={highlightTerm} />
                      </a>
                    ) : (
                      <HighlightedText text={m.title} highlightTerm={highlightTerm} />
                    )}
                  </h3>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
