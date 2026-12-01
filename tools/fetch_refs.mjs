// Download the Emberville benchmark screenshots (Steam store page, app 2295170) into refs/emberville/.
// These are visual REFERENCE ONLY for the critic loop. They are gitignored and must never ship or
// be traced/copied into game assets.   usage: node tools/fetch_refs.mjs
import fs from 'fs';
const out = 'refs/emberville'; fs.mkdirSync(out, { recursive: true });
const res = await fetch('https://store.steampowered.com/api/appdetails?appids=2295170');
const shots = (await res.json())['2295170'].data.screenshots.map((s) => s.path_full);
let i = 0;
for (const url of shots) {
  const r = await fetch(url); fs.writeFileSync(`${out}/s${++i}.jpg`, Buffer.from(await r.arrayBuffer()));
}
console.log(`saved ${i} screenshots to ${out}/`);
