/**
 * Client-side CSV and JSON report export utilities.
 */

function downloadBlob(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsvCell(val) {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function makeSlug(query) {
  const cleaned = String(query || 'pulsescope')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return cleaned || 'report';
}

export function exportReportJson(data) {
  if (!data) return;
  const filename = `pulsescope-${makeSlug(data.query)}-${data.lang}-${data.range}.json`;
  downloadBlob(JSON.stringify(data, null, 2), filename, 'application/json;charset=utf-8');
}

export function exportReportCsv(data, mentionsToExport) {
  if (!data) return;
  const rows = mentionsToExport || data.mentions || [];
  const header = [
    'id',
    'publishedAt',
    'channel',
    'source',
    'sentiment',
    'score',
    'title',
    'snippet',
    'relatedTerms',
    'url',
  ];
  const lines = [header.join(',')];
  for (const m of rows) {
    lines.push(
      [
        m.id,
        m.publishedAt,
        m.channel,
        m.source,
        m.sentiment,
        m.score,
        m.title,
        m.snippet,
        (m.terms || []).join('; '),
        m.url,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  // Prepend UTF-8 BOM so Excel displays Mandarin/Arabic/Hindi/Indonesian cleanly
  const csv = `\uFEFF${lines.join('\r\n')}`;
  const filename = `pulsescope-${makeSlug(data.query)}-${data.lang}-${data.range}.csv`;
  downloadBlob(csv, filename, 'text/csv;charset=utf-8');
}
