// Capture several frames of live gameplay: node tools/burst.mjs <path> <outPrefix> <ms,ms,...>
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , path = '/', prefix = 'shots/b', times = '2000,4000'] = process.argv;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on('pageerror', (e) => console.log('pageerror: ' + e.stack));
await page.goto('http://localhost:5173' + path);
let last = 0, i = 0;
for (const t of times.split(',').map(Number)) { await page.waitForTimeout(t - last); last = t; await page.screenshot({ path: `${prefix}${i++}.png` }); }
await browser.close();
