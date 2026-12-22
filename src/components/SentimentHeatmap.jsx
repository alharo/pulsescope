import React, { useState, useMemo } from 'react';
import {
  getTileHeatStyle,
  getMatrixCellStyle,
  getCoOccurrenceStyle,
} from '../utils/heatmapColors.js';

export default function SentimentHeatmap({
  relatedWords = [],
  coOccurrence,
  selectedTerm,
  selectedCellFilter,
  onSelectTerm,
  onSelectMatrixCell,
  onClearTermFilter,
  t,
}) {
  const [activeTab, setActiveTab] = useState('tiles');
  const [hoveredInfo, setHoveredInfo] = useState(null);

  const tileItems = useMemo(() => relatedWords.slice(0, 20), [relatedWords]);
  const matrixItems = useMemo(() => relatedWords.slice(0, 15), [relatedWords]);

  const maxCount = useMemo(
    () => Math.max(1, ...tileItems.map((w) => w.count)),
    [tileItems]
  );

  const matrixMax = useMemo(() => {
    let m = 1;
    for (const row of matrixItems) {
      m = Math.max(
        m,
        row.positive,
        row.neutral,
        row.negative,
        row.channels?.news || 0,
        row.channels?.social || 0,
        row.channels?.forum || 0
      );
    }
    return m;
  }, [matrixItems]);

  const coTerms = coOccurrence?.terms || [];
  const coCells = coOccurrence?.cells || [];

  const getCoCell = (r, c) =>
    coCells.find((cell) => cell.row === r && cell.col === c) || null;

  return (
    <section className="panel" aria-label={t.heatmapTitle}>
      <div className="panel-header">
        <div>
          <h2 className="panel-title">{t.heatmapTitle}</h2>
          <p className="panel-subtitle">{t.heatmapSubtitle}</p>
        </div>

        <div className="heatmap-toolbar">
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
      </div>

      <div className="heatmap-legend-row">
        <div className="diverging-legend">
          <span>{t.legendNeg}</span>
          <div className="diverging-bar" aria-hidden="true" />
          <span>{t.legendNeu}</span>
          <span>→</span>
          <span>{t.legendPos}</span>
        </div>

        {(selectedTerm || selectedCellFilter) && (
          <div className="active-filter-chip" id="active-heatmap-filter-chip">
            <span>
              {t.filterActive}:{' '}
              <strong>
                {selectedCellFilter
                  ? `${selectedCellFilter.term} · ${selectedCellFilter.label}`
                  : selectedTerm.term}
              </strong>
            </span>
            <button
              id="clear-heatmap-filter-btn"
              type="button"
              className="chip-clear-btn"
              onClick={onClearTermFilter}
              aria-label={t.clearFilter}
            >
              ×
            </button>
          </div>
        )}
      </div>

      {tileItems.length === 0 ? (
        <div className="empty-state">
          <p>{t.noTerms}</p>
        </div>
      ) : (
        <>
          {activeTab === 'tiles' && (
            <div className="heat-tile-grid" role="list">
              {tileItems.map((item, idx) => {
                const weight = item.count / maxCount;
                const style = getTileHeatStyle(item.avgScore, weight);
                const fontSize = `${(0.88 + weight * 0.3).toFixed(2)}rem`;
                const isSelected =
                  selectedTerm?.key === item.key && !selectedCellFilter;
                const posW = item.count > 0 ? (item.positive / item.count) * 100 : 0;
                const neuW = item.count > 0 ? (item.neutral / item.count) * 100 : 0;
                const negW = item.count > 0 ? (item.negative / item.count) * 100 : 0;
                const sign = item.netSentiment > 0 ? '+' : '';

                return (
                  <button
                    key={item.key}
                    id={`heat-tile-${idx}`}
                    type="button"
                    className={`heat-tile ${isSelected ? 'selected' : ''}`}
                    style={style}
                    onClick={() => onSelectTerm(item)}
                    onMouseEnter={() => setHoveredInfo({ type: 'tile', item })}
                    onFocus={() => setHoveredInfo({ type: 'tile', item })}
                  >
                    <div className="heat-tile-top">
                      <span className="heat-tile-term" dir="auto" style={{ fontSize }}>
                        {item.term}
                      </span>
                      <span className="heat-tile-count">{item.count}</span>
                    </div>
                    <div className="heat-tile-bottom">
                      <div className="heat-tile-score mono">
                        <span>
                          {item.dominant === 'positive'
                            ? t.positive
                            : item.dominant === 'negative'
                              ? t.negative
                              : t.neutral}
                        </span>
                        <span className="num-bidi">
                          {sign}
                          {item.netSentiment}
                        </span>
                      </div>
                      <div className="heat-micro-bar" aria-hidden="true">
                        <div style={{ width: `${posW}%`, background: '#10b981' }} />
                        <div style={{ width: `${neuW}%`, background: '#cbd5e1' }} />
                        <div style={{ width: `${negW}%`, background: '#fb7185' }} />
                      </div>
                    </div>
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
                    <th>{t.positive}</th>
                    <th>{t.neutral}</th>
                    <th>{t.negative}</th>
                    <th className="matrix-group-divider">{t.channelNews}</th>
                    <th>{t.channelSocial}</th>
                    <th>{t.channelForum}</th>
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
                      { field: 'news', kind: 'channel', val: row.channels?.news || 0, tone: 'channel', label: t.channelNews, divider: true },
                      { field: 'social', kind: 'channel', val: row.channels?.social || 0, tone: 'channel', label: t.channelSocial },
                      { field: 'forum', kind: 'channel', val: row.channels?.forum || 0, tone: 'channel', label: t.channelForum },
                    ];

                    return (
                      <tr key={row.key}>
                        <th scope="row" className="matrix-row-label" dir="auto">
                          {row.term}
                        </th>
                        <td className="mono">{row.count}</td>
                        {cols.map((col) => {
                          const cellStyle = getMatrixCellStyle(col.val, matrixMax, col.tone);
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
                                onMouseEnter={() =>
                                  setHoveredInfo({ type: 'tile', item: row })
                                }
                              >
                                {col.val}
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
            <>
              <p className="panel-subtitle" style={{ marginBottom: '0.65rem' }}>
                {t.coOccurHint}
              </p>
              <div className="matrix-scroll">
                <table className="matrix-table">
                  <thead>
                    <tr>
                      <th className="matrix-row-label">×</th>
                      {coTerms.map((ct) => (
                        <th key={ct.key} className="co-header-rotated" title={ct.term}>
                          {ct.term}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {coTerms.map((rowTerm, rIdx) => (
                      <tr key={rowTerm.key}>
                        <th scope="row" className="matrix-row-label">
                          {rowTerm.term}
                        </th>
                        {coTerms.map((colTerm, cIdx) => {
                          const cell = getCoCell(rIdx, cIdx);
                          const count = cell?.count || 0;
                          const style = getCoOccurrenceStyle(
                            count,
                            cell?.intensity || 0,
                            cell?.avgScore || 0,
                            rIdx === cIdx
                          );
                          return (
                            <td key={colTerm.key}>
                              <button
                                type="button"
                                className="matrix-cell-btn"
                                style={style}
                                onClick={() => {
                                  const match = relatedWords.find(
                                    (w) => w.key === rowTerm.key
                                  );
                                  if (match) onSelectTerm(match);
                                }}
                                onMouseEnter={() =>
                                  setHoveredInfo({ type: 'co', cell })
                                }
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
            </>
          )}

          <div className="heatmap-inspector" aria-live="polite">
            {!hoveredInfo ? (
              <span>{t.inspectorHint}</span>
            ) : hoveredInfo.type === 'tile' ? (
              <>
                <span className="inspector-term">{hoveredInfo.item.term}</span>
                <div className="inspector-stats mono">
                  <span>
                    {t.colMentions}: <strong>{hoveredInfo.item.count}</strong>
                  </span>
                  <span style={{ color: 'var(--pos-deep)' }}>
                    {t.positive}: {hoveredInfo.item.positive}
                  </span>
                  <span style={{ color: 'var(--neu-deep)' }}>
                    {t.neutral}: {hoveredInfo.item.neutral}
                  </span>
                  <span style={{ color: 'var(--neg-deep)' }}>
                    {t.negative}: {hoveredInfo.item.negative}
                  </span>
                  <span>
                    {t.colNet}: {hoveredInfo.item.netSentiment > 0 ? '+' : ''}
                    {hoveredInfo.item.netSentiment}
                  </span>
                </div>
              </>
            ) : (
              hoveredInfo.cell && (
                <>
                  <span className="inspector-term">
                    {hoveredInfo.cell.rowTerm} × {hoveredInfo.cell.colTerm}
                  </span>
                  <div className="inspector-stats mono">
                    <span>
                      {t.colMentions}: <strong>{hoveredInfo.cell.count}</strong>
                    </span>
                    <span>
                      Score: {hoveredInfo.cell.avgScore > 0 ? '+' : ''}
                      {hoveredInfo.cell.avgScore}
                    </span>
                  </div>
                </>
              )
            )}
          </div>
        </>
      )}
    </section>
  );
}
