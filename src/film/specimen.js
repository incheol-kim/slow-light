// A specimen sheet of the piece's letters (the page's ?specimen=<n> option): for looking at the
// alphabet's shapes, spacing and weight while designing it. Not part of the film.
import { Batch, frame } from '../gl/batch.js';
import { camera } from '../math.js';
import { setLine, drawStroke } from '../type/set.js';
import { C } from './palette.js';

const SHEETS = [
  ['abcdefghijklm', 'nopqrstuvwxyz', 'ABCDEFGHIJKLM', 'NOPQRSTUVWXYZ', '0123456789 .,:…’-–/'],
  ['In a year without a name,', 'the evening comes the same.', 'I stand in a room of glass,', 'the lights of the world far below.', 'A signal crosses the dark,', 'touches me once, and lets go.'],
  ['And still it comes, the slow light comes,', 'soft and late from a day long gone.', 'Oh, nothing is ever over,', 'the light goes traveling on,', 'and every evening I was given', 'is somewhere now a dawn.', 'Still…'],
  ['Out there the towers are dreaming,', 'the trains run empty and bright.', 'I keep one room for old weather,', 'the sound of the rain at night.', 'The machines hum low in the hallway,', 'counting the distance in light.'],
  ['So let the slow light find me,', 'let it cross me, let it stay,', 'still arriving…', 'almost day…', 'Slow Light', 'slow light'],
  ['slow light', 'evening', 'glass'],
  ['nothing', 'dawn'],
];

const PALETTE = [C.amber, C.peri, C.rose, C.ice, C.moon, C.violet, C.gold];

export function specimenState(t, aspect, opts = {}) {
  const sheet = SHEETS[Math.min(Math.max(Math.round(opts.sheet || 0), 0), SHEETS.length - 1)];
  const BUILDS = {
    hair: 0.03,
    line: 0.06,
    stems: { stem: 0.24, bar: 0.035, diag: 0.035, arc: 0.03 },
    bars: { stem: 0.03, bar: 0.2, diag: 0.03, arc: 0.03 },
    discs: { stem: 0.035, bar: 0.035, diag: 0.035, arc: 0.03, fill: 1 },
    blocks: { stem: 0.2, bar: 0.2, diag: 0.2, arc: 0.2 },
    solid: { stem: 0.2, bar: 0.16, diag: 0.16, arc: 0.03, fill: 1 },
    rings: { stem: 0.03, bar: 0.03, diag: 0.03, arc: 0.03, fill: 0.5 },
  };
  const w = opts.build ? BUILDS[opts.build] || 0.06 : (opts.weight ?? 0.06);
  const style = opts.style || 'flat';
  const batch = new Batch();
  const fov = (30 * Math.PI) / 180;
  const dist = 1 / Math.tan(fov / 2);
  const cam = camera({ eye: [0, 0, dist], target: [0, 0, 0], fovY: fov, aspect });
  batch.layer('letters', opts.blend || 'max');
  const lines = sheet.map((text) => setLine(text, { tracking: opts.tracking ?? 0 }));
  const widest = Math.max(...lines.map((l) => l.width));
  const lineH = opts.sheet >= 5 ? 3.4 : 3.0;
  const size = Math.min((2 * aspect * 0.88) / widest, (2 * 0.86) / (lines.length * lineH));
  const top = ((lines.length - 1) * lineH * size) / 2;
  lines.forEach((line, li) => {
    const f = frame([-(line.width * size) / 2, top - li * lineH * size - 0.5 * size, 0], [1, 0, 0], [0, 1, 0], size);
    line.strokes.forEach((st, k) => {
      const col = opts.mono ? PALETTE[4] : PALETTE[(st.gi * 3 + st.si * 2 + li) % PALETTE.length];
      drawStroke(batch, f, st, w, col, 0, 1, style, { gain: opts.gain ?? 1.6 });
    });
  });
  batch.done();
  return {
    t,
    cam,
    back: { top: [0.004, 0.005, 0.014], mid: [0.006, 0.007, 0.02], bot: [0.004, 0.005, 0.014], horizon: [0, 1, 1], glow: [0, 0, 1, 1], glowColor: [0, 0, 0, 2] },
    batch,
    fields: [],
    lens: { bloom: opts.bloom ?? 0.55, veil: opts.veil ?? 0.25, exposure: 1.0, vignette: 0.25, grain: 0.02, fade: 0, tint: [1, 1, 1] },
    card: null,
  };
}
