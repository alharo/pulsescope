/**
 * Score-weighted Squarified Treemap layout (Bruls, Huizing, van Wijk)
 * Sizes tiles and typography dynamically by sentiment magnitude |score|
 * symmetrically for both positive and negative terms, with a gentle
 * frequency tie-breaker so neutral terms remain readable.
 */

const CJK_RE = /[\u4e00-\u9fff]/;

/**
 * Compute symmetric treemap weight emphasizing |score| for both positive and negative sentiment.
 * @param {{ netSentiment?: number, avgScore?: number, count?: number }} item
 * @returns {number}
 */
export function computeTermWeight(item) {
  const absScore = Math.max(
    Math.abs(item?.netSentiment || 0),
    Math.abs((item?.avgScore || 0) * 100)
  );
  const countFactor = Math.log2((item?.count || 1) + 1);
  return 14 + Math.pow(absScore, 1.25) * 0.48 + countFactor * 6;
}

/**
 * Compute responsive font size scaled by |score| and tile area, clamped to box dimensions.
 */
export function computeTreemapFontSize({ term = '', w = 80, h = 48, absScore = 0, areaRatio = 0.05 }) {
  const str = String(term || '');
  const len = Math.max(1, str.length);
  const rawFont = 11 + (absScore / 100) * 13 + Math.sqrt(Math.max(0, areaRatio)) * 22;
  const charFactor = CJK_RE.test(str) ? 1.02 : 0.58;
  const maxByWidth = Math.max(24, w - 14) / Math.max(3.5, Math.min(len, 14) * charFactor);
  const size = Math.max(10.5, Math.min(28, rawFont, h * 0.34, maxByWidth));
  return Math.round(size * 10) / 10;
}

function worstAspectRatio(row, shortSide) {
  if (row.length === 0 || shortSide <= 0) return Infinity;
  let sum = 0;
  let minArea = Infinity;
  let maxArea = -Infinity;
  for (let i = 0; i < row.length; i += 1) {
    const a = row[i].area;
    sum += a;
    if (a < minArea) minArea = a;
    if (a > maxArea) maxArea = a;
  }
  if (sum <= 0 || minArea <= 0) return Infinity;
  const s2 = shortSide * shortSide;
  const sum2 = sum * sum;
  return Math.max((s2 * maxArea) / sum2, sum2 / (s2 * minArea));
}

/**
 * Compute squarified treemap rectangles inside [0, width] x [0, height].
 * Returns positioned entries with pixel and percentage coordinates plus responsive typography.
 */
export function computeTreemapLayout(items = [], width = 640, height = 320) {
  if (!Array.isArray(items) || items.length === 0 || width <= 0 || height <= 0) {
    return [];
  }

  const totalArea = width * height;
  const prepared = items
    .map((item, idx) => {
      const absScore = Math.max(
        Math.abs(item?.netSentiment || 0),
        Math.abs((item?.avgScore || 0) * 100)
      );
      const weight = computeTermWeight(item);
      return { item, idx, absScore, weight };
    })
    .sort((a, b) => {
      if (b.weight !== a.weight) return b.weight - a.weight;
      if ((b.item?.count || 0) !== (a.item?.count || 0)) {
        return (b.item?.count || 0) - (a.item?.count || 0);
      }
      return String(a.item?.key || a.item?.term || '').localeCompare(
        String(b.item?.key || b.item?.term || '')
      );
    });

  const totalWeight = prepared.reduce((acc, entry) => acc + entry.weight, 0) || 1;
  const nodes = prepared.map((entry) => ({
    ...entry,
    area: (entry.weight / totalWeight) * totalArea,
  }));

  const placed = [];
  let rx = 0;
  let ry = 0;
  let rw = width;
  let rh = height;
  let remaining = nodes.slice();

  const layoutRow = (row, isLast) => {
    const rowSum = row.reduce((acc, n) => acc + n.area, 0);
    if (rw < rh) {
      // Horizontal strip across current width (height = rowSum / rw)
      const stripH = isLast ? rh : rw > 0 ? Math.min(rh, rowSum / rw) : 0;
      let cx = rx;
      for (let i = 0; i < row.length; i += 1) {
        const node = row[i];
        const cellW = i === row.length - 1 ? rx + rw - cx : stripH > 0 ? node.area / stripH : 0;
        placed.push({ node, x: cx, y: ry, w: Math.max(0, cellW), h: Math.max(0, stripH) });
        cx += cellW;
      }
      ry += stripH;
      rh = Math.max(0, rh - stripH);
    } else {
      // Vertical strip across current height (width = rowSum / rh)
      const stripW = isLast ? rw : rh > 0 ? Math.min(rw, rowSum / rh) : 0;
      let cy = ry;
      for (let i = 0; i < row.length; i += 1) {
        const node = row[i];
        const cellH = i === row.length - 1 ? ry + rh - cy : stripW > 0 ? node.area / stripW : 0;
        placed.push({ node, x: rx, y: cy, w: Math.max(0, stripW), h: Math.max(0, cellH) });
        cy += cellH;
      }
      rx += stripW;
      rw = Math.max(0, rw - stripW);
    }
  };

  let row = [];
  while (remaining.length > 0) {
    const candidate = remaining[0];
    const shortSide = Math.min(rw, rh);
    if (
      row.length === 0 ||
      worstAspectRatio([...row, candidate], shortSide) <= worstAspectRatio(row, shortSide)
    ) {
      row.push(candidate);
      remaining = remaining.slice(1);
    } else {
      layoutRow(row, false);
      row = [];
    }
  }
  if (row.length > 0) {
    layoutRow(row, true);
  }

  return placed.map(({ node, x, y, w, h }) => {
    const areaRatio = totalArea > 0 ? (w * h) / totalArea : 0;
    const fontSize = computeTreemapFontSize({
      term: node.item?.term || '',
      w,
      h,
      absScore: node.absScore,
      areaRatio,
    });
    const metaFontSize = Math.round(Math.max(9.5, Math.min(13, fontSize * 0.58)) * 10) / 10;
    return {
      item: node.item,
      weight: node.weight,
      absScore: node.absScore,
      x,
      y,
      w,
      h,
      leftPct: (x / width) * 100,
      topPct: (y / height) * 100,
      widthPct: (w / width) * 100,
      heightPct: (h / height) * 100,
      fontSize,
      metaFontSize,
      showMeta: h >= 44 && w >= 60,
      showBar: h >= 56 && w >= 64,
    };
  });
}
