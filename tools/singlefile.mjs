// Bundle dist/ into one self-contained HTML (assets served from an in-page map via a fetch shim).
import fs from 'fs'; import path from 'path';
const D = 'dist', out = process.argv[2] || 'dist-single/index.html';
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const mime = { png: 'image/png', json: 'application/json', woff2: 'font/woff2', woff: 'font/woff', mp3: 'audio/mpeg' };
const files = {};
for (const f of walk(D)) { const ext = f.split('.').pop(); if (f.includes('/assets/') || ext === 'html') continue; files['/' + path.relative(D, f)] = [mime[ext] || 'application/octet-stream', fs.readFileSync(f).toString('base64')]; }
const A = path.join(D, 'assets'), names = fs.readdirSync(A);
let css = fs.readFileSync(path.join(A, names.find((n) => n.endsWith('.css'))), 'utf8');
css = css.replace(/url\(([^)]+)\)/g, (m, u) => { const n = path.basename(u.replace(/['"]/g, '')); const p = path.join(A, n); if (!fs.existsSync(p)) return m; return `url(data:${mime[n.split('.').pop()]};base64,${fs.readFileSync(p).toString('base64')})`; });
const js = fs.readFileSync(path.join(A, names.find((n) => n.endsWith('.js'))), 'utf8').replace(/<\/script/g, '<\\/script');
const shim = `window.__ASSETS=${JSON.stringify(files)};(()=>{const of=window.fetch.bind(window),cache={};window.fetch=(u,o)=>{let k=typeof u==='string'?u:u.url;try{k=new URL(k,location.href).pathname}catch(e){};k=k.replace(/^.*?(\\/(sprites|props|icons|town|ui|interior|audio)\\/)/,'$1');const a=window.__ASSETS[k];if(!a)return ['sprites','props','icons','town','ui','interior','audio'].includes(k.split('/')[1])?Promise.resolve(new Response('',{status:404})):of(u,o);const b=cache[k]||(cache[k]=Uint8Array.from(atob(a[1]),c=>c.charCodeAt(0)));return Promise.resolve(new Response(new Blob([b],{type:a[0]}),{status:200,headers:{'content-type':a[0]}}));};})();`;
let html = fs.readFileSync(path.join(D, 'index.html'), 'utf8')
  .replace(/<script type="module"[^>]*><\/script>/, '')
  .replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`)
  .replace("</body>", () => `<script>${shim}</script><script type="module">${js}</script></body>`);
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, html);
console.log(out, (html.length / 1e6).toFixed(2) + 'MB', Object.keys(files).length, 'assets');
