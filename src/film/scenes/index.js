// The scenes of the film in time order. A scene: { id, from, to (it is drawn from from to to), pieces
// (every piece of its words: they travel on as far lights after it), draw(L, t, ctx) }.
import { title } from './title.js';
import { eveningScene } from './evening.js';
import { glass } from './glass.js';
import { signal } from './signal.js';
import { comes } from './comes.js';
import { late } from './late.js';
import { over } from './over.js';
import { dawnScene } from './dawn.js';
import { towers } from './towers.js';
import { rooms } from './rooms.js';
import { find } from './find.js';
import { dayScene } from './day.js';

export const SCENES = [title, eveningScene, glass, signal, comes, late, over, dawnScene, towers, rooms, find, dayScene];
export const PIECES = SCENES.flatMap((s) => s.pieces || []);
