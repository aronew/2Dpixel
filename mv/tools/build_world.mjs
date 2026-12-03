// Pack the room kit's output (design/world_terrain.json) and the zone config (design/config.json)
// into one compact public/world.json the game loads. Coordinates stay in kit tile units:
// x right, y up from the room's bottom row; terrain rows are top row first.
// Usage: node mv/tools/build_world.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'design/config.json'), 'utf8'));
const W = JSON.parse(fs.readFileSync(path.join(ROOT, 'design/world_terrain.json'), 'utf8'));

const zones = W.zones.map((z) => {
  const c = cfg.zones.find((q) => q.id === z.id);
  return {
    id: z.id, name: z.name, tier: z.tier, kit: c.kit, town: !!c.town, requires: z.requires,
    grants: z.grants, boss: z.boss, roster: c.roster, darkShare: c.darkShare, hazards: c.hazards,
  };
});

const keepObj = new Set(['bench', 'npc', 'enemy', 'rmark', 'hazard', 'rtrig', 'brk', 'arena', 'item', 'noclamber', 'lever', 'boss', 'token', 'grant', 'hook', 'cam']);
const rooms = W.rooms.map((r) => {
  const t = r.terrain;
  return {
    id: r.id, zone: r.zone, role: r.role, type: t.type, w: t.w, h: t.h, rect: r.rect, dark: r.dark,
    bench: r.bench, pickup: r.pickup, npc: r.npc, token: r.token, grant: r.grant, boss: r.boss, waves: r.waves,
    gates: r.gates.map((g) => ({ ...g, x: t.gates[g.id]?.x, y: t.gates[g.id]?.y })),
    rows: t.rows,
    locks: t.locks,
    surf: { ns: t.surfaces.noSlide, cl: t.surfaces.climbable, roof: t.surfaces.roof },
    hz: t.hazards,
    obj: t.objects.filter((o) => keepObj.has(o.k)),
    look: r.look,
    beats: t.beats,
  };
});

const out = {
  name: W.name, seed: W.seed, start: rooms.find((r) => r.role === 'start').id,
  progression: W.progression, zones, rooms, links: W.links, tokenGate: cfg.tokenGate,
  ascii: W.ascii,
};
fs.mkdirSync(path.join(ROOT, 'public'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'public/world.json'), JSON.stringify(out));
console.log('world.json', (fs.statSync(path.join(ROOT, 'public/world.json')).size / 1e6).toFixed(2), 'MB,', rooms.length, 'rooms');
