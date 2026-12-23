import React, { useState } from 'react';

export default function TrendTimeline({ timeline = [], t }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const width = 620;
  const height = 148;
  const padTop = 10;
  const padBottom = 24;
  const padLeft = 30;
  const padRight = 10;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const maxTotal = Math.max(1, ...timeline.map((b) => b.total));
  const yTicks = [0, Math.round(maxTotal / 2), maxTotal];
  const barSlot = timeline.length > 0 ? chartW / timeline.length : chartW;
  const barW = Math.min(46, Math.max(10, barSlot * 0.6));

  const activeBucket = hoveredIdx !== null ? timeline[hoveredIdx] : null;

  return (
    <section className="panel timeline-panel" aria-label={t.timelineTitle}>
      <div className="panel-head-compact">
        <h2 className="panel-title">{t.timelineTitle}</h2>
        <div className="timeline-inline-stats mono" aria-live="polite">
          {activeBucket ? (
            <>
              <strong>{activeBucket.label}</strong>
              <span style={{ color: 'var(--pos-deep)' }}>+{activeBucket.positive}</span>
              <span style={{ color: 'var(--neu-deep)' }}>·{activeBucket.neutral}</span>
              <span style={{ color: 'var(--neg-deep)' }}>-{activeBucket.negative}</span>
            </>
          ) : (
            <span className="timeline-legend-inline">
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
            </span>
          )}
        </div>
      </div>

      <div className="timeline-chart-wrap" dir="ltr">
        <svg
          className="timeline-svg"
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={t.timelineTitle}
        >
          {yTicks.map((tick, idx) => {
            const y = padTop + chartH - (tick / maxTotal) * chartH;
            return (
              <g key={`${tick}-${idx}`}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={y}
                  y2={y}
                  stroke="var(--chart-grid)"
                  strokeDasharray={tick === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 6}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="10"
                  fill="var(--ink-muted)"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {tick}
                </text>
              </g>
            );
          })}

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
                  fill={isHovered ? 'var(--chart-hover)' : 'transparent'}
                />
                {bucket.negative > 0 && (
                  <rect
                    x={x}
                    y={yNeg}
                    width={barW}
                    height={negH}
                    fill="var(--neg-main)"
                    rx={bucket.neutral === 0 && bucket.positive === 0 ? 2 : 0}
                  />
                )}
                {bucket.neutral > 0 && (
                  <rect x={x} y={yNeu} width={barW} height={neuH} fill="var(--neu-main)" />
                )}
                {bucket.positive > 0 && (
                  <rect x={x} y={yPos} width={barW} height={posH} fill="var(--pos-main)" rx={2} />
                )}
                {(timeline.length <= 10 || idx % 2 === 0 || idx === timeline.length - 1) && (
                  <text
                    x={cx}
                    y={height - 6}
                    textAnchor="middle"
                    fontSize="10"
                    fill="var(--ink-muted)"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {bucket.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
