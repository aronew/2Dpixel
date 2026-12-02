// Prop and hazard counts for one seed: node tools/qa/count.mjs [seed]
import { browser, open } from './h.mjs';
const seed = process.argv[2] || '5';
const { page, logs } = await open(`/?notitle&scene=dungeon&scale=1&fresh&seed=${seed}`);
const r = await page.evaluate(() => { const g = window.__game, S = g.S, st = S.stats || {}, v = Object.values(st.byRoom || {}), rooms = Object.entries(st.byRoom || {}).filter(([k]) => k !== 'corridor');
  return { props: st.props, decals: st.decals, corridor: (st.byRoom || {}).corridor || 0, rooms: rooms.length, perRoomAvg: +(rooms.reduce((a, [, n]) => a + n, 0) / Math.max(1, g.map.rooms.length)).toFixed(1), perRoomMax: Math.max(0, ...rooms.map(([, n]) => n)), byRoom: st.byRoom, breakables: S.breakables.length, spikes: S.spikes.length, arrows: S.arrows.length, plates: S.plates.length, plateCells: S.plates.reduce((a, p) => a + p.cells.length, 0), lights: S.lights.length, sets: (g.map.sets || []).map((s) => s.kind + '@' + s.tx + ',' + s.ty), spawn: [Math.round(g.player.x / 16), Math.round(g.player.y / 16)] }; });
console.log(JSON.stringify(r)); if (logs.length) console.log(logs.join('\n'));
await browser.close();
