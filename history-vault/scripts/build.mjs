// Compiles content/**/*.md + cache/picks.json into site/data/*.json for the viewer.
// Usage: node scripts/build.mjs
import fs from 'fs'; import path from 'path';
import { events, imgName } from './images.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SITE = path.join(ROOT, 'site'); const DATA = path.join(SITE, 'data');
fs.mkdirSync(DATA, { recursive: true });
const tree = JSON.parse(fs.readFileSync(path.join(ROOT, 'tree.json'), 'utf8'));
let picks = {}; try { picks = JSON.parse(fs.readFileSync(path.join(ROOT, 'cache', 'picks.json'), 'utf8')) } catch { }
const slug = x => x.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const words = s => s.replace(/^#.*$/gm, '').split(/\s+/).filter(w => /[A-Za-z0-9]/.test(w)).length;

const eras = tree.map((e, i) => ({ name: e.era, span: e.span, dir: String(i + 1).padStart(2, '0') + '-' + slug(e.era),
  branches: e.branches.map(([b, d], j) => ({ name: b, desc: d, dir: String(j + 1).padStart(2, '0') + '-' + slug(b) })) }));

const all = events(); const out = []; const bodies = {}; let missingPics = 0, totalWords = 0;
const seen = new Map();
for (const e of all) {
  const rel = path.relative(path.join(ROOT, 'content'), e.file).split(path.sep);
  const ei = eras.findIndex(x => x.dir === rel[0]); if (ei < 0) continue;
  const bi = eras[ei].branches.findIndex(x => x.dir === rel[1]); if (bi < 0) continue;
  const body = fs.readFileSync(e.file, 'utf8').replace(/^---\n[\s\S]*?\n---\n/, '').trim();
  let id = slug(e.title).slice(0, 60); if (seen.has(id)) id += '-' + (seen.get(id) + 1); seen.set(id, (seen.get(id) || 0) + 1);
  const fs_ = fs.existsSync; const p = (picks[e.id] || []).filter(x => fs_(path.join(SITE, 'img', imgName(x.f))))
    .map(x => ({ src: 'img/' + imgName(x.f), cap: x.cap || x.f.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim(), file: x.f }));
  if (!p.length) missingPics++;
  const w = words(body); totalWords += w;
  out.push({ id, key: e.id, t: e.title, y: Number(e.year), d: e.date, pl: e.place, wiki: e.wiki, e: ei, b: bi, par: e.parent, w, pics: p,
    file: 'content/' + rel.join('/') });
  (bodies[ei + '-' + bi] ||= {})[id] = body.replace(/^# .*\n+/, '');
}
// resolve parents (by title within the same branch) to ids
for (const x of out) {
  const m = x.par && x.par !== '-' ? out.find(o => o.e === x.e && o.b === x.b && o.t.toLowerCase() === x.par.toLowerCase()) : null;
  x.par = m && m.id !== x.id ? m.id : null;
}
// break any accidental cycles
for (const x of out) { let k = x, n = 0; while (k && k.par && n++ < 40) k = out.find(o => o.id === k.par); if (n >= 40) x.par = null }
out.sort((a, b) => a.e - b.e || a.b - b.b || a.y - b.y);
for (const [k, v] of Object.entries(bodies)) fs.writeFileSync(path.join(DATA, 'b' + k + '.json'), JSON.stringify(v));
// picture packs: one file per branch mapping img/<hash>.webp -> data URI (the artifact host allows few files, so pictures travel in packs)
const packs = {};
for (const x of out) for (const pic of x.pics) (packs[x.e + '-' + x.b] ||= {})[pic.src] ||= 'data:image/webp;base64,' + fs.readFileSync(path.join(SITE, pic.src)).toString('base64');
for (const f of fs.readdirSync(DATA)) if (/^p\d+-\d+\.json$/.test(f)) fs.unlinkSync(path.join(DATA, f));
for (const [k, v] of Object.entries(packs)) fs.writeFileSync(path.join(DATA, 'p' + k + '.json'), JSON.stringify(v));
fs.writeFileSync(path.join(DATA, 'index.json'), JSON.stringify({ eras, events: out, words: totalWords }));
console.log('events', out.length, 'words', totalWords, 'min words', Math.min(...out.map(x => x.w)), 'without pictures', missingPics,
  'pictures', out.reduce((s, x) => s + x.pics.length, 0));
