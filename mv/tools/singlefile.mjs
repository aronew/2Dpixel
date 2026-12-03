// Bundle mv/dist into one self-contained HTML: every asset is packed into window.__ASSETS, which
// src/gfx/assets.js reads before falling back to the network. Usage: node mv/tools/singlefile.mjs [out]
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const D = path.join(here, '..', 'dist'), out = process.argv[2] || path.join(here, '..', '..', 'dist-single', 'vesper.html');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const mime = { png: 'image/png', json: 'application/json' };
const files = {};
for (const f of walk(D)) {
  const rel = path.relative(D, f).split(path.sep).join('/'); const ext = rel.split('.').pop();
  if (rel.startsWith('assets/') || ext === 'html') continue;
  files[rel] = ext === 'json' ? [mime.json, JSON.stringify(JSON.parse(fs.readFileSync(f, 'utf8'))), 'raw'] : [mime[ext] || 'application/octet-stream', fs.readFileSync(f).toString('base64')];
}
const A = path.join(D, 'assets');
const js = fs.readFileSync(path.join(A, fs.readdirSync(A).find((n) => n.endsWith('.js'))), 'utf8').replace(/<\/script/g, '<\\/script');
const pack = JSON.stringify(files).replace(/<\/script/g, '<\\/script');
const html = fs.readFileSync(path.join(D, 'index.html'), 'utf8')
  .replace(/<script type="module"[^>]*><\/script>/, '')
  .replace('</body>', () => `<script>window.__ASSETS=${pack};</script><script type="module">${js}</script></body>`);
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, html);
console.log(out, (html.length / 1e6).toFixed(2) + 'MB', Object.keys(files).length, 'assets');
