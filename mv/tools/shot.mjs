// Screenshot helper: node mv/tools/shot.mjs <url-path> <out.png> [wait-ms] [js to run before the shot]
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , path = '/', out = 'shots/mv.png', wait = '2500', js = ''] = process.argv;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: Number(process.env.VW || 1920), height: Number(process.env.VH || 1080) }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => logs.push(m.type() + ': ' + m.text()));
page.on('pageerror', (e) => logs.push('pageerror: ' + e.stack));
await page.goto('http://localhost:5174' + path);
await page.waitForTimeout(Number(wait));
if (js) { const r = await page.evaluate(js); if (r !== undefined) console.log('eval:', JSON.stringify(r)); await page.waitForTimeout(600); }
await page.screenshot({ path: out });
if (logs.length) console.log(logs.slice(0, 30).join('\n'));
await browser.close();
