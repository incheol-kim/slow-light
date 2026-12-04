// The film's colours. Written as display (sRGB) hex values and turned into linear light, which is
// what the picture is drawn in.

const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

// '#rrggbb' -> [r, g, b] in linear light
export function hex(h) {
  return [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255));
}

export const C = {
  moon: hex('#e9edff'), // the cool white of far light
  peri: hex('#8fa3ff'), // periwinkle
  ice: hex('#7fdcff'),
  violet: hex('#b592ff'),
  rose: hex('#ff7f9f'),
  coral: hex('#ff705c'),
  amber: hex('#ffab57'),
  gold: hex('#ffd071'),
  cream: hex('#fff0d2'),
  teal: hex('#58d8c2'),
  white: [1, 1, 1],
};

// The strokes of a phrase take their colours from one of these, in turn.
export const PALETTES = {
  intro: [C.moon, C.peri, C.violet],
  evening: [C.amber, C.rose, C.violet, C.gold],
  glass: [C.ice, C.moon, C.peri],
  signal: [C.moon, C.ice, C.peri],
  touch: [C.rose, C.moon, C.amber],
  build: [C.gold, C.amber, C.cream, C.rose],
  climax: [C.gold, C.coral, C.cream, C.amber, C.rose],
  dawn: [C.gold, C.cream, C.amber],
  still: [C.moon],
  towers: [C.peri, C.violet, C.ice],
  trains: [C.amber, C.cream, C.gold],
  rain: [C.ice, C.peri, C.moon],
  machines: [C.teal, C.moon, C.ice],
  count: [C.teal, C.cream],
  find: [C.gold, C.cream, C.amber],
  stay: [C.cream, C.gold, C.rose],
  arriving: [C.moon, C.peri, C.rose],
  day: [C.cream, C.rose, C.gold],
};

export const mixc = (a, b, x) => [a[0] + (b[0] - a[0]) * x, a[1] + (b[1] - a[1]) * x, a[2] + (b[2] - a[2]) * x];
export const scalec = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
