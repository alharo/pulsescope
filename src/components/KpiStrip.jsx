import React from 'react';
import { ALERT_REASON_LABELS } from '../i18n/translations.js';

export default function KpiStrip({ summary, alert, platforms = [], uiLang = 'en', t }) {
  if (!summary) return null;

  const net = summary.netSentimentScore ?? 0;
  const netSign = net > 0 ? '+' : '';
  const netClass = net >= 10 ? 'positive' : net <= -10 ? 'negative' : '';

  const meterWidthPct = Math.min(50, Math.abs(net) / 2);
  const meterStyle =
    net >= 0
      ? { insetInlineStart: '50%', width: `${meterWidthPct}%`, backgroundColor: 'var(--pos-main)' }
      : {
          insetInlineStart: `${50 - meterWidthPct}%`,
          width: `${meterWidthPct}%`,
          backgroundColor: 'var(--neg-main)',
        };

  const activePlatforms = platforms.filter((p) => p.total > 0).length;

  const level = alert?.level || 'normal';
  const levelLabel =
    level === 'critical' ? t.kpiCritical : level === 'elevated' ? t.kpiElevated : t.kpiNormal;

  const formatters = ALERT_REASON_LABELS[uiLang] || ALERT_REASON_LABELS.en;
  const localizedReasons =
    Array.isArray(alert?.reasonCodes) && alert.reasonCodes.length > 0
      ? alert.reasonCodes
          .map((rc) => {
            if (rc.code === 'neg_critical') return formatters.neg_critical(rc.pct);
            if (rc.code === 'neg_elevated') return formatters.neg_elevated(rc.pct);
            if (rc.code === 'spike') return formatters.spike(rc.ratio);
            return '';
          })
          .filter(Boolean)
      : [];

  const alertSub = localizedReasons.length > 0 ? localizedReasons.join(' · ') : t.alertNormalSub;

  return (
    <section className="kpi-grid" aria-label="KPI summary">
      <div className="kpi-card">
        <span className="kpi-label">{t.kpiMentions}</span>
        <div className="kpi-value-row">
          <span className="kpi-value mono">{summary.totalMentions}</span>
          <span className="kpi-meta mono">
            {activePlatforms}/{platforms.length || 8} {t.kpiActivePlatforms}
          </span>
        </div>
      </div>

      <div className="kpi-card">
        <span className="kpi-label">{t.kpiNetScore}</span>
        <div className="kpi-value-row">
          <span className={`kpi-value mono ${netClass}`}>
            <span className="num-bidi">
              {netSign}
              {net}
            </span>
          </span>
          <div className="sentiment-meter kpi-meter-inline" aria-hidden="true">
            <div className="sentiment-meter-center" />
            <div className="sentiment-meter-fill" style={meterStyle} />
          </div>
        </div>
      </div>

      <div className="kpi-card">
        <span className="kpi-label">{t.kpiSplit}</span>
        <div className="split-bar" aria-label="Sentiment proportion">
          <div className="split-pos" style={{ width: `${summary.positivePct}%` }} />
          <div className="split-neu" style={{ width: `${summary.neutralPct}%` }} />
          <div className="split-neg" style={{ width: `${summary.negativePct}%` }} />
        </div>
        <div className="split-legend mono">
          <span style={{ color: 'var(--pos-deep)' }}>
            <i className="legend-dot" style={{ background: 'var(--pos-main)' }} />
            {summary.positivePct}% ({summary.positiveCount})
          </span>
          <span style={{ color: 'var(--neu-deep)' }}>
            <i className="legend-dot" style={{ background: 'var(--neu-main)' }} />
            {summary.neutralPct}% ({summary.neutralCount})
          </span>
          <span style={{ color: 'var(--neg-deep)' }}>
            <i className="legend-dot" style={{ background: 'var(--neg-main)' }} />
            {summary.negativePct}% ({summary.negativeCount})
          </span>
        </div>
      </div>

      <div className={`kpi-card kpi-alert-card ${level}`} id="alert-kpi-card">
        <span className="kpi-label">{t.kpiAlert}</span>
        <div className="kpi-value-row">
          <span className="kpi-value">{levelLabel}</span>
          <span className="kpi-meta mono num-bidi">{alert?.spikeRatio ?? 1}×</span>
        </div>
        <span className="kpi-alert-sub">{alertSub}</span>
      </div>
    </section>
  );
}
