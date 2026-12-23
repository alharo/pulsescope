import React, { useEffect } from 'react';

export default function MethodologyDrawer({ open, onClose, t }) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const sections = [
    { title: t.methodSec1Title, body: t.methodSec1Body },
    { title: t.methodSec2Title, body: t.methodSec2Body },
    { title: t.methodSec3Title, body: t.methodSec3Body },
    { title: t.methodSec4Title, body: t.methodSec4Body },
  ];

  return (
    <div
      id="methodology-drawer-backdrop"
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="methodology-drawer-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer-panel">
        <div className="drawer-header">
          <h2 id="methodology-drawer-heading" className="drawer-title">
            {t.methodDrawerTitle}
          </h2>
          <button
            id="close-drawer-btn"
            type="button"
            className="btn btn-sm"
            onClick={onClose}
            aria-label="Close methodology"
          >
            ×
          </button>
        </div>

        <div className="drawer-body">
          <p className="drawer-intro">{t.methodDrawerIntro}</p>
          {sections.map((sec) => (
            <div key={sec.title} className="method-card">
              <h3>{sec.title}</h3>
              <p>{sec.body}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
