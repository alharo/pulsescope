/**
 * Smooth diverging color scale helpers for the sentiment heatmaps.
 * Maps score in [-1, 1] from Editorial Crimson -> Slate Alabaster -> Botanical Emerald.
 */

function lerp(a, b, t) {
  return Math.round(a + (b - a) * t);
}

function rgbStr(r, g, b, alpha = 1) {
  return alpha < 1 ? `rgba(${r}, ${g}, ${b}, ${alpha})` : `rgb(${r}, ${g}, ${b})`;
}

/**
 * Compute background color, text color, and border color for a weighted heatmap tile.
 * @param {number} avgScore - average sentiment in [-1, 1]
 * @param {number} weight - normalized frequency intensity in [0, 1]
 * @param {'light'|'dark'} theme - active display theme
 */
export function getTileHeatStyle(avgScore, weight = 0.6, theme = 'light') {
  const isDark = theme === 'dark';
  const clamped = Math.max(-1, Math.min(1, avgScore || 0));
  const strength = Math.min(1, Math.max(0.28, 0.3 + Math.abs(clamped) * 0.72 + weight * 0.14));

  if (isDark) {
    if (clamped >= 0.08) {
      // Dark neutral slate [26, 42, 56] -> Rich botanical emerald [13, 128, 114]
      const r = lerp(26, 13, strength);
      const g = lerp(42, 128, strength);
      const b = lerp(56, 114, strength);
      return {
        backgroundColor: rgbStr(r, g, b),
        color: strength < 0.56 ? '#d1fae5' : '#f0fdfa',
        borderColor: 'rgba(52, 211, 153, 0.32)',
      };
    }

    if (clamped <= -0.08) {
      // Dark neutral slate [44, 30, 42] -> Deep crimson [168, 28, 66]
      const r = lerp(44, 168, strength);
      const g = lerp(30, 28, strength);
      const b = lerp(42, 66, strength);
      return {
        backgroundColor: rgbStr(r, g, b),
        color: strength < 0.56 ? '#fecdd3' : '#fff1f2',
        borderColor: 'rgba(251, 113, 133, 0.32)',
      };
    }

    const t = Math.min(1, Math.max(0, weight));
    const r = lerp(26, 45, t);
    const g = lerp(36, 58, t);
    const b = lerp(52, 78, t);
    return {
      backgroundColor: rgbStr(r, g, b),
      color: '#e2e8f0',
      borderColor: 'rgba(148, 163, 184, 0.24)',
    };
  }

  if (clamped >= 0.08) {
    // Neutral alabaster [238, 244, 242] -> Botanical emerald [15, 118, 110]
    const r = lerp(230, 15, strength);
    const g = lerp(246, 118, strength);
    const b = lerp(242, 110, strength);
    const darkText = strength < 0.56;
    return {
      backgroundColor: rgbStr(r, g, b),
      color: darkText ? '#0d3d39' : '#f8fafc',
      borderColor: darkText ? 'rgba(15, 118, 110, 0.25)' : 'rgba(15, 118, 110, 0.5)',
    };
  }

  if (clamped <= -0.08) {
    // Soft rose [253, 236, 239] -> Editorial crimson [190, 18, 60]
    const r = lerp(253, 190, strength);
    const g = lerp(232, 24, strength);
    const b = lerp(236, 66, strength);
    const darkText = strength < 0.56;
    return {
      backgroundColor: rgbStr(r, g, b),
      color: darkText ? '#7f1232' : '#fff8f9',
      borderColor: darkText ? 'rgba(190, 18, 60, 0.24)' : 'rgba(190, 18, 60, 0.5)',
    };
  }

  // Neutral slate scale tinted subtly by weight
  const t = Math.min(1, Math.max(0, weight));
  const r = lerp(241, 206, t);
  const g = lerp(243, 214, t);
  const b = lerp(246, 224, t);
  return {
    backgroundColor: rgbStr(r, g, b),
    color: '#1e293b',
    borderColor: 'rgba(71, 85, 105, 0.22)',
  };
}

/**
 * Single-hue cell style for Term × Sentiment / Channel matrix.
 */
export function getMatrixCellStyle(value, maxVal, tone = 'neutral', theme = 'light') {
  const isDark = theme === 'dark';
  if (!value || value <= 0) {
    return isDark
      ? { backgroundColor: '#141e2e', color: '#516078' }
      : { backgroundColor: '#faf9f6', color: '#a1a8b3' };
  }
  const t = Math.min(1, Math.max(0.16, Math.sqrt(value / Math.max(1, maxVal))));
  if (isDark) {
    let target = [37, 99, 235]; // cobalt blue for channels
    let lightInk = '#dbeafe';
    if (tone === 'positive') {
      target = [16, 148, 128];
      lightInk = '#d1fae5';
    } else if (tone === 'negative') {
      target = [190, 32, 74];
      lightInk = '#ffe4e6';
    } else if (tone === 'neutral') {
      target = [71, 85, 105];
      lightInk = '#e2e8f0';
    }
    const r = lerp(24, target[0], t);
    const g = lerp(34, target[1], t);
    const b = lerp(52, target[2], t);
    return {
      backgroundColor: rgbStr(r, g, b),
      color: t >= 0.58 ? '#ffffff' : lightInk,
    };
  }

  let target = [27, 77, 122]; // cobalt for channels
  let darkInk = '#143352';
  if (tone === 'positive') {
    target = [15, 118, 110];
    darkInk = '#0b4742';
  } else if (tone === 'negative') {
    target = [190, 18, 60];
    darkInk = '#7f1232';
  } else if (tone === 'neutral') {
    target = [71, 85, 105];
    darkInk = '#1e293b';
  }
  const r = lerp(244, target[0], t);
  const g = lerp(246, target[1], t);
  const b = lerp(248, target[2], t);
  return {
    backgroundColor: rgbStr(r, g, b),
    color: t >= 0.62 ? '#ffffff' : darkInk,
  };
}

/**
 * Diverging color cell style for the 10×10 Co-Occurrence matrix.
 */
export function getCoOccurrenceStyle(count, intensity, avgScore, isDiagonal, theme = 'light') {
  const isDark = theme === 'dark';
  if (isDiagonal) {
    return isDark
      ? { backgroundColor: '#1f2b3f', color: '#cbd5e1' }
      : { backgroundColor: '#eceae1', color: '#334155' };
  }
  if (!count || count <= 0) {
    return isDark
      ? { backgroundColor: '#141e2e', color: '#475569' }
      : { backgroundColor: '#faf9f6', color: '#b4bac3' };
  }
  const clamped = Math.max(-1, Math.min(1, avgScore || 0));
  const t = Math.min(1, Math.max(0.18, intensity));
  if (isDark) {
    let target = [71, 85, 105];
    let lightInk = '#e2e8f0';
    if (clamped >= 0.08) {
      target = [16, 148, 128];
      lightInk = '#d1fae5';
    } else if (clamped <= -0.08) {
      target = [190, 32, 74];
      lightInk = '#ffe4e6';
    }
    const r = lerp(24, target[0], t);
    const g = lerp(34, target[1], t);
    const b = lerp(52, target[2], t);
    return {
      backgroundColor: rgbStr(r, g, b),
      color: t >= 0.56 ? '#ffffff' : lightInk,
    };
  }

  let target = [71, 85, 105];
  let darkInk = '#1e293b';
  if (clamped >= 0.08) {
    target = [15, 118, 110];
    darkInk = '#0b4742';
  } else if (clamped <= -0.08) {
    target = [190, 18, 60];
    darkInk = '#7f1232';
  }
  const r = lerp(245, target[0], t);
  const g = lerp(245, target[1], t);
  const b = lerp(245, target[2], t);
  return {
    backgroundColor: rgbStr(r, g, b),
    color: t >= 0.6 ? '#ffffff' : darkInk,
  };
}
