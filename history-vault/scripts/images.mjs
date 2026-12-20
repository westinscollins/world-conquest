// Finds and downloads two pictures for every event from Wikimedia Commons.
// Step 1 (Wikidata): event article -> image (P18), map (P242), and images of related places/people.
// Step 2 (upload.wikimedia.org): download 500px thumbnails, convert to WebP in site/img/.
// Re-runnable: everything is cached in cache/. Usage: node scripts/images.mjs [lookup|download|all]
import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import { execFileSync } from 'child_process';
import { parse } from './check.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CACHE = path.join(ROOT, 'cache'); const IMG = path.join(ROOT, 'site', 'img');
fs.mkdirSync(CACHE, { recursive: true }); fs.mkdirSync(IMG, { recursive: true });
const UA = 'HistoryVaultBuilder/1.0 (educational static site)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const load = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(CACHE, f), 'utf8')) } catch { return d } };
const store = (f, v) => fs.writeFileSync(path.join(CACHE, f), JSON.stringify(v, null, 1));

function curl(url, out) {
  const args = ['-s', '-L', '-m', '60', '-A', UA, '-w', '%{http_code}', '-o', out || '-', url];
  const r = execFileSync('curl', args, { maxBuffer: 64 << 20 }).toString();
  if (out) return { code: +r.slice(-3) };
  return { code: +r.slice(-3), body: r.slice(0, -3) };
}
async function getJSON(url) {
  for (let t = 0; t < 30; t++) {
    const r = curl(url);
    if (r.code === 200) return JSON.parse(r.body);
    console.log('  http', r.code, '- waiting'); await sleep(Math.min(90000, 8000 * (t + 1)));
  }
  throw new Error('failed ' + url);
}

function walk(d) { return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.md') ? [path.join(d, e.name)] : []) }
export function events() {
  return walk(path.join(ROOT, 'content')).sort().map(f => { const p = parse(fs.readFileSync(f, 'utf8')); return p && { file: f, ...p.meta } }).filter(Boolean);
}

const IMG_PROPS = ['P18', 'P242', 'P1621', 'P2716', 'P3311', 'P1801', 'P8517'];
const REL_PROPS = ['P921', 'P710', 'P61', 'P170', 'P112', 'P50', 'P276', 'P1427', 'P131', 'P17', 'P361', 'P138'];
const val = c => c?.mainsnak?.datavalue?.value;
const claimsOf = (ent, p) => (ent?.claims?.[p] || []).filter(c => c.rank !== 'deprecated').map(val).filter(Boolean);

async function lookup() {
  const evs = events(); const wd = load('wikidata.json', {}); // wiki title -> {q, imgs:[], rel:[]}
  const todo = [...new Set(evs.map(e => e.wiki))].filter(t => !(t in wd));
  console.log('Wikidata lookups needed:', todo.length);
  for (let i = 0; i < todo.length; i += 50) {
    const batch = todo.slice(i, i + 50);
    const j = await getJSON('https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&sites=enwiki&props=claims|sitelinks&sitefilter=enwiki&titles=' + encodeURIComponent(batch.join('|')));
    if (j.error) { console.log("  api error", j.error.code); await sleep(15000); i -= 50; continue }
    const byTitle = {};
    for (const ent of Object.values(j.entities || {})) { const t = ent.sitelinks?.enwiki?.title; if (t) byTitle[t] = ent }
    for (const t of batch) {
      const ent = byTitle[t] || byTitle[t.replace(/_/g, ' ')] || byTitle[t.charAt(0).toUpperCase() + t.slice(1)];
      if (!ent) { wd[t] = { q: null, imgs: [], rel: [] }; continue }
      const imgs = []; for (const p of IMG_PROPS) for (const f of claimsOf(ent, p)) imgs.push({ f, p });
      const rel = []; for (const p of REL_PROPS) for (const v of claimsOf(ent, p)) if (v.id) rel.push({ q: v.id, p });
      wd[t] = { q: ent.id, imgs, rel: rel.slice(0, 12) };
    }
    store('wikidata.json', wd); console.log('  events', Math.min(i + 50, todo.length), '/', todo.length); await sleep(3000);
  }
  // images of related items (places, people, subjects)
  const relWd = load('related.json', {});
  const relTodo = [...new Set(Object.values(wd).flatMap(x => x.rel.map(r => r.q)))].filter(q => !(q in relWd));
  console.log('Related lookups needed:', relTodo.length);
  for (let i = 0; i < relTodo.length; i += 50) {
    const batch = relTodo.slice(i, i + 50);
    const j = await getJSON('https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=claims|labels&languages=en&ids=' + batch.join('|'));
    for (const q of batch) { const ent = j.entities?.[q]; relWd[q] = { label: ent?.labels?.en?.value || '', img: claimsOf(ent, 'P18')[0] || null, map: claimsOf(ent, 'P242')[0] || null } }
    store('related.json', relWd); console.log('  related', Math.min(i + 50, relTodo.length), '/', relTodo.length); await sleep(3000);
  }
  // pick up to 3 pictures per event, no picture used twice in the whole vault for the hero
  const picks = {}; const usedHero = new Set();
  for (const e of evs) {
    const w = wd[e.wiki] || { imgs: [], rel: [] }; const c = [];
    const add = (f, cap) => { if (f && !c.some(x => x.f === f) && !/\.(tif|tiff|webm|ogv|pdf|djvu)$/i.test(f)) c.push({ f, cap }) };
    for (const x of w.imgs.filter(x => x.p === 'P18')) add(x.f, '');
    for (const x of w.imgs.filter(x => x.p !== 'P18')) add(x.f, 'Map');
    for (const r of w.rel) { const R = relWd[r.q]; if (!R) continue; if (['P276', 'P131', 'P17', 'P1427'].includes(r.p) && R.map && !c.length) add(R.map, R.label); add(R.img, R.label) }
    let hi = c.findIndex(x => !usedHero.has(x.f)); if (hi > 0) c.unshift(c.splice(hi, 1)[0]);
    if (c[0]) usedHero.add(c[0].f);
    picks[e.id] = c.slice(0, 3);
  }
  store('picks.json', picks);
  const n = Object.values(picks); console.log('events with ≥1 picture:', n.filter(x => x.length).length, '/', n.length, ' ≥2:', n.filter(x => x.length > 1).length);
}

export const imgName = f => crypto.createHash('md5').update(f).digest('hex').slice(0, 12) + '.webp';
function thumbUrl(f, w) {
  const name = f.replace(/ /g, '_'); const h = crypto.createHash('md5').update(name).digest('hex');
  const base = 'https://upload.wikimedia.org/wikipedia/commons/';
  if (!w) return base + h[0] + '/' + h.slice(0, 2) + '/' + encodeURIComponent(name);
  const ext = /\.(svg|tif|tiff)$/i.test(name) ? '.png' : '';
  return base + 'thumb/' + h[0] + '/' + h.slice(0, 2) + '/' + encodeURIComponent(name) + '/' + w + 'px-' + encodeURIComponent(name) + ext;
}
async function download() {
  const picks = load('picks.json', {}); const failed = load('failed.json', {});
  const files = [...new Set(Object.values(picks).flatMap(c => c.map(x => x.f)))];
  const todo = files.filter(f => !fs.existsSync(path.join(IMG, imgName(f))) && !failed[f]);
  console.log('images to download:', todo.length, 'of', files.length);
  const tmp = path.join(CACHE, 'dl.tmp'); let k = 0, wait = 900;
  for (const f of todo) {
    k++; let ok = false;
    for (const w of [500, 330, 0]) {
      let r; for (let t = 0; t < 6; t++) { r = curl(thumbUrl(f, w), tmp); if (r.code !== 429) break; wait = Math.min(wait * 1.5, 8000); await sleep(10000 * (t + 1)) }
      if (r.code === 200 && fs.statSync(tmp).size > 1500) {
        try { execFileSync('convert', [tmp + '[0]', '-auto-orient', '-resize', '560x560>', '-strip', '-quality', '70', path.join(IMG, imgName(f))]); ok = true } catch { }
        break;
      }
      await sleep(400);
    }
    if (!ok) failed[f] = 1;
    if (k % 20 === 0) { store('failed.json', failed); console.log('  ', k, '/', todo.length, 'failed so far', Object.keys(failed).length) }
    wait = Math.max(700, wait * 0.97); await sleep(wait);
  }
  store('failed.json', failed); console.log('done; failed', Object.keys(failed).length);
}

const mode = process.argv[2] || 'all';
if (process.argv[1].endsWith('images.mjs')) {
  if (mode === 'lookup' || mode === 'all') await lookup();
  if (mode === 'download' || mode === 'all') await download();
}
