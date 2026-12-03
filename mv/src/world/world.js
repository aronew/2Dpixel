// World data + save state. All progression is boolean flags on one save object (room kit
// progression-locks.md §1): abilities, tokens, opened levers, broken walls, dead bosses, collected items.
export const SAVE_KEY = 'vesper-reach-save-v1';

export class World {
  constructor(data, kit) {
    this.data = data; this.kit = kit;
    this.rooms = new Map(data.rooms.map((r) => [r.id, r]));
    this.zones = new Map(data.zones.map((z) => [z.id, z]));
    this.roster = new Map();
    for (const z of data.zones) { for (const e of z.roster || []) this.roster.set(e.name, { ...e, zone: z.id }); if (z.boss) this.roster.set(z.boss.name, { ...z.boss, zone: z.id, isBoss: true }); }
  }
  zoneOf(roomId) { return this.zones.get(this.rooms.get(roomId).zone); }
  biome(roomId) { return this.kit[this.zoneOf(roomId).kit]; }
}

export function freshSave(start) {
  return {
    room: start, gate: null, bench: { room: start, x: null, y: null },
    flags: {}, abilities: {}, tokens: {}, visited: {}, needle: 0, masks: 5, maxMasks: 5, silk: 0, rosaries: 0, shards: 0,
    maskShards: 0, deaths: 0, time: 0, shade: null,
  };
}
export function loadSave() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s && s.flags ? s : null; } catch { return null; } }
export function writeSave(s) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* storage full or blocked */ } }
