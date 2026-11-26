/* Side-elevation drawing of the bike (SVG string), with edit handles and photo overlay. */
(function (root) {
  'use strict';
  const E = root.MTB;
  const v = E.v, apply = E.apply;

  function hull(pts) {
    const p = pts.slice().sort((a, b) => a.x - b.x || a.y - b.y);
    if (p.length < 3) return p;
    const cr = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const lo = [], up = [];
    for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  const f1 = n => (Math.round(n * 10) / 10).toString();

  // world bounds (ground coords) used to fit the view; computed once per bike/analysis
  function bounds(bike, gr, Ra, Fa, withCom) {
    const ht = gr.to(E.headTop(bike)), ra = gr.to(Ra), fa = gr.to(Fa);
    const sta = bike.frame.sta * E.DEG;
    const saddle = gr.to(v(-Math.cos(sta) * (+bike.frame.st + 230), Math.sin(sta) * (+bike.frame.st + 230)));
    let ymax = Math.max(ht.y, gr.to(E.cockpit(bike).bar).y + 40, saddle.y + 40, ra.y + gr.Rr, fa.y + gr.Rf) + 40;
    if (withCom) ymax = Math.max(ymax, +bike.rider.com + 60);
    return { x0: ra.x - gr.Rr - 50, x1: fa.x + gr.Rf + 50, y0: -60, y1: ymax };
  }

  function viewport(b, W, H) {
    const k = Math.min(W / (b.x1 - b.x0), H / (b.y1 - b.y0));
    const ox = (W - (b.x1 - b.x0) * k) / 2, oy = (H - (b.y1 - b.y0) * k) / 2;
    const S = p => v((p.x - b.x0) * k + ox, H - ((p.y - b.y0) * k + oy));
    const inv = s => v((s.x - ox) / k + b.x0, (H - s.y - oy) / k + b.y0);
    return { k, S, inv };
  }

  // the drawing
  function render(svg, o) {
    const W = svg.clientWidth || 800, H = svg.clientHeight || 500;
    const { bike, m, st, gr, vb } = o;
    const vp = viewport(vb, W, H), k = vp.k;
    const S = p => vp.S(gr.to(p));          // frame coords -> screen
    const SG = p => vp.S(p);                // ground coords -> screen
    const pt = p => { const s = S(p); return f1(s.x) + ',' + f1(s.y); };
    const sw = mm => f1(Math.max(1, mm * k));
    const out = [];
    const T = st.T, at = (body, p) => apply(T[body], p);
    const fk = E.forkPoints(bike, o.s);
    const Ra = st.axle, Fa = fk.axle;
    const sta = bike.frame.sta * E.DEG, stDir = v(-Math.cos(sta), Math.sin(sta));
    const stTop = E.mul(stDir, +bike.frame.st);

    // ground
    const g0 = SG(v(vb.x0 - 2000, 0)), g1 = SG(v(vb.x1 + 2000, 0));
    out.push(`<rect x="0" y="${f1(g0.y)}" width="${W}" height="${f1(H - g0.y + 2)}" fill="var(--plane)"/>`);
    out.push(`<line x1="0" y1="${f1(g0.y)}" x2="${W}" y2="${f1(g1.y)}" stroke="var(--ink)" stroke-width="1.5"/>`);

    // photo overlay
    if (o.photo && o.photo.src && o.photoOn) {
      const ph = o.photo, F = (u, w) => { const x = ph.ox + ph.s * (Math.cos(ph.th) * u + Math.sin(ph.th) * w), y = ph.oy + ph.s * (Math.sin(ph.th) * u - Math.cos(ph.th) * w); return S(v(x, y)); };
      const p0 = F(0, 0), px = F(1, 0), py = F(0, 1);
      const mtx = [px.x - p0.x, px.y - p0.y, py.x - p0.x, py.y - p0.y, p0.x, p0.y].map(f1).join(' ');
      const flip = ph.flip ? `transform="translate(${ph.w} 0) scale(-1 1)"` : '';
      out.push(`<g transform="matrix(${mtx})" opacity="${ph.opacity}"><image href="${ph.src}" width="${ph.w}" height="${ph.h}" ${flip}/></g>`);
    }

    // axle path (frame-fixed curve)
    if (o.layers.path && o.res && o.res.rk && o.res.rk.samples) {
      const d = o.res.rk.samples.filter((_, i) => i % 2 === 0).map(s => pt(s.st.axle)).join(' ');
      out.push(`<polyline points="${d}" fill="none" stroke="var(--rear)" stroke-width="2" stroke-linecap="round"/>`);
    }

    // wheels
    const wheel = (c, R, rotor, cls) => {
      const s = S(c);
      out.push(`<g class="${cls}">`);
      out.push(`<circle cx="${f1(s.x)}" cy="${f1(s.y)}" r="${f1((R - 29) * k)}" fill="none" stroke="var(--tire)" stroke-width="${sw(58)}"/>`);
      out.push(`<circle cx="${f1(s.x)}" cy="${f1(s.y)}" r="${f1((R - 64) * k)}" fill="none" stroke="var(--ink2)" stroke-width="${sw(10)}"/>`);
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + 0.13; const e = v(s.x + Math.cos(a) * (R - 68) * k, s.y + Math.sin(a) * (R - 68) * k); out.push(`<line x1="${f1(s.x)}" y1="${f1(s.y)}" x2="${f1(e.x)}" y2="${f1(e.y)}" stroke="var(--line)" stroke-width="1"/>`); }
      out.push(`<circle cx="${f1(s.x)}" cy="${f1(s.y)}" r="${f1(rotor * k)}" fill="none" stroke="var(--ink2)" stroke-width="${sw(6)}"/>`);
      out.push(`<circle cx="${f1(s.x)}" cy="${f1(s.y)}" r="${f1(Math.max(3, 22 * k))}" fill="var(--bg)" stroke="var(--ink)" stroke-width="1.5"/>`);
      out.push('</g>');
    };
    wheel(Ra, gr.Rr, 90, 'wr');
    wheel(Fa, gr.Rf, 100, 'wf');

    // drivetrain
    if (o.layers.chain) {
      const ch = E.chain(bike, Ra);
      const ring = S(v(0, 0)), cog = S(Ra);
      out.push(`<circle cx="${f1(ring.x)}" cy="${f1(ring.y)}" r="${f1(ch.rr * k)}" fill="none" stroke="var(--ink)" stroke-width="${sw(5)}"/>`);
      out.push(`<circle cx="${f1(cog.x)}" cy="${f1(cog.y)}" r="${f1(ch.rc * k)}" fill="none" stroke="var(--ink)" stroke-width="${sw(4)}"/>`);
      if (ch.idler) { const id = S(ch.idler); out.push(`<circle cx="${f1(id.x)}" cy="${f1(id.y)}" r="${f1(ch.ri * k)}" fill="var(--bg)" stroke="var(--ink)" stroke-width="${sw(5)}"/>`); }
      for (const sg of ch.segs) { const a = S(sg.p1), b = S(sg.p2); out.push(`<line x1="${f1(a.x)}" y1="${f1(a.y)}" x2="${f1(b.x)}" y2="${f1(b.y)}" stroke="var(--ink)" stroke-width="${sw(7)}" stroke-linecap="round"/>`); }
    }

    // main frame
    const tube = (a, b, mm, col) => out.push(`<line x1="${S(a).x.toFixed(1)}" y1="${S(a).y.toFixed(1)}" x2="${S(b).x.toFixed(1)}" y2="${S(b).y.toFixed(1)}" stroke="${col || 'var(--frame)'}" stroke-width="${sw(mm)}" stroke-linecap="round"/>`);
    const ttEnd = E.mul(stDir, +bike.frame.st * 0.86);
    const htT = fk.htTop, htB = fk.htBottom;
    tube(E.add(htT, E.mul(fk.d, 18)), ttEnd, 38);
    tube(E.add(htB, E.mul(fk.d, -14)), v(0, 0), 48);
    tube(v(0, 0), stTop, 36);
    const post = E.mul(stDir, +bike.frame.st + 210);
    tube(stTop, post, 26, 'var(--ink2)');
    const sa = S(post), sDir = v(Math.cos(gr.beta), -Math.sin(gr.beta));
    out.push(`<line x1="${f1(sa.x - 150 * k)}" y1="${f1(sa.y - 14 * k)}" x2="${f1(sa.x + 110 * k)}" y2="${f1(sa.y - 14 * k)}" stroke="var(--frame)" stroke-width="${sw(34)}" stroke-linecap="round"/>`);
    void sDir;
    // frame plates to frame pivots
    const nearestOnFrame = p => {
      const segs = [[v(0, 0), stTop], [v(0, 0), E.add(htB, E.mul(fk.d, -14))]];
      let best = v(0, 0), bd = Infinity;
      for (const [a, b] of segs) {
        const ab = E.sub(b, a), t = Math.max(0, Math.min(1, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y) / (ab.x * ab.x + ab.y * ab.y)));
        const q = E.add(a, E.mul(ab, t)), d = E.dist(p, q);
        if (d < bd) { bd = d; best = q; }
      }
      return best;
    };
    const framePts = [m.A];
    if (m.type === 'fourbar') framePts.push(m.D);
    if (m.s1.body === 'frame') framePts.push(m.s1.p);
    if (m.s2.body === 'frame') framePts.push(m.s2.p);
    if (m.six) framePts.push(m.E);
    if (bike.drivetrain.idler && bike.drivetrain.idler.on) framePts.push(E.P(bike.drivetrain.idler.p));
    for (const p of framePts) tube(p, nearestOnFrame(p), 30);
    const bb = S(v(0, 0));
    out.push(`<circle cx="${f1(bb.x)}" cy="${f1(bb.y)}" r="${f1(26 * k)}" fill="var(--frame)"/>`);

    // fork
    const seal = E.add(Fa, E.mul(fk.d, -(+bike.fork.a2c - +bike.fork.travel - 25)));
    tube(fk.crown, fk.htTop, 30, 'var(--front)');
    tube(fk.crown, fk.crownFwd, 40, 'var(--front)');
    tube(fk.crownFwd, Fa, 34, 'var(--stanchion)');
    tube(seal, Fa, 50, 'var(--front)');
    tube(htT, htB, 52);
    // cockpit: spacers, stem, bar
    {
      const ck = E.cockpit(bike);
      tube(htT, ck.top, 40, 'var(--ink2)');
      tube(ck.top, ck.capTop, 44, 'var(--frame)');
      tube(ck.stemC, ck.clamp, 36, 'var(--frame)');
      tube(ck.clamp, ck.bar, 26, 'var(--frame)');
      const b = S(ck.bar);
      out.push(`<circle cx="${f1(b.x)}" cy="${f1(b.y)}" r="${f1(Math.max(3, 18 * k))}" fill="var(--frame)" stroke="var(--bg)" stroke-width="1.5"/>`);
    }
    if (o.res && o.res.sag) {
      const ds = Math.max(0, o.res.sag.front.s - o.s), ring = E.add(seal, E.mul(fk.d, -ds));
      const a = S(E.add(ring, E.mul(fk.n, 20))), b = S(E.add(ring, E.mul(fk.n, -20)));
      out.push(`<line x1="${f1(a.x)}" y1="${f1(a.y)}" x2="${f1(b.x)}" y2="${f1(b.y)}" stroke="var(--rear)" stroke-width="${sw(9)}" stroke-linecap="round"/>`);
    }

    // rear moving bodies
    const bodies = {};
    const addPt = (b, p) => { (bodies[b] = bodies[b] || []).push(p); };
    addPt('l1', at('l1', m.A));
    if (m.type === 'fourbar') {
      addPt('l1', at('l1', m.B)); addPt('cp', at('cp', m.B)); addPt('cp', at('cp', m.C));
      addPt('l2', at('l2', m.D)); addPt('l2', at('l2', m.C));
    }
    addPt(m.axleOn, Ra);
    if (m.s1.body !== 'frame') addPt(m.s1.body, st.s1);
    if (m.s2.body !== 'frame') addPt(m.s2.body, st.s2);
    if (m.six) { addPt(m.gBody, st.G); addPt('r2', m.E); addPt('r2', st.F); addPt('l3', st.G); addPt('l3', st.F); }
    const bodyCol = { l1: 'var(--rear)', cp: 'var(--rear2)', l2: 'var(--rear)', r2: 'var(--rear2)', l3: 'var(--rear)' };
    const bodyW = { l1: 34, cp: 26, l2: 30, r2: 26, l3: 18 };
    for (const b of ['cp', 'l1', 'l3', 'r2', 'l2']) {
      if (!bodies[b]) continue;
      const hp = hull(bodies[b]);
      if (hp.length >= 3) out.push(`<polygon points="${hp.map(pt).join(' ')}" fill="${bodyCol[b]}" stroke="${bodyCol[b]}" stroke-width="${sw(bodyW[b])}" stroke-linejoin="round" opacity="0.96"/>`);
      else if (hp.length === 2) tube(hp[0], hp[1], bodyW[b], bodyCol[b]);
    }

    // shock
    {
      const e1 = st.s1, e2 = st.s2, u = E.mul(E.sub(e2, e1), 1 / Math.max(1e-6, E.dist(e1, e2)));
      const e2e = +bike.shock.e2e, stroke = +bike.shock.stroke, body = Math.max(40, e2e - stroke - 14);
      const x = o.res && o.res.rk ? e2e - E.dist(e1, e2) : 0;
      const bodyEnd = E.add(e1, E.mul(u, body));
      const coil = bike.shock.spring.type === 'coil';
      tube(e1, e2, 30, 'var(--bg)');
      tube(E.add(e1, E.mul(u, 10)), bodyEnd, (coil ? 30 : 56) + 14, 'var(--bg)');
      tube(bodyEnd, e2, 15, 'var(--stanchion)');
      tube(E.add(e1, E.mul(u, 14)), bodyEnd, coil ? 30 : 56, 'var(--shock)');
      if (coil) {
        const n = v(-u.y, u.x), turns = 9, L = E.dist(bodyEnd, e2) - 18, p0 = E.add(E.add(e1, E.mul(u, body * 0.35)), v(0, 0));
        const span = (body * 0.65) + L, pts = [];
        for (let i = 0; i <= turns * 2; i++) { const t = i / (turns * 2); pts.push(E.add(E.add(p0, E.mul(u, span * t)), E.mul(n, (i % 2 ? 1 : -1) * 30))); }
        out.push(`<polyline points="${pts.map(pt).join(' ')}" fill="none" stroke="var(--rear)" stroke-width="${sw(9)}" stroke-linejoin="round"/>`);
      }
      if (o.res && o.res.sag) {
        const ds = Math.max(0, o.res.sag.rear.x - x), ring = E.add(bodyEnd, E.mul(u, ds)), n = v(-u.y, u.x);
        const a = S(E.add(ring, E.mul(n, 12))), b = S(E.add(ring, E.mul(n, -12)));
        out.push(`<line x1="${f1(a.x)}" y1="${f1(a.y)}" x2="${f1(b.x)}" y2="${f1(b.y)}" stroke="var(--rear)" stroke-width="${sw(8)}" stroke-linecap="round"/>`);
      }
      for (const e of [e1, e2]) { const s = S(e); out.push(`<circle cx="${f1(s.x)}" cy="${f1(s.y)}" r="${f1(Math.max(3, 11 * k))}" fill="var(--bg)" stroke="var(--ink)" stroke-width="1.5"/>`); }
    }

    // pivots
    const piv = [m.A];
    if (m.type === 'fourbar') piv.push(st.B, st.C, m.D);
    if (m.six) piv.push(m.E, st.F, st.G);
    for (const p of piv) { const s = S(p); out.push(`<circle cx="${f1(s.x)}" cy="${f1(s.y)}" r="${f1(Math.max(3.5, 12 * k))}" fill="var(--bg)" stroke="var(--ink)" stroke-width="2"/>`); }

    // construction: IC, anti-squat, anti-rise
    const labels = [];
    if (o.layers.cons && o.antis) {
      const an = o.antis, rc = an.rc, fc = an.fc, h = +bike.rider.com;
      const line = (a, b, col, w, dash) => { const A = SG(a), B = SG(b); out.push(`<line x1="${f1(A.x)}" y1="${f1(A.y)}" x2="${f1(B.x)}" y2="${f1(B.y)}" stroke="${col}" stroke-width="${w}" ${dash ? `stroke-dasharray="${dash}"` : ''} stroke-linecap="round"/>`); };
      // front vertical & CoM height
      line(v(fc.x, 0), v(fc.x, Math.max(h, an.hAS || 0, an.hAR || 0) + 40), 'var(--ink2)', 1, '3 4');
      line(v(fc.x - 60, h), v(fc.x + 60, h), 'var(--ink)', 1.5);
      labels.push({ p: SG(v(fc.x + 8, h)), t: 'ťažisko ' + h + ' mm', a: 'start', dy: 18 });
      const hb = +bike.rider.comBrake;
      if (hb && Math.abs(hb - h) > 20) { line(v(fc.x - 40, hb), v(fc.x + 40, hb), 'var(--aqua)', 1.5); labels.push({ p: SG(v(fc.x + 8, hb)), t: 'pri brzdení ' + hb + ' mm', a: 'start', dy: 18 }); }
      // link lines to the IC
      const icG = an.icG;
      if (m.type === 'fourbar' && m.axleOn === 'cp' && icG) {
        const A = gr.to(m.A), B = gr.to(st.B), D = gr.to(m.D), C = gr.to(st.C);
        line(A, icG, 'var(--ink2)', 1, '4 4'); line(D, icG, 'var(--ink2)', 1, '4 4');
        void B; void C;
      }
      // chain force line to Q
      const ch = an.chain, cp1 = gr.to(ch.force.p1);
      if (an.Q) { line(cp1, an.Q, 'var(--ink2)', 1, '2 3'); line(gr.to(Ra), an.Q, 'var(--ink2)', 1, '2 3'); }
      // squat line
      if (an.hAS != null) { line(rc, v(fc.x, an.hAS), 'var(--rear)', 2); labels.push({ p: SG(v(fc.x - 12, an.hAS)), t: 'anti-squat ' + Math.round(an.as) + ' %', a: 'end', dy: an.hAS > (an.hAR || -1e9) ? -8 : 18 }); }
      if (an.hAR != null) { line(rc, v(fc.x, an.hAR), 'var(--aqua)', 2); labels.push({ p: SG(v(fc.x - 12, an.hAR)), t: 'anti-rise ' + Math.round(an.ar) + ' %', a: 'end', dy: an.hAR >= (an.hAS || -1e9) ? -8 : 18 }); }
      if (icG && Math.abs(icG.x) < 5000 && icG.y > -1000 && icG.y < 3000) {
        const s = SG(icG); out.push(`<circle cx="${f1(s.x)}" cy="${f1(s.y)}" r="5" fill="var(--ink)" stroke="var(--bg)" stroke-width="2"/>`);
        labels.push({ p: v(s.x + 8, s.y - 8), t: 'IC', a: 'start' });
      }
    }

    // rider load: centre of mass + wheel loads
    if (o.layers.com && o.res && o.res.loads) {
      const rc = gr.to(gr.rearContact), fc = gr.to(gr.frontContact), h = +bike.rider.com, rp = bike.rider.rearPct / 100;
      const cx = rc.x + (fc.x - rc.x) * (1 - rp), c = SG(v(cx, h)), r = 15;
      out.push(`<circle cx="${f1(c.x)}" cy="${f1(c.y)}" r="${r}" fill="var(--bg)" stroke="var(--ink)" stroke-width="2"/>`);
      out.push(`<path d="M${f1(c.x)} ${f1(c.y)}h${r}a${r} ${r} 0 0 1 ${-r} ${r}zM${f1(c.x)} ${f1(c.y)}h${-r}a${r} ${r} 0 0 1 ${r} ${-r}z" fill="var(--ink)"/>`);
      const kg = (+bike.rider.mass + +bike.rider.gear + +bike.rider.bikeMass);
      labels.push({ p: v(c.x + 22, c.y + 5), t: Math.round(kg) + ' kg', a: 'start' });
      const arrow = (p, pct) => { const a = SG(p); const len = 26 + 50 * pct; out.push(`<line x1="${f1(a.x)}" y1="${f1(a.y + 6)}" x2="${f1(a.x)}" y2="${f1(a.y + 6 + len)}" stroke="var(--ink)" stroke-width="2"/><path d="M${f1(a.x)} ${f1(a.y + 2)}l-6 10h12z" fill="var(--ink)"/>`); labels.push({ p: v(a.x + 8, a.y + 6 + len), t: Math.round(pct * 100) + ' %', a: 'start' }); };
      arrow(v(rc.x, 0), rp); arrow(v(fc.x, 0), 1 - rp);
    }

    for (const l of labels) { const tw = l.t.length * 7.2; if (l.a === 'start') l.p.x = Math.min(l.p.x, W - 4 - tw); else l.p.x = Math.max(l.p.x, 4 + tw); }
    for (const l of labels) out.push(`<text x="${f1(Math.max(4, Math.min(W - 4, l.p.x)))}" y="${f1(Math.max(16, Math.min(H - 6, l.p.y + (l.dy || 0))))}" text-anchor="${l.a}" class="dl">${l.t}</text>`);

    // edit handles
    const handles = [];
    if (o.edit) {
      const HD = (id, p, lab) => { const s = S(p); handles.push({ id, s }); out.push(`<g class="handle" data-id="${id}" tabindex="0" role="button" aria-label="${lab}"><circle cx="${f1(s.x)}" cy="${f1(s.y)}" r="15" class="hit"/><circle cx="${f1(s.x)}" cy="${f1(s.y)}" r="7" class="dot"/><text x="${f1(s.x + 12)}" y="${f1(s.y - 12)}" class="hl">${lab}</text></g>`); };
      HD('axle', Ra, 'Os');
      HD('A', m.A, 'A');
      if (m.type === 'fourbar') { HD('B', st.B, 'B'); HD('C', st.C, 'C'); HD('D', m.D, 'D'); }
      HD('s1', st.s1, 'T1'); HD('s2', st.s2, 'T2');
      if (m.six) { HD('E', m.E, 'E'); HD('F', st.F, 'F'); HD('G', st.G, 'G'); }
      if (bike.drivetrain.idler && bike.drivetrain.idler.on) HD('idler', E.P(bike.drivetrain.idler.p), 'Kladka');
      if (o.aligning) out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="transparent" class="aligncatch"/>`);
    }
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = out.join('');
    const invFrame = s => { const g = vp.inv(s); const c = Math.cos(gr.beta), sn = Math.sin(gr.beta), y = g.y - gr.bbh; return v(g.x * c - y * sn, g.x * sn + y * c); };
    return { handles, invFrame };
  }

  root.MTB_DRAW = { render, bounds };
})(typeof self !== 'undefined' ? self : this);
