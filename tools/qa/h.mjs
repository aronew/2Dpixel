import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
export const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
export async function open(path, { storage } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 480 } });
  const page = await ctx.newPage(); const logs = [];
  page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' && !/404/.test(t)) logs.push('console.error: ' + t); });
  page.on('pageerror', (e) => logs.push('pageerror: ' + (e.stack || e.message).split('\n').slice(0, 4).join(' | ')));
  if (storage) await page.addInitScript((s) => { for (const k in s) localStorage.setItem(k, s[k]); }, storage);
  await page.goto('http://localhost:5173' + path);
  await page.waitForFunction(() => window.__game && window.__frames > 3, null, { timeout: 60000 }).catch(() => {});
  return { page, logs, ctx };
}
// step the sim synchronously inside the page: n updates of dt, with optional per-step hook source
export const STEP = `window.__step = (n, dt = 1/60, fn) => { for (let i = 0; i < n; i++) { if (fn && fn(window.__game, i) === false) return i; window.__game.update(dt); if (window.__game.perkChoice) { window.__game.perkChoice = null; window.__game.levelUps = 0; } } return n; };
window.__hit = (g, o) => { const r = o.r, x = o.x, y = o.y; return g.solidAt(x - r, y - r * 0.6) || g.solidAt(x + r, y - r * 0.6) || g.solidAt(x - r, y + 1) || g.solidAt(x + r, y + 1); };`;
