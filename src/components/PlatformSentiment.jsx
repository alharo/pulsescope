import React from 'react';
import PlatformIcon, { PLATFORM_DISPLAY } from './PlatformIcon.jsx';

export default function PlatformSentiment({
  platforms = [],
  selectedPlatform,
  onSelectPlatform,
  t,
}) {
  const ordered = platforms.length > 0 ? platforms : [];

  return (
    <section className="panel platform-panel" aria-label={t.platformsTitle}>
      <div className="panel-head-compact">
        <h2 className="panel-title">{t.platformsTitle}</h2>
        <span className="panel-hint">{t.platformsSubtitle}</span>
      </div>

      <div className="platform-list">
        {ordered.map((item) => {
          const meta = PLATFORM_DISPLAY[item.platform] || { label: item.platform };
          const label =
            item.platform === 'news'
              ? t.newsPlatform
              : item.platform === 'open_social'
                ? t.openSocialPlatform
                : meta.label;
          const isSelected = selectedPlatform === item.platform;
          const scoreClass =
            item.total === 0
              ? 'neutral'
              : item.netSentiment >= 10
                ? 'positive'
                : item.netSentiment <= -10
                  ? 'negative'
                  : 'neutral';
          const sign = item.netSentiment > 0 ? '+' : '';

          return (
            <button
              key={item.platform}
              id={`platform-row-${item.platform}`}
              type="button"
              className={`platform-row ${isSelected ? 'selected' : ''} ${item.total === 0 ? 'is-empty' : ''}`}
              onClick={() => onSelectPlatform(item.platform)}
              aria-pressed={isSelected}
              title={
                item.total === 0
                  ? `${label}: ${t.platformEmptyHint}`
                  : `${label}: ${item.positive} ${t.positive} / ${item.neutral} ${t.neutral} / ${item.negative} ${t.negative}`
              }
            >
              <span className="platform-name-cell">
                <PlatformIcon platform={item.platform} size={14} />
                <span className="platform-name">{label}</span>
              </span>

              <span className="platform-count mono">{item.total}</span>

              <div className="split-bar platform-bar" aria-hidden="true">
                {item.total > 0 && (
                  <>
                    <div className="split-pos" style={{ width: `${item.positivePct}%` }} />
                    <div className="split-neu" style={{ width: `${item.neutralPct}%` }} />
                    <div className="split-neg" style={{ width: `${item.negativePct}%` }} />
                  </>
                )}
              </div>

              <span className={`sentiment-pill ${scoreClass} platform-score mono`}>
                <span className="num-bidi">
                  {item.total > 0 ? `${sign}${item.netSentiment}` : '—'}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
