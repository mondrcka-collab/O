/* Small SVG line charts with crosshair tooltip, drawn at real pixel size. */
(function (root) {
  'use strict';
  const f1 = n => (Math.round(n * 10) / 10).toString();
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function ticks(min, max, n) {
    const span = (max - min) || 1, raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), e = raw / mag;
    const step = (e >= 7 ? 10 : e >= 3 ? 5 : e >= 1.5 ? 2 : 1) * mag;
    const out = [];
    for (let t = Math.ceil(min / step - 1e-9) * step; t <= max + 1e-9; t += step) out.push(Math.round(t / step) * step + 0);
    return out;
  }
  function interp(pts, x) {
    if (!pts.length) return null;
    if (x <= pts[0].x) return pts[0].y;
    for (let i = 1; i < pts.length; i++) {
      if (pts[i].x >= x) { const a = pts[i - 1], b = pts[i]; if (a.y == null || b.y == null) return null; const t = (x - a.x) / ((b.x - a.x) || 1); return a.y + (b.y - a.y) * t; }
    }
    return pts[pts.length - 1].y;
  }

  class LineChart {
    constructor(fig, onPick) {
      this.fig = fig; this.svg = fig.querySelector('svg'); this.tip = fig.querySelector('.tip');
      this.onPick = onPick; this.d = null; this.hx = null;
      this.ro = new ResizeObserver(() => this.draw()); this.ro.observe(fig);
      const pos = e => { const r = this.svg.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      this.svg.addEventListener('pointermove', e => { this.hx = pos(e).x; this.draw(); });
      this.svg.addEventListener('pointerleave', () => { this.hx = null; this.draw(); });
      this.svg.addEventListener('click', e => { if (this.onPick && this.sc) this.onPick(this.sc.ix(pos(e).x)); });
    }
    set(d) { this.d = d; this.draw(); }
    draw() {
      const d = this.d, svg = this.svg; if (!d) return;
      const W = this.fig.clientWidth, H = this.fig.clientHeight; if (!W || !H) return;
      const narrow = W < 420;
      const m = { l: narrow ? 40 : 50, r: 14, t: 14, b: 38 };
      if (!d.series.length || !d.series.some(s => s.pts.length)) { svg.innerHTML = ''; this.tip.hidden = true; return; }
      const xs = d.series.flatMap(s => s.pts.map(p => p.x)), ys = d.series.flatMap(s => s.pts.map(p => p.y)).filter(y => y != null && isFinite(y));
      let x0 = d.x.min != null ? d.x.min : Math.min(...xs), x1 = d.x.max != null ? d.x.max : Math.max(...xs);
      let y0 = Math.min(...ys, ...(d.y.include || [])), y1 = Math.max(...ys, ...(d.y.include || []));
      if (d.y.clamp) { y0 = Math.max(y0, d.y.clamp[0]); y1 = Math.min(y1, d.y.clamp[1]); }
      const pad = (y1 - y0) * 0.08 || 1; y0 -= pad; y1 += pad;
      if (d.y.zero && y0 > 0) y0 = 0;
      const X = x => m.l + (x - x0) / ((x1 - x0) || 1) * (W - m.l - m.r);
      const Y = y => H - m.b - (y - y0) / ((y1 - y0) || 1) * (H - m.t - m.b);
      this.sc = { ix: px => x0 + (px - m.l) / (W - m.l - m.r) * (x1 - x0) };
      const o = [];
      const yt = ticks(y0, y1, narrow ? 3 : 5), xt = ticks(x0, x1, narrow ? 4 : 7);
      for (const t of yt) o.push(`<line x1="${m.l}" x2="${W - m.r}" y1="${f1(Y(t))}" y2="${f1(Y(t))}" class="grid"/><text x="${m.l - 8}" y="${f1(Y(t) + 4)}" text-anchor="end" class="tick">${esc(d.y.fmt(t))}</text>`);
      for (const t of xt) o.push(`<text x="${f1(X(t))}" y="${H - m.b + 18}" text-anchor="middle" class="tick">${esc(d.x.fmt(t))}</text>`);
      o.push(`<line x1="${m.l}" x2="${W - m.r}" y1="${H - m.b}" y2="${H - m.b}" class="axis"/>`);
      o.push(`<text x="${W - m.r}" y="${H - 4}" text-anchor="end" class="tick">${esc(d.x.label)}</text>`);
      for (const h of d.hlines || []) { if (h.y < y0 || h.y > y1) continue; o.push(`<line x1="${m.l}" x2="${W - m.r}" y1="${f1(Y(h.y))}" y2="${f1(Y(h.y))}" class="ref"/>`); if (h.label) o.push(`<text x="${m.l + 6}" y="${f1(Y(h.y) - 6)}" class="tick">${esc(h.label)}</text>`); }
      for (const vl of d.vlines || []) { if (vl.x < x0 || vl.x > x1) continue; o.push(`<line x1="${f1(X(vl.x))}" x2="${f1(X(vl.x))}" y1="${m.t}" y2="${H - m.b}" class="${vl.cls || 'ref'}"/>`); if (vl.label) o.push(`<text x="${f1(X(vl.x) + 5)}" y="${m.t + 12}" class="tick">${esc(vl.label)}</text>`); }
      o.push(`<clipPath id="${d.id}-clip"><rect x="${m.l}" y="${m.t - 2}" width="${W - m.l - m.r}" height="${H - m.t - m.b + 4}"/></clipPath><g clip-path="url(#${d.id}-clip)">`);
      for (const s of d.series) {
        let path = '', pen = false;
        for (const p of s.pts) { if (p.y == null || !isFinite(p.y)) { pen = false; continue; } path += (pen ? 'L' : 'M') + f1(X(p.x)) + ' ' + f1(Y(Math.max(y0 - pad * 4, Math.min(y1 + pad * 4, p.y)))); pen = true; }
        o.push(`<path d="${path}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2}" stroke-linejoin="round" stroke-linecap="round" ${s.faint ? 'opacity="0.45"' : ''}/>`);
      }
      o.push('</g>');
      // end labels for up to 4 series
      if (!narrow && d.series.length > 1 && d.series.length <= 4 && d.endLabels !== false) {
        const placed = [];
        for (const s of d.series) {
          if (s.faint || !s.label) continue;
          const last = [...s.pts].reverse().find(p => p.y != null && isFinite(p.y)); if (!last) continue;
          let y = Y(Math.max(y0, Math.min(y1, last.y))) - 8;
          if (placed.some(p => Math.abs(p - y) < 16)) continue;
          placed.push(y);
          o.push(`<text x="${f1(Math.min(W - m.r, X(last.x)))}" y="${f1(Math.max(m.t + 10, y))}" text-anchor="end" class="dl">${esc(s.label)}</text>`);
        }
      }
      // hover
      if (this.hx != null && this.hx >= m.l && this.hx <= W - m.r) {
        const x = this.sc.ix(this.hx);
        o.push(`<line x1="${f1(this.hx)}" x2="${f1(this.hx)}" y1="${m.t}" y2="${H - m.b}" class="cross"/>`);
        const rows = [];
        for (const s of d.series) {
          const y = interp(s.pts, x); if (y == null || !isFinite(y)) continue;
          if (y >= y0 && y <= y1) o.push(`<circle cx="${f1(this.hx)}" cy="${f1(Y(y))}" r="4.5" fill="${s.color}" stroke="var(--bg)" stroke-width="2"/>`);
          if (!s.noTip) rows.push(`<div><i style="background:${s.color}"></i>${esc(s.name)}<b>${esc(d.y.fmtTip ? d.y.fmtTip(y) : d.y.fmt(y))}</b></div>`);
        }
        if (d.extraTip) rows.push(...d.extraTip(x).map(r => `<div><i></i>${esc(r[0])}<b>${esc(r[1])}</b></div>`));
        this.tip.innerHTML = `<div class="th">${esc(d.x.fmtTip ? d.x.fmtTip(x) : d.x.fmt(x))}</div>` + rows.join('');
        this.tip.hidden = false;
        const tw = this.tip.offsetWidth, left = this.hx + 14 + tw > W ? this.hx - 14 - tw : this.hx + 14;
        this.tip.style.left = Math.max(0, left) + 'px'; this.tip.style.top = (m.t + 4) + 'px';
      } else this.tip.hidden = true;
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.innerHTML = o.join('');
    }
  }
  root.MTB_CHART = { LineChart, esc };
})(typeof self !== 'undefined' ? self : this);
