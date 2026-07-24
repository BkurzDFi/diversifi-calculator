/* ============================================================
   DiversiFi Calculator · charts — hand-rolled SVG primitives.
   No libraries. All return SVG strings.
   ============================================================ */
window.DFI = window.DFI || {};

DFI.charts = (function () {
  const U = DFI.util;

  // series: [{name, color, values:[{x, y}], dashed?, fill?}]
  function lineChart(series, opts = {}) {
    const W = opts.width || 760, H = opts.height || 300;
    const padL = 64, padR = 16, padT = 16, padB = 34;
    const iw = W - padL - padR, ih = H - padT - padB;

    const ptsOf = (s) => (s.values || []).concat(s.band ? s.band.upper.concat(s.band.lower) : []);
    const allY = series.flatMap((s) => ptsOf(s).map((v) => v.y));
    const allX = series.flatMap((s) => ptsOf(s).map((v) => v.x));
    if (!allY.length) return '';
    const xMin = Math.min(...allX), xMax = Math.max(...allX);
    let yMin = Math.min(0, ...allY), yMax = Math.max(...allY);
    if (yMax === yMin) yMax = yMin + 1;
    yMax *= 1.06;

    const X = (x) => padL + ((x - xMin) / (xMax - xMin || 1)) * iw;
    const Y = (y) => padT + ih - ((y - yMin) / (yMax - yMin)) * ih;
    const yFmt = opts.yFmt || U.money;

    // y gridlines at ~5 nice steps
    const steps = 5;
    let grid = '';
    for (let i = 0; i <= steps; i++) {
      const v = yMin + ((yMax - yMin) * i) / steps;
      const y = Y(v);
      grid += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--line)" stroke-width="1"/>` +
        `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" class="ax">${yFmt(v)}</text>`;
    }
    // x labels: ~6 ticks
    let xlabels = '';
    const xTicks = Math.min(6, xMax - xMin);
    for (let i = 0; i <= xTicks; i++) {
      const v = Math.round(xMin + ((xMax - xMin) * i) / (xTicks || 1));
      xlabels += `<text x="${X(v)}" y="${H - 10}" text-anchor="middle" class="ax">${v}</text>`;
    }

    let paths = '';
    for (const s of series) {
      // Uncertainty band: shaded polygon between s.band.upper and s.band.lower.
      if (s.band) {
        const up = s.band.upper.map((v) => `${X(v.x).toFixed(1)},${Y(v.y).toFixed(1)}`);
        const lo = s.band.lower.slice().reverse().map((v) => `${X(v.x).toFixed(1)},${Y(v.y).toFixed(1)}`);
        paths += `<path d="M${up.join(' L')} L${lo.join(' L')} Z" fill="${s.color}" opacity="0.13"/>`;
      }
      if (!s.values || !s.values.length) continue;
      const pts = s.values.map((v) => `${X(v.x).toFixed(1)},${Y(v.y).toFixed(1)}`);
      if (s.fill) {
        const area = `M${X(s.values[0].x).toFixed(1)},${Y(0).toFixed(1)} L` + pts.join(' L') +
          ` L${X(s.values[s.values.length - 1].x).toFixed(1)},${Y(0).toFixed(1)} Z`;
        paths += `<path d="${area}" fill="${s.color}" opacity="0.08"/>`;
      }
      paths += `<path d="M${pts.join(' L')}" fill="none" stroke="${s.color}" stroke-width="2.5"` +
        (s.dashed ? ' stroke-dasharray="6 5"' : '') + ' stroke-linejoin="round"/>';
      // direct label at line end unless the caller wants a cleaner legend.
      if (opts.endLabels !== false) {
        const lastV = s.values[s.values.length - 1];
        const labelDx = opts.labelDx && opts.labelDx[s.name] != null ? opts.labelDx[s.name] : -4;
        const labelDy = opts.labelDy && opts.labelDy[s.name] != null ? opts.labelDy[s.name] : -8;
        paths += `<text x="${X(lastV.x) + labelDx}" y="${Y(lastV.y) + labelDy}" text-anchor="end" class="slab" fill="${s.color}">${s.name}</text>`;
      }
    }

    return `<svg viewBox="0 0 ${W} ${H}" class="chart-svg" role="img">${grid}${xlabels}${paths}</svg>`;
  }

  // slices: [{label, value, color}]
  function donut(slices, opts = {}) {
    const size = opts.size || 168, r = size / 2 - 6, cx = size / 2, cy = size / 2;
    const total = U.sum(slices, (s) => s.value);
    if (total <= 0) return '';
    let a0 = -Math.PI / 2, paths = '';
    for (const s of slices) {
      if (s.value <= 0) continue;
      const a1 = a0 + (s.value / total) * Math.PI * 2;
      const large = a1 - a0 > Math.PI ? 1 : 0;
      const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
      const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
      if (s.value / total > 0.999) {
        paths += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="22"/>`;
      } else {
        paths += `<path d="M${x0.toFixed(1)},${y0.toFixed(1)} A${r},${r} 0 ${large} 1 ${x1.toFixed(1)},${y1.toFixed(1)}"` +
          ` fill="none" stroke="${s.color}" stroke-width="22"/>`;
      }
      a0 = a1;
    }
    const label = opts.centerLabel ? `<text x="${cx}" y="${cy - 2}" text-anchor="middle" class="dnum">${opts.centerLabel}</text>` +
      `<text x="${cx}" y="${cy + 15}" text-anchor="middle" class="dsub">${opts.centerSub || ''}</text>` : '';
    return `<svg viewBox="0 0 ${size} ${size}" class="donut-svg" role="img">${paths}${label}</svg>`;
  }

  // Horizontal bar rows rendered as HTML (CSS-based): [{label, value, color, text}]
  function barRows(rows, opts = {}) {
    const max = Math.max(...rows.map((r) => Math.abs(r.value)), 1);
    return rows.map((r) => {
      const w = U.clamp((Math.abs(r.value) / max) * 100, r.value !== 0 ? 3 : 0, 100);
      return `<div class="brow"><div class="blab">${U.esc(r.label)}</div>` +
        `<div class="btrack"><div class="bfill" style="width:${w}%;background:${r.color}"></div></div>` +
        `<div class="bmeta"><div class="bval">${r.text != null ? r.text : U.money(r.value)}</div>` +
        `${r.sub ? `<div class="bsub">${U.esc(r.sub)}</div>` : ''}</div></div>`;
    }).join('');
  }

  // One horizontal stacked bar: segs [{label, value, color}]
  function stackedBar(segs, opts = {}) {
    const total = U.sum(segs, (s) => Math.max(s.value, 0));
    if (total <= 0) return '';
    const bar = segs.filter((s) => s.value > 0).map((s) =>
      `<span style="width:${(s.value / total) * 100}%;background:${s.color}" title="${U.esc(s.label)}: ${U.money(s.value)}"></span>`
    ).join('');
    const legend = segs.filter((s) => s.value > 0).map((s) =>
      `<span class="lg"><i style="background:${s.color}"></i>${U.esc(s.label)} <b>${U.money(s.value)}</b></span>`
    ).join('');
    return `<div class="stacked">${bar}</div><div class="stacked-legend">${legend}</div>`;
  }

  return { lineChart, donut, barRows, stackedBar };
})();
