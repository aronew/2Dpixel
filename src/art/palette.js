// Original "Ashfall" palette: desaturated cool stone, violet voids, moss, rust and ember accents.
// Each ramp runs dark -> light with hue shifting (shadows lean violet, lights lean warm/teal).
export const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

export const RAMPS = {
  void:   ['#0b080d', '#120d16', '#1a1320', '#221a2a'],
  stone:  ['#1c1724', '#292533', '#363445', '#454657', '#565a6b', '#6c7282', '#8a909c'],
  slate:  ['#1b1c2a', '#262b3d', '#323b52', '#3f4c66', '#51617c', '#6a7c94'],
  brick:  ['#1a1420', '#2a2230', '#3a3140', '#4a4250', '#5d5664', '#757080', '#8f8b98'],
  moss:   ['#141c1a', '#1c2a24', '#25382d', '#304834', '#3f5a3a', '#557043', '#728a4f'],
  grass:  ['#16211c', '#1f3027', '#2a4030', '#365236', '#47653c', '#5f7d45', '#7f9852'],
  dirt:   ['#1c1418', '#2a1d21', '#3a282a', '#4c3733', '#5f4840', '#755c4e'],
  wood:   ['#1d1218', '#2c1b20', '#3f2728', '#563530', '#6e4638', '#895a43'],
  rust:   ['#2a1218', '#45191f', '#632328', '#843230', '#a3473a', '#c2664a'],
  metal:  ['#1a1820', '#2b2a35', '#3f4050', '#5a5d6e', '#7d8292', '#aab0bc'],
  bone:   ['#2a2428', '#4a4248', '#6e6870', '#9a959a', '#c4c0bf', '#e6e2da'],
  ember:  ['#5a1e1a', '#9c3226', '#d9622b', '#f0a040', '#f7d27a', '#fff3c4'],
  teal:   ['#0f2f33', '#145a5a', '#1f8f8a', '#3fe0c8', '#9ffff0', '#eafffb'],
  violet: ['#1f1230', '#3a1f55', '#5e3285', '#8a4fb8', '#b97fe0', '#e6c6ff'],
  cloth:  ['#1e1420', '#2f1c2c', '#46283c', '#5e3448', '#7a4552'],
  skin:   ['#3a2224', '#6e4440', '#9c6a5a', '#c99a7a', '#e2bd98'],
  fungus: ['#3a1a14', '#6a2c18', '#a24a1c', '#d47a2a', '#f2b154', '#ffe2a0'],
};

export const RGB = {};
for (const k in RAMPS) RGB[k] = RAMPS[k].map(hex);

export const OUTLINE = '#120c14';
