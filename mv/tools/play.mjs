// Scripted play test: node mv/tools/play.mjs <url-path> <script.json-ish via argv> ; steps: [key, ms] or ['shot', file] or ['eval', js]
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , path = '/?notitle&fresh&scale=2', stepsArg = '[]'] = process.argv;
const steps = JSON.parse(stepsArg);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: Number(process.env.VW || 1920), height: Number(process.env.VH || 1080) }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'log') logs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.stack));
await page.goto('http://localhost:5174' + path);
await page.waitForTimeout(4000);
for (const s of steps) {
  if (s[0] === 'shot') await page.screenshot({ path: s[1] });
  else if (s[0] === 'eval') { const r = await page.evaluate(s[1]); console.log('eval:', JSON.stringify(r)); }
  else if (s[0] === 'wait') await page.waitForTimeout(s[1]);
  else if (s[0] === 'down') await page.keyboard.down(s[1]);
  else if (s[0] === 'up') await page.keyboard.up(s[1]);
  else if (s[0] === 'press') { await page.keyboard.down(s[1]); await page.waitForTimeout(s[2] || 60); await page.keyboard.up(s[1]); }
}
if (logs.length) console.log(logs.slice(0, 40).join('\n'));
await browser.close();
