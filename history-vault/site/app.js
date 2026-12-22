/* History Vault — a 3D family tree of 1,000 historical events.
   Data: data/index.json (all events, eras, branches) + data/b<era>-<branch>.json (article text, loaded on demand).
   Layouts: tree (3D trunk, era limbs, branch boughs, event twigs), chart (top-down family chart), time (era columns by date). */
{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ERA_COL = ['#e3a86a', '#ffd36e', '#ff8f6b', '#7dffcf', '#86ecff', '#ff6b8a', '#b9a0ff', '#6fb7ff'];
const fmtYear = y => y < -9999 ? Math.round(-y / 1000).toLocaleString() + ',000 BCE' : y < 0 ? (-y) + ' BCE' : y < 1000 ? y + ' CE' : String(y);
const K = 10; // points per edge path

let DATA, nodes = [], edges = [], byId = new Map(), view = 'tree', selected = -1, hovered = -1, focusEra = -1, focusBranch = -1;
const bodyCache = new Map();

/* ---------- loading ---------- */
async function getJSON(url, onBytes) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  if (!r.body || !onBytes) return r.json();
  const rd = r.body.getReader(); const parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onBytes(n) }
  return JSON.parse(new TextDecoder().decode(await new Blob(parts).arrayBuffer()));
}

/* ---------- graph ---------- */
function buildGraph() {
  const add = n => { n.i = nodes.length; n.kids = []; nodes.push(n); return n };
  const root = add({ kind: 'root', label: 'Human History', size: 30, col: '#ffffff', e: -1, b: -1 });
  DATA.eras.forEach((era, ei) => {
    const en = add({ kind: 'era', label: era.name, sub: era.span, size: 20, col: ERA_COL[ei], e: ei, b: -1, par: root.i });
    era.branches.forEach((br, bi) => { br.node = add({ kind: 'branch', label: br.name, desc: br.desc, size: 12, col: ERA_COL[ei], e: ei, b: bi, par: en.i }) });
    era.node = en;
  });
  for (const ev of DATA.events) {
    const n = add({ kind: 'ev', label: ev.t, ev, size: 6.2, col: ERA_COL[ev.e], e: ev.e, b: ev.b });
    byId.set(ev.id, n);
  }
  for (const n of nodes) if (n.kind === 'ev') {
    const p = n.ev.par && byId.get(n.ev.par);
    n.par = p ? p.i : DATA.eras[n.e].branches[n.b].node.i;
  }
  for (const n of nodes) if (n.par != null) { nodes[n.par].kids.push(n.i); edges.push({ a: n.par, b: n.i }) }
  for (const n of nodes) n.kids.sort((x, y) => (nodes[x].ev?.y ?? 0) - (nodes[y].ev?.y ?? 0));
  // generation depth and leaf slots inside each branch (tidy family-tree order)
  for (const era of DATA.eras) for (const br of era.branches) {
    let slot = 0; const B = br.node;
    const walk = (i, d) => { const n = nodes[i]; n.depth = d; if (!n.kids.length) { n.slot = slot++; return n.slot }
      const s = n.kids.map(k => walk(k, d + 1)); n.slot = (s[0] + s[s.length - 1]) / 2; return n.slot };
    B.kids.forEach(k => walk(k, 1)); B.slots = Math.max(1, slot); B.maxDepth = 0;
    const sub = []; const col = i => { sub.push(i); nodes[i].kids.forEach(col) }; B.kids.forEach(col);
    B.sub = sub; sub.forEach(i => B.maxDepth = Math.max(B.maxDepth, nodes[i].depth));
  }
  // rank of each event inside its era by date, for the timeline
  DATA.eras.forEach((era, ei) => { const evs = nodes.filter(n => n.kind === 'ev' && n.e === ei).sort((a, b) => a.ev.y - b.ev.y); evs.forEach((n, r) => { n.rank = (r + .5) / evs.length }) });
}

/* ---------- layouts ---------- */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const hdir = a => V(Math.cos(a), 0, Math.sin(a));
function layoutTree() {
  const P = nodes.map(() => V(0, 0, 0)); const aux = {};
  P[0].set(0, -60, 0);
  DATA.eras.forEach((era, ei) => {
    const th = ei * 2.39996 + .6, A = V(0, 40 + ei * 92, 0);
    const E = A.clone().addScaledVector(hdir(th), 175).add(V(0, 60, 0)); P[era.node.i].copy(E); aux[era.node.i] = { A, th };
    const nb = era.branches.length;
    era.branches.forEach((br, bi) => {
      const ph = th + (bi - (nb - 1) / 2) * .52, out = hdir(ph), side = V(-Math.sin(ph), 0, Math.cos(ph));
      const B = E.clone().addScaledVector(out, 125).add(V(0, 26 + (bi % 2 ? 24 : 0), 0)); P[br.node.i].copy(B); aux[br.node.i] = { th: ph };
      const mid = (br.node.slots - 1) / 2;
      for (const i of br.node.sub) { const n = nodes[i];
        P[i].copy(B).addScaledVector(out, n.depth * 23).addScaledVector(side, (n.slot - mid) * 10.5).add(V(0, n.depth * 13 + (Math.round(n.slot) % 2) * 5, 0)) }
    });
  });
  const path = (e, Pa, Pb, out, o) => {
    const a = nodes[e.a];
    if (a.kind === 'root') { // up the trunk, then out along the limb
      const A = aux[e.b].A, c = A.clone().addScaledVector(hdir(aux[e.b].th), 70).add(V(0, 45, 0));
      for (let k = 0; k < K; k++) { const t = k / (K - 1); let p;
        if (t <= .5) p = Pa.clone().lerp(A, t / .5); else { const u = (t - .5) / .5; p = bez(A, c, Pb, u) }
        out[o + k * 3] = p.x; out[o + k * 3 + 1] = p.y; out[o + k * 3 + 2] = p.z }
      return }
    const c = Pa.clone().lerp(Pb, .5); c.y = Math.min(Pa.y, Pb.y) + Math.abs(Pb.y - Pa.y) * .15;
    for (let k = 0; k < K; k++) { const p = bez(Pa, c, Pb, k / (K - 1)); out[o + k * 3] = p.x; out[o + k * 3 + 1] = p.y; out[o + k * 3 + 2] = p.z }
  };
  return { P, path, cam: V(620, 520, 900), tgt: V(0, 330, 0) };
}
function layoutChart() {
  const P = nodes.map(() => V(0, 0, 0)); const SW = 10; let x = 0;
  DATA.eras.forEach((era, ei) => {
    const xs = [];
    era.branches.forEach(br => { const B = br.node; const x0 = x;
      for (const i of B.sub) { const n = nodes[i]; P[i].set(x0 + n.slot * SW, 30 - n.depth * 58, 0) }
      const bx = x0 + (B.slots - 1) / 2 * SW; P[B.i].set(bx, 40, 0); xs.push(bx); x += B.slots * SW + 40 });
    P[era.node.i].set(xs.reduce((s, v) => s + v, 0) / xs.length, 170, 0); x += 90;
  });
  const mid = x / 2; P.forEach(p => p.x -= mid);
  P[0].set(0, 320, 0);
  const path = (e, Pa, Pb, out, o) => { // genealogy elbow: down, across, down
    const ym = Pa.y - Math.min(26, (Pa.y - Pb.y) * .45); const pts = [Pa, V(Pa.x, ym, 0), V(Pb.x, ym, 0), Pb];
    const L = [0, ...[1, 2, 3].map(i => pts[i].distanceTo(pts[i - 1]))]; for (let i = 1; i < 4; i++) L[i] += L[i - 1];
    for (let k = 0; k < K; k++) { const d = k / (K - 1) * L[3]; let s = 1; while (s < 3 && L[s] < d) s++;
      const u = L[s] === L[s - 1] ? 0 : (d - L[s - 1]) / (L[s] - L[s - 1]); const p = pts[s - 1].clone().lerp(pts[s], u);
      out[o + k * 3] = p.x; out[o + k * 3 + 1] = p.y; out[o + k * 3 + 2] = p.z }
  };
  return { P, path, cam: V(0, 60, 2600), tgt: V(0, 60, 0) };
}
function layoutTime() {
  const P = nodes.map(() => V(0, 0, 0)); const W = 430, X0 = -W * 4;
  P[0].set(X0 - 160, 260, 0);
  DATA.eras.forEach((era, ei) => {
    const x0 = X0 + ei * W; P[era.node.i].set(x0 + W * .46, 260, 0);
    era.branches.forEach((br, bi) => { const ly = 170 - bi * 52; P[br.node.i].set(x0 - 4, ly, 0);
      for (const i of br.node.sub) { const n = nodes[i]; P[i].set(x0 + 14 + n.rank * W * .86, ly + ((n.depth % 3) - 1) * 9, (n.depth % 2) * 8) } });
  });
  const path = (e, Pa, Pb, out, o) => { const c = Pa.clone().lerp(Pb, .5); const k = nodes[e.a].kind;
    if (k === 'ev') c.y += Math.min(60, Pa.distanceTo(Pb) * .22); else if (k === 'branch') c.set(Pa.x, Pb.y, (Pa.z + Pb.z) / 2); else c.set(Pb.x, Pa.y, 0);
    for (let k = 0; k < K; k++) { const p = bez(Pa, c, Pb, k / (K - 1)); out[o + k * 3] = p.x; out[o + k * 3 + 1] = p.y; out[o + k * 3 + 2] = p.z } };
  return { P, path, cam: V(0, 0, 2300), tgt: V(0, 0, 0) };
}
const LAYOUTS = { tree: layoutTree, chart: layoutChart, time: layoutTime };
function bez(a, c, b, t) { const u = 1 - t; return V(u * u * a.x + 2 * u * t * c.x + t * t * b.x, u * u * a.y + 2 * u * t * c.y + t * t * b.y, u * u * a.z + 2 * u * t * c.z + t * t * b.z) }
function computeLayout(name) {
  const L = LAYOUTS[name](); const N = nodes.length;
  const pos = new Float32Array(N * 3); L.P.forEach((p, i) => { pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z });
  const ep = new Float32Array(edges.length * K * 3); edges.forEach((e, j) => L.path(e, L.P[e.a], L.P[e.b], ep, j * K * 3));
  return { pos, ep, cam: L.cam, tgt: L.tgt };
}

/* ---------- three.js scene ---------- */
const canvas = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x000000, .00022);
const camera = new THREE.PerspectiveCamera(50, 1, 1, 20000);
const controls = new THREE.OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = .08; controls.maxDistance = 6000; controls.minDistance = 20;
controls.autoRotateSpeed = .35;
let composer = null, bloom = null;
try {
  composer = new THREE.EffectComposer(renderer); composer.addPass(new THREE.RenderPass(scene, camera));
  bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), .95, .55, .08); composer.addPass(bloom);
} catch (e) { composer = null }

const ptVS = `attribute float size; attribute vec3 color; attribute float alpha; uniform float uScale; varying vec3 vC; varying float vA;
void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(size*uScale/-mv.z,1.5,180.); vC=color; vA=alpha; }`;
const ptFS = `varying vec3 vC; varying float vA; void main(){ float d=length(gl_PointCoord-.5); if(d>.5) discard;
float glow=exp(-d*d*16.); float core=smoothstep(.2,.0,d); gl_FragColor=vec4(vC*glow+vec3(1.)*core*.85, (glow*.9+core)*vA); }`;
const mkPoints = (n, scale) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('size', new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
  const m = new THREE.ShaderMaterial({ vertexShader: ptVS, fragmentShader: ptFS, uniforms: { uScale: { value: scale } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const p = new THREE.Points(g, m); p.frustumCulled = false; scene.add(p); return p;
};
let stars, lines, dust, DUST = [];
function initScene() {
  // background starfield
  { const n = 3500, g = new THREE.BufferGeometry(), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const r = 5000 + Math.random() * 6000, t = Math.random() * 6.283, p = Math.acos(2 * Math.random() - 1);
      a[i * 3] = r * Math.sin(p) * Math.cos(t); a[i * 3 + 1] = r * Math.cos(p); a[i * 3 + 2] = r * Math.sin(p) * Math.sin(t) }
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0x9fb8c8, size: 2, sizeAttenuation: false, transparent: true, opacity: .55, fog: false }))) }
  stars = mkPoints(nodes.length, 1);
  const col = stars.geometry.attributes.color.array, sz = stars.geometry.attributes.size.array;
  nodes.forEach((n, i) => { const c = new THREE.Color(n.col); if (n.kind === 'ev') c.lerp(new THREE.Color('#ffffff'), .18); c.toArray(col, i * 3); sz[i] = n.size; n.c = c });
  // family lines
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(edges.length * (K - 1) * 6), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(edges.length * (K - 1) * 6), 3));
  lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false }));
  lines.frustumCulled = false; scene.add(lines);
  // glowing dust that thickens the trunk, limbs and boughs
  edges.forEach((e, j) => { const k = nodes[e.a].kind; const n = k === 'root' ? 90 : k === 'era' ? 34 : 5;
    for (let q = 0; q < n; q++) DUST.push({ j, t: Math.random(), o: [(Math.random() - .5), (Math.random() - .5), (Math.random() - .5)], w: k === 'root' ? 9 : k === 'era' ? 4 : 1.5, s: k === 'root' ? 4 : 3, sp: .02 + Math.random() * .05 }) });
  dust = mkPoints(DUST.length, 1);
  const dc = dust.geometry.attributes.color.array, ds = dust.geometry.attributes.size.array;
  DUST.forEach((d, i) => { const c = nodes[edges[d.j].b].c.clone().multiplyScalar(.55); c.toArray(dc, i * 3); ds[i] = d.s * (.5 + Math.random()) });
}

/* ---------- morphing between shapes ---------- */
let cur = null, from = null, to = null, morphT = 1;
function setView(v, instant) {
  view = v; document.querySelectorAll('#views button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  to = computeLayout(v); from = cur ? { pos: cur.pos.slice(), ep: cur.ep.slice() } : to;
  if (!cur) cur = { pos: to.pos.slice(), ep: to.ep.slice() };
  morphT = instant ? 1 : 0; if (instant) { cur.pos.set(to.pos); cur.ep.set(to.ep) }
  writeGeometry();
  if (selected >= 0) flyToNode(selected, 1.6); else if (focusBranch >= 0) focusOnBranch(...branchOf(focusBranch), true); else if (focusEra >= 0) focusOnEra(focusEra, true); else flyHome(instant ? 0 : 1.8);
  try { localStorage.setItem('hv-view', v) } catch (e) { }
}
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
function stepMorph(dt) {
  if (morphT >= 1) return false; morphT = Math.min(1, morphT + dt / 1.6); const t = ease(morphT);
  for (let i = 0; i < cur.pos.length; i++) cur.pos[i] = from.pos[i] + (to.pos[i] - from.pos[i]) * t;
  for (let i = 0; i < cur.ep.length; i++) cur.ep[i] = from.ep[i] + (to.ep[i] - from.ep[i]) * t;
  return true;
}
function writeGeometry() {
  stars.geometry.attributes.position.array.set(cur.pos); stars.geometry.attributes.position.needsUpdate = true;
  const A = lines.geometry.attributes.position.array, E = cur.ep; let o = 0;
  for (let j = 0; j < edges.length; j++) { const b = j * K * 3; for (let k = 0; k < K - 1; k++) { for (let q = 0; q < 6; q++) A[o++] = E[b + k * 3 + q] } }
  lines.geometry.attributes.position.needsUpdate = true;
}
function writeDust(time) {
  const A = dust.geometry.attributes.position.array, E = cur.ep;
  DUST.forEach((d, i) => { const t = (d.t + time * d.sp) % 1, f = t * (K - 1), k = Math.min(K - 2, Math.floor(f)), u = f - k, b = d.j * K * 3 + k * 3;
    const w = d.w * (nodes[edges[d.j].a].kind === 'root' ? (t < .5 ? 1.6 : 1.6 - (t - .5) * 2) : 1);
    for (let q = 0; q < 3; q++) A[i * 3 + q] = E[b + q] + (E[b + 3 + q] - E[b + q]) * u + d.o[q] * w });
  dust.geometry.attributes.position.needsUpdate = true;
}

/* ---------- highlight: family line of the hovered or selected star ---------- */
function lineage(i) {
  const s = new Set(); if (i < 0) return s; let k = i; while (k != null) { s.add(k); k = nodes[k].par }
  nodes[i].kids.forEach(c => s.add(c)); return s;
}
function paint() {
  const focus = hovered >= 0 ? hovered : selected; const fam = lineage(focus);
  const al = stars.geometry.attributes.alpha.array, sz = stars.geometry.attributes.size.array, cl = stars.geometry.attributes.color.array;
  nodes.forEach((n, i) => {
    let a = 1; if (focusEra >= 0 && n.e !== focusEra && n.kind !== 'root') a = .16;
    if (focusBranch >= 0 && n.kind === 'ev' && (n.e * 100 + n.b) !== focusBranch) a = Math.min(a, .3);
    if (fam.size && !fam.has(i)) a *= .45;
    al[i] = a; sz[i] = n.size * (i === selected ? 2.2 : i === hovered ? 1.8 : fam.has(i) && n.kind === 'ev' ? 1.35 : 1);
    const c = i === selected ? new THREE.Color('#ffd08a') : n.c; c.toArray(cl, i * 3) });
  stars.geometry.attributes.alpha.needsUpdate = stars.geometry.attributes.size.needsUpdate = stars.geometry.attributes.color.needsUpdate = true;
  const C = lines.geometry.attributes.color.array; let o = 0;
  edges.forEach(e => { const n = nodes[e.b]; let a = n.kind === 'ev' ? .38 : .75;
    if (focusEra >= 0 && n.e !== focusEra) a *= .15;
    if (fam.size) a = fam.has(e.a) && fam.has(e.b) ? 1.6 : a * .4;
    const r = n.c.r * a, g = n.c.g * a, b = n.c.b * a; for (let k = 0; k < (K - 1) * 2; k++) { C[o++] = r; C[o++] = g; C[o++] = b } });
  lines.geometry.attributes.color.needsUpdate = true;
  const dA = dust.geometry.attributes.alpha.array; DUST.forEach((d, i) => { const n = nodes[edges[d.j].b]; dA[i] = focusEra >= 0 && n.e !== focusEra ? .12 : .8 });
  dust.geometry.attributes.alpha.needsUpdate = true;
}

/* ---------- camera ---------- */
let fly = null;
function flyTo(tgt, camPos, dur = 1.4) { if (!dur) { controls.target.copy(tgt); camera.position.copy(camPos); fly = null; return }
  fly = { t: 0, dur, t0: controls.target.clone(), c0: camera.position.clone(), t1: tgt.clone(), c1: camPos.clone() } }
function stepFly(dt) { if (!fly) return; fly.t = Math.min(1, fly.t + dt / fly.dur); const t = ease(fly.t);
  controls.target.lerpVectors(fly.t0, fly.t1, t); camera.position.lerpVectors(fly.c0, fly.c1, t); if (fly.t >= 1) fly = null }
const posOf = (i, P = (to || cur).pos) => V(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
function viewDir() { return view === 'tree' ? camera.position.clone().sub(controls.target).normalize() : V(0, .08, 1).normalize() }
function fitIdx(list, dur = 1.4, pad = 1.15) {
  const P = to.pos; const c = V(0, 0, 0); list.forEach(i => c.add(posOf(i, P))); c.divideScalar(list.length);
  let r = 10; list.forEach(i => r = Math.max(r, posOf(i, P).distanceTo(c)));
  const d = Math.max(90, r * pad / Math.sin(camera.fov * Math.PI / 360) * (camera.aspect < 1 ? 1.5 : 1));
  const dir = view === 'tree' ? V(c.x, 0, c.z).normalize().multiplyScalar(.9).add(V(0, .35, 0)).normalize() : V(0, .05, 1).normalize();
  if (view === 'tree' && !isFinite(dir.x)) dir.set(0, .3, 1).normalize();
  flyTo(c, c.clone().addScaledVector(dir, d), dur);
}
function flyHome(dur = 1.6) { fitIdx(nodes.map((n, i) => i), dur, view === 'tree' ? .8 : view === 'chart' ? .5 : .55) }
function flyToNode(i, dur = 1.3) {
  const p = posOf(i); const dist = view === 'tree' ? 150 : 210; let dir = viewDir();
  flyTo(p, p.clone().addScaledVector(dir, dist), dur);
}
const branchOf = key => [Math.floor(key / 100), key % 100];
function focusOnEra(ei, keep) { focusEra = ei; focusBranch = -1; const era = DATA.eras[ei];
  fitIdx([era.node.i, ...era.branches.flatMap(b => [b.node.i, ...b.node.sub])], 1.5, view === 'chart' ? .75 : 1); syncFocusUI(); paint() }
function focusOnBranch(ei, bi, keep) { focusEra = ei; focusBranch = ei * 100 + bi; const B = DATA.eras[ei].branches[bi].node;
  fitIdx([B.i, ...B.sub], 1.4, 1.05); syncFocusUI(); paint() }
function clearFocus() { focusEra = -1; focusBranch = -1; syncFocusUI(); paint(); flyHome() }

/* ---------- labels and picking ---------- */
const labelsEl = $('#labels'); const fixedLabels = []; const evPool = [];
const scr = new Float32Array(4000 * 3);
function initLabels() {
  nodes.forEach((n, i) => { if (n.kind === 'ev') return; const d = document.createElement('div'); d.className = 'lb ' + (n.kind === 'root' ? 'root' : n.kind === 'era' ? 'era' : 'br');
    d.style.setProperty('--c', n.col); d.innerHTML = esc(n.label) + (n.kind === 'era' ? '<small>' + esc(n.sub) + '</small>' : ''); labelsEl.appendChild(d); fixedLabels.push([i, d]) });
  for (let k = 0; k < 44; k++) { const d = document.createElement('div'); d.className = 'lb ev'; d.style.opacity = 0; labelsEl.appendChild(d); evPool.push(d) }
}
function project() {
  const W = innerWidth, H = innerHeight, v = new THREE.Vector3(), P = cur.pos, sc = stars.material.uniforms.uScale.value;
  const camPos = camera.position;
  for (let i = 0; i < nodes.length; i++) { v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); const dist = v.distanceTo(camPos); v.project(camera);
    const vis = v.z < 1 && v.z > -1; scr[i * 3] = (v.x + 1) / 2 * W; scr[i * 3 + 1] = (1 - v.y) / 2 * H; scr[i * 3 + 2] = vis ? nodes[i].size * sc / dist : -1 }
}
function drawLabels() {
  const W = innerWidth, H = innerHeight; const boxes = [];
  for (const [i, d] of fixedLabels) { const n = nodes[i], px = scr[i * 3 + 2];
    let show = px > 0 && scr[i * 3] > -100 && scr[i * 3] < W + 100 && scr[i * 3 + 1] > -50 && scr[i * 3 + 1] < H + 50;
    if (n.kind === 'branch') show = show && (px > 6.5 || focusEra === n.e);
    if (focusEra >= 0 && n.kind !== 'root' && n.e !== focusEra) show = false;
    if (show) { const x = scr[i * 3], y = scr[i * 3 + 1], hw = (d._w ||= d.offsetWidth || 120) / 2 + 6, hh = n.kind === 'era' ? 20 : 10;
      if (boxes.some(b => Math.abs(b[0] - x) < b[2] + hw && Math.abs(b[1] - y) < b[3] + hh)) show = false; else boxes.push([x, y, hw, hh]) }
    d.style.opacity = show ? 1 : 0; if (show) d.style.transform = `translate(${scr[i * 3]}px,${scr[i * 3 + 1]}px) translate(-50%,-150%)` }
  const cand = [];
  for (let i = 0; i < nodes.length; i++) { if (nodes[i].kind !== 'ev') continue; const px = scr[i * 3 + 2]; const x = scr[i * 3], y = scr[i * 3 + 1];
    if (px < 9.5 || x < 0 || x > W || y < 0 || y > H) continue; if (focusEra >= 0 && nodes[i].e !== focusEra) continue; cand.push([px + (i === selected ? 1e3 : 0), i]) }
  cand.sort((a, b) => b[0] - a[0]); const taken = []; let k = 0;
  for (const [, i] of cand) { if (k >= evPool.length) break; const x = scr[i * 3], y = scr[i * 3 + 1];
    if (taken.some(([tx, ty]) => Math.abs(ty - y) < 15 && x < tx + 170 && x > tx - 170)) continue;
    if (boxes.some(b => Math.abs(b[0] - x - 60) < b[2] + 60 && Math.abs(b[1] - y) < b[3] + 8)) continue; taken.push([x, y]);
    const d = evPool[k++]; if (d._i !== i) { d.textContent = nodes[i].label; d._i = i } d.style.opacity = 1; d.style.transform = `translate(${x + 9}px,${y}px) translate(0,-50%)` }
  for (; k < evPool.length; k++) evPool[k].style.opacity = 0;
}
function pick(x, y) { let best = -1, bd = 1e9;
  for (let i = 0; i < nodes.length; i++) { const px = scr[i * 3 + 2]; if (px < 0) continue; if (focusEra >= 0 && nodes[i].e !== focusEra && nodes[i].kind !== 'root') continue;
    const dx = scr[i * 3] - x, dy = scr[i * 3 + 1] - y, d = Math.hypot(dx, dy), r = Math.max(9, px * .45);
    if (d < r && d - px * .1 < bd) { bd = d - px * .1; best = i } } return best }

/* ---------- reader panel ---------- */
function md(s) {
  const out = []; let list = null, para = [];
  const inline = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, '$1<i>$2</i>');
  const flush = () => { if (para.length) { out.push('<p>' + inline(para.join(' ')) + '</p>'); para = [] } if (list) { out.push('<ul>' + list.map(li => '<li>' + inline(li) + '</li>').join('') + '</ul>'); list = null } };
  for (const raw of s.split('\n')) { const l = raw.trim();
    if (!l) { flush(); continue }
    const h = l.match(/^(#{2,4})\s+(.*)/); if (h) { flush(); out.push('<h3>' + inline(h[2]) + '</h3>'); continue }
    const li = l.match(/^[-*]\s+(.*)/); if (li) { if (para.length) { out.push('<p>' + inline(para.join(' ')) + '</p>'); para = [] } (list ||= []).push(li[1]); continue }
    if (list) flush(); para.push(l) }
  flush(); return out.join('');
}
const packCache = new Map();
function packFor(n) { const k = n.e + '-' + n.b; if (!packCache.has(k)) packCache.set(k, getJSON('data/p' + k + '.json').catch(e => { packCache.delete(k); throw e })); return packCache.get(k) }
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
async function fillPics(n, tok) { try { const pk = await packFor(n); if (tok !== openTok) return; document.querySelectorAll('#art img[data-src]').forEach(im => { const u = pk[im.dataset.src]; if (u) { im.src = u; im.removeAttribute('data-src') } }) } catch (e) { console.warn(e) } }
async function bodyFor(n) { const k = n.e + '-' + n.b; if (!bodyCache.has(k)) bodyCache.set(k, getJSON('data/b' + k + '.json').catch(e => { bodyCache.delete(k); throw e })); return (await bodyCache.get(k))[n.ev.id] || '' }
const commons = f => 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(f.replace(/ /g, '_'));
const credit = (p, title) => (p.cap ? esc(p.cap) + ' · ' : '') + '<a href="' + commons(p.file) + '" target="_blank" rel="noopener">Wikimedia Commons</a>';
function branchSiblings(n) { return DATA.eras[n.e].branches[n.b].node.sub.map(i => nodes[i]).sort((a, b) => a.ev.y - b.ev.y || a.i - b.i) }
let openTok = 0;
async function openEvent(i, opts = {}) {
  const n = nodes[i]; if (!n || n.kind !== 'ev') return; const ev = n.ev; const tok = ++openTok;
  selected = i; hovered = -1; paint();
  const era = DATA.eras[n.e], br = era.branches[n.b]; const panel = $('#panel');
  panel.style.setProperty('--c', n.col);
  $('#crumb').innerHTML = '<button data-root>History</button> › <button data-era="' + n.e + '">' + esc(era.name) + '</button> › <button data-br="' + n.e + ',' + n.b + '">' + esc(br.name) + '</button>';
  const pics = ev.pics || []; const par = nodes[n.par]; const kids = n.kids.map(k => nodes[k]);
  const famBtn = m => '<button data-i="' + m.i + '" style="--c:' + m.col + '">' + esc(m.label) + (m.ev ? ' · ' + esc(fmtYear(m.ev.y)) : '') + '</button>';
  $('#art').innerHTML =
    (pics[0] ? '<figure id="hero"><img src="' + BLANK + '" data-src="' + esc(pics[0].src) + '" alt="' + esc(pics[0].cap || ev.t) + '"><figcaption>' + credit(pics[0], ev.t) + '</figcaption></figure>' : '') +
    '<div class="ah"><div class="meta">' + esc(ev.d) + '<span>' + esc(ev.pl) + '</span></div><h2>' + esc(ev.t) + '</h2></div>' +
    '<div id="fam"><div class="row"><span>Descends from</span>' + (par.kind === 'ev' ? famBtn(par) : '<button data-br="' + n.e + ',' + n.b + '" style="--c:' + n.col + '">' + esc(br.name) + '</button>') + '</div>' +
    (kids.length ? '<div class="row"><span>Led to</span>' + kids.map(famBtn).join('') + '</div>' : '') + '</div>' +
    '<div id="body"><p style="color:var(--faint)">Opening file…</p></div>' +
    (pics.length > 1 ? '<div class="gal">' + pics.slice(1).map(p => '<figure><img src="' + BLANK + '" data-src="' + esc(p.src) + '" alt="' + esc(p.cap || ev.t) + '"><figcaption>' + credit(p, ev.t) + '</figcaption></figure>').join('') + '</div>' : '') +
    '<div class="foot"><span>' + ev.w.toLocaleString() + ' words · ' + esc(ev.file.split('/').pop()) + '</span><a href="https://en.wikipedia.org/wiki/' + encodeURIComponent(ev.wiki.replace(/ /g, '_')) + '" target="_blank" rel="noopener">Wikipedia article</a></div>';
  $('#art').scrollTop = 0;
  const sib = branchSiblings(n), si = sib.indexOf(n), pv = sib[si - 1], nx = sib[si + 1];
  const nb = (b, m, lab) => { b.disabled = !m; b.innerHTML = m ? lab + '<b>' + esc(m.label) + '</b>' : lab + '<b>—</b>'; b.onclick = () => m && openEvent(m.i) };
  nb($('#pPrev'), pv, 'Earlier'); nb($('#pNext'), nx, 'Later');
  fillPics(n, tok);
  const wasOpen = panel.classList.contains('open'); panel.classList.add('open'); document.body.classList.add('reading');
  if (location.hash.slice(1) !== ev.id) history.replaceState(null, '', '#' + ev.id);
  if (!opts.noFly) setTimeout(() => flyToNode(i, wasOpen ? 1.1 : 1.4), wasOpen ? 0 : 60);
  try { const b = await bodyFor(n); if (tok === openTok) $('#body').innerHTML = md(b) }
  catch (e) { if (tok === openTok) $('#body').innerHTML = '<p>This file could not be loaded. Check your connection and open it again.</p>' }
}
function closePanel() { $('#panel').classList.remove('open'); document.body.classList.remove('reading'); selected = -1; paint(); history.replaceState(null, '', location.pathname + location.search) }

/* ---------- sidebar, chips, search ---------- */
function buildUI() {
  const evs = DATA.events; const pics = evs.reduce((s, e) => s + e.pics.length, 0);
  $('#stats').innerHTML = [[evs.length.toLocaleString(), 'files'], [Math.round(DATA.words / 1000) + 'k', 'words'], [pics.toLocaleString(), 'pictures']].map(([b, s]) => '<div><b>' + b + '</b><span>' + s + '</span></div>').join('');
  $('#eras').innerHTML = DATA.eras.map((era, ei) => '<div class="era" data-e="' + ei + '" style="--c:' + ERA_COL[ei] + '"><button data-era="' + ei + '"><i></i><span class="n">' + esc(era.name) + '<small>' + esc(era.span) + '</small></span><span class="k">' + era.branches.reduce((s, b) => s + b.node.sub.length, 0) + '</span></button><div class="brs">' +
    era.branches.map((b, bi) => '<button data-br="' + ei + ',' + bi + '">' + esc(b.name) + '<span>' + b.node.sub.length + '</span></button>').join('') + '</div></div>').join('');
  $('#chips').innerHTML = '<button data-all class="on" style="--c:#fff"><i></i>All eras</button>' + DATA.eras.map((era, ei) => '<button data-era="' + ei + '" style="--c:' + ERA_COL[ei] + '"><i></i>' + esc(era.name.replace(/^The /, '')) + '</button>').join('');
  document.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.i) { openEvent(+t.dataset.i); return }
    if (t.closest('#res')) return;
    if (t.hasAttribute('data-all') || t.hasAttribute('data-root')) { clearFocus(); return }
    if (t.dataset.era != null) { const ei = +t.dataset.era; if (t.closest('#side') && focusEra === ei && focusBranch < 0) { clearFocus(); return } focusOnEra(ei); if (innerWidth <= 820 && t.closest('#chips')) document.body.classList.remove('side'); return }
    if (t.dataset.br) { const [ei, bi] = t.dataset.br.split(',').map(Number); focusOnBranch(ei, bi); if (innerWidth <= 820) document.body.classList.remove('side'); return }
    if (t.dataset.v) { setView(t.dataset.v); return }
  });
  $('#pClose').onclick = closePanel;
  $('#menu').onclick = () => document.body.classList.toggle('side');
  $('#pCopy').onclick = async () => { const n = nodes[selected]; if (!n) return; const ev = n.ev;
    const txt = '---\ntitle: ' + ev.t + '\ndate: ' + ev.d + '\nplace: ' + ev.pl + '\nera: ' + DATA.eras[n.e].name + '\nbranch: ' + DATA.eras[n.e].branches[n.b].name + '\n---\n# ' + ev.t + '\n\n' + await bodyFor(n);
    try { await navigator.clipboard.writeText(txt); toastCopy('Copied') } catch (e) { toastCopy('Copy is blocked here') } };
  // search
  const q = $('#q'), res = $('#res'); let hits = [], sel = 0;
  const hay = nodes.map(n => n.kind === 'ev' ? (n.ev.t + ' | ' + n.ev.pl + ' | ' + n.ev.d + ' | ' + DATA.eras[n.e].branches[n.b].name).toLowerCase() : n.kind === 'branch' || n.kind === 'era' ? n.label.toLowerCase() : '');
  const run = () => { const s = q.value.trim().toLowerCase(); if (!s) { res.classList.remove('on'); hits = []; return }
    const yr = s.match(/^(\d{1,6})\s*(bc|bce)?$/); const yv = yr ? (yr[2] ? -+yr[1] : +yr[1]) : null; const words = s.split(/\s+/);
    hits = []; nodes.forEach((n, i) => { if (!hay[i]) return; let sc = 0; const t = n.label.toLowerCase();
      if (yv != null && n.ev) { const d = Math.abs(n.ev.y - yv); if (d <= Math.max(5, Math.abs(yv) * .02)) sc = 50 - d }
      if (words.every(w => hay[i].includes(w))) sc = Math.max(sc, (t.startsWith(s) ? 100 : t.includes(s) ? 80 : words.every(w => t.includes(w)) ? 60 : 30) + (n.kind !== 'ev' ? 10 : 0));
      if (sc) hits.push([sc, i]) });
    hits.sort((a, b) => b[0] - a[0] || (nodes[a[1]].ev?.y ?? 0) - (nodes[b[1]].ev?.y ?? 0)); hits = hits.slice(0, 40).map(h => h[1]); sel = 0; draw() };
  const draw = () => { res.classList.add('on');
    res.innerHTML = hits.length ? hits.map((i, k) => { const n = nodes[i]; return '<button role="option" data-h="' + i + '" class="' + (k === sel ? 'sel' : '') + '" style="--c:' + n.col + '"><i></i><span class="t">' + esc(n.label) + '<small>' + esc(n.ev ? n.ev.pl + ' · ' + DATA.eras[n.e].branches[n.b].name : n.kind === 'era' ? 'Era · ' + n.sub : 'Branch · ' + DATA.eras[n.e].name) + '</small></span><span class="y">' + esc(n.ev ? n.ev.d : '') + '</span></button>' }).join('') : '<div class="none">No events match “' + esc(q.value) + '”.</div>' };
  const choose = i => { const n = nodes[i]; res.classList.remove('on'); q.blur();
    if (n.kind === 'ev') openEvent(i); else if (n.kind === 'era') focusOnEra(n.e); else focusOnBranch(n.e, n.b) };
  q.addEventListener('input', run); q.addEventListener('focus', () => q.value && run());
  q.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { sel = Math.min(hits.length - 1, sel + 1); draw(); e.preventDefault() } else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault() }
    else if (e.key === 'Enter' && hits[sel] != null) choose(hits[sel]); else if (e.key === 'Escape') { q.value = ''; res.classList.remove('on'); q.blur() } });
  res.addEventListener('mousedown', e => { const b = e.target.closest('[data-h]'); if (b) { e.preventDefault(); choose(+b.dataset.h) } });
  document.addEventListener('mousedown', e => { if (!e.target.closest('#find')) res.classList.remove('on') });
  addEventListener('keydown', e => { if (e.target.closest && e.target.closest('input')) return;
    if (e.key === '/') { e.preventDefault(); q.focus() } else if (e.key === 'Escape') { if ($('#panel').classList.contains('open')) closePanel(); else if (focusEra >= 0) clearFocus() }
    else if (selected >= 0 && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { const s = branchSiblings(nodes[selected]), k = s.indexOf(nodes[selected]) + (e.key === 'ArrowRight' ? 1 : -1); if (s[k]) openEvent(s[k].i) } });
  addEventListener('claude:export', e => e.detail?.setRows?.('#eras', DATA.events.map(ev => ({ Title: ev.t, Date: ev.d, Place: ev.pl, Era: DATA.eras[ev.e].name, Branch: DATA.eras[ev.e].branches[ev.b].name, Words: ev.w }))));
}
function syncFocusUI() {
  document.querySelectorAll('.era').forEach(d => d.classList.toggle('on', +d.dataset.e === focusEra));
  document.querySelectorAll('.brs button').forEach(b => b.classList.toggle('on', b.dataset.br === (focusBranch >= 0 ? branchOf(focusBranch).join(',') : '')));
  document.querySelectorAll('#chips button').forEach(b => b.classList.toggle('on', b.hasAttribute('data-all') ? focusEra < 0 : +b.dataset.era === focusEra));
}
let tt; function toastCopy(s) { const b = $('#pCopy'); b.title = s; b.style.color = 'var(--cy)'; clearTimeout(tt); tt = setTimeout(() => { b.style.color = ''; b.title = 'Copy as Markdown' }, 1400) }

/* ---------- pointer ---------- */
const tip = $('#tip'); let down = null;
canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') return;
  const i = pick(e.clientX, e.clientY);
  if (i !== hovered) { hovered = i; paint(); canvas.classList.toggle('hov', i >= 0) }
  if (i >= 0) { const n = nodes[i]; tip.innerHTML = '<b>' + esc(n.label) + '</b><span>' + esc(n.ev ? n.ev.d + ' · ' + n.ev.pl : n.kind === 'root' ? 'The root of the tree · 1,000 events' : n.kind === 'era' ? n.sub + ' · era' : n.desc) + '</span>';
    tip.style.opacity = 1; const x = Math.min(e.clientX + 16, innerWidth - 310); tip.style.transform = `translate(${x}px,${e.clientY + 16}px)` } else tip.style.opacity = 0;
});
canvas.addEventListener('pointerleave', () => { tip.style.opacity = 0; if (hovered >= 0) { hovered = -1; paint() } });
canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY, performance.now()]; fly = null; controls.autoRotate = false });
canvas.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return; const i = pick(e.clientX, e.clientY); tip.style.opacity = 0;
  if (i < 0) return; const n = nodes[i];
  if (n.kind === 'ev') openEvent(i); else if (n.kind === 'era') focusOnEra(n.e); else if (n.kind === 'branch') focusOnBranch(n.e, n.b); else clearFocus();
});

/* ---------- loop ---------- */
function insets() { const wide = innerWidth > 820; const L = wide ? 348 : 0; const R = wide && $('#panel').classList.contains('open') ? Math.min(584, innerWidth * .45) : 0; return (L - R) / 2 }
let offX = 0, offTo = 0;
function applyOffset() { const w = innerWidth, h = innerHeight; if (Math.abs(offX) < .5) camera.clearViewOffset(); else camera.setViewOffset(w, h, -offX, 0, w, h); camera.updateProjectionMatrix() }
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; offTo = offX = insets(); applyOffset();
  if (composer) { composer.setSize(w, h); bloom.resolution.set(w, h) }
  const s = h * renderer.getPixelRatio() / 2 / Math.tan(camera.fov * Math.PI / 360); stars.material.uniforms.uScale.value = s / renderer.getPixelRatio(); dust.material.uniforms.uScale.value = s / renderer.getPixelRatio() }
let last = performance.now(), T = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000); last = now; T += dt;
  offTo = insets(); if (Math.abs(offTo - offX) > .5) { offX += (offTo - offX) * Math.min(1, dt * 5); applyOffset() }
  if (stepMorph(dt)) writeGeometry();
  writeDust(T); stepFly(dt); controls.update();
  project(); drawLabels();
  composer ? composer.render() : renderer.render(scene, camera);
}

/* ---------- start ---------- */
(async () => {
  try {
    DATA = await getJSON('data/index.json', n => { $('#lbar').style.width = Math.min(96, n / 4500) + '%'; $('#lmsg').textContent = 'Loading files… ' + Math.round(n / 1024) + ' KB' });
  } catch (e) { $('#lmsg').textContent = 'The vault could not be loaded. Reload the page to try again.'; return }
  buildGraph(); initScene(); initLabels(); buildUI(); resize(); addEventListener('resize', resize);
  const hot = window.claude?.hot; let saved = {};
  try { saved = { view: localStorage.getItem('hv-view') } } catch (e) { }
  const start = d => {
    const v = (d && d.view) || saved.view || 'tree'; setView(LAYOUTS[v] ? v : 'tree', true); paint();
    const id = (d && d.open) || location.hash.slice(1); const n = id && byId.get(decodeURIComponent(id));
    if (n) { flyHome(0); openEvent(n.i) } else { const c = camera.position.clone(); flyHome(0); const end = camera.position.clone(), tg = controls.target.clone(); camera.position.copy(end.clone().multiplyScalar(1.8)); flyTo(tg, end, 3); controls.autoRotate = view === 'tree' }
    requestAnimationFrame(frame); $('#load').style.opacity = 0; setTimeout(() => $('#load').remove(), 900);
  };
  hot?.snapshot?.(() => ({ view, open: selected >= 0 ? nodes[selected].ev.id : null }));
  if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
  addEventListener('hashchange', () => { const n = byId.get(decodeURIComponent(location.hash.slice(1))); if (n && n.i !== selected) openEvent(n.i) });
})();
}
