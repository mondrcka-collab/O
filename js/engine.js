/* MTB suspension engine: linkage kinematics, chain forces, springs, sag.
 * Coordinates: mm, origin in the BB centre, x forward (toward the front wheel), y up.
 * All linkage points are entered in the "reference" (as drawn / stock) position.
 * Works in the browser (window.MTB) and in Node (module.exports).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MTB = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DEG = Math.PI / 180;
  const GRAV = 9.80665;
  const PATM = 0.101325;      // MPa (N/mm2)
  const PSI = 0.00689476;     // MPa per psi
  const LBIN = 0.175127;      // N/mm per lb/in
  const CHAIN_PITCH = 12.7;   // mm

  /* ---------- vectors & rigid transforms ---------- */
  const v = (x, y) => ({ x, y });
  const P = a => v(+a[0], +a[1]);
  const add = (a, b) => v(a.x + b.x, a.y + b.y);
  const sub = (a, b) => v(a.x - b.x, a.y - b.y);
  const mul = (a, k) => v(a.x * k, a.y * k);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const ID = { c: 1, s: 0, tx: 0, ty: 0 };
  const apply = (T, p) => v(T.c * p.x - T.s * p.y + T.tx, T.s * p.x + T.c * p.y + T.ty);
  function rotAbout(o, ang) {
    const c = Math.cos(ang), s = Math.sin(ang);
    return { c, s, tx: o.x - (c * o.x - s * o.y), ty: o.y - (s * o.x + c * o.y) };
  }
  // rigid transform that maps p0->p1 and the direction p0q0 -> p1q1
  function fromTwo(p0, q0, p1, q1) {
    const a = Math.atan2(q1.y - p1.y, q1.x - p1.x) - Math.atan2(q0.y - p0.y, q0.x - p0.x);
    const c = Math.cos(a), s = Math.sin(a);
    return { c, s, tx: p1.x - (c * p0.x - s * p0.y), ty: p1.y - (s * p0.x + c * p0.y) };
  }
  function circles(c1, r1, c2, r2, hint) {
    const d = dist(c1, c2);
    if (d < 1e-9 || d > r1 + r2 || d < Math.abs(r1 - r2)) return null;
    const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
    const ex = (c2.x - c1.x) / d, ey = (c2.y - c1.y) / d;
    const mx = c1.x + a * ex, my = c1.y + a * ey;
    const s1 = v(mx - h * ey, my + h * ex), s2 = v(mx + h * ey, my - h * ex);
    return dist(s1, hint) <= dist(s2, hint) ? s1 : s2;
  }
  // homogeneous helpers (lines / points at infinity)
  const H = p => [p.x, p.y, 1];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const lineThrough = (p, q) => cross(H(p), H(q));
  const fromH = h => (Math.abs(h[2]) < 1e-9 ? null : v(h[0] / h[2], h[1] / h[2]));

  /* ---------- sprockets & wheels ---------- */
  const sprocketR = teeth => CHAIN_PITCH / (2 * Math.sin(Math.PI / Math.max(3, teeth)));
  const unwrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a <= -Math.PI) a += 2 * Math.PI; return a; };

  /* ---------- bike model ---------- */
  function rearAxle0(bike) {
    const f = bike.frame;
    const cs = Math.max(+f.cs, Math.abs(+f.bbDrop) + 1);
    return v(-Math.sqrt(cs * cs - f.bbDrop * f.bbDrop), +f.bbDrop);
  }
  function headTop(bike) { return v(+bike.frame.reach, +bike.frame.stack); }
  function steer(ha) { return { d: v(Math.cos(ha), -Math.sin(ha)), n: v(Math.sin(ha), Math.cos(ha)) }; }
  // distance along the steering axis from the head-tube top to the fork crown, derived so that the
  // manufacturer geometry is exactly level with the reference fork and reference wheels
  function crownT(bike) {
    const f = bike.frame, ha = f.ha * DEG;
    const yAxle = +f.bbDrop + (+f.refFront - +f.refRear);
    return (+f.stack + +f.refOffset * Math.cos(ha) - yAxle) / Math.sin(ha) - +f.refA2C;
  }
  function frontAxle(bike, s) {
    const st = steer(bike.frame.ha * DEG), k = bike.fork;
    return add(add(headTop(bike), mul(st.d, crownT(bike) + +k.a2c - s)), mul(st.n, +k.offset));
  }
  function forkPoints(bike, s) {
    const f = bike.frame, k = bike.fork, st = steer(f.ha * DEG), tc = crownT(bike);
    const htBottom = add(headTop(bike), mul(st.d, Math.min(+f.ht, tc - 4)));
    const crown = add(headTop(bike), mul(st.d, tc));
    const crownFwd = add(crown, mul(st.n, +k.offset));
    const axle = frontAxle(bike, s);
    const lowerTop = add(crown, mul(st.d, +k.a2c - +k.travel - 25 - s));
    return { htTop: headTop(bike), htBottom, crown, crownFwd, axle, lowerTop, d: st.d, n: st.n, tc };
  }

  // stem + handlebar (frame coords): steerer top, stem clamp centre, bar centre
  function cockpit(bike) {
    const f = bike.frame, c = bike.cockpit || {}, ha = f.ha * DEG;
    const up = v(-Math.cos(ha), Math.sin(ha)), fwd = v(Math.sin(ha), Math.cos(ha));
    const top = add(headTop(bike), mul(up, (+c.headset || 0) + (+c.spacers || 0)));
    const stemC = add(top, mul(up, (+c.stemStack || 40) / 2));
    const a = (+c.stemAngle || 0) * DEG, dir = v(fwd.x * Math.cos(a) - fwd.y * Math.sin(a), fwd.x * Math.sin(a) + fwd.y * Math.cos(a));
    const clamp = add(stemC, mul(dir, +c.stemLen || 0));
    const bar = add(clamp, v(0, +c.barRise || 0));
    const capTop = add(top, mul(up, (+c.stemStack || 40) + 5));
    return { top, stemC, clamp, bar, capTop, up };
  }

  const BODY_NAMES = { frame: 'Rám', l1: 'Spodné rameno', cp: 'Spojka / zadná stavba', l2: 'Vahadlo (rocker)', r2: 'Vahadlo 2', l3: 'Tiahlo' };

  function model(bike) {
    const L = bike.linkage, pt = L.points;
    const m = {
      type: L.type === 'single' ? 'single' : 'fourbar',
      axle: rearAxle0(bike),
      A: P(pt.A), B: P(pt.B), C: P(pt.C), D: P(pt.D),
      axleOn: L.type === 'single' ? 'l1' : (L.axleOn || 'cp'),
      caliperOn: L.type === 'single' ? 'l1' : (L.caliperOn || L.axleOn || 'cp'),
      s1: L.alt && L.alt.on ? { body: L.alt.body || L.shock1.body, p: P(L.alt.p) } : { body: L.shock1.body, p: P(L.shock1.p) },
      s2: { body: L.shock2.body, p: P(L.shock2.p) },
      six: !!(L.six && L.six.on),
    };
    if (m.type === 'single') { m.s1.body = mapSingle(m.s1.body); m.s2.body = mapSingle(m.s2.body); }
    m.lBC = dist(m.B, m.C); m.lDC = dist(m.D, m.C);
    if (m.six) {
      m.E = P(L.six.E); m.F = P(L.six.F); m.G = P(L.six.G);
      m.gBody = m.type === 'single' ? 'l1' : (L.six.gBody || 'cp');
      m.lEF = dist(m.E, m.F); m.lGF = dist(m.G, m.F);
    } else {
      if (m.s1.body === 'r2' || m.s1.body === 'l3') m.s1.body = 'frame';
      if (m.s2.body === 'r2' || m.s2.body === 'l3') m.s2.body = 'l2';
    }
    return m;
  }
  function mapSingle(b) { return b === 'frame' ? 'frame' : (b === 'r2' || b === 'l3') ? b : 'l1'; }

  function solve(m, phi, prev) {
    const T = { frame: ID }, st = { phi };
    T.l1 = rotAbout(m.A, phi);
    if (m.type === 'fourbar') {
      const B = apply(T.l1, m.B);
      const C = circles(m.D, m.lDC, B, m.lBC, prev ? prev.C : m.C);
      if (!C) return null;
      T.cp = fromTwo(m.B, m.C, B, C);
      T.l2 = fromTwo(m.D, m.C, m.D, C);
      st.B = B; st.C = C;
    } else {
      T.cp = T.l1; T.l2 = T.l1; st.B = apply(T.l1, m.B); st.C = st.B;
    }
    if (m.six) {
      const Gp = apply(T[m.gBody], m.G);
      const F = circles(m.E, m.lEF, Gp, m.lGF, prev ? prev.F : m.F);
      if (!F) return null;
      T.r2 = fromTwo(m.E, m.F, m.E, F);
      T.l3 = fromTwo(m.G, m.F, Gp, F);
      st.F = F; st.G = Gp;
    }
    st.T = T;
    st.axle = apply(T[m.axleOn], m.axle);
    st.s1 = apply(T[m.s1.body], m.s1.p);
    st.s2 = apply(T[m.s2.body], m.s2.p);
    st.shockLen = dist(st.s1, st.s2);
    return st;
  }

  // instant centre of a body relative to the frame (homogeneous; may be at infinity)
  function icH(m, st, body) {
    if (m.type === 'single' || body === 'l1') return H(m.A);
    if (body === 'l2') return H(m.D);
    return cross(lineThrough(m.A, st.B), lineThrough(m.D, st.C));
  }

  /* ---------- chain path (all sprockets wrapped clockwise, drive side view) ---------- */
  function tangent(c1, r1, c2, r2) {
    const D = sub(c2, c1), d = Math.hypot(D.x, D.y);
    const k = Math.max(-1, Math.min(1, (r1 - r2) / d));
    const psi = Math.atan2(D.y, D.x) + Math.acos(k);
    const n = v(Math.cos(psi), Math.sin(psi));
    return { psi, p1: add(c1, mul(n, r1)), p2: add(c2, mul(n, r2)), L: Math.sqrt(Math.max(0, d * d - (r1 - r2) * (r1 - r2))) };
  }
  function chain(bike, axle, cogTeeth) {
    const dt = bike.drivetrain, rr = sprocketR(dt.ring), rc = sprocketR(cogTeeth || dt.cog);
    const ring = v(0, 0);
    if (dt.idler && dt.idler.on) {
      const ic = P(dt.idler.p), ri = sprocketR(dt.idler.teeth);
      const a = tangent(axle, rc, ic, ri), b = tangent(ic, ri, ring, rr);
      return { segs: [a, b], force: a, rr, rc, ri, idler: ic,
        raw: { cogOut: a.psi, Ls: a.L + b.L, idIn: a.psi, idOut: b.psi, ringIn: b.psi } };
    }
    const a = tangent(axle, rc, ring, rr);
    return { segs: [a], force: a, rr, rc, raw: { cogOut: a.psi, Ls: a.L, ringIn: a.psi } };
  }
  // effective chain length (cog held still in the world, see README)
  function chainGrowth(c0, c1) {
    const a = c0.raw, b = c1.raw;
    let g = (b.Ls - a.Ls) - c1.rc * unwrap(b.cogOut - a.cogOut) + c1.rr * unwrap(b.ringIn - a.ringIn);
    if (a.idIn !== undefined) g += c1.ri * (unwrap(b.idIn - a.idIn) - unwrap(b.idOut - a.idOut));
    return g;
  }

  /* ---------- ground & geometry ---------- */
  function ground(bike, Ra, Fa) {
    const Rr = +bike.wheels.rear, Rf = +bike.wheels.front;
    const D = sub(Fa, Ra), d = Math.hypot(D.x, D.y);
    const beta = Math.atan2(D.y, D.x) - Math.asin((Rf - Rr) / d);
    const nG = v(-Math.sin(beta), Math.cos(beta));
    const bbh = -(Ra.x * nG.x + Ra.y * nG.y) + Rr;
    const cb = Math.cos(beta), sb = Math.sin(beta);
    const to = p => v(p.x * cb + p.y * sb, -p.x * sb + p.y * cb + bbh);
    return { beta, bbh, to, nG, Rr, Rf, rearContact: sub(Ra, mul(nG, Rr)), frontContact: sub(Fa, mul(nG, Rf)) };
  }
  function geometry(bike, Ra, Fa, gr) {
    const b = gr.beta / DEG, ht = gr.to(headTop(bike)), bb = gr.to(v(0, 0));
    const rg = gr.to(Ra), fg = gr.to(Fa);
    const ha = +bike.frame.ha + b, haR = ha * DEG;
    const trail = (gr.Rf * Math.cos(haR) - +bike.fork.offset) / Math.sin(haR);
    return {
      pitch: b, ha, sta: +bike.frame.sta + b,
      reach: ht.x - bb.x, stack: ht.y - bb.y, bbh: gr.bbh,
      wb: fg.x - rg.x, cs: dist(Ra, v(0, 0)), csH: bb.x - rg.x, front: fg.x - bb.x,
      bbDrop: rg.y - bb.y, trail,
      barReach: gr.to(cockpit(bike).bar).x - bb.x, barStack: gr.to(cockpit(bike).bar).y - bb.y, barH: gr.to(cockpit(bike).bar).y,
    };
  }

  /* ---------- springs ---------- */
  function airParts(sp) {
    const A = Math.PI * Math.pow(+sp.pistonD / 2, 2);
    const Vp = Math.max(1, +sp.vPos - (+sp.tokens || 0) * (+sp.tokenVol || 0)) * 1000;
    const Vn = Math.max(0.5, +sp.vNeg) * 1000;
    return { A: A * (+sp.calib || 1), Lp: Vp / A, Ln: Vn / A, n: +sp.n || 1 };
  }
  // force per unit absolute pressure (N per MPa) of an air spring at compression x [mm]
  function airGain(sp, x) {
    const a = airParts(sp);
    if (x >= a.Lp * 0.98) return Infinity;
    return a.A * (Math.pow(a.Lp / (a.Lp - x), a.n) - Math.pow(a.Ln / (a.Ln + x), a.n));
  }
  function springForce(sp, x) {
    if (sp.type === 'coil') return +sp.rate * LBIN * (x + (+sp.preload || 0));
    return (+sp.psi * PSI + PATM) * airGain(sp, x);
  }
  // spring setting that gives force F at compression x
  function springFor(sp, x, F) {
    if (sp.type === 'coil') return { rate: F / (x + (+sp.preload || 0)) / LBIN };
    return { psi: (F / airGain(sp, x) - PATM) / PSI };
  }

  /* ---------- rear sweep ---------- */
  function sweep(m) {
    const s0 = solve(m, 0, null);
    if (!s0) return null;
    const step = 0.15 * DEG, maxA = 75 * DEG, out = { pos: [], neg: [] };
    for (const dir of [1, -1]) {
      let prev = s0; const arr = dir > 0 ? out.pos : out.neg;
      for (let a = step; a <= maxA + 1e-9; a += step) {
        const s = solve(m, dir * a, prev);
        if (!s) break;
        arr.push(s); prev = s;
      }
    }
    let list = out.neg.slice().reverse().concat([s0], out.pos), i0 = out.neg.length;
    const up = out.pos.length ? out.pos[0].axle.y - s0.axle.y : -(out.neg.length ? out.neg[0].axle.y - s0.axle.y : 0);
    if (up < 0) { list = list.reverse(); i0 = list.length - 1 - i0; }
    return { list, i0, s0 };
  }
  // find phi where shockLen == target, searching from index `from` in direction `dir`
  function findLen(m, sw, target, from, dir) {
    const L = sw.list;
    for (let i = from; i + dir >= 0 && i + dir < L.length; i += dir) {
      const a = L[i], b = L[i + dir];
      if ((a.shockLen - target) * (b.shockLen - target) <= 0) {
        let lo = a, hi = b;
        for (let k = 0; k < 40; k++) {
          const mid = solve(m, (lo.phi + hi.phi) / 2, lo);
          if (!mid) break;
          if ((lo.shockLen - target) * (mid.shockLen - target) <= 0) hi = mid; else lo = mid;
        }
        return { st: Math.abs(lo.shockLen - target) < Math.abs(hi.shockLen - target) ? lo : hi, i, lowIdx: Math.min(i, i + dir) };
      }
    }
    return null;
  }

  function rearKinematics(bike, N) {
    N = N || 160;
    const m = model(bike), errors = [], warns = [];
    const sw = sweep(m);
    if (!sw) return { errors: ['Zadná stavba sa v nakreslenej polohe nedá zostaviť (skontroluj dĺžky ramien).'] };
    const e2e = +bike.shock.e2e, stroke = +bike.shock.stroke;
    const refLen = sw.s0.shockLen;
    // top-out: nearest crossing of the installed eye-to-eye
    let top = null;
    const fw = findLen(m, sw, e2e, sw.i0, 1), bw = findLen(m, sw, e2e, sw.i0, -1);
    if (fw && bw) top = (fw.lowIdx - sw.i0) <= (sw.i0 - bw.lowIdx) ? fw : bw; else top = fw || bw;
    if (!top) return { errors: ['Tlmič s dĺžkou ' + e2e + ' mm sa do tejto stavby nedá namontovať (body/oko-oko nesedia).'], refLen };
    // shock must shorten while the wheel moves up
    const ti = top.lowIdx;
    const nxt = sw.list[Math.min(sw.list.length - 1, ti + 2)], prv = sw.list[Math.max(0, ti - 1)];
    if (nxt.shockLen > prv.shockLen) return { errors: ['Pri stláčaní sa tlmič predlžuje – prehoď poradie bodov alebo ich umiestnenie.'], refLen };
    const bot = findLen(m, sw, e2e - stroke, ti, 1);
    let maxX = stroke;
    if (!bot) {
      const last = sw.list[sw.list.length - 1];
      maxX = Math.max(1, e2e - last.shockLen);
      errors.push('Mechanizmus sa zasekne skôr, ako sa využije celý zdvih tlmiča (' + maxX.toFixed(1) + ' z ' + stroke + ' mm).');
    }
    if (Math.abs(refLen - e2e) > 0.5) warns.push('V nákrese je vzdialenosť ôk tlmiča ' + refLen.toFixed(1) + ' mm, nainštalovaný tlmič má ' + e2e + ' mm – geometria sa podľa toho posunie.');
    // dense samples uniform in shock compression
    const samples = [];
    let prev = top.st, idx = ti;
    const L = sw.list;
    for (let k = 0; k <= N; k++) {
      const x = maxX * k / N, target = e2e - x;
      let st;
      if (k === 0) st = top.st;
      else {
        while (idx + 1 < L.length && L[idx + 1].shockLen > target) idx++;
        let lo = prev, hi = L[Math.min(idx + 1, L.length - 1)];
        if (hi.shockLen > target) hi = L[L.length - 1];
        for (let it = 0; it < 40; it++) {
          const mid = solve(m, (lo.phi + hi.phi) / 2, lo);
          if (!mid) break;
          if (mid.shockLen > target) lo = mid; else hi = mid;
        }
        st = Math.abs(lo.shockLen - target) < Math.abs(hi.shockLen - target) ? lo : hi;
      }
      prev = st;
      samples.push({ x: e2e - st.shockLen, st });
    }
    const a0 = samples[0].st.axle;
    for (const s of samples) { s.y = s.st.axle.y - a0.y; s.dx = s.st.axle.x - a0.x; }
    for (let k = 0; k < samples.length; k++) {
      const a = samples[Math.max(0, k - 1)], b = samples[Math.min(samples.length - 1, k + 1)];
      samples[k].lr = (b.y - a.y) / Math.max(1e-6, b.x - a.x);
    }
    const travel = samples[samples.length - 1].y;
    if (travel <= 0) errors.push('Zadné koleso sa pri stláčaní tlmiča nepohybuje nahor – skontroluj body.');
    return { m, sw, samples, travel, stroke: maxX, nominalStroke: stroke, e2e, refLen, errors, warns };
  }

  // interpolate a rear sample by shock compression x
  function rearAt(rk, x) {
    const S = rk.samples, n = S.length - 1;
    const f = Math.max(0, Math.min(1, x / rk.stroke)) * n, i = Math.min(n - 1, Math.floor(f)), t = f - i;
    const a = S[i], b = S[i + 1];
    const st = solve(rk.m, a.st.phi + (b.st.phi - a.st.phi) * t, a.st) || a.st;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, lr: a.lr + (b.lr - a.lr) * t, st };
  }
  function rearAtTravel(rk, y) {
    const S = rk.samples;
    if (y <= 0) return rearAt(rk, 0);
    for (let i = 0; i < S.length - 1; i++) {
      if (S[i + 1].y >= y) { const t = (y - S[i].y) / Math.max(1e-9, S[i + 1].y - S[i].y); return rearAt(rk, S[i].x + (S[i + 1].x - S[i].x) * t); }
    }
    return rearAt(rk, rk.stroke);
  }

  /* ---------- pose: full bike at rear shock compression x and fork compression s ---------- */
  function pose(bike, rk, x, s) {
    const r = rearAt(rk, x), Fa = frontAxle(bike, s), Ra = r.st.axle;
    const gr = ground(bike, Ra, Fa);
    return { r, Ra, Fa, gr, geo: geometry(bike, Ra, Fa, gr), fork: forkPoints(bike, s) };
  }

  // anti-squat & anti-rise [%] for a pose
  function antis(bike, rk, ps, cogTeeth) {
    const m = rk.m, st = ps.r.st, gr = ps.gr, h = +bike.rider.com;
    const toH = hh => { if (Math.abs(hh[2]) < 1e-12) { const c = Math.cos(gr.beta), s = Math.sin(gr.beta); return [hh[0] * c + hh[1] * s, -hh[0] * s + hh[1] * c, 0]; } const p = gr.to(v(hh[0] / hh[2], hh[1] / hh[2])); return [p.x, p.y, 1]; };
    const rc = gr.to(gr.rearContact), fc = gr.to(gr.frontContact);
    const vert = [1, 0, -fc.x];
    const heightOn = (pH) => { const ln = cross(H(rc), pH), q = cross(ln, vert); return Math.abs(q[2]) < 1e-12 ? null : q[1] / q[2]; };
    const ic = icH(m, st, m.axleOn), icG = toH(ic);
    const ch = chain(bike, st.axle, cogTeeth);
    const chainLn = cross(H(gr.to(ch.force.p1)), H(gr.to(ch.force.p2)));
    const axLn = cross(H(gr.to(st.axle)), icG);
    const Q = cross(chainLn, axLn);
    const hAS = heightOn(Q);
    const bic = toH(icH(m, st, m.caliperOn));
    const hAR = heightOn(bic);
    return {
      as: hAS == null ? null : hAS / h * 100, ar: hAR == null ? null : hAR / (+bike.rider.comBrake || h) * 100,
      ic: fromH(ic), icG: fromH(icG), Q: fromH(Q), brakeIC: fromH(icH(m, st, m.caliperOn)), chain: ch,
      hAS, hAR, rc, fc,
    };
  }

  /* ---------- loads & sag ---------- */
  function loads(bike) {
    const r = bike.rider, tot = (+r.mass + +r.gear + +r.bikeMass) * GRAV;
    const rear = tot * r.rearPct / 100 - +r.unsprungRear * GRAV;
    const front = tot * (1 - r.rearPct / 100) - +r.unsprungFront * GRAV;
    return { tot, rear: Math.max(1, rear), front: Math.max(1, front) };
  }
  const sinHA = bike => Math.sin(bike.frame.ha * DEG);
  function rearWheelForce(bike, rk, smp) { return springForce(bike.shock.spring, smp.x) / Math.max(1e-6, smp.lr); }
  function frontWheelForce(bike, s) { return springForce(bike.fork.spring, s) / sinHA(bike); }

  function rearSag(bike, rk, W) {
    const S = rk.samples;
    let f0 = rearWheelForce(bike, rk, S[0]);
    if (f0 >= W) return { x: 0, y: 0, preloaded: true };
    for (let i = 1; i < S.length; i++) {
      const f1 = rearWheelForce(bike, rk, S[i]);
      if (f1 >= W) { const t = (W - f0) / (f1 - f0); return { x: S[i - 1].x + (S[i].x - S[i - 1].x) * t, y: S[i - 1].y + (S[i].y - S[i - 1].y) * t }; }
      f0 = f1;
    }
    return { x: rk.stroke, y: rk.travel, bottomed: true };
  }
  function frontSag(bike, W) {
    const tr = +bike.fork.travel, n = 200;
    let f0 = frontWheelForce(bike, 0);
    if (f0 >= W) return { s: 0, preloaded: true };
    for (let i = 1; i <= n; i++) {
      const s = tr * i / n, f1 = frontWheelForce(bike, s);
      if (f1 >= W) { const t = (W - f0) / (f1 - f0); return { s: tr * (i - 1 + t) / n }; }
      f0 = f1;
    }
    return { s: tr, bottomed: true };
  }

  /* ---------- full analysis ---------- */
  function analyze(bike) {
    const rk = rearKinematics(bike);
    const res = { bike, rk, errors: (rk.errors || []).slice(), warns: (rk.warns || []).slice() };
    if (!rk.samples) { res.ok = false; return res; }
    res.ok = rk.travel > 0;
    const W = loads(bike); res.loads = W;
    const fs = frontSag(bike, W.front), rs = rearSag(bike, rk, W.rear);
    res.sag = {
      rear: Object.assign(rs, { pctStroke: rs.x / rk.nominalStroke * 100, pctTravel: rs.y / rk.travel * 100 }),
      front: Object.assign(fs, { pct: fs.s / bike.fork.travel * 100 }),
    };
    // recommendations for target sag
    const tx = Math.min(rk.stroke, rk.nominalStroke * bike.targets.rear / 100), tr = rearAt(rk, tx);
    const ts = bike.fork.travel * bike.targets.front / 100;
    res.rec = {
      rear: Object.assign(springFor(bike.shock.spring, tx, W.rear * tr.lr), { x: tx, y: tr.y }),
      front: Object.assign(springFor(bike.fork.spring, ts, W.front * sinHA(bike)), { s: ts }),
    };
    // poses
    res.top = pose(bike, rk, 0, 0);
    res.sagPose = pose(bike, rk, rs.x, fs.s);
    // curves vs rear travel (front held at sag)
    const cogs = [+bike.drivetrain.cog].concat((bike.drivetrain.cogsCompare || []).map(Number).filter(c => c && c !== +bike.drivetrain.cog));
    const c0 = chain(bike, rk.samples[0].st.axle);
    res.curves = rk.samples.map((s) => {
      const ps = { r: { st: s.st }, Ra: s.st.axle, Fa: frontAxle(bike, fs.s) };
      ps.gr = ground(bike, ps.Ra, ps.Fa);
      const an = antis(bike, rk, ps);
      const growth = chainGrowth(c0, chain(bike, s.st.axle));
      return {
        y: s.y, x: s.x, lr: s.lr, dx: s.dx, as: an.as, ar: an.ar, growth,
        kick: growth / sprocketR(bike.drivetrain.ring) / DEG,
        asCogs: cogs.map(c => antis(bike, rk, ps, c).as),
        wf: rearWheelForce(bike, rk, s) / W.rear,
      };
    });
    res.cogs = cogs;
    const tF = +bike.fork.travel;
    res.frontCurve = Array.from({ length: 101 }, (_, i) => { const s = tF * i / 100; return { s, f: springForce(bike.fork.spring, s), wf: frontWheelForce(bike, s) / W.front }; });
    res.shockCurve = rk.samples.map(s => ({ x: s.x, f: springForce(bike.shock.spring, s.x) }));
    const S = rk.samples, lr0 = S[1].lr, lr1 = S[S.length - 2].lr;
    res.summary = {
      travel: rk.travel, lrStart: lr0, lrEnd: lr1, lrAvg: rk.travel / rk.stroke,
      progression: (lr0 - lr1) / lr0 * 100,
      bottomRear: res.curves[res.curves.length - 1].wf, bottomFront: res.frontCurve[100].wf,
      sagIdx: Math.round(rs.x / rk.stroke * (S.length - 1)),
    };
    const at = antis(bike, rk, res.sagPose);
    res.sagAntis = at;
    return res;
  }

  return {
    DEG, GRAV, PATM, PSI, LBIN, BODY_NAMES,
    v, P, add, sub, mul, dist, apply,
    sprocketR, rearAxle0, headTop, frontAxle, forkPoints, crownT, cockpit, model, solve, sweep, icH,
    chain, chainGrowth, tangent, ground, geometry, airParts, airGain, springForce, springFor,
    rearKinematics, rearAt, rearAtTravel, pose, antis, loads, rearSag, frontSag, analyze,
  };
});
