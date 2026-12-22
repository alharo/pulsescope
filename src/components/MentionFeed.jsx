import React from 'react';

function formatRelativeTime(iso) {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffMin = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffH = Math.round(diffMin / 60);
  if (diffH < 24) return `${diffH}h ago`;
  const diffD = Math.round(diffH / 24);
  return `${diffD}d ago`;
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
  visibleCount,
  onShowMore,
  sentimentFilter,
  onSentimentFilterChange,
  sortBy,
  onSortByChange,
  feedSearch,
  onFeedSearchChange,
  selectedTerm,
  selectedCellFilter,
  onClearTermFilter,
  onClickTag,
  onLoadSample,
  t,
}) {
  const highlightTerm = selectedCellFilter?.term || selectedTerm?.term || '';
  const visibleItems = mentions.slice(0, visibleCount);

  return (
    <section className="panel" aria-label={t.feedTitle}>
      <div className="panel-header" style={{ marginBottom: '0.75rem' }}>
        <div>
          <h2 className="panel-title">{t.feedTitle}</h2>
          <p className="panel-subtitle">{t.feedSubtitle}</p>
        </div>
        <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
          {t.showing} {visibleItems.length} {t.of} {mentions.length} ({totalCount})
        </span>
      </div>

      <div className="feed-toolbar">
        <div className="feed-filters">
          <div className="pill-group" role="group" aria-label="Filter by sentiment">
            {[
              { id: 'all', label: t.allSentiments },
              { id: 'positive', label: t.positive },
              { id: 'neutral', label: t.neutral },
              { id: 'negative', label: t.negative },
            ].map((opt) => (
              <button
                key={opt.id}
                id={`feed-sent-${opt.id}`}
                type="button"
                className={`pill-btn ${sentimentFilter === opt.id ? 'active' : ''}`}
                onClick={() => onSentimentFilterChange(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {(selectedTerm || selectedCellFilter) && (
            <span className="active-filter-chip">
              {selectedCellFilter
                ? `${selectedCellFilter.term} · ${selectedCellFilter.label}`
                : selectedTerm.term}
              <button
                type="button"
                className="chip-clear-btn"
                onClick={onClearTermFilter}
                aria-label={t.clearFilter}
              >
                ×
              </button>
            </span>
          )}
        </div>

        <div className="feed-filters">
          <input
            id="feed-search-input"
            type="search"
            className="feed-search"
            value={feedSearch}
            onChange={(e) => onFeedSearchChange(e.target.value)}
            placeholder={t.feedSearchPlaceholder}
          />
          <select
            id="feed-sort-select"
            className="studio-select"
            value={sortBy}
            onChange={(e) => onSortByChange(e.target.value)}
            aria-label="Sort mentions"
          >
            <option value="newest">{t.sortNewest}</option>
            <option value="negative">{t.sortNeg}</option>
            <option value="positive">{t.sortPos}</option>
          </select>
        </div>
      </div>

      {visibleItems.length === 0 ? (
        <div className="empty-state">
          <h3>{t.emptyTitle}</h3>
          <p>{t.emptyDesc}</p>
          <div style={{ marginTop: '0.9rem', display: 'flex', justifyContent: 'center', gap: '0.5rem' }}>
            <button type="button" className="btn btn-sm" onClick={onClearTermFilter}>
              {t.clearFilter}
            </button>
            <button type="button" className="btn btn-sm btn-primary" onClick={onLoadSample}>
              {t.loadSample}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="mention-list">
            {visibleItems.map((m) => {
              const sentLabel =
                m.sentiment === 'positive'
                  ? t.positive
                  : m.sentiment === 'negative'
                    ? t.negative
                    : t.neutral;
              const scoreSign = m.score > 0 ? '+' : '';
              return (
                <article key={m.id} className="mention-item">
                  <div className="mention-meta">
                    <span className={`sentiment-pill ${m.sentiment}`}>
                      {sentLabel}{' '}
                      <span className="mono num-bidi">
                        {scoreSign}
                        {m.score.toFixed(2)}
                      </span>
                    </span>
                    <span className="channel-tag">{m.channel}</span>
                    <span className="mention-source" dir="auto">{m.source}</span>
                    <span className="mono num-bidi">{formatRelativeTime(m.publishedAt)}</span>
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

                  {m.snippet && (
                    <p className="mention-snippet" dir="auto">
                      <HighlightedText text={m.snippet} highlightTerm={highlightTerm} />
                    </p>
                  )}

                  <div className="mention-tags">
                    {(m.terms || []).slice(0, 7).map((term) => {
                      const active =
                        highlightTerm && highlightTerm.toLowerCase() === term.toLowerCase();
                      return (
                        <button
                          key={term}
                          type="button"
                          className={`term-tag ${active ? 'active' : ''}`}
                          onClick={() => onClickTag(term)}
                        >
                          {term}
                        </button>
                      );
                    })}
                    {m.url && (
                      <a
                        href={m.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ marginInlineStart: 'auto', fontSize: '0.74rem', fontWeight: 600 }}
                      >
                        {t.openSource} ↗
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {visibleItems.length < mentions.length && (
            <div className="feed-footer">
              <button
                id="show-more-btn"
                type="button"
                className="btn"
                onClick={onShowMore}
              >
                {t.showMore} ({mentions.length - visibleItems.length})
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
