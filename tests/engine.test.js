// Run: npm test
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');
const PR = require('../js/presets.js');

const clone = o => JSON.parse(JSON.stringify(o));
const bike = id => clone(PR.BIKES.find(b => b.id === id));
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} vs ${b} (±${tol})`);

test('four-bar keeps link lengths through the travel', () => {
  const b = bike('nicolai-g1-l'), rk = E.rearKinematics(b), m = rk.m;
  for (const s of rk.samples) {
    near(E.dist(m.A, s.st.B), E.dist(m.A, m.B), 1e-6, 'A-B');
    near(E.dist(s.st.B, s.st.C), m.lBC, 1e-6, 'B-C');
    near(E.dist(m.D, s.st.C), m.lDC, 1e-6, 'D-C');
  }
  near(rk.samples[rk.samples.length - 1].x, b.shock.stroke, 0.05, 'full stroke used');
});

test('reference geometry is level and reproduces the table', () => {
  const b = bike('nicolai-g1-l'), r = E.analyze(b), g = r.top.geo;
  near(g.pitch, 0, 0.01, 'pitch'); near(g.ha, b.frame.ha, 0.01, 'HA');
  near(g.reach, b.frame.reach, 0.1, 'reach'); near(g.stack, b.frame.stack, 0.1, 'stack');
  near(g.bbh, b.wheels.rear - b.frame.bbDrop, 0.1, 'BB height');
});

test('single pivot: leverage ratio equals the lever-arm ratio', () => {
  const b = bike('tpl-single');
  // shock perpendicular to the swingarm at a known radius gives LR = r_axle / r_shock at top-out
  const A = [0, 50]; b.linkage.points.A = A;
  const ax = E.rearAxle0(b), ra = Math.hypot(ax.x - A[0], ax.y - A[1]);
  const u = [(ax.x - A[0]) / ra, (ax.y - A[1]) / ra], rs = 120;
  const m = [A[0] + u[0] * rs, A[1] + u[1] * rs];
  b.linkage.shock2 = { body: 'l1', p: m };
  b.linkage.shock1 = { body: 'frame', p: [m[0] + u[1] * 210, m[1] - u[0] * 210] };
  b.shock.e2e = 210;
  const rk = E.rearKinematics(b);
  // vertical wheel motion over shock motion at the start
  const expected = ra / rs * Math.abs(u[0]);
  near(rk.samples[1].lr, expected, 0.03, 'LR');
});

test('air spring is zero at top-out and recommendation hits the target sag', () => {
  const b = bike('tpl-horst');
  assert.strictEqual(E.springForce(b.shock.spring, 0), 0);
  const r = E.analyze(b);
  b.shock.spring.psi = r.rec.rear.psi; b.fork.spring.psi = r.rec.front.psi;
  const r2 = E.analyze(b);
  near(r2.sag.rear.pctStroke, b.targets.rear, 0.3, 'rear sag');
  near(r2.sag.front.pct, b.targets.front, 0.3, 'front sag');
});

test('coil recommendation hits the target sag', () => {
  const b = bike('nicolai-g1-l');
  b.shock.spring.type = 'coil'; b.shock.spring.preload = 2;
  const r = E.analyze(b);
  b.shock.spring.rate = r.rec.rear.rate;
  near(E.analyze(b).sag.rear.pctStroke, b.targets.rear, 0.3, 'coil sag');
});

test('no chain growth when the pivot is the BB centre and sprockets are equal', () => {
  const b = bike('tpl-single');
  b.linkage.points.A = [0, 0];
  b.drivetrain.ring = 32; b.drivetrain.cog = 32;
  const r = E.analyze(b);
  for (const c of r.curves) near(c.kick, 0, 1e-6, 'kickback');
});

test('anti-squat construction for a single pivot (hand-checked)', () => {
  const b = bike('tpl-single');
  b.wheels.front = b.wheels.rear = b.frame.refFront = b.frame.refRear = 380;
  b.linkage.points.A = [-20, 80];
  const rk = E.rearKinematics(b), ps = E.pose(b, rk, 0, 0), an = E.antis(b, rk, ps);
  // manual: Q = intersection of chain line and axle-pivot line; squat line through rear contact
  const ax = ps.Ra, A = { x: -20, y: 80 }, ch = E.chain(b, ax);
  const p1 = ch.force.p1, p2 = ch.force.p2;
  const det = (a, b2, c, d) => a * d - b2 * c;
  const x1 = ax.x, y1 = ax.y, x2 = A.x, y2 = A.y, x3 = p1.x, y3 = p1.y, x4 = p2.x, y4 = p2.y;
  const den = det(x1 - x2, y1 - y2, x3 - x4, y3 - y4);
  const qx = det(det(x1, y1, x2, y2), x1 - x2, det(x3, y3, x4, y4), x3 - x4) / den;
  const qy = det(det(x1, y1, x2, y2), y1 - y2, det(x3, y3, x4, y4), y3 - y4) / den;
  const rc = { x: ax.x, y: ax.y - 380 }, fx = ps.Fa.x;
  const h = (qy - rc.y) / (qx - rc.x) * (fx - rc.x);
  near(an.as, h / b.rider.com * 100, 0.05, 'AS');
});

test('G1 preset matches the published kinematics', () => {
  const b = bike('nicolai-g1-l'), r = E.analyze(b);
  near(r.summary.travel, 175, 1, 'travel 175');
  near(r.summary.progression, 31, 1.5, 'progression 31 %');
  // published: AS 100 % at 30 % sag (CoG 1180, 32/44), AR 62 % at 30 % sag (CoG 950)
  b.shock.spring.rate = r.rec.rear.rate; b.fork.spring.psi = r.rec.front.psi;
  const r2 = E.analyze(b);
  near(r2.sagAntis.as, 100, 5, 'anti-squat'); near(r2.sagAntis.ar, 62, 5, 'anti-rise');
  b.linkage.alt.on = true;
  near(E.analyze(b).summary.travel, 162, 1, 'second shock hole gives 162 mm');
});

test('rear wheel mutator keeps the BB height on a mullet', () => {
  const b = bike('nicolai-g1-l'), h0 = E.analyze(b).top.geo.bbh;
  b.frame.bbDrop += 357 - b.wheels.rear; b.frame.refRear = 357; b.wheels.rear = 357;
  near(E.analyze(b).top.geo.bbh, h0, 0.5, 'BB height');
});

test('more spacers raise the bar and pull it back', () => {
  const b = bike('nicolai-g1-l'), g0 = E.analyze(b).top.geo;
  b.cockpit.spacers += 20; const g1 = E.analyze(b).top.geo;
  near(g1.barStack - g0.barStack, 20 * Math.sin(b.frame.ha * E.DEG), 0.2, 'stack');
  assert.ok(g1.barReach < g0.barReach);
});

test('every preset analyses without errors', () => {
  for (const p of PR.BIKES) {
    const r = E.analyze(clone(p));
    assert.ok(r.ok, p.id); assert.deepStrictEqual(r.errors, [], p.id);
  }
});
