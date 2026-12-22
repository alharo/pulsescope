import React, { useState } from 'react';

export default function TrendTimeline({ timeline = [], t }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const width = 620;
  const height = 220;
  const padTop = 18;
  const padBottom = 34;
  const padLeft = 36;
  const padRight = 16;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const maxTotal = Math.max(1, ...timeline.map((b) => b.total));
  const yTicks = [0, Math.round(maxTotal / 2), maxTotal];
  const barSlot = timeline.length > 0 ? chartW / timeline.length : chartW;
  const barW = Math.min(48, Math.max(12, barSlot * 0.62));

  const activeBucket = hoveredIdx !== null ? timeline[hoveredIdx] : null;

  return (
    <section className="panel" aria-label={t.timelineTitle}>
      <div className="panel-header" style={{ marginBottom: '0.65rem' }}>
        <div>
          <h2 className="panel-title">{t.timelineTitle}</h2>
          <p className="panel-subtitle">{t.timelineSubtitle}</p>
        </div>
        <div className="split-legend" style={{ fontSize: '0.73rem' }}>
          <span>
            <i className="legend-dot" style={{ background: 'var(--pos-main)' }} />
            {t.positive}
          </span>
          <span>
            <i className="legend-dot" style={{ background: 'var(--neu-main)' }} />
            {t.neutral}
          </span>
          <span>
            <i className="legend-dot" style={{ background: 'var(--neg-main)' }} />
            {t.negative}
          </span>
        </div>
      </div>

      <div className="timeline-chart-wrap" dir="ltr">
        <svg
          className="timeline-svg"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={t.timelineTitle}
        >
          {/* Horizontal gridlines */}
          {yTicks.map((tick, idx) => {
            const y = padTop + chartH - (tick / maxTotal) * chartH;
            return (
              <g key={`${tick}-${idx}`}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={y}
                  y2={y}
                  stroke="#e4e1d8"
                  strokeDasharray={tick === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="10"
                  fill="#697282"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Stacked bars */}
          {timeline.map((bucket, idx) => {
            const cx = padLeft + idx * barSlot + barSlot / 2;
            const x = cx - barW / 2;
            const posH = (bucket.positive / maxTotal) * chartH;
            const neuH = (bucket.neutral / maxTotal) * chartH;
            const negH = (bucket.negative / maxTotal) * chartH;

            const yNeg = padTop + chartH - negH;
            const yNeu = yNeg - neuH;
            const yPos = yNeu - posH;
            const isHovered = hoveredIdx === idx;

            return (
              <g
                key={bucket.key}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                style={{ cursor: 'pointer' }}
              >
                <rect
                  x={padLeft + idx * barSlot}
                  y={padTop}
                  width={barSlot}
                  height={chartH}
                  fill={isHovered ? 'rgba(27,77,122,0.06)' : 'transparent'}
                />
                {bucket.negative > 0 && (
                  <rect
                    x={x}
                    y={yNeg}
                    width={barW}
                    height={negH}
                    fill="#e11d48"
                    rx={bucket.neutral === 0 && bucket.positive === 0 ? 3 : 0}
                  />
                )}
                {bucket.neutral > 0 && (
                  <rect
                    x={x}
                    y={yNeu}
                    width={barW}
                    height={neuH}
                    fill="#94a3b8"
                  />
                )}
                {bucket.positive > 0 && (
                  <rect
                    x={x}
                    y={yPos}
                    width={barW}
                    height={posH}
                    fill="#10b981"
                    rx={3}
                  />
                )}
                {(timeline.length <= 10 || idx % 2 === 0 || idx === timeline.length - 1) && (
                  <text
                    x={cx}
                    y={height - 10}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#697282"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {bucket.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        <div className="timeline-tooltip" aria-live="polite">
          {!activeBucket ? (
            <span>{t.timelineHoverHint}</span>
          ) : (
            <>
              <strong className="mono">{activeBucket.label}</strong>
              <span className="mono">
                {t.colMentions}: <strong>{activeBucket.total}</strong>
              </span>
              <span className="mono" style={{ color: 'var(--pos-deep)' }}>
                {t.positive}: {activeBucket.positive}
              </span>
              <span className="mono" style={{ color: 'var(--neu-deep)' }}>
                {t.neutral}: {activeBucket.neutral}
              </span>
              <span className="mono" style={{ color: 'var(--neg-deep)' }}>
                {t.negative}: {activeBucket.negative}
              </span>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
