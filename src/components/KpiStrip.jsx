import React from 'react';

export default function KpiStrip({ summary, alert, t }) {
  if (!summary) return null;

  const net = summary.netSentimentScore ?? 0;
  const netSign = net > 0 ? '+' : '';
  const netClass = net >= 10 ? 'positive' : net <= -10 ? 'negative' : '';

  const meterWidthPct = Math.min(50, Math.abs(net) / 2);
  const meterStyle =
    net >= 0
      ? {
          insetInlineStart: '50%',
          width: `${meterWidthPct}%`,
          backgroundColor: 'var(--pos-main)',
        }
      : {
          insetInlineStart: `${50 - meterWidthPct}%`,
          width: `${meterWidthPct}%`,
          backgroundColor: 'var(--neg-main)',
        };

  const level = alert?.level || 'normal';
  const levelLabel =
    level === 'critical'
      ? t.kpiCritical
      : level === 'elevated'
        ? t.kpiElevated
        : t.kpiNormal;
  const levelColor =
    level === 'critical'
      ? 'negative'
      : level === 'normal'
        ? 'positive'
        : '';

  return (
    <section className="kpi-grid" aria-label="Executive Summary KPIs">
      <div className="kpi-card">
        <span className="kpi-label">{t.kpiMentions}</span>
        <div className="kpi-value mono">{summary.totalMentions}</div>
        <div className="kpi-meta">
          <span className="mono">{summary.uniqueSources}</span> {t.kpiSources}
        </div>
      </div>

      <div className="kpi-card">
        <span className="kpi-label">{t.kpiNetScore}</span>
        <div className={`kpi-value mono ${netClass}`}>
          <span className="num-bidi">
            {netSign}
            {net}
          </span>
        </div>
        <div>
          <div className="sentiment-meter" aria-hidden="true">
            <div className="sentiment-meter-center" />
            <div className="sentiment-meter-fill" style={meterStyle} />
          </div>
          <div className="kpi-meta" style={{ marginTop: '0.35rem' }}>
            {t.kpiNetHint}
          </div>
        </div>
      </div>

      <div className="kpi-card">
        <span className="kpi-label">{t.kpiSplit}</span>
        <div className="split-bar" aria-label="Sentiment proportion">
          <div
            className="split-pos"
            style={{ width: `${summary.positivePct}%` }}
            title={`${t.positive}: ${summary.positiveCount}`}
          />
          <div
            className="split-neu"
            style={{ width: `${summary.neutralPct}%` }}
            title={`${t.neutral}: ${summary.neutralCount}`}
          />
          <div
            className="split-neg"
            style={{ width: `${summary.negativePct}%` }}
            title={`${t.negative}: ${summary.negativeCount}`}
          />
        </div>
        <div className="split-legend mono">
          <span>
            <i className="legend-dot" style={{ background: 'var(--pos-main)' }} />
            {summary.positivePct}% ({summary.positiveCount})
          </span>
          <span>
            <i className="legend-dot" style={{ background: 'var(--neu-main)' }} />
            {summary.neutralPct}% ({summary.neutralCount})
          </span>
          <span>
            <i className="legend-dot" style={{ background: 'var(--neg-main)' }} />
            {summary.negativePct}% ({summary.negativeCount})
          </span>
        </div>
      </div>

      <div className="kpi-card">
        <span className="kpi-label">{t.kpiAlert}</span>
        <div className={`kpi-value ${levelColor}`}>{levelLabel}</div>
        <div className="kpi-meta mono">
          {t.kpiSpike}: {alert?.spikeRatio ?? 1}× · {t.negative}: {summary.negativePct}%
        </div>
      </div>
    </section>
  );
}
