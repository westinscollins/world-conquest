// Usage: node scripts/check.mjs <dir> [more dirs]  — checks every .md event file
import fs from 'fs'; import path from 'path';
const req=['id','title','year','date','place','wiki','parent'];
let bad=0,n=0;
function walk(d){ return fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):e.name.endsWith('.md')?[path.join(d,e.name)]:[]) }
export function parse(txt){ const m=txt.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/); if(!m) return null; const meta={}; for(const l of m[1].split('\n')){ const i=l.indexOf(':'); if(i>0) meta[l.slice(0,i).trim()]=l.slice(i+1).trim().replace(/^"(.*)"$/,'$1') } return {meta,body:m[2].trim()} }
const words=s=>s.replace(/^#.*$/gm,'').split(/\s+/).filter(w=>/[A-Za-z0-9]/.test(w)).length;
if(process.argv[1].endsWith('check.mjs')) for(const dir of process.argv.slice(2)){
  const files=walk(dir).sort(); const titles=new Set(files.map(f=>parse(fs.readFileSync(f,'utf8'))?.meta.title));
  for(const f of files){ n++; const p=parse(fs.readFileSync(f,'utf8')); const errs=[];
    if(!p) errs.push('no frontmatter'); else { for(const k of req) if(!(k in p.meta)) errs.push('missing '+k);
      if(isNaN(Number(p.meta.year))) errs.push('year not a number');
      const w=words(p.body); if(w<520) errs.push('only '+w+' words');
      if(p.meta.parent && p.meta.parent!=='-' && !titles.has(p.meta.parent)) errs.push('parent "'+p.meta.parent+'" is not a title in this folder'); }
    if(errs.length){ bad++; console.log('✗',path.relative(dir,f)+':',errs.join('; ')) } }
}
if(process.argv[1].endsWith('check.mjs')) console.log(n+' files, '+bad+' with problems')
