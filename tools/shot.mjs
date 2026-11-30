// Screenshot helper: node tools/shot.mjs <url-path> <out.png> [wait-ms]
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , path = '/', out = 'shots/shot.png', wait = '1500'] = process.argv;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => logs.push(m.type() + ': ' + m.text()));
page.on('pageerror', (e) => logs.push('pageerror: ' + e.stack));
await page.goto('http://localhost:5173' + path);
await page.waitForTimeout(Number(wait));
await page.screenshot({ path: out });
if (logs.length) console.log(logs.join('\n'));
await browser.close();
