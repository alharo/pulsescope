import React, { useEffect } from 'react';

export default function ReferenceDrawer({ open, onClose, t }) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      id="reference-drawer-backdrop"
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer-panel">
        <div className="drawer-header">
          <h2 id="drawer-title-heading" className="drawer-title">
            {t.drawerTitle}
          </h2>
          <button
            id="close-drawer-btn"
            type="button"
            className="btn btn-sm"
            onClick={onClose}
            aria-label="Close drawer"
          >
            ×
          </button>
        </div>

        <div className="drawer-body">
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
            {t.drawerIntro}
          </p>

          <div className="ref-table-wrap">
            <table className="ref-table">
              <thead>
                <tr>
                  <th>{t.colCategory}</th>
                  <th>{t.colPlatform}</th>
                  <th>{t.colFocus}</th>
                  <th>{t.colCost}</th>
                </tr>
              </thead>
              <tbody>
                {(t.landscape || []).map((row) => (
                  <tr key={row.platform}>
                    <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{row.category}</td>
                    <td style={{ fontWeight: 700, color: 'var(--accent)' }}>{row.platform}</td>
                    <td>{row.focus}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{row.cost}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="method-card">
            <h4>{t.selectionNotesTitle}</h4>
            <ul>
              <li>{t.selectionNote1}</li>
              <li>{t.selectionNote2}</li>
            </ul>
          </div>

          <div className="method-card">
            <h4>{t.methodTitle}</h4>
            <ul>
              <li>{t.method1}</li>
              <li>{t.method2}</li>
              <li>{t.method3}</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
