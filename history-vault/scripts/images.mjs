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

function curl(url, out, maxBytes) {
  const args = ['-s', '-L', '-m', '60', '-A', UA, '-w', '%{http_code}', '-o', out || '-', ...(maxBytes ? ['--max-filesize', String(maxBytes)] : []), url];
  let r; try { r = execFileSync('curl', args, { maxBuffer: 64 << 20 }).toString() } catch (e) { r = '000' }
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

// Picture lookup via the English Wikipedia API: the article's lead image (pageimages) + other images in the article.
const SKIP = /(logo|icon|flag[ _]of|coat[ _]of[ _]arms|symbol|wiki|commons-|edit-|question[ _]book|portal|crystal|nuvola|ambox|padlock|disambig|stub|emblem|seal[ _]of|signature|locator|blank|map[ _]legend|\.svg$|\.gif$|\.ogg$|\.oga$|\.webm$|\.ogv$|\.tif+$|\.pdf$|\.djvu$|\.mid$|\.wav$|\.mp3$)/i;
async function lookup() {
  const ALT = JSON.parse(fs.readFileSync(path.join(ROOT, 'alt-pictures.json'), 'utf8'));
  const evs = events().map(e => ({ ...e, wiki: ALT[e.wiki] || e.wiki })); const wp = load('enwiki.json', {}); // wiki title -> {lead, imgs[]}
  const todo = [...new Set(evs.map(e => e.wiki))].filter(t => !(t in wp));
  console.log('Wikipedia lookups needed:', todo.length);
  for (let i = 0; i < todo.length; i += 50) {
    const batch = todo.slice(i, i + 50); const res = {}; const norm = {};
    let cont = ''; let pages = 0;
    do {
      const j = await getJSON('https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageimages|images&piprop=name&imlimit=max&titles=' + encodeURIComponent(batch.join('|')) + cont);
      if (j.error) { console.log('  api error', j.error.code); await sleep(15000); continue }
      for (const n of [...(j.query?.normalized || []), ...(j.query?.redirects || [])]) norm[n.from] = n.to;
      for (const p of Object.values(j.query?.pages || {})) { const r = res[p.title] ||= { lead: null, imgs: [] };
        if (p.pageimage) r.lead = p.pageimage.replace(/_/g, ' '); for (const im of p.images || []) r.imgs.push(im.title.replace(/^File:/, '')) }
      cont = j.continue ? '&' + new URLSearchParams(j.continue).toString() : ''; pages++;
      await sleep(1500);
    } while (cont && pages < 20);
    for (const t of batch) { let k = t; for (let n = 0; n < 3 && norm[k]; n++) k = norm[k]; wp[t] = res[k] || { lead: null, imgs: [] } }
    store('enwiki.json', wp); console.log('  events', Math.min(i + 50, todo.length), '/', todo.length);
  }
  const picks = {}; const usedHero = new Set();
  for (const e of evs) {
    const w = wp[e.wiki] || { lead: null, imgs: [] }; const c = [];
    const add = f => { if (f && !c.includes(f) && !SKIP.test(f)) c.push(f) };
    if (w.lead && !/\.(svg|gif|tif+)$/i.test(w.lead)) c.push(w.lead.replace(/_/g, ' '));
    const rest = w.imgs.filter(f => !SKIP.test(f)); rest.sort((a, b) => (/\.jpe?g$/i.test(b) ? 1 : 0) - (/\.jpe?g$/i.test(a) ? 1 : 0)); rest.forEach(add);
    let hi = c.findIndex(x => !usedHero.has(x)); if (hi > 0) c.unshift(c.splice(hi, 1)[0]); if (c[0]) usedHero.add(c[0]);
    picks[e.id] = c.slice(0, 3).map(f => ({ f, cap: '' }));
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
  const hero = new Set(Object.values(picks).map(c => c[0]?.f).filter(Boolean));
  const files = [...new Set(Object.values(picks).flatMap(c => c.slice(0, 2).map(x => x.f)))];
  // heroes first, so every event gets its main picture before any second pictures
  const todo = files.filter(f => !fs.existsSync(path.join(IMG, imgName(f))) && !failed[f]).sort((a, b) => hero.has(b) - hero.has(a));
  console.log('images to download:', todo.length, 'of', files.length);
  const tmp = path.join(CACHE, 'dl.tmp'); let k = 0, t0 = Date.now();
  for (const f of todo) {
    k++; let ok = false;
    for (const w of hero.has(f) ? [500, 330, 250, 0] : [330, 250, 0]) {
      let r; for (let t = 0; t < 30; t++) { r = curl(thumbUrl(f, w), tmp, w ? 0 : 4e6); if (r.code !== 429) break; await sleep(2000) }
      if (r.code === 200 && fs.statSync(tmp).size > 1500) {
        try { execFileSync('convert', [tmp + '[0]', '-auto-orient', '-resize', '560x560>', '-strip', '-quality', '72', path.join(IMG, imgName(f))]); ok = true } catch { }
        break;
      }
    }
    if (!ok) failed[f] = 1;
    if (k % 25 === 0) { store('failed.json', failed); console.log('  ', k, '/', todo.length, 'failed', Object.keys(failed).length, Math.round((Date.now() - t0) / k / 100) / 10 + 's each') }
    await sleep(1200);
  }
  store('failed.json', failed); console.log('done; failed', Object.keys(failed).length);
}

const mode = process.argv[2] || 'all';
if (process.argv[1].endsWith('images.mjs')) {
  if (mode === 'lookup' || mode === 'all') await lookup();
  if (mode === 'download' || mode === 'all') await download();
}
