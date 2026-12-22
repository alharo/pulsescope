import React from 'react';

const REASON_LABELS = {
  en: {
    neg_critical: (pct) => `Negative share reached ${pct}% (threshold 45%)`,
    neg_elevated: (pct) => `Elevated negative share at ${pct}% (watch threshold 30%)`,
    spike: (r) => `Latest mention volume spiked ${r}× above baseline`,
  },
  zh: {
    neg_critical: (pct) => `负面占比已达 ${pct}%（阈值 45%）`,
    neg_elevated: (pct) => `负面占比升至 ${pct}%（关注阈值 30%）`,
    spike: (r) => `最新声量较基线激增 ${r}×`,
  },
  es: {
    neg_critical: (pct) => `La cuota negativa alcanzó ${pct}% (umbral 45%)`,
    neg_elevated: (pct) => `Cuota negativa elevada en ${pct}% (umbral 30%)`,
    spike: (r) => `El volumen reciente subió ${r}× sobre la base`,
  },
  ar: {
    neg_critical: (pct) => `وصلت النسبة السلبية إلى ${pct}% (الحد 45%)`,
    neg_elevated: (pct) => `نسبة سلبية مرتفعة عند ${pct}% (حد المراقبة 30%)`,
    spike: (r) => `ارتفع حجم الإشارات الأخيرة ${r}× عن المعدل`,
  },
  hi: {
    neg_critical: (pct) => `नकारात्मक हिस्सा ${pct}% तक पहुंचा (सीमा 45%)`,
    neg_elevated: (pct) => `नकारात्मक हिस्सा बढ़कर ${pct}% हुआ (सीमा 30%)`,
    spike: (r) => `ताजा उल्लेख गति आधार स्तर से ${r}× बढ़ी`,
  },
  id: {
    neg_critical: (pct) => `Porsi negatif mencapai ${pct}% (ambang 45%)`,
    neg_elevated: (pct) => `Porsi negatif meningkat di ${pct}% (ambang 30%)`,
    spike: (r) => `Volume penyebutan terbaru melonjak ${r}× dari baseline`,
  },
};

export default function CrisisBanner({ alert, uiLang = 'en', t }) {
  if (!alert) return null;
  const level = alert.level || 'normal';

  const titleMap = {
    normal: t.alertNormalTitle,
    elevated: t.alertElevatedTitle,
    critical: t.alertCriticalTitle,
  };
  const descMap = {
    normal: t.alertNormalDesc,
    elevated: t.alertElevatedDesc,
    critical: t.alertCriticalDesc,
  };

  const formatters = REASON_LABELS[uiLang] || REASON_LABELS.en;
  const localizedReasons =
    Array.isArray(alert.reasonCodes) && alert.reasonCodes.length > 0
      ? alert.reasonCodes
          .map((rc) => {
            if (rc.code === 'neg_critical') return formatters.neg_critical(rc.pct);
            if (rc.code === 'neg_elevated') return formatters.neg_elevated(rc.pct);
            if (rc.code === 'spike') return formatters.spike(rc.ratio);
            return '';
          })
          .filter(Boolean)
      : alert.reasons || [];

  return (
    <section
      id="crisis-alert-banner"
      className={`alert-banner ${level}`}
      role="status"
      aria-live="polite"
    >
      <svg
        className="alert-icon"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        aria-hidden="true"
      >
        {level === 'normal' ? (
          <>
            <circle cx="10" cy="10" r="8" />
            <path d="M6.8 10.2L9 12.4L13.5 7.8" strokeLinecap="round" strokeLinejoin="round" />
          </>
        ) : (
          <>
            <path
              d="M10 2.8L18 16.5H2L10 2.8Z"
              strokeLinejoin="round"
            />
            <path d="M10 8V11.8" strokeLinecap="round" />
            <circle cx="10" cy="14.2" r="0.7" fill="currentColor" />
          </>
        )}
      </svg>
      <div>
        <p className="alert-title">{titleMap[level]}</p>
        <p className="alert-reasons">
          {descMap[level]}
          {localizedReasons.length > 0 ? ` — ${localizedReasons.join(' · ')}` : ''}
        </p>
      </div>
    </section>
  );
}
