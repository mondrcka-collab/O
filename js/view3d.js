/* 3D view of the bike (three.js). Meshes are created once and re-posed on every update,
 * so the suspension can be animated. Units: mm in the model, metres in the scene. */
(function (root) {
  'use strict';
  const E = root.MTB;

  function create(host) {
    const T = root.THREE;
    if (!T) return null;
    const S = 0.001;
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, root.devicePixelRatio || 1));
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.domElement.className = 'gl';
    host.appendChild(renderer.domElement);

    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(30, 1, 0.05, 50);
    scene.add(new T.HemisphereLight(0xffffff, 0x9a9a92, 0.75));
    const sun = new T.DirectionalLight(0xffffff, 1.25);
    sun.position.set(-1.2, 3.2, 2.4); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -1.8, right: 1.8, top: 1.8, bottom: -1.8, near: 0.5, far: 8 });
    sun.shadow.bias = -0.0004; sun.shadow.radius = 4;
    scene.add(sun); scene.add(sun.target);
    const fill = new T.DirectionalLight(0xdfe8ff, 0.45); fill.position.set(2, 1.5, -2); scene.add(fill);

    const ground = new T.Mesh(new T.CircleGeometry(3.2, 64), new T.ShadowMaterial({ opacity: 0.22 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
    const groundLine = new T.Mesh(new T.RingGeometry(2.6, 2.605, 96), new T.MeshBasicMaterial({ color: 0x999999, transparent: true, opacity: 0.35 }));
    groundLine.rotation.x = -Math.PI / 2; groundLine.position.y = 0.0005; scene.add(groundLine);

    const M = (c, met, rough, extra) => { const m = new T.MeshStandardMaterial(Object.assign({ color: c, metalness: met, roughness: rough }, extra || {})); m.color.convertSRGBToLinear(); return m; };
    const mat = {
      alu: M(0xc8cbd0, 0.75, 0.32), alu2: M(0xb7bbc1, 0.7, 0.36), black: M(0x1c1c1e, 0.35, 0.45), anod: M(0xf47230, 0.45, 0.35),
      tire: M(0x1b1b1b, 0, 0.92), rim: M(0x2a2a2c, 0.5, 0.4), steel: M(0xd8d8d8, 0.9, 0.2), gold: M(0xc99a3a, 0.85, 0.3),
      fork: M(0x161618, 0.3, 0.4), spring: M(0xf47230, 0.4, 0.4), rotor: M(0xb0b0b0, 0.9, 0.25), saddle: M(0x222222, 0.1, 0.7),
      ring: M(0xf47230, 0.6, 0.3), chain: M(0x6d6d6d, 0.8, 0.4), grip: M(0x303030, 0, 0.8),
    };
    const root3 = new T.Group(); scene.add(root3);
    const pool = {};
    const cyl = new T.CylinderGeometry(1, 1, 1, 20), boxG = new T.BoxGeometry(1, 1, 1), sph = new T.SphereGeometry(1, 16, 12);
    const up = new T.Vector3(0, 1, 0);
    function mesh(key, geo, m) {
      let o = pool[key];
      if (!o) { o = new T.Mesh(geo, m); o.castShadow = true; o.receiveShadow = true; root3.add(o); pool[key] = o; }
      o.visible = true; return o;
    }
    const V = (p, z) => new T.Vector3(p.x * S, p.y * S, (z || 0) * S);
    // cylinder between two points (radius in mm)
    function seg(key, a, b, r, m) {
      const o = mesh(key, cyl, m), d = new T.Vector3().subVectors(b, a), L = d.length();
      o.position.copy(a).addScaledVector(d, 0.5); o.scale.set(r * S, Math.max(L, 1e-6), r * S);
      o.quaternion.setFromUnitVectors(up, d.normalize()); return o;
    }
    // flat bar between two points in a plane z (h = height, t = thickness, mm)
    function bar(key, a, b, h, t, m) {
      const o = mesh(key, boxG, m), d = new T.Vector3().subVectors(b, a), L = d.length();
      o.position.copy(a).addScaledVector(d, 0.5); o.scale.set(L, h * S, t * S);
      o.rotation.set(0, 0, Math.atan2(d.y, d.x)); return o;
    }
    function ball(key, p, r, m) { const o = mesh(key, sph, m); o.position.copy(p); o.scale.setScalar(r * S); return o; }
    function boss(key, p, r, w, m) { const o = mesh(key, cyl, m); o.position.copy(p); o.scale.set(r * S, w * S, r * S); o.rotation.set(Math.PI / 2, 0, 0); return o; }

    // wheels (rebuilt only when radius changes)
    const wheels = {};
    function wheel(key, R, rotorR) {
      if (wheels[key] && wheels[key].R === R) return wheels[key].g;
      if (wheels[key]) root3.remove(wheels[key].g);
      const g = new T.Group();
      const tire = new T.Mesh(new T.TorusGeometry((R - 30) * S, 30 * S, 18, 72), mat.tire); tire.castShadow = true; g.add(tire);
      const rim = new T.Mesh(new T.TorusGeometry((R - 62) * S, 9 * S, 10, 72), mat.rim); g.add(rim);
      const hub = new T.Mesh(new T.CylinderGeometry(22 * S, 22 * S, 120 * S, 20), mat.black); hub.rotation.x = Math.PI / 2; g.add(hub);
      const rotor = new T.Mesh(new T.RingGeometry((rotorR - 22) * S, rotorR * S, 48), mat.rotor); rotor.position.z = -60 * S; g.add(rotor);
      rotor.material.side = T.DoubleSide;
      const pts = [];
      for (let i = 0; i < 32; i++) {
        const a = i / 32 * Math.PI * 2, side = i % 2 ? 1 : -1, h = new T.Vector3(Math.cos(a + 0.2 * side) * 22 * S, Math.sin(a + 0.2 * side) * 22 * S, side * 45 * S);
        pts.push(h, new T.Vector3(Math.cos(a) * (R - 70) * S, Math.sin(a) * (R - 70) * S, 0));
      }
      g.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: 0x777777 })));
      root3.add(g); wheels[key] = { R, g }; return g;
    }
    // unit coil spring along +y (scaled to length)
    let coilMesh = null, coilLen = -1;
    function coil(lenM) {
      if (!coilMesh) { coilMesh = new T.Mesh(new T.BufferGeometry(), mat.spring); coilMesh.castShadow = true; root3.add(coilMesh); }
      if (Math.abs(lenM - coilLen) > 0.0005) {
        const pts = [], turns = 8.5, n = 300, R = 0.031;
        for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * Math.PI * 2; pts.push(new T.Vector3(Math.cos(a) * R, t * lenM, Math.sin(a) * R)); }
        coilMesh.geometry.dispose(); coilMesh.geometry = new T.TubeGeometry(new T.CatmullRomCurve3(pts), n, 0.0042, 8, false); coilLen = lenM;
      }
      return coilMesh;
    }

    // camera orbit
    const cam = { yaw: -0.62, pitch: 0.2, dist: 2.9, target: new T.Vector3(0.2, 0.55, 0) };
    function placeCam() {
      cam.pitch = Math.max(-0.1, Math.min(1.45, cam.pitch)); cam.dist = Math.max(1.2, Math.min(7, cam.dist));
      const c = Math.cos(cam.pitch);
      camera.position.set(cam.target.x + cam.dist * c * Math.sin(cam.yaw), cam.target.y + cam.dist * Math.sin(cam.pitch), cam.target.z + cam.dist * c * Math.cos(cam.yaw));
      camera.lookAt(cam.target); render();
    }
    const VIEWS = { side: [0, 0.04, 2.9], q34: [-0.62, 0.2, 2.9], front: [-1.25, 0.18, 2.8], rear: [2.2, 0.25, 2.9], top: [-0.2, 1.3, 3.1] };
    let anim = 0;
    function setView(n) {
      const v = VIEWS[n] || VIEWS.q34, from = [cam.yaw, cam.pitch, cam.dist], t0 = performance.now();
      const reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
      cancelAnimationFrame(anim);
      const step = t => { const k = reduce ? 1 : Math.min(1, (t - t0) / 600), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; cam.yaw = from[0] + (v[0] - from[0]) * e; cam.pitch = from[1] + (v[1] - from[1]) * e; cam.dist = from[2] + (v[2] - from[2]) * e; placeCam(); if (k < 1) anim = requestAnimationFrame(step); };
      anim = requestAnimationFrame(step);
    }
    const el = renderer.domElement, ptrs = new Map();
    let last = null, pinch = 0;
    el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); last = [e.clientX, e.clientY]; cancelAnimationFrame(anim); });
    el.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) cam.dist *= pinch / d; pinch = d; placeCam(); return; }
      cam.yaw -= (e.clientX - last[0]) * 0.008; cam.pitch += (e.clientY - last[1]) * 0.006; last = [e.clientX, e.clientY]; placeCam();
    });
    const upH = e => { ptrs.delete(e.pointerId); pinch = 0; if (ptrs.size === 1) last = [...ptrs.values()][0]; };
    el.addEventListener('pointerup', upH); el.addEventListener('pointercancel', upH);
    el.addEventListener('wheel', e => { e.preventDefault(); cam.dist *= Math.exp(e.deltaY * 0.0012); placeCam(); }, { passive: false });
    el.addEventListener('keydown', e => { const k = { ArrowLeft: [0.1, 0], ArrowRight: [-0.1, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[e.key]; if (!k) return; e.preventDefault(); cam.yaw += k[0]; cam.pitch += k[1]; placeCam(); });
    el.tabIndex = 0; el.setAttribute('aria-label', '3D model bicykla – ťahaj na otáčanie, koliesko na priblíženie');

    function render() { renderer.render(scene, camera); }
    function resize() {
      const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
      renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
      camera.aspect = w / h; camera.updateProjectionMatrix(); render();
    }
    const ro = new ResizeObserver(resize); ro.observe(host);

    // ---- pose the bike ----
    let centred = false;
    function update(o) {
      const { bike, m, st, gr } = o, s = o.s;
      for (const k in pool) pool[k].visible = false;
      const to = p => gr.to(p), at = (body, p) => E.apply(st.T[body], p);
      const P3 = (p, z) => V(to(p), z);
      const fk = E.forkPoints(bike, s), ck = E.cockpit(bike);
      const Ra = st.axle, Fa = fk.axle;
      const sta = bike.frame.sta * E.DEG, stDir = E.v(-Math.cos(sta), Math.sin(sta));
      const stTop = E.mul(stDir, +bike.frame.st), bb = E.v(0, 0);

      // wheels
      const rw = wheel('r', gr.Rr, 90), fw = wheel('f', gr.Rf, 100);
      rw.position.copy(P3(Ra)); fw.position.copy(P3(Fa));
      // main frame (raw aluminium)
      const htT = fk.htTop, htB = fk.htBottom;
      seg('ht', P3(htT), P3(htB), 27, mat.alu);
      seg('dt', P3(E.add(htB, E.mul(fk.d, -20))), P3(bb), 25, mat.alu);
      seg('tt', P3(E.add(htT, E.mul(fk.d, 25))), P3(E.mul(stDir, +bike.frame.st * 0.86)), 20, mat.alu);
      seg('st', P3(bb), P3(stTop), 19, mat.alu);
      seg('bb', P3(bb, -42), P3(bb, 42), 22, mat.alu);
      // frame bosses to frame pivots
      const nearest = p => { let best = bb, bd = Infinity; for (const [a, b] of [[bb, stTop], [bb, E.add(htB, E.mul(fk.d, -20))]]) { const ab = E.sub(b, a), t = Math.max(0, Math.min(1, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y) / (ab.x * ab.x + ab.y * ab.y))), q = E.add(a, E.mul(ab, t)), d = E.dist(p, q); if (d < bd) { bd = d; best = q; } } return best; };
      const fpts = [['A', m.A, 34]]; if (m.type === 'fourbar') fpts.push(['D', m.D, 22]);
      if (m.s1.body === 'frame') fpts.push(['S1', m.s1.p, 14]); if (m.s2.body === 'frame') fpts.push(['S2', m.s2.p, 14]);
      if (m.six) fpts.push(['E', m.E, 22]);
      for (const [k, p, w] of fpts) { for (const z of [-w, w]) bar('fb' + k + z, P3(p, z), P3(nearest(p), z), 26, 8, mat.alu2); boss('fbo' + k, P3(p), 13, w * 2 + 10, mat.black); }
      // seatpost & saddle
      const post = E.mul(stDir, +bike.frame.st + 210);
      seg('post', P3(stTop), P3(post), 15, mat.black);
      const sd = mesh('saddle', sph, mat.saddle), sp = P3(E.add(post, E.v(-15, 26)));
      sd.position.copy(sp); sd.scale.set(0.135, 0.028, 0.068); sd.rotation.set(0, 0, -gr.beta);
      const sn = mesh('saddleNose', sph, mat.saddle); sn.position.copy(P3(E.add(post, E.v(95, 24)))); sn.scale.set(0.07, 0.022, 0.03);
      // fork (offset at the crown, two legs)
      seg('steer', P3(fk.crown), P3(ck.capTop), 15, mat.black);
      const seal = E.add(Fa, E.mul(fk.d, -(+bike.fork.a2c - +bike.fork.travel - 25)));
      bar('crown', P3(E.add(fk.crown, E.mul(fk.n, -26))), P3(E.add(fk.crownFwd, E.mul(fk.n, 28))), 34, 150, mat.fork);
      for (const z of [-56, 56]) {
        seg('stan' + z, P3(fk.crownFwd, z), P3(seal, z), 19, mat.gold);
        seg('low' + z, P3(seal, z), P3(Fa, z), 26, mat.fork);
        ball('drop' + z, P3(Fa, z), 24, mat.fork);
      }
      seg('arch', P3(E.add(seal, E.mul(fk.d, 40)), -56), P3(E.add(seal, E.mul(fk.d, 40)), 56), 16, mat.fork);
      seg('axleF', P3(Fa, -75), P3(Fa, 75), 8, mat.steel);
      // cockpit
      seg('spacers', P3(htT), P3(ck.top), 20, mat.black);
      seg('stemcap', P3(ck.top), P3(ck.capTop), 22, mat.black);
      bar('stem', P3(ck.stemC), P3(ck.clamp), 36, 44, mat.black);
      seg('rise', P3(ck.clamp), P3(ck.bar), 14, mat.black);
      const bw = (+bike.cockpit.barWidth || 780) / 2;
      seg('barL', P3(ck.clamp, 0), P3(ck.bar, -bw * 0.55), 12, mat.black); seg('barR', P3(ck.clamp, 0), P3(ck.bar, bw * 0.55), 12, mat.black);
      seg('barEL', P3(ck.bar, -bw * 0.55), P3(ck.bar, -bw), 12, mat.black); seg('barER', P3(ck.bar, bw * 0.55), P3(ck.bar, bw), 12, mat.black);
      seg('gripL', P3(ck.bar, -bw), P3(ck.bar, -bw + 135), 16, mat.grip); seg('gripR', P3(ck.bar, bw - 135), P3(ck.bar, bw), 16, mat.grip);
      // drivetrain
      const ch = E.chain(bike, Ra), crank = E.mul(E.v(Math.cos(-0.6), Math.sin(-0.6)), 170);
      if (!pool.ring || pool.ring.userData.r !== ch.rr) { if (pool.ring) root3.remove(pool.ring); pool.ring = new T.Mesh(new T.TorusGeometry((ch.rr - 6) * S, 7 * S, 8, 48), mat.ring); pool.ring.userData.r = ch.rr; pool.ring.castShadow = true; root3.add(pool.ring); }
      pool.ring.visible = true; pool.ring.position.copy(P3(bb, 52));
      const spider = mesh('spider', cyl, mat.black); spider.position.copy(P3(bb, 50)); spider.scale.set(ch.rr * 0.55 * S, 6 * S, ch.rr * 0.55 * S); spider.rotation.set(Math.PI / 2, 0, 0);
      bar('crankR', P3(bb, 62), P3(crank, 62), 30, 16, mat.black); bar('crankL', P3(bb, -62), P3(E.mul(crank, -1), -62), 30, 16, mat.black);
      bar('pedalR', P3(crank, 75), P3(crank, 175), 14, 100, mat.black); bar('pedalL', P3(E.mul(crank, -1), -75), P3(E.mul(crank, -1), -175), 14, 100, mat.black);
      for (let i = 0; i < 6; i++) { const c = mesh('cas' + i, cyl, mat.steel), r = ch.rc * (1 - i * 0.14); c.position.copy(P3(Ra, 30 + i * 6)); c.scale.set(Math.max(20, r) * S, 2.4 * S, Math.max(20, r) * S); c.rotation.set(Math.PI / 2, 0, 0); }
      for (const [i, sg] of ch.segs.entries()) seg('chain' + i, P3(sg.p1, 52), P3(sg.p2, 52), 4, mat.chain);
      if (ch.idler) { const c = mesh('idler', cyl, mat.black); c.position.copy(P3(ch.idler, 52)); c.scale.set(ch.ri * S, 10 * S, ch.ri * S); c.rotation.set(Math.PI / 2, 0, 0); }
      seg('axleR', P3(Ra, -76), P3(Ra, 76), 8, mat.steel);

      // rear linkage
      const B = st.B, C = st.C;
      if (m.type === 'fourbar') {
        // lower arm A-B (chainstays), coupler B-C-axle (seatstays + dropouts), rocker D-C (+ shock eye)
        for (const z of [-1, 1]) {
          bar('cs' + z, P3(at('l1', m.A), z * 40), P3(B, z * 66), 30, 14, m.axleOn === 'l1' ? mat.alu : mat.alu2);
          if (m.axleOn === 'l1') bar('csx' + z, P3(B, z * 66), P3(Ra, z * 70), 30, 14, mat.alu2);
          bar('ss' + z, P3(B, z * 70), P3(C, z * 30), 26, 12, mat.alu);
          if (m.axleOn === 'cp') { bar('do' + z, P3(B, z * 72), P3(Ra, z * 72), 40, 12, mat.black); bar('do2' + z, P3(Ra, z * 72), P3(E.add(B, E.mul(E.sub(C, B), 0.12)), z * 70), 30, 12, mat.alu); }
          const rk = [m.D, C]; if (m.s1.body === 'l2') rk.push(st.s1); if (m.s2.body === 'l2') rk.push(st.s2);
          for (let i = 0; i < rk.length; i++) for (let j = i + 1; j < rk.length; j++) bar('rk' + z + i + j, P3(rk[i], z * 22), P3(rk[j], z * 22), 30, 10, mat.black);
        }
        for (const [k, p, w] of [['B', B, 150], ['C', C, 70], ['Dp', m.D, 52]]) boss('pv' + k, P3(p), 12, w, mat.black);
      } else {
        for (const z of [-1, 1]) {
          bar('sa' + z, P3(m.A, z * 40), P3(Ra, z * 70), 34, 14, mat.alu);
          const top = m.s1.body === 'l1' ? st.s1 : st.s2;
          bar('sa2' + z, P3(Ra, z * 70), P3(top, z * 24), 26, 12, mat.alu);
          bar('sa3' + z, P3(m.A, z * 40), P3(top, z * 24), 26, 12, mat.alu2);
        }
      }
      boss('pvA', P3(m.A), 14, 90, mat.black);
      if (m.six) {
        for (const z of [-1, 1]) { bar('r2' + z, P3(m.E, z * 22), P3(st.F, z * 22), 28, 10, mat.black); bar('l3' + z, P3(st.G, z * 30), P3(st.F, z * 26), 18, 10, mat.alu2); }
        boss('pvF', P3(st.F), 10, 60, mat.black); boss('pvG', P3(st.G), 10, 70, mat.black);
      }
      // shock: body on eye 1, shaft + coil to eye 2
      {
        const e1 = st.s1, e2 = st.s2, u = E.mul(E.sub(e2, e1), 1 / Math.max(1e-6, E.dist(e1, e2)));
        const e2e = +bike.shock.e2e, stroke = +bike.shock.stroke, body = Math.max(40, e2e - stroke - 14);
        const bodyEnd = E.add(e1, E.mul(u, body)), isCoil = bike.shock.spring.type === 'coil';
        seg('shBody', P3(E.add(e1, E.mul(u, 14))), P3(bodyEnd), isCoil ? 17 : 28, mat.black);
        seg('shShaft', P3(bodyEnd), P3(E.add(e2, E.mul(u, -12))), 8, mat.steel);
        if (isCoil) {
          const cA = P3(E.add(e1, E.mul(u, body * 0.42))), cB = P3(E.add(e2, E.mul(u, -26))), d = new T.Vector3().subVectors(cB, cA);
          const cm2 = coil(d.length()); cm2.visible = true; cm2.position.copy(cA); cm2.quaternion.setFromUnitVectors(up, d.normalize());
          seg('shCupA', P3(E.add(e1, E.mul(u, body * 0.42 - 3))), P3(E.add(e1, E.mul(u, body * 0.42 + 3))), 36, mat.gold);
          seg('shCupB', P3(E.add(e2, E.mul(u, -29))), P3(E.add(e2, E.mul(u, -22))), 34, mat.black);
        } else {
          seg('shCan', P3(E.add(e1, E.mul(u, 20))), P3(E.add(bodyEnd, E.mul(u, 6))), 30, mat.alu2);
          if (coilMesh) coilMesh.visible = false;
        }
        if (o.res && o.res.sag && o.res.rk) {
          const x = e2e - E.dist(e1, e2), ds = Math.max(0, o.res.sag.rear.x - x);
          seg('oringR', P3(E.add(bodyEnd, E.mul(u, ds))), P3(E.add(bodyEnd, E.mul(u, ds + 3))), 11, mat.anod);
          const dsf = Math.max(0, o.res.sag.front.s - s);
          for (const z of [-56, 56]) seg('oringF' + z, P3(E.add(seal, E.mul(fk.d, -dsf)), z), P3(E.add(seal, E.mul(fk.d, -dsf - 3)), z), 22, mat.anod);
        }
        for (const [k, p] of [['e1', e1], ['e2', e2]]) boss('eye' + k, P3(p), 11, 34, mat.steel);
      }
      if (!isCoilVisible(bike) && coilMesh) coilMesh.visible = false;

      // centre camera on the bike once
      const midx = (to(Ra).x + to(Fa).x) / 2 * S;
      if (!centred) { cam.target.set(midx, 0.5, 0); sun.target.position.set(midx, 0, 0); ground.position.x = midx; groundLine.position.x = midx; centred = true; placeCam(); }
      render();
    }
    function isCoilVisible(b) { return b.shock.spring.type === 'coil'; }
    function recentre() { centred = false; }
    resize();
    return { update, resize, setView, recentre, el: renderer.domElement };
  }
  root.MTB_3D = { create };
})(typeof self !== 'undefined' ? self : this);
