import React from 'react';
import { LANGUAGE_OPTIONS } from '../i18n/translations.js';

export default function Header({
  lang,
  onLangChange,
  t,
  hasData,
  onExportCsv,
  onExportJson,
  onOpenDrawer,
}) {
  return (
    <header className="app-header">
      <div className="container header-inner">
        <div className="brand-group">
          <svg
            className="brand-mark"
            viewBox="0 0 36 36"
            fill="none"
            aria-hidden="true"
          >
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
          <div>
            <h1 className="brand-title">PulseScope</h1>
            <p className="brand-subtitle">{t.brandSubtitle}</p>
          </div>
        </div>

        <div className="header-controls">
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

          <div className="header-actions">
            <button
              id="export-csv-btn"
              type="button"
              className="btn btn-sm"
              onClick={onExportCsv}
              disabled={!hasData}
            >
              {t.exportCsv}
            </button>
            <button
              id="export-json-btn"
              type="button"
              className="btn btn-sm"
              onClick={onExportJson}
              disabled={!hasData}
            >
              {t.exportJson}
            </button>
            <button
              id="open-landscape-btn"
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={onOpenDrawer}
            >
              {t.landscapeBtn}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
