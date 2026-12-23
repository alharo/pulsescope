import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  getTileHeatStyle,
  getMatrixCellStyle,
  getCoOccurrenceStyle,
} from '../utils/heatmapColors.js';
import { computeTreemapLayout } from '../utils/treemapLayout.js';
import { PLATFORM_DISPLAY } from './PlatformIcon.jsx';

const PLATFORM_COLS = ['youtube', 'instagram', 'threads', 'x', 'reddit', 'tiktok', 'open_social', 'news'];

export default function SentimentHeatmap({
  relatedWords = [],
  coOccurrence,
  selectedTerm,
  selectedCellFilter,
  onSelectTerm,
  onSelectMatrixCell,
  onClearTermFilter,
  theme = 'light',
  t,
}) {
  const [activeTab, setActiveTab] = useState('tiles');
  const [hoveredInfo, setHoveredInfo] = useState(null);
  const treemapRef = useRef(null);
  const [boxSize, setBoxSize] = useState({ width: 640, height: 320 });

  const tileItems = useMemo(() => relatedWords.slice(0, 16), [relatedWords]);
  const matrixItems = useMemo(() => relatedWords.slice(0, 12), [relatedWords]);

  useEffect(() => {
    if (activeTab !== 'tiles' || tileItems.length === 0) return undefined;
    const el = treemapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const updateSize = (rect) => {
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (w < 40 || h < 40) return;
      setBoxSize((prev) =>
        Math.abs(prev.width - w) >= 2 || Math.abs(prev.height - h) >= 2
          ? { width: w, height: h }
          : prev
      );
    };
    updateSize(el.getBoundingClientRect());
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry?.contentRect) updateSize(entry.contentRect);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [activeTab, tileItems.length]);

  const maxCount = useMemo(
    () => Math.max(1, ...tileItems.map((w) => w.count)),
    [tileItems]
  );

  const treemapRects = useMemo(
    () => computeTreemapLayout(tileItems, boxSize.width, boxSize.height),
    [tileItems, boxSize.width, boxSize.height]
  );

  const matrixMax = useMemo(() => {
    let m = 1;
    for (const row of matrixItems) {
      m = Math.max(m, row.positive, row.neutral, row.negative);
      for (const pk of PLATFORM_COLS) {
        m = Math.max(m, row.platforms?.[pk] || 0);
      }
    }
    return m;
  }, [matrixItems]);

  const coTerms = coOccurrence?.terms || [];
  const coCells = coOccurrence?.cells || [];
  const getCoCell = (r, c) =>
    coCells.find((cell) => cell.row === r && cell.col === c) || null;

  return (
    <section className="panel heatmap-panel" aria-label={t.heatmapTitle}>
      <div className="panel-head-compact">
        <div className="heatmap-head-left">
          <h2 className="panel-title">{t.heatmapTitle}</h2>
          <div className="diverging-legend-compact" aria-hidden="true">
            <span className="mono num-bidi">-100</span>
            <div className="diverging-bar-sm" />
            <span className="mono num-bidi">+100</span>
          </div>
          {(selectedTerm || selectedCellFilter) && (
            <span className="active-filter-chip" id="active-heatmap-filter-chip">
              <strong>
                {selectedCellFilter
                  ? `${selectedCellFilter.term}·${selectedCellFilter.label}`
                  : selectedTerm.term}
              </strong>
              <button
                id="clear-heatmap-filter-btn"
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

        <div className="tab-group" role="tablist" aria-label="Heatmap views">
          <button
            id="heatmap-tab-tiles"
            type="button"
            role="tab"
            aria-selected={activeTab === 'tiles'}
            className={`tab-btn ${activeTab === 'tiles' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('tiles');
              setHoveredInfo(null);
            }}
          >
            {t.tabTiles}
          </button>
          <button
            id="heatmap-tab-matrix"
            type="button"
            role="tab"
            aria-selected={activeTab === 'matrix'}
            className={`tab-btn ${activeTab === 'matrix' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('matrix');
              setHoveredInfo(null);
            }}
          >
            {t.tabMatrix}
          </button>
          <button
            id="heatmap-tab-cooccur"
            type="button"
            role="tab"
            aria-selected={activeTab === 'cooccur'}
            className={`tab-btn ${activeTab === 'cooccur' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('cooccur');
              setHoveredInfo(null);
            }}
          >
            {t.tabCoOccur}
          </button>
        </div>
      </div>

      <div className={`heatmap-body ${activeTab === 'tiles' ? 'is-treemap' : ''}`}>
        {tileItems.length === 0 ? (
          <div className="empty-state-compact">
            <p>{t.noTerms}</p>
          </div>
        ) : (
          <>
            {activeTab === 'tiles' && (
              <div className="heat-treemap" dir="ltr" role="list" ref={treemapRef}>
                {treemapRects.map((rect, idx) => {
                  const { item } = rect;
                  const weight = item.count / maxCount;
                  const netNorm = (item.netSentiment || 0) / 100;
                  const effectiveScore =
                    Math.abs(netNorm) > Math.abs(item.avgScore || 0)
                      ? (item.avgScore || 0) * 0.45 + netNorm * 0.55
                      : item.avgScore || 0;
                  const heatStyle = getTileHeatStyle(effectiveScore, weight, theme);
                  const isSelected = selectedTerm?.key === item.key && !selectedCellFilter;
                  const posW = item.count > 0 ? (item.positive / item.count) * 100 : 0;
                  const neuW = item.count > 0 ? (item.neutral / item.count) * 100 : 0;
                  const negW = item.count > 0 ? (item.negative / item.count) * 100 : 0;
                  const sign = item.netSentiment > 0 ? '+' : '';

                  return (
                    <button
                      key={item.key}
                      id={`heat-tile-${idx}`}
                      type="button"
                      className={`heat-tile treemap-tile ${isSelected ? 'selected' : ''}`}
                      style={{
                        left: `${rect.leftPct}%`,
                        top: `${rect.topPct}%`,
                        width: `${rect.widthPct}%`,
                        height: `${rect.heightPct}%`,
                        ...heatStyle,
                      }}
                      data-score={item.netSentiment}
                      data-weight={Math.round(rect.weight)}
                      title={`${item.term} (${sign}${item.netSentiment} · #${item.count}: +${item.positive} / ·${item.neutral} / -${item.negative})`}
                      onClick={() => onSelectTerm(item)}
                      onMouseEnter={() => setHoveredInfo({ type: 'tile', item })}
                      onFocus={() => setHoveredInfo({ type: 'tile', item })}
                    >
                      <span
                        className="treemap-term"
                        dir="auto"
                        style={{ fontSize: `${rect.fontSize}px` }}
                      >
                        {item.term}
                      </span>
                      {rect.showMeta && (
                        <span
                          className="treemap-meta mono"
                          style={{ fontSize: `${rect.metaFontSize}px` }}
                        >
                          <span className="num-bidi">
                            {sign}
                            {item.netSentiment}
                          </span>
                          <span className="treemap-sep">·</span>
                          <span className="num-bidi">{item.count}</span>
                        </span>
                      )}
                      {rect.showBar && (
                        <div className="treemap-micro-bar" aria-hidden="true">
                          <div style={{ width: `${posW}%`, background: '#10b981' }} />
                          <div style={{ width: `${neuW}%`, background: 'var(--neu-main)' }} />
                          <div style={{ width: `${negW}%`, background: '#fb7185' }} />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {activeTab === 'matrix' && (
              <div className="matrix-scroll">
                <table className="matrix-table">
                  <thead>
                    <tr>
                      <th className="matrix-row-label">{t.colTerm}</th>
                      <th>{t.colMentions}</th>
                      <th title={t.positive}>+</th>
                      <th title={t.neutral}>·</th>
                      <th title={t.negative}>-</th>
                      {PLATFORM_COLS.map((pk, ci) => (
                        <th
                          key={pk}
                          className={ci === 0 ? 'matrix-group-divider' : ''}
                          title={PLATFORM_DISPLAY[pk]?.label || pk}
                        >
                          {pk === 'news' ? t.newsPlatform : PLATFORM_DISPLAY[pk]?.short}
                        </th>
                      ))}
                      <th>{t.colNet}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matrixItems.map((row, idx) => {
                      const sign = row.netSentiment > 0 ? '+' : '';
                      const cols = [
                        { field: 'positive', kind: 'sentiment', val: row.positive, tone: 'positive', label: t.positive },
                        { field: 'neutral', kind: 'sentiment', val: row.neutral, tone: 'neutral', label: t.neutral },
                        { field: 'negative', kind: 'sentiment', val: row.negative, tone: 'negative', label: t.negative },
                        ...PLATFORM_COLS.map((pk, ci) => ({
                          field: pk,
                          kind: 'platform',
                          val: row.platforms?.[pk] || 0,
                          tone: 'channel',
                          label: pk === 'news' ? t.newsPlatform : PLATFORM_DISPLAY[pk]?.label || pk,
                          divider: ci === 0,
                        })),
                      ];

                      return (
                        <tr key={row.key}>
                          <th scope="row" className="matrix-row-label" dir="auto">
                            {row.term}
                          </th>
                          <td className="mono">{row.count}</td>
                          {cols.map((col) => {
                            const cellStyle = getMatrixCellStyle(col.val, matrixMax, col.tone, theme);
                            const isSelected =
                              selectedCellFilter?.termKey === row.key &&
                              selectedCellFilter?.field === col.field;
                            return (
                              <td
                                key={col.field}
                                className={col.divider ? 'matrix-group-divider' : ''}
                              >
                                <button
                                  id={`matrix-cell-${idx}-${col.field}`}
                                  type="button"
                                  className={`matrix-cell-btn ${isSelected ? 'selected' : ''}`}
                                  style={cellStyle}
                                  onClick={() =>
                                    onSelectMatrixCell({
                                      termKey: row.key,
                                      term: row.term,
                                      kind: col.kind,
                                      field: col.field,
                                      label: col.label,
                                    })
                                  }
                                  onMouseEnter={() => setHoveredInfo({ type: 'tile', item: row })}
                                >
                                  {col.val || '·'}
                                </button>
                              </td>
                            );
                          })}
                          <td
                            className="mono"
                            style={{
                              fontWeight: 700,
                              color:
                                row.netSentiment >= 15
                                  ? 'var(--pos-deep)'
                                  : row.netSentiment <= -15
                                    ? 'var(--neg-deep)'
                                    : 'var(--ink-secondary)',
                            }}
                          >
                            <span className="num-bidi">
                              {sign}
                              {row.netSentiment}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {activeTab === 'cooccur' && (
              <div className="matrix-scroll">
                <table className="matrix-table">
                  <thead>
                    <tr>
                      <th className="matrix-row-label">×</th>
                      {coTerms.map((ct) => (
                        <th key={ct.key} className="co-header-cell" title={ct.term} dir="auto">
                          {ct.term}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {coTerms.map((rowTerm, rIdx) => (
                      <tr key={rowTerm.key}>
                        <th scope="row" className="matrix-row-label" dir="auto">
                          {rowTerm.term}
                        </th>
                        {coTerms.map((colTerm, cIdx) => {
                          const cell = getCoCell(rIdx, cIdx);
                          const count = cell?.count || 0;
                          const style = getCoOccurrenceStyle(
                            count,
                            cell?.intensity || 0,
                            cell?.avgScore || 0,
                            rIdx === cIdx,
                            theme
                          );
                          return (
                            <td key={colTerm.key}>
                              <button
                                type="button"
                                className="matrix-cell-btn"
                                style={style}
                                onClick={() => {
                                  const match = relatedWords.find((w) => w.key === rowTerm.key);
                                  if (match) onSelectTerm(match);
                                }}
                                onMouseEnter={() => setHoveredInfo({ type: 'co', cell })}
                              >
                                {count || '·'}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>

      <div className="heatmap-inspector" aria-live="polite">
        {!hoveredInfo ? (
          <span>{t.inspectorHint}</span>
        ) : hoveredInfo.type === 'tile' ? (
          <>
            <span className="inspector-term" dir="auto">
              {hoveredInfo.item.term}
            </span>
            <div className="inspector-stats mono">
              <span>
                {t.colMentions}:{hoveredInfo.item.count}
              </span>
              <span style={{ color: 'var(--pos-deep)' }}>
                +{hoveredInfo.item.positive}
              </span>
              <span style={{ color: 'var(--neu-deep)' }}>
                ·{hoveredInfo.item.neutral}
              </span>
              <span style={{ color: 'var(--neg-deep)' }}>
                -{hoveredInfo.item.negative}
              </span>
              <span className="num-bidi">
                {hoveredInfo.item.netSentiment > 0 ? '+' : ''}
                {hoveredInfo.item.netSentiment}
              </span>
            </div>
          </>
        ) : (
          hoveredInfo.cell && (
            <>
              <span className="inspector-term" dir="auto">
                {hoveredInfo.cell.rowTerm} × {hoveredInfo.cell.colTerm}
              </span>
              <div className="inspector-stats mono">
                <span>
                  {t.colMentions}:{hoveredInfo.cell.count}
                </span>
                <span className="num-bidi">
                  {hoveredInfo.cell.avgScore > 0 ? '+' : ''}
                  {hoveredInfo.cell.avgScore}
                </span>
              </div>
            </>
          )
        )}
      </div>
    </section>
  );
}
