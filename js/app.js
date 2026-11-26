/* UI: state, storage, results, drawing modes, charts, setup forms. */
{
  'use strict';
  const E = window.MTB, PR = window.MTB_PRESETS, D = window.MTB_DRAW, C = window.MTB_CHART;
  const $ = s => document.querySelector(s), $$ = s => Array.from(document.querySelectorAll(s));
  const esc = C.esc;
  const clone = o => JSON.parse(JSON.stringify(o));
  const nf = (n, d = 0) => (n == null || !isFinite(n)) ? '–' : n.toLocaleString('sk-SK', { minimumFractionDigits: d, maximumFractionDigits: d });
  const parseNum = s => { const n = parseFloat(String(s).replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : null; };
  const getP = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  const setP = (o, p, val) => { const ks = p.split('.'); let a = o; for (let i = 0; i < ks.length - 1; i++) { if (a[ks[i]] == null) a[ks[i]] = {}; a = a[ks[i]]; } a[ks[ks.length - 1]] = val; };
  const uid = () => 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const BAR = 0.0689476;

  /* ---------- storage ---------- */
  const KEY = 'mtbkin.v1';
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }, del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } } };
  function fill(dst, src) { for (const k of Object.keys(src)) { if (dst[k] == null) dst[k] = clone(src[k]); else if (typeof src[k] === 'object' && !Array.isArray(src[k]) && typeof dst[k] === 'object') fill(dst[k], src[k]); } return dst; }
  const normalize = b => { const t = PR.BIKES[1]; for (const k of ['wheels', 'rider', 'targets', 'drivetrain', 'frame', 'linkage', 'shock', 'fork', 'cockpit']) { if (b[k] == null || typeof b[k] !== 'object') b[k] = clone(t[k]); else fill(b[k], t[k]); } fill(b.shock.spring, PR.airShock(+b.shock.stroke || 65)); fill(b.fork.spring, PR.airFork(36, +b.fork.travel || 160)); if (!b.id) b.id = uid(); if (typeof b.name !== 'string') b.name = 'Bicykel'; return b; };
  let store = null;
  try { store = JSON.parse(ls.get(KEY) || 'null'); } catch (e) { store = null; }
  if (!store || !Array.isArray(store.bikes) || !store.bikes.length) store = { bikes: PR.BIKES.map(clone), cur: PR.BIKES[0].id };
  store.bikes.forEach(normalize);
  let bike = store.bikes.find(b => b.id === store.cur) || store.bikes[0];
  let saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { store.cur = bike.id; ls.set(KEY, JSON.stringify(store)); }, 250); };
  const photos = {};
  const photoOf = id => { if (!(id in photos)) { try { photos[id] = JSON.parse(ls.get('mtbkin.photo.' + id) || 'null'); } catch (e) { photos[id] = null; } } return photos[id]; };
  const savePhoto = id => { const p = photos[id]; if (!p) { ls.del('mtbkin.photo.' + id); return true; } return ls.set('mtbkin.photo.' + id, JSON.stringify(p)); };

  /* ---------- undo ---------- */
  let undo = [], snap = JSON.stringify(bike);
  function commit() { const j = JSON.stringify(bike); if (j !== snap) { undo.push(snap); if (undo.length > 80) undo.shift(); snap = j; } $('#btnUndo').disabled = !undo.length; save(); }
  function doUndo() { if (!undo.length) return; const j = undo.pop(); const b = JSON.parse(j); const i = store.bikes.findIndex(x => x.id === bike.id); store.bikes[i] = b; bike = b; snap = j; $('#btnUndo').disabled = !undo.length; save(); recompute(); renderPanel(); }

  /* ---------- state ---------- */
  const ui = { dim: window.THREE ? '3d' : '2d', view: 'sag', rearY: 0, forkS: 0, playing: false, anim: 0, edit: false, tab: 'rider', aligning: 0, alignPts: [], layers: { cons: true, path: true, chain: true, com: true } };
  let res = null, vb = null;
  function recompute() {
    try { res = E.analyze(bike); } catch (e) { res = { ok: false, errors: ['Výpočet zlyhal: ' + e.message], warns: [] }; }
    vb = null; renderAll();
  }
  let rafQ = 0;
  const recomputeSoon = () => { if (rafQ) return; rafQ = requestAnimationFrame(() => { rafQ = 0; recompute(); }); };

  /* ---------- bike picker ---------- */
  function renderPicker() {
    $('#bikeSel').innerHTML = store.bikes.map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('');
    $('#bikeSel').value = bike.id;
    $('#addSel').innerHTML = '<option value="">Pridať bicykel…</option>' + PR.BIKES.map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('');
    $('#bikeNote').textContent = bike.note || 'Vlastný bicykel. Zadaj geometriu a body zadnej stavby, nasaď tlmiče a jazdca.';
    $('#btnDel').disabled = store.bikes.length < 2;
  }
  function selectBike(id) { if (v3) v3.recentre(); bike = store.bikes.find(b => b.id === id) || store.bikes[0]; undo = []; snap = JSON.stringify(bike); $('#btnUndo').disabled = true; ui.aligning = 0; renderPicker(); save(); recompute(); renderPanel(); }
  function addBike(b) { b = normalize(b); b.id = uid(); store.bikes.push(b); selectBike(b.id); }
  $('#bikeSel').addEventListener('change', e => selectBike(e.target.value));
  $('#addSel').addEventListener('change', e => { const t = PR.BIKES.find(b => b.id === e.target.value); if (t) { const b = clone(t); b.name = t.name.replace(/ \(odhad\)$/, '') + ' – môj'; addBike(b); } e.target.value = ''; });
  $('#btnDup').addEventListener('click', () => { const b = clone(bike); b.name += ' (kópia)'; addBike(b); });
  let delArm = 0;
  $('#btnDel').addEventListener('click', e => {
    if (store.bikes.length < 2) return;
    if (!delArm) { delArm = setTimeout(() => { delArm = 0; e.target.textContent = 'Zmazať'; }, 3000); e.target.textContent = 'Naozaj zmazať?'; return; }
    clearTimeout(delArm); delArm = 0; e.target.textContent = 'Zmazať';
    store.bikes = store.bikes.filter(b => b.id !== bike.id); delete photos[bike.id]; ls.del('mtbkin.photo.' + bike.id); selectBike(store.bikes[0].id);
  });
  $('#btnUndo').addEventListener('click', doUndo);
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); doUndo(); } });

  /* ---------- results ---------- */
  function renderResults() {
    const ok = res && res.ok;
    const sr = ok ? res.sag.rear : null, sf = ok ? res.sag.front : null;
    const meter = (bar, tgt, pct, target) => { $(bar).style.width = Math.min(100, (pct || 0) / 50 * 100) + '%'; $(tgt).style.left = (target / 50 * 100) + '%'; };
    $('#sagRear').textContent = ok ? nf(sr.pctStroke) + ' %' : '–';
    $('#sagFront').textContent = ok ? nf(sf.pct) + ' %' : '–';
    if (ok) {
      meter('#sagRearBar', '#sagRearTgt', sr.pctStroke, bike.targets.rear);
      meter('#sagFrontBar', '#sagFrontTgt', sf.pct, bike.targets.front);
      $('#sagRearDet').innerHTML = sr.bottomed ? '<b>Tlmič je na dne.</b> Zvýš tlak alebo tuhosť.' : sr.preloaded ? '<b>Bez sagu:</b> predpätie unesie celú záťaž.' :
        `<b>${nf(sr.x, 1)} mm</b> na tlmiči z ${nf(res.rk.nominalStroke, 1)} · <b>${nf(sr.y)} mm</b> na kolese (${nf(sr.pctTravel)} % zdvihu) · cieľ ${nf(bike.targets.rear)} %`;
      $('#sagFrontDet').innerHTML = sf.bottomed ? '<b>Vidlica je na dne.</b> Zvýš tlak.' : sf.preloaded ? '<b>Bez sagu:</b> predpätie unesie záťaž.' :
        `<b>${nf(sf.s)} mm</b> z ${nf(+bike.fork.travel)} mm zdvihu · cieľ ${nf(bike.targets.front)} %`;
    } else { $('#sagRearDet').textContent = ''; $('#sagFrontDet').textContent = ''; }

    // quick controls (rebuilt only when the spring types change, so typing keeps focus)
    const sh = bike.shock.spring, fo = bike.fork.spring;
    const al = bike.linkage.alt, sig = sh.type + fo.type + (al ? al.label : ''), q = $('#quick');
    const stp = (k, label, unit, step, dec) => `<div class="fld"><span>${label}</span><div class="step"><button type="button" data-inc="${-step}" data-for="${k}" aria-label="Menej">−</button><input data-k="${k}" id="q-${k.replace(/\./g, '-')}" inputmode="decimal" autocomplete="off" data-step="${step}" data-dec="${dec || 0}"><em>${unit}</em><button type="button" data-inc="${step}" data-for="${k}" aria-label="Viac">+</button></div></div>`;
    if (q.dataset.sig !== sig) q.innerHTML = '<h2>Rýchle nastavenie</h2>' +
      stp('rider.mass', 'Jazdec', 'kg', 1) + stp('rider.rearPct', 'Váha na zadnom kolese', '%', 1) +
      (sh.type === 'coil' ? stp('shock.spring.rate', 'Pružina tlmiča', 'lb/in', 25) : stp('shock.spring.psi', 'Tlak v tlmiči', 'psi', 5)) +
      (fo.type === 'coil' ? stp('fork.spring.rate', 'Pružina vidlice', 'lb/in', 2) : stp('fork.spring.psi', 'Tlak vo vidlici', 'psi', 2)) +
      (al ? '<div class="fld full2"><span>Poloha tlmiča na vahadle</span><div class="chips"><button type="button" data-act="alt" data-v="0">' + esc(al.mainLabel || 'Hlavná diera') + '</button><button type="button" data-act="alt" data-v="1">' + esc(al.label || 'Alternatívna') + '</button></div></div>' : '');
    q.dataset.sig = sig;

    // recommendation
    let rh = '<h2>Odporúčanie pre cieľový sag</h2>';
    if (ok) {
      const row = (who, key, value, sub, btns) => `<div class="row"><div class="who"><span class="key ${key}"></span>${who}</div><div class="val">${value}<small>${sub}</small></div><div class="btnrow">${btns}</div></div>`;
      const rr = res.rec.rear, rf = res.rec.front;
      if (sh.type === 'coil') { const lo = Math.floor(rr.rate / 25) * 25, hi = lo + 25; rh += row(`Tlmič, ${nf(bike.targets.rear)} % sag`, '', nf(rr.rate) + ' lb/in', nf(rr.rate * E.LBIN, 1) + ' N/mm', `<button type="button" data-set="shock.spring.rate" data-v="${lo}">${lo}</button><button type="button" data-set="shock.spring.rate" data-v="${hi}">${hi}</button>`); }
      else { const p = Math.round(rr.psi); rh += row(`Tlmič, ${nf(bike.targets.rear)} % sag`, '', nf(p) + ' psi', nf(p * BAR, 1) + ' bar', `<button type="button" data-set="shock.spring.psi" data-v="${p}">Nastaviť</button>`); }
      if (fo.type === 'coil') { const r = Math.round(rf.rate); rh += row(`Vidlica, ${nf(bike.targets.front)} % sag`, 'f', nf(r) + ' lb/in', nf(r * E.LBIN, 1) + ' N/mm', `<button type="button" data-set="fork.spring.rate" data-v="${r}">Nastaviť</button>`); }
      else { const p = Math.round(rf.psi); rh += row(`Vidlica, ${nf(bike.targets.front)} % sag`, 'f', nf(p) + ' psi', nf(p * BAR, 1) + ' bar', `<button type="button" data-set="fork.spring.psi" data-v="${p}">Nastaviť</button>`); }
      rh += `<p class="hint">Záťaž: vzadu ${nf(res.loads.rear)} N, vpredu ${nf(res.loads.front)} N (bez neodpružených hmôt).</p>`;
    }
    $('#rec').innerHTML = rh;

    // geometry table
    if (ok) {
      const a = res.top.geo, b = res.sagPose.geo;
      const rows = [['Uhol hlavy', 'ha', 1, '°'], ['Uhol sedla (eff.)', 'sta', 1, '°'], ['Reach', 'reach', 0, ' mm'], ['Stack', 'stack', 0, ' mm'], ['Výška stredu', 'bbh', 0, ' mm'], ['BB drop', 'bbDrop', 0, ' mm'], ['Rázvor', 'wb', 0, ' mm'], ['Zadná stavba', 'cs', 0, ' mm'], ['Trail', 'trail', 0, ' mm'], ['Riadidlá – reach', 'barReach', 0, ' mm'], ['Riadidlá – stack', 'barStack', 0, ' mm'], ['Riadidlá nad zemou', 'barH', 0, ' mm']];
      $('#geoTable').innerHTML = '<thead><tr><th></th><th>Bez jazdca</th><th>S jazdcom</th><th>Rozdiel</th></tr></thead><tbody>' +
        rows.map(r => { const d = b[r[1]] - a[r[1]]; return `<tr><td>${r[0]}</td><td>${nf(a[r[1]], r[2])}${r[3]}</td><td>${nf(b[r[1]], r[2])}${r[3]}</td><td class="d">${d >= 0 ? '+' : '−'}${nf(Math.abs(d), r[2])}</td></tr>`; }).join('') + '</tbody>';
    } else $('#geoTable').innerHTML = '';

    // stats
    if (ok) {
      const s = res.summary, an = res.sagAntis;
      $('#stats').innerHTML = `<span><b>${nf(s.travel)} mm</b>zdvih vzadu</span><span><b>${nf(+bike.fork.travel)} mm</b>vpredu</span><span><b>${nf(s.lrStart, 2)} → ${nf(s.lrEnd, 2)}</b>prevod</span><span><b>${nf(s.progression)} %</b>progresivita</span><span><b>${nf(an.as)} %</b>anti-squat v sagu</span><span><b>${nf(an.ar)} %</b>anti-rise</span>`;
    } else $('#stats').innerHTML = '';

    // messages
    const msgs = [];
    if (res) { (res.errors || []).forEach(t => msgs.push(['err', t])); (res.warns || []).forEach(t => msgs.push(['', t])); }
    if (ok) {
      if (sh.type !== 'coil' && res.rec.rear.psi > 350) msgs.push(['', 'Odporúčaný tlak v tlmiči je nad 350 psi – väčšina tlmičov to nedovolí. Zváž pružinový tlmič alebo väčšiu vzduchovú komoru.']);
      if (fo.type !== 'coil' && res.rec.front.psi > 160) msgs.push(['', 'Odporúčaný tlak vo vidlici je veľmi vysoký – skontroluj hmotnosť a parametre vidlice.']);
      if (sh.type !== 'coil' && +sh.calib === 1 && fo.calib === 1) msgs.push(['info', 'Tlaky sú odhad zo všeobecného modelu komôr. Zmeraj sag pri známom tlaku a v záložke Tlmič a Vidlica stlač Kalibrovať.']);
    }
    $('#msgs').innerHTML = msgs.map(m => `<div class="msg ${m[0]}">${esc(m[1])}</div>`).join('');
  }

  /* ---------- drawing ---------- */
  const svg = $('#bikeSvg'), fig = $('#bikeFig');
  let v3 = null;
  try { v3 = window.MTB_3D && window.MTB_3D.create(fig); } catch (e) { v3 = null; }
  if (!v3) { ui.dim = '2d'; $$('[data-dim]').forEach(b => { if (b.dataset.dim === '3d') b.disabled = true; }); }
  $$('[data-dim]').forEach(b => b.addEventListener('click', () => { ui.dim = b.dataset.dim; $$('[data-dim]').forEach(x => { x.classList.toggle('on', x.dataset.dim === ui.dim); x.setAttribute('aria-pressed', x.dataset.dim === ui.dim); }); renderBike(); }));
  $$('[data-v3]').forEach(b => b.addEventListener('click', () => v3 && v3.setView(b.dataset.v3)));

  let lastHit = null;
  function poseNow() {
    if (ui.edit || !res || !res.ok) {
      const m = E.model(bike), st = E.solve(m, 0, null), Fa = E.frontAxle(bike, 0);
      return { m, st, gr: E.ground(bike, st.axle, Fa), s: 0, Fa };
    }
    let x, s;
    if (ui.playing) { x = res.rk.stroke * ui.anim; s = +bike.fork.travel * ui.anim; }
    else if (ui.view === 'top') { x = 0; s = 0; }
    else if (ui.view === 'sag') { x = res.sag.rear.x; s = res.sag.front.s; }
    else { x = E.rearAtTravel(res.rk, ui.rearY).x; s = ui.forkS; }
    const ps = E.pose(bike, res.rk, x, s);
    return { m: res.rk.m, st: ps.r.st, gr: ps.gr, s, x, y: ps.r.y, Fa: ps.Fa, antis: E.antis(bike, res.rk, ps) };
  }
  function renderBike() {
    const p = poseNow();
    if (!vb) {
      let g = p.gr, Ra = p.st.axle, Fa = p.Fa;
      if (res && res.ok) { g = res.top.gr; Ra = res.top.Ra; Fa = res.top.Fa; }
      vb = D.bounds(bike, g, Ra, Fa, ui.layers.com || ui.layers.cons);
    }
    const use3d = ui.dim === '3d' && !ui.edit && v3;
    fig.classList.toggle('is3d', !!use3d);
    $('#views3d').hidden = !use3d; $('#layers2d').hidden = !!use3d;
    if (use3d) v3.update({ bike, res, m: p.m, st: p.st, gr: p.gr, s: p.s });
    const photo = photoOf(bike.id);
    lastHit = D.render(svg, { bike, res, m: p.m, st: p.st, gr: p.gr, s: p.s, vb, layers: ui.layers, antis: ui.edit ? null : p.antis, edit: ui.edit, photo, photoOn: ui.edit, aligning: ui.aligning });
    fig.classList.toggle('editing', ui.edit);
    // sliders
    if (res && res.ok && !ui.edit) {
      const y = ui.playing ? E.rearAt(res.rk, p.x).y : ui.view === 'manual' ? ui.rearY : ui.view === 'sag' ? res.sag.rear.y : 0;
      const s = p.s;
      $('#rearRange').value = Math.round(y / res.rk.travel * 1000);
      $('#frontRange').value = Math.round(s / bike.fork.travel * 1000);
      $('#rearVal').textContent = nf(y) + ' mm · ' + nf(y / res.rk.travel * 100) + ' %';
      $('#frontVal').textContent = nf(s) + ' mm · ' + nf(s / bike.fork.travel * 100) + ' %';
      ui.curY = y;
    }
  }
  new ResizeObserver(() => renderBike()).observe(fig);
  $$('.seg [data-view]').forEach(b => b.addEventListener('click', () => { ui.view = b.dataset.view; stopPlay(); if (ui.view === 'manual' && res && res.ok) { ui.rearY = res.sag.rear.y; ui.forkS = res.sag.front.s; } syncSeg(); renderBike(); renderCharts(); }));
  function syncSeg() { $$('.seg [data-view]').forEach(b => { b.classList.toggle('on', b.dataset.view === ui.view && !ui.playing); b.setAttribute('aria-pressed', b.dataset.view === ui.view); }); }
  $('#rearRange').addEventListener('input', e => { if (!res || !res.ok) return; stopPlay(); if (ui.view !== 'manual') { ui.forkS = poseNow().s; } ui.view = 'manual'; ui.rearY = res.rk.travel * e.target.value / 1000; syncSeg(); renderBike(); renderCharts(); });
  $('#frontRange').addEventListener('input', e => { if (!res || !res.ok) return; stopPlay(); if (ui.view !== 'manual') { ui.rearY = ui.curY || 0; } ui.view = 'manual'; ui.forkS = bike.fork.travel * e.target.value / 1000; syncSeg(); renderBike(); });
  for (const [id, k] of [['#lyCons', 'cons'], ['#lyPath', 'path'], ['#lyChain', 'chain'], ['#lyCom', 'com']]) $(id).addEventListener('change', e => { ui.layers[k] = e.target.checked; vb = null; renderBike(); });

  // play
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let t0 = 0, raf = 0;
  function tick(t) { if (!ui.playing) return; if (!t0) t0 = t; const ph = ((t - t0) / 3600) % 1; ui.anim = (1 - Math.cos(ph * 2 * Math.PI)) / 2; renderBike(); raf = requestAnimationFrame(tick); }
  function stopPlay() { if (!ui.playing) return; ui.playing = false; cancelAnimationFrame(raf); $('#btnPlay').textContent = 'Prehrať zdvih'; syncSeg(); }
  $('#btnPlay').addEventListener('click', () => {
    if (ui.playing) { stopPlay(); renderBike(); return; }
    if (!res || !res.ok || ui.edit) return;
    if (reduced) { ui.view = 'manual'; ui.rearY = res.rk.travel; ui.forkS = +bike.fork.travel; syncSeg(); renderBike(); renderCharts(); return; }
    ui.playing = true; t0 = 0; $('#btnPlay').textContent = 'Zastaviť'; syncSeg(); raf = requestAnimationFrame(tick);
  });

  // edit mode & dragging
  $('#btnEdit').addEventListener('click', () => {
    ui.edit = !ui.edit; stopPlay(); ui.aligning = 0;
    $('#btnEdit').textContent = ui.edit ? 'Hotovo' : 'Upraviť body';
    $('#btnEdit').classList.toggle('on', ui.edit);
    $('#editBar').hidden = !ui.edit; $('#scrub').hidden = ui.edit; syncPhotoUi(); renderBike();
  });
  const setPoint = (id, p) => {
    const r = n => Math.round(n * 10) / 10, L = bike.linkage;
    if ('ABCD'.includes(id) && id.length === 1) L.points[id] = [r(p.x), r(p.y)];
    else if (id === 's1') { if (L.alt && L.alt.on) L.alt.p = [r(p.x), r(p.y)]; else L.shock1.p = [r(p.x), r(p.y)]; }
    else if (id === 's2') L.shock2.p = [r(p.x), r(p.y)];
    else if ('EFG'.includes(id) && id.length === 1) L.six[id] = [r(p.x), r(p.y)];
    else if (id === 'idler') bike.drivetrain.idler.p = [r(p.x), r(p.y)];
    else if (id === 'axle') { bike.frame.bbDrop = r(p.y); bike.frame.cs = r(Math.hypot(p.x, p.y)); }
  };
  const getPoint = id => { const L = bike.linkage; if (id.length === 1 && 'ABCD'.includes(id)) return E.P(L.points[id]); if (id === 's1') return E.P(L.alt && L.alt.on ? L.alt.p : L.shock1.p); if (id === 's2') return E.P(L.shock2.p); if (id.length === 1) return E.P(L.six[id]); if (id === 'idler') return E.P(bike.drivetrain.idler.p); return E.rearAxle0(bike); };
  let drag = null;
  const spt = e => { const r = svg.getBoundingClientRect(); return E.v(e.clientX - r.left, e.clientY - r.top); };
  svg.addEventListener('pointerdown', e => {
    if (!ui.edit) return;
    if (ui.aligning) { alignClick(lastHit.invFrame(spt(e))); return; }
    const h = e.target.closest('.handle'); if (!h) return;
    e.preventDefault(); drag = h.dataset.id; svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener('pointermove', e => { if (!drag) return; setPoint(drag, lastHit.invFrame(spt(e))); recomputeSoon(); });
  const endDrag = () => { if (!drag) return; drag = null; commit(); syncInputs(); };
  svg.addEventListener('pointerup', endDrag); svg.addEventListener('pointercancel', endDrag);
  svg.addEventListener('keydown', e => {
    const h = e.target.closest && e.target.closest('.handle'); if (!h || !ui.edit) return;
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d) return;
    e.preventDefault(); const st = e.shiftKey ? 5 : 1, p = getPoint(h.dataset.id); setPoint(h.dataset.id, E.v(p.x + d[0] * st, p.y + d[1] * st));
    const id = h.dataset.id; recompute(); commit(); const nh = svg.querySelector(`.handle[data-id="${id}"]`); if (nh) nh.focus();
  });

  // photo overlay
  function syncPhotoUi() { const p = photoOf(bike.id); $('#btnAlign').disabled = !p; $('#btnPhotoDel').disabled = !p; if (p) { $('#photoOp').value = p.opacity; $('#photoFlip').checked = !!p.flip; } const m = $('#alignMsg'); m.hidden = !ui.aligning; m.textContent = ui.aligning === 1 ? 'Klikni na fotke na stred zadnej osi.' : ui.aligning === 2 ? 'Teraz klikni na stred prednej osi.' : ''; }
  $('#photoIn').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = () => {
        const sc = Math.min(1, 1600 / img.width), cv = document.createElement('canvas');
        cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        const src = cv.toDataURL('image/jpeg', 0.85), Ra = E.rearAxle0(bike), Fa = E.frontAxle(bike, 0);
        const s = (Fa.x - Ra.x + +bike.wheels.rear + +bike.wheels.front) * 1.08 / cv.width;
        const cx = (Ra.x + Fa.x) / 2, cy = (Ra.y + Fa.y) / 2 + 150;
        photos[bike.id] = { src, w: cv.width, h: cv.height, s, th: 0, ox: cx - s * cv.width / 2, oy: cy + s * cv.height / 2, opacity: 0.6, flip: false };
        if (!savePhoto(bike.id)) flash('Fotka je príliš veľká na uloženie v prehliadači – po obnovení stránky ju vlož znova.');
        ui.aligning = 1; ui.alignPts = []; syncPhotoUi(); renderBike();
      };
      img.src = rd.result;
    };
    rd.readAsDataURL(f); e.target.value = '';
  });
  function alignClick(fp) {
    const p = photoOf(bike.id); if (!p) return;
    const dx = fp.x - p.ox, dy = fp.y - p.oy, c = Math.cos(p.th), s = Math.sin(p.th);
    ui.alignPts.push({ u: (c * dx + s * dy) / p.s, w: (s * dx - c * dy) / p.s });
    if (ui.alignPts.length < 2) { ui.aligning = 2; syncPhotoUi(); return; }
    const [a, b] = ui.alignPts, P1 = E.rearAxle0(bike), P2 = E.frontAxle(bike, 0);
    const qa = [a.u, -a.w], qb = [b.u, -b.w], q = [qb[0] - qa[0], qb[1] - qa[1]], pp = [P2.x - P1.x, P2.y - P1.y];
    const den = q[0] * q[0] + q[1] * q[1]; if (den < 1e-6) { ui.aligning = 0; syncPhotoUi(); return; }
    const cr = (pp[0] * q[0] + pp[1] * q[1]) / den, ci = (pp[1] * q[0] - pp[0] * q[1]) / den;
    p.s = Math.hypot(cr, ci); p.th = Math.atan2(ci, cr);
    p.ox = P1.x - (cr * qa[0] - ci * qa[1]); p.oy = P1.y - (cr * qa[1] + ci * qa[0]);
    savePhoto(bike.id); ui.aligning = 0; ui.alignPts = []; syncPhotoUi(); renderBike();
  }
  $('#btnAlign').addEventListener('click', () => { ui.aligning = 1; ui.alignPts = []; syncPhotoUi(); renderBike(); });
  $('#photoOp').addEventListener('input', e => { const p = photoOf(bike.id); if (!p) return; p.opacity = +e.target.value; savePhoto(bike.id); renderBike(); });
  $('#photoFlip').addEventListener('change', e => { const p = photoOf(bike.id); if (!p) return; p.flip = e.target.checked; savePhoto(bike.id); renderBike(); });
  $('#btnPhotoDel').addEventListener('click', () => { photos[bike.id] = null; savePhoto(bike.id); ui.aligning = 0; syncPhotoUi(); renderBike(); });
  function flash(t) { const m = $('#alignMsg'); m.hidden = false; m.textContent = t; }

  /* ---------- charts ---------- */
  const CH = [
    { id: 'lr', what: 'Prevodový pomer: mm zdvihu kolesa na 1 mm zdvihu tlmiča. Klesajúca krivka = progresívna stavba.' },
    { id: 'as', what: 'Anti-squat (pri šliapaní) a anti-rise (pri brzdení zadnou brzdou). 100 % = neutrálne.' },
    { id: 'bal', what: 'Sila na kolese vydelená statickou záťažou. Podobný priebeh vpredu a vzadu = vyvážený bicykel.' },
    { id: 'shock', what: 'Sila pružiny tlmiča po zdvihu tlmiča, teraz a s odporúčaným nastavením.' },
    { id: 'fork', what: 'Sila pružiny vidlice po zdvihu, teraz a s odporúčaným nastavením.' },
    { id: 'kick', what: 'Pootočenie kľúk dozadu pri stlačení (koleso sa voči zemi neotáča) a rast reťaze.' },
    { id: 'axle', what: 'Vodorovný posun zadnej osi voči rámu. Záporné = dozadu.' },
  ];
  $('#charts').innerHTML = CH.map(c => `<article class="chart" id="ch-${c.id}"><h3></h3><p class="what">${c.what}</p><div class="legend"></div><div class="fig"><svg role="img"></svg><div class="tip" hidden></div></div></article>`).join('');
  const charts = {};
  const pickRear = y => { if (!res || !res.ok) return; stopPlay(); ui.view = 'manual'; ui.rearY = Math.max(0, Math.min(res.rk.travel, y)); ui.forkS = res.sag.front.s; syncSeg(); renderBike(); renderCharts(); };
  for (const c of CH) {
    const el = $('#ch-' + c.id);
    const pick = c.id === 'lr' || c.id === 'as' || c.id === 'kick' || c.id === 'axle' ? pickRear : c.id === 'bal' ? p => res && res.ok && pickRear(p / 100 * res.rk.travel) : c.id === 'shock' ? x => res && res.ok && pickRear(E.rearAt(res.rk, x).y) : null;
    charts[c.id] = new C.LineChart(el.querySelector('.fig'), pick);
  }
  const legend = items => items.map(i => `<span><i class="key ${i[1]}"></i>${esc(i[0])}</span>`).join('');
  function renderCharts() {
    if (!res || !res.ok) { for (const c of CH) { $('#ch-' + c.id + ' h3').textContent = 'Bez výsledku – oprav zadanie'; charts[c.id].set({ id: c.id, series: [], x: { fmt: String, label: '' }, y: { fmt: String } }); } return; }
    const cv = res.curves, s = res.summary, sag = res.sag, tr = res.rk.travel;
    const curY = (ui.view === 'manual' || ui.playing) ? ui.curY : null;
    const vl = [{ x: sag.rear.y, label: 'sag', cls: 'ref' }].concat(curY != null && Math.abs(curY - sag.rear.y) > 1 ? [{ x: curY, cls: 'cur' }] : []);
    const xT = { label: 'zdvih kolesa, mm', fmt: t => nf(t), fmtTip: t => nf(t) + ' mm zdvihu (' + nf(t / tr * 100) + ' %)', min: 0, max: tr };
    const set = (id, title, lg, d) => { $('#ch-' + id + ' h3').textContent = title; $('#ch-' + id + ' .legend').innerHTML = lg ? legend(lg) : ''; charts[id].set(Object.assign({ id }, d)); };

    set('lr', `Prevod ${nf(s.lrStart, 2)} → ${nf(s.lrEnd, 2)}, progresivita ${nf(s.progression)} %`, null, {
      series: [{ name: 'Prevod', color: 'var(--rear)', pts: cv.map(c => ({ x: c.y, y: c.lr })) }],
      x: xT, y: { fmt: t => nf(t, 1), fmtTip: t => nf(t, 2) }, vlines: vl,
      extraTip: y => [['Zdvih tlmiča', nf(E.rearAtTravel(res.rk, y).x, 1) + ' mm']],
    });
    const cogs = res.cogs, asS = [{ name: `Anti-squat ${bike.drivetrain.ring}×${cogs[0]}`, label: 'anti-squat', color: 'var(--rear)', pts: cv.map(c => ({ x: c.y, y: c.as })) }];
    cogs.slice(1).forEach((g, i) => asS.push({ name: `Anti-squat ${bike.drivetrain.ring}×${g}`, color: 'var(--rear)', faint: true, width: 1.5, pts: cv.map(c => ({ x: c.y, y: c.asCogs[i + 1] })) }));
    asS.push({ name: 'Anti-rise', label: 'anti-rise', color: 'var(--aqua)', pts: cv.map(c => ({ x: c.y, y: c.ar })) });
    set('as', `Anti-squat v sagu ${nf(res.sagAntis.as)} %, anti-rise ${nf(res.sagAntis.ar)} %`, [[`Anti-squat ${bike.drivetrain.ring}×${cogs[0]}`, ''], ...(cogs.length > 1 ? [['ďalšie pastorky: ' + cogs.slice(1).join(', ') + ' z.', 'fo']] : []), ['Anti-rise', 'a']], {
      series: asS, x: xT, y: { fmt: t => nf(t) + ' %', include: [0, 100], clamp: [-50, 250] }, hlines: [{ y: 100 }], vlines: vl,
    });
    set('bal', `Na dno treba ${nf(s.bottomRear, 1)}× statickej záťaže vzadu a ${nf(s.bottomFront, 1)}× vpredu`, [['Zadné koleso', ''], ['Predné koleso', 'f']], {
      series: [{ name: 'Vzadu', label: 'vzadu', color: 'var(--rear)', pts: cv.map(c => ({ x: c.y / tr * 100, y: c.wf })) }, { name: 'Vpredu', label: 'vpredu', color: 'var(--front)', pts: res.frontCurve.map(c => ({ x: c.s / bike.fork.travel * 100, y: c.wf })) }],
      x: { label: '% zdvihu', fmt: t => nf(t) + ' %', min: 0, max: 100 }, y: { fmt: t => nf(t, 1) + '×', fmtTip: t => nf(t, 2) + '×', zero: true, include: [1] }, hlines: [{ y: 1, label: 'statická záťaž' }],
      vlines: [{ x: sag.rear.pctTravel, label: '', cls: 'ref' }],
    });
    const recSp = (sp, rec) => { const c2 = clone(sp); if (c2.type === 'coil') c2.rate = rec.rate; else c2.psi = rec.psi; return c2; };
    const rsp = recSp(bike.shock.spring, res.rec.rear), stroke = res.rk.stroke;
    const unitR = bike.shock.spring.type === 'coil' ? nf(+bike.shock.spring.rate) + ' lb/in' : nf(+bike.shock.spring.psi) + ' psi';
    const unitRr = bike.shock.spring.type === 'coil' ? nf(res.rec.rear.rate) + ' lb/in' : nf(res.rec.rear.psi) + ' psi';
    const fsag = E.springForce(bike.shock.spring, sag.rear.x), fbot = E.springForce(bike.shock.spring, stroke);
    set('shock', `Tlmič: ${nf(fsag)} N v sagu, ${nf(fbot)} N na konci zdvihu`, [['Teraz ' + unitR, ''], ['Odporúčané ' + unitRr, 'g']], {
      series: [{ name: 'Teraz', label: 'teraz', color: 'var(--rear)', pts: res.shockCurve.map(c => ({ x: c.x, y: c.f })) }, { name: 'Odporúčané', label: 'odporúčané', color: 'var(--ink2)', width: 1.5, pts: res.shockCurve.map(c => ({ x: c.x, y: E.springForce(rsp, c.x) })) }],
      x: { label: 'zdvih tlmiča, mm', fmt: t => nf(t), fmtTip: t => nf(t, 1) + ' mm tlmiča', min: 0, max: stroke }, y: { fmt: t => Math.abs(t) >= 1000 ? nf(t / 1000, 1) + ' kN' : nf(t) + ' N', fmtTip: t => nf(t) + ' N', zero: true },
      vlines: [{ x: sag.rear.x, label: 'sag', cls: 'ref' }],
    });
    const fsp = recSp(bike.fork.spring, res.rec.front), ft = +bike.fork.travel;
    const unitF = bike.fork.spring.type === 'coil' ? nf(+bike.fork.spring.rate) + ' lb/in' : nf(+bike.fork.spring.psi) + ' psi';
    const unitFr = bike.fork.spring.type === 'coil' ? nf(res.rec.front.rate) + ' lb/in' : nf(res.rec.front.psi) + ' psi';
    set('fork', `Vidlica: ${nf(E.springForce(bike.fork.spring, sag.front.s))} N v sagu, ${nf(E.springForce(bike.fork.spring, ft))} N na konci zdvihu`, [['Teraz ' + unitF, 'f'], ['Odporúčané ' + unitFr, 'g']], {
      series: [{ name: 'Teraz', label: 'teraz', color: 'var(--front)', pts: res.frontCurve.map(c => ({ x: c.s, y: c.f })) }, { name: 'Odporúčané', label: 'odporúčané', color: 'var(--ink2)', width: 1.5, pts: res.frontCurve.map(c => ({ x: c.s, y: E.springForce(fsp, c.s) })) }],
      x: { label: 'zdvih vidlice, mm', fmt: t => nf(t), fmtTip: t => nf(t) + ' mm vidlice', min: 0, max: ft }, y: { fmt: t => Math.abs(t) >= 1000 ? nf(t / 1000, 1) + ' kN' : nf(t) + ' N', fmtTip: t => nf(t) + ' N', zero: true },
      vlines: [{ x: sag.front.s, label: 'sag', cls: 'ref' }],
    });
    const last = cv[cv.length - 1];
    set('kick', `Pedal kickback ${nf(last.kick)}° na konci zdvihu, rast reťaze ${nf(last.growth)} mm`, null, {
      series: [{ name: 'Kickback', color: 'var(--rear)', pts: cv.map(c => ({ x: c.y, y: c.kick })) }],
      x: xT, y: { fmt: t => nf(t) + '°', fmtTip: t => nf(t, 1) + '°', zero: true }, vlines: vl,
      extraTip: y => { const i = Math.round(Math.max(0, Math.min(1, y / tr)) * (cv.length - 1)); return [['Rast reťaze', nf(cv[i].growth, 1) + ' mm']]; },
    });
    const dxs = E.rearAtTravel(res.rk, sag.rear.y).st.axle.x - res.rk.samples[0].st.axle.x;
    set('axle', `Os sa do sagu posunie o ${nf(Math.abs(dxs))} mm ${dxs < 0 ? 'dozadu' : 'dopredu'}`, null, {
      series: [{ name: 'Posun osi', color: 'var(--rear)', pts: cv.map(c => ({ x: c.y, y: c.dx })) }],
      x: xT, y: { fmt: t => nf(t) + ' mm', fmtTip: t => nf(t, 1) + ' mm', include: [0] }, hlines: [{ y: 0 }], vlines: vl,
    });

    // value table
    const rows = []; for (let p = 0; p <= 100; p += 10) { const y = tr * p / 100, i = Math.round(p / 100 * (cv.length - 1)), c = cv[i]; rows.push(`<tr><td>${p} %</td><td>${nf(y)}</td><td>${nf(c.x, 1)}</td><td>${nf(c.lr, 2)}</td><td>${nf(c.as)}</td><td>${nf(c.ar)}</td><td>${nf(c.kick, 1)}</td><td>${nf(c.growth, 1)}</td><td>${nf(c.wf, 2)}</td><td>${nf(c.dx, 1)}</td></tr>`); }
    $('#valTable').innerHTML = '<thead><tr><th>Zdvih</th><th>Koleso mm</th><th>Tlmič mm</th><th>Prevod</th><th>Anti-squat %</th><th>Anti-rise %</th><th>Kickback °</th><th>Reťaz mm</th><th>Sila / záťaž</th><th>Os x mm</th></tr></thead><tbody>' + rows.join('') + '</tbody>';
  }

  /* ---------- setup forms ---------- */
  const fid = k => 'f-' + k.replace(/\./g, '-');
  const fld = (k, l, u, o = {}) => `<label class="fld ${o.cls || ''}" for="${o.id || fid(k)}" ${o.show ? `data-show="${o.show}"` : ''}><span>${l}</span><span class="inp"><input id="${o.id || fid(k)}" data-k="${k}" inputmode="decimal" autocomplete="off" ${o.step ? `data-step="${o.step}"` : ''} ${o.dec != null ? `data-dec="${o.dec}"` : ''}><em>${u || ''}</em></span></label>`;
  const txt = (k, l, o = {}) => `<label class="fld ${o.cls || ''}" for="${fid(k)}"><span>${l}</span><span class="inp"><input id="${fid(k)}" data-k="${k}" data-type="text" autocomplete="off"></span></label>`;
  const sel = (k, l, opts, o = {}) => `<label class="fld ${o.cls || ''}" for="${fid(k)}" ${o.show ? `data-show="${o.show}"` : ''}><span>${l}</span><select id="${fid(k)}" data-k="${k}" data-type="${o.num ? 'num' : 'str'}">${opts.map(x => `<option value="${esc(x[0])}">${esc(x[1])}</option>`).join('')}</select></label>`;
  const chk = (k, l, o = {}) => `<label class="fld ${o.cls || ''}" ${o.show ? `data-show="${o.show}"` : ''} style="flex-direction:row;align-items:center;gap:8px;min-height:44px"><input type="checkbox" id="${fid(k)}" data-k="${k}"> <span>${l}</span></label>`;
  const wheelOpts = PR.WHEELS.map(w => [w.r, w.label + ' · R ' + w.r + ' mm']);

  function bodyOpts() {
    const single = bike.linkage.type === 'single', six = bike.linkage.six && bike.linkage.six.on;
    const o = [['frame', 'Rám'], ['l1', single ? 'Kyvná vidlica' : 'Spodné rameno A–B']];
    if (!single) o.push(['cp', 'Spojka B–C'], ['l2', 'Vahadlo D–C']);
    if (six) o.push(['r2', 'Vahadlo 2 E–F'], ['l3', 'Tiahlo G–F']);
    return o;
  }
  function springForm(pre, kind) {
    const isF = kind === 'fork';
    return `<h3>Pružina</h3>` +
      sel(pre + '.type', 'Typ', [['air', 'Vzduch'], ['coil', 'Oceľová pružina']]) +
      fld(pre + '.psi', 'Tlak', 'psi', { show: pre + '.type=air', step: isF ? 2 : 5 }) +
      fld(pre + '.tokens', 'Tokeny / spacery', 'ks', { show: pre + '.type=air', step: 1 }) +
      fld(pre + '.tokenVol', 'Objem jedného tokenu', 'cm³', { show: pre + '.type=air' }) +
      fld(pre + '.pistonD', 'Priemer vzduch. piestu', 'mm', { show: pre + '.type=air' }) +
      fld(pre + '.vPos', 'Objem kladnej komory', 'cm³', { show: pre + '.type=air' }) +
      fld(pre + '.vNeg', 'Objem zápornej komory', 'cm³', { show: pre + '.type=air' }) +
      fld(pre + '.n', 'Polytropický exponent', '', { show: pre + '.type=air', dec: 2 }) +
      fld(pre + '.rate', 'Tuhosť pružiny', 'lb/in', { show: pre + '.type=coil', step: isF ? 2 : 25 }) +
      fld(pre + '.preload', 'Predpätie', 'mm', { show: pre + '.type=coil' }) +
      `<h3 data-show="${pre}.type=air">Kalibrácia podľa nameraného sagu</h3>` +
      `<p class="full" data-show="${pre}.type=air">Napumpuj známy tlak (hore), zmeraj sag ${isF ? 'na stopke vidlice (gumička)' : 'na piestnici tlmiča (gumička)'} v rovnakom postoji, aký je v záložke Jazdec, a zadaj ho sem. Model upraví efektívnu plochu piestu tak, aby sedel.</p>` +
      fld((isF ? 'fork' : 'shock') + '.measured', 'Nameraný sag', 'mm', { show: pre + '.type=air' }) +
      `<div class="fld" data-show="${pre}.type=air"><span>Kalibračný faktor <b id="cal-${kind}"></b></span><div class="btnrow"><button type="button" data-act="calib" data-v="${kind}" class="primary">Kalibrovať</button><button type="button" data-act="calibReset" data-v="${kind}">Zrušiť</button></div></div>`;
  }
  const TABS = [
    { id: 'rider', name: 'Jazdec', html: () =>
      fld('rider.mass', 'Hmotnosť jazdca', 'kg', { step: 1 }) + fld('rider.gear', 'Výbava (batoh, chrániče…)', 'kg', { step: 0.5 }) + fld('rider.bikeMass', 'Hmotnosť bicykla', 'kg', { step: 0.5 }) +
      fld('rider.rearPct', 'Podiel váhy na zadnom kolese', '%', { step: 1 }) +
      `<div class="fld"><span>Postoj</span><div class="chips"><button type="button" data-act="pct" data-v="70">Sed 70 %</button><button type="button" data-act="pct" data-v="62">Stoj 62 %</button><button type="button" data-act="pct" data-v="55">Útok 55 %</button></div></div>` +
      fld('rider.com', 'Ťažisko pri šliapaní (anti-squat)', 'mm', { step: 10 }) + fld('rider.comBrake', 'Ťažisko pri brzdení (anti-rise)', 'mm', { step: 10 }) + fld('rider.unsprungRear', 'Neodpružená hmotnosť vzadu', 'kg', { step: 0.1, dec: 1 }) + fld('rider.unsprungFront', 'Neodpružená hmotnosť vpredu', 'kg', { step: 0.1, dec: 1 }) +
      '<h3>Cieľový sag</h3>' + fld('targets.rear', 'Vzadu (% zdvihu tlmiča)', '%', { step: 1 }) + fld('targets.front', 'Vpredu (% zdvihu vidlice)', '%', { step: 1 }) +
      '<p class="full">Neodpružená hmotnosť: koleso s plášťom, kazeta, brzda a približne polovica zadnej stavby. Výška ťažiska jazdca s bicyklom v stoji býva 1 000–1 200 mm.</p>' },
    { id: 'geo', name: 'Geometria', html: () =>
      txt('name', 'Názov bicykla', { cls: 'full' }) +
      '<h3>Rám (podľa tabuľky výrobcu)</h3>' +
      (bike.family === 'g1' ? sel('size', 'Veľkosť G1 (oficiálna tabuľka)', Object.keys(PR.G1_SIZES).map(k => [k, k])) : '') +
      fld('frame.reach', 'Reach', 'mm') + fld('frame.stack', 'Stack', 'mm') + fld('frame.ha', 'Uhol hlavy', '°', { dec: 2, step: 0.25 }) + fld('frame.sta', 'Uhol sedla (efektívny)', '°', { dec: 2, step: 0.25 }) +
      fld('frame.cs', 'Zadná stavba (chainstay)', 'mm') + fld('frame.bbDrop', 'BB drop', 'mm') + fld('frame.ht', 'Dĺžka hlavovej rúry', 'mm') + fld('frame.st', 'Dĺžka sedlovej rúry', 'mm') +
      '<h3>Tabuľka platí pre</h3>' + fld('frame.refA2C', 'Dĺžku vidlice (A2C)', 'mm') + fld('frame.refOffset', 'Offset vidlice', 'mm') + sel('frame.refFront', 'Predné koleso', wheelOpts, { num: true }) + sel('frame.refRear', 'Zadné koleso', wheelOpts, { num: true }) +
      '<h3>Nasadené kolesá</h3>' + sel('wheels.front', 'Predné koleso', wheelOpts, { num: true }) + sel('wheels.rear', 'Zadné koleso', wheelOpts, { num: true }) +
      chk('frame.keepGeo', 'Mutátor / flip chip: pri inom zadnom kolese zachovať výšku stredu') +
      fld('wheels.front', 'Polomer predného (vlastný)', 'mm', { id: 'f-wheels-front-r' }) + fld('wheels.rear', 'Polomer zadného (vlastný)', 'mm', { id: 'f-wheels-rear-r' }) +
      '<p class="full">Geometria sa prepočíta, keď nasadíš inú vidlicu, iný tlmič alebo kolesá (napr. mullet 29/27,5). Pri G1 mutátory pri zmene zadného kolesa udržia výšku stredu – nechaj zaškrtnuté. Bez mutátora sa zadok s menším kolesom zníži a hlava zostrmie, uhly sa zmenia aj pri menšom prednom kolese.</p>' },
    { id: 'cockpit', name: 'Predstavec', html: () =>
      fld('cockpit.headset', 'Horná miska hlavového zloženia', 'mm') + fld('cockpit.spacers', 'Podložky pod predstavcom', 'mm', { step: 5 }) +
      fld('cockpit.stemLen', 'Dĺžka predstavca', 'mm', { step: 5 }) + fld('cockpit.stemStack', 'Výška upnutia predstavca', 'mm') + fld('cockpit.stemAngle', 'Uhol predstavca (+ hore)', '°') +
      fld('cockpit.barRise', 'Zdvih riadidiel (rise)', 'mm', { step: 5 }) + fld('cockpit.barWidth', 'Šírka riadidiel', 'mm', { step: 10 }) +
      '<p class="full">Výsledok – reach, stack a výška riadidiel bez jazdca a v sagu – je v tabuľke Geometria hore. Viac podložiek alebo väčší rise posunie riadidlá hore a zároveň dozadu (pozdĺž osi hlavy), takže sa skráti efektívny reach.</p>' },
    { id: 'link', name: 'Zadná stavba', html: () => {
      const L = bike.linkage, four = L.type !== 'single', six = L.six && L.six.on;
      const bo = bodyOpts();
      const prow = (key, name, desc) => `<tr><td><b>${name}</b>${desc}</td><td>${inpCell(key + '.0')}</td><td>${inpCell(key + '.1')}</td><td></td></tr>`;
      const srow = (key, name, desc) => `<tr><td><b>${name}</b>${desc}</td><td>${inpCell(key + '.p.0')}</td><td>${inpCell(key + '.p.1')}</td><td><select data-k="${key}.body" data-type="str" id="${fid(key + '.body')}" aria-label="${name} – na článku">${bo.map(x => `<option value="${x[0]}">${x[1]}</option>`).join('')}</select></td></tr>`;
      const ax = E.rearAxle0(bike);
      return sel('linkage.type', 'Typ mechanizmu', [['fourbar', 'Štvorčap (Horst, VPP, DW, páka…)'], ['single', 'Jednočap']]) +
        (four ? sel('linkage.axleOn', 'Zadná os je na', [['cp', 'Spojke (Horst, VPP, DW…)'], ['l1', 'Spodnom ramene (jednočap s pákou)'], ['l2', 'Vahadle']]) : '') +
        (four ? sel('linkage.caliperOn', 'Strmeň brzdy je na', [['cp', 'Spojke'], ['l1', 'Spodnom ramene'], ['l2', 'Vahadle']]) : '') +
        chk('linkage.six.on', 'Tlmič poháňa ďalšie vahadlo (6-čap)') +
        (L.alt ? chk('linkage.alt.on', 'Tlmič v alternatívnej diere: ' + esc(L.alt.label || 'T1′')) : '') +
        `<div class="full scroll"><table class="pts"><thead><tr><th>Bod</th><th>x, mm</th><th>y, mm</th><th>Na článku</th></tr></thead><tbody>` +
        `<tr><td><b>Os</b> zadná os – z dĺžky stavby a BB dropu</td><td id="axX">${nf(ax.x, 1)}</td><td id="axY">${nf(ax.y, 1)}</td><td>záložka Geometria</td></tr>` +
        prow('linkage.points.A', 'A', four ? ' čap spodného ramena na ráme (hlavný čap)' : ' hlavný čap kyvnej vidlice') +
        (four ? prow('linkage.points.B', 'B', ' spodné rameno – spojka (pri Horst čap na stavbe)') + prow('linkage.points.C', 'C', ' spojka – vahadlo') + prow('linkage.points.D', 'D', ' čap vahadla na ráme') : '') +
        srow('linkage.shock1', 'T1', ' oko tlmiča 1') + srow('linkage.shock2', 'T2', ' oko tlmiča 2') +
        (L.alt ? `<tr><td><b>T1′</b> alternatívna diera pre oko 1</td><td>${inpCell('linkage.alt.p.0')}</td><td>${inpCell('linkage.alt.p.1')}</td><td></td></tr>` : '') +
        (six ? prow('linkage.six.E', 'E', ' čap vahadla 2 na ráme') + prow('linkage.six.F', 'F', ' vahadlo 2 – tiahlo') + `<tr><td><b>G</b> tiahlo – mechanizmus</td><td>${inpCell('linkage.six.G.0')}</td><td>${inpCell('linkage.six.G.1')}</td><td><select data-k="linkage.six.gBody" data-type="str" id="${fid('linkage.six.gBody')}" aria-label="G – na článku">${bo.filter(x => ['l1', 'cp', 'l2'].includes(x[0])).map(x => `<option value="${x[0]}">${x[1]}</option>`).join('')}</select></td></tr>` : '') +
        `</tbody></table></div>` +
        `<p class="full">Najrýchlejšie: hore stlač <b>Upraviť body</b>, vlož fotku bicykla zboku, zarovnaj ju na osi kolies a body potiahni na stredy čapov. Body zadávaš v polohe bez jazdca (tlmič vytiahnutý). Vzdialenosť T1–T2 má byť dĺžka tlmiča oko-oko.</p>`;
    } },
    { id: 'shock', name: 'Tlmič', html: () => {
      const sizes = PR.SHOCK_SIZES.map(s => [s[0] + 'x' + s[1], nf(s[0], s[0] % 1 ? 1 : 0) + ' × ' + nf(s[1], s[1] % 1 ? 1 : 0) + ' mm']);
      const cur = bike.shock.e2e + 'x' + bike.shock.stroke;
      if (!sizes.find(s => s[0] === cur)) sizes.unshift([cur, 'Vlastný: ' + nf(+bike.shock.e2e, 1) + ' × ' + nf(+bike.shock.stroke, 1) + ' mm']);
      return txt('shock.label', 'Model (tvoj popis)') +
        `<label class="fld" for="shockSize"><span>Rozmer oko-oko × zdvih</span><select id="shockSize" data-act="shockSize">${sizes.map(s => `<option value="${s[0]}" ${s[0] === cur ? 'selected' : ''}>${s[1]}</option>`).join('')}</select></label>` +
        fld('shock.e2e', 'Oko-oko', 'mm', { dec: 1 }) + fld('shock.stroke', 'Zdvih tlmiča', 'mm', { dec: 1 }) + springForm('shock.spring', 'shock');
    } },
    { id: 'fork', name: 'Vidlica', html: () =>
      txt('fork.label', 'Model (tvoj popis)') +
      `<label class="fld" for="forkPreset"><span>Typ vidlice (nastaví A2C a komory)</span><select id="forkPreset" data-act="forkPreset"><option value="">Vybrať…</option>${PR.FORKS.map(f => `<option value="${f.id}">${esc(f.label)}</option>`).join('')}</select></label>` +
      fld('fork.travel', 'Zdvih', 'mm', { step: 10 }) + fld('fork.a2c', 'Dĺžka A2C', 'mm') + fld('fork.offset', 'Offset', 'mm') +
      '<p class="full">Pri zmene zdvihu sa A2C posunie o rovnaký rozdiel, ako pri výmene vzduchovej jednotky.</p>' + springForm('fork.spring', 'fork') },
    { id: 'drive', name: 'Prevody', html: () =>
      fld('drivetrain.ring', 'Prevodník', 'z.', { step: 1 }) + fld('drivetrain.cog', 'Pastorok pre výpočet', 'z.', { step: 1 }) +
      `<label class="fld" for="cogsCmp"><span>Porovnať aj pastorky</span><span class="inp"><input id="cogsCmp" data-act="cogs" autocomplete="off" inputmode="numeric"><em>z.</em></span></label>` +
      chk('drivetrain.idler.on', 'Napínacia kladka na ráme (high pivot)') +
      fld('drivetrain.idler.p.0', 'Kladka x', 'mm', { show: 'drivetrain.idler.on' }) + fld('drivetrain.idler.p.1', 'Kladka y', 'mm', { show: 'drivetrain.idler.on' }) + fld('drivetrain.idler.teeth', 'Kladka zuby', 'z.', { show: 'drivetrain.idler.on' }) +
      '<p class="full">Anti-squat sa počíta pre zvolený pastorok a výšku ťažiska zo záložky Jazdec. Reťaz ide cez vrch kladky.</p>' },
  ];
  function inpCell(k) { return `<span class="inp"><input id="${fid(k)}" data-k="${k}" inputmode="decimal" autocomplete="off" aria-label="${k}"><em></em></span>`; }
  function renderTabs() { $('#tabs').innerHTML = TABS.map(t => `<button type="button" role="tab" id="tab-${t.id}" aria-selected="${t.id === ui.tab}" data-tab="${t.id}">${t.name}</button>`).join(''); }
  function renderPanel() { renderTabs(); const t = TABS.find(x => x.id === ui.tab); $('#panel').innerHTML = t.html(); $('#panel').setAttribute('aria-labelledby', 'tab-' + t.id); syncInputs(); }
  $('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; ui.tab = b.dataset.tab; renderPanel(); });

  function fmtIn(v, dec) { if (typeof v !== 'number') return v == null ? '' : String(v); const d = dec != null ? +dec : (Math.abs(v) < 10 ? 2 : 1); return String(Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).replace('.', ','); }
  function syncInputs() {
    for (const el of $$('[data-k]')) {
      if (el === document.activeElement && el.tagName !== 'SELECT') continue;
      const v = getP(bike, el.dataset.k);
      if (el.type === 'checkbox') el.checked = !!v;
      else if (el.tagName === 'SELECT') { el.value = String(v); if (el.value !== String(v) && el.dataset.type === 'num') { const o = Array.from(el.options).find(o => +o.value === +v); el.value = o ? o.value : ''; } }
      else el.value = fmtIn(v, el.dataset.dec);
    }
    for (const el of $$('[data-show]')) {
      el.hidden = !el.dataset.show.split('&').every(c => { const m = c.match(/^([\w.]+)(!?=)?(.*)$/); const v = getP(bike, m[1]); return !m[2] ? !!v : m[2] === '=' ? String(v) === m[3] : String(v) !== m[3]; });
    }
    const cs = $('#cogsCmp'); if (cs && cs !== document.activeElement) cs.value = (bike.drivetrain.cogsCompare || []).join(', ');
    for (const k of ['shock', 'fork']) { const el = $('#cal-' + k); if (el) el.textContent = nf(+bike[k].spring.calib || 1, 2); }
    if ($('#axX')) { const ax = E.rearAxle0(bike); $('#axX').textContent = nf(ax.x, 1); $('#axY').textContent = nf(ax.y, 1); }
    $('#btnUndo').disabled = !undo.length;
    for (const el of $$('[data-act=alt]')) el.setAttribute('aria-pressed', String((el.dataset.v === '1') === !!(bike.linkage.alt && bike.linkage.alt.on)));
  }
  // sensible starting dyad for the 6-bar option: driven from the coupler near C, rocker pivot on the frame
  function initSix() {
    const L = bike.linkage, single = L.type === 'single';
    const body = single ? 'l1' : 'cp', A = E.P(L.points.A), Cp = single ? E.P(L.shock2.p) : E.P(L.points.C), Bp = single ? E.rearAxle0(bike) : E.P(L.points.B);
    const G0 = E.add(Cp, E.mul(E.sub(Bp, Cp), 40 / Math.max(1, E.dist(Bp, Cp))));
    let path = [G0];
    if (res && res.ok) path = res.rk.samples.map(s => E.apply(s.st.T[body], G0));
    const a = path[0], z = path[path.length - 1], mid = E.mul(E.add(a, z), 0.5);
    const dir = E.sub(z, a), dl = Math.max(1, Math.hypot(dir.x, dir.y)), n = E.v(-dir.y / dl, dir.x / dl);
    const Ep = E.add(mid, E.mul(n.x > 0 ? n : E.mul(n, -1), 45));
    const reach = Math.max(...path.map(p => E.dist(p, Ep)));
    const l = reach / 2 + 30, d = E.dist(G0, Ep), h = Math.sqrt(Math.max(0, l * l - d * d / 4));
    const m = E.mul(E.add(G0, Ep), 0.5), u = E.mul(E.sub(Ep, G0), 1 / Math.max(1, d)), F = E.add(m, E.v(-u.y * h, u.x * h));
    const r = q => [Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10];
    L.six = { on: true, E: r(Ep), F: r(F), G: r(G0), gBody: body };
  }
  const HOOKS = {
    'fork.travel': (o, n) => { if (o != null && n != null) bike.fork.a2c = Math.round((+bike.fork.a2c + (n - o)) * 10) / 10; },
    'linkage.type': (o, n) => { if (n === 'single') { bike.linkage.axleOn = 'l1'; bike.linkage.caliperOn = 'l1'; for (const s of ['shock1', 'shock2']) if (['cp', 'l2'].includes(bike.linkage[s].body)) bike.linkage[s].body = 'l1'; } else { bike.linkage.axleOn = 'cp'; bike.linkage.caliperOn = 'cp'; } return true; },
    'linkage.six.on': (o, n) => { if (n) initSix(); return true; },
    'linkage.alt.on': () => true,
    'wheels.rear': (o, n) => { if (bike.frame.keepGeo && o != null && n != null) { bike.frame.bbDrop = Math.round((+bike.frame.bbDrop + (n - o)) * 10) / 10; bike.frame.refRear = n; } },
    'size': (o, n) => { const g = PR.G1_SIZES[n]; if (!g) return; const dcs = g.cs - bike.frame.cs; Object.assign(bike.frame, g); const B = bike.linkage.points.B; B[0] = Math.round((B[0] - dcs) * 10) / 10; return true; },
    'shock.spring.type': () => true, 'fork.spring.type': () => true,
  };
  function onField(el, final) {
    const k = el.dataset.k; if (!k) return;
    let val;
    if (el.type === 'checkbox') val = el.checked;
    else if (el.dataset.type === 'str' || el.dataset.type === 'text') val = el.value;
    else { val = parseNum(el.value); if (val == null) return; }
    const old = getP(bike, k);
    if (old === val) { if (final) commit(); return; }
    setP(bike, k, val);
    const h = HOOKS[k], rerender = h ? h(old, val) : false;
    if (k === 'name') renderPicker();
    if (rerender) renderPanel();
    recomputeSoon();
    if (final) commit();
  }
  document.addEventListener('input', e => { const el = e.target; if (el.dataset && el.dataset.k && el.tagName === 'INPUT' && el.type !== 'checkbox') onField(el, false); });
  document.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset && el.dataset.k) { onField(el, true); syncInputs(); return; }
    if (el.dataset && el.dataset.act === 'shockSize') { const [a, b] = el.value.split('x').map(Number); bike.shock.e2e = a; bike.shock.stroke = b; const g = PR.airShock(b); bike.shock.spring.vPos = g.vPos; bike.shock.spring.vNeg = g.vNeg; commit(); recompute(); renderPanel(); }
    if (el.dataset && el.dataset.act === 'forkPreset') { const f = PR.FORKS.find(x => x.id === el.value); if (f) { const g = PR.airFork(f.stanchion, +bike.fork.travel, +bike.fork.spring.psi); Object.assign(bike.fork.spring, { pistonD: g.pistonD, vPos: g.vPos, vNeg: g.vNeg }); bike.fork.a2c = f.a2cBase + +bike.fork.travel; bike.fork.offset = f.offset; bike.fork.stanchion = f.stanchion; bike.fork.label = f.label; commit(); recompute(); renderPanel(); } }
    if (el.dataset && el.dataset.act === 'cogs') { bike.drivetrain.cogsCompare = el.value.split(/[^0-9]+/).map(Number).filter(n => n >= 9 && n <= 60).slice(0, 4); commit(); recompute(); }
  });
  document.addEventListener('keydown', e => {
    const el = e.target; if (!el.dataset || !el.dataset.k || el.tagName !== 'INPUT' || el.type === 'checkbox' || el.dataset.type) return;
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    const st = parseNum(el.dataset.step || '1') * (e.shiftKey ? 10 : 1), v = parseNum(el.value); if (v == null) return;
    e.preventDefault(); el.value = fmtIn(v + (e.key === 'ArrowUp' ? st : -st), el.dataset.dec); onField(el, true);
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.inc && b.dataset.for) { const k = b.dataset.for, v = +getP(bike, k) + +b.dataset.inc; setP(bike, k, Math.max(0, Math.round(v * 10) / 10)); commit(); recompute(); return; }
    if (b.dataset.set) { setP(bike, b.dataset.set, +b.dataset.v); commit(); recompute(); return; }
    const act = b.dataset.act; if (!act) return;
    if (act === 'pct') { bike.rider.rearPct = +b.dataset.v; commit(); recompute(); }
    if (act === 'alt') { bike.linkage.alt.on = b.dataset.v === '1'; commit(); recompute(); if (ui.tab === 'link') renderPanel(); }
    if (act === 'calib' || act === 'calibReset') {
      const kind = b.dataset.v, sp = bike[kind].spring;
      if (act === 'calibReset') { sp.calib = 1; commit(); recompute(); return; }
      const meas = +bike[kind].measured; if (!res || !res.ok || !(meas > 0)) { alertLine(kind, 'Najprv zadaj nameraný sag v mm.'); return; }
      let need;
      if (kind === 'shock') { const r = E.rearAt(res.rk, Math.min(meas, res.rk.stroke)); need = res.loads.rear * r.lr; }
      else need = res.loads.front * Math.sin(bike.frame.ha * E.DEG);
      const have = E.springForce(sp, meas); if (!(have > 0) || !isFinite(have)) return;
      sp.calib = Math.round((+sp.calib || 1) * need / have * 1000) / 1000; commit(); recompute();
    }
  });
  function alertLine(kind, t) { const el = $('#cal-' + kind); if (el) el.textContent = t; }

  /* ---------- export / import ---------- */
  const dlg = $('#ioDlg');
  $('#btnIO').addEventListener('click', () => { $('#ioText').value = JSON.stringify(bike, null, 2); $('#ioMsg').textContent = ''; if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', ''); });
  $('#ioCopy').addEventListener('click', async () => { const t = $('#ioText'); try { await navigator.clipboard.writeText(t.value); $('#ioMsg').textContent = 'Skopírované do schránky.'; } catch (e) { t.select(); $('#ioMsg').textContent = 'Text je označený – skopíruj ho cez Ctrl+C.'; } });
  $('#ioFile').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (!f) return; f.text().then(t => { $('#ioText').value = t; $('#ioMsg').textContent = 'Súbor načítaný – stlač Importovať.'; }); e.target.value = ''; });
  $('#ioImport').addEventListener('click', () => {
    try { const b = JSON.parse($('#ioText').value); if (!b || typeof b !== 'object' || !b.frame || !b.linkage) throw new Error('chýba frame alebo linkage'); if (typeof b.name !== 'string') b.name = 'Importovaný bicykel'; addBike(b); dlg.close ? dlg.close() : dlg.removeAttribute('open'); }
    catch (err) { $('#ioMsg').textContent = 'Neplatný JSON: ' + err.message; }
  });

  /* ---------- boot ---------- */
  function renderAll() { renderResults(); renderBike(); renderCharts(); syncInputs(); }
  renderPicker(); recompute(); renderPanel(); syncSeg();
}
