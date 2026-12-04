# Slow Light

A visual piece for *Slow Light*, a song by **Incheol Kim**: a vocal jazz cover, made with Suno, of his own
piano improvisation *Through the Wheat*.

**Watch it in the browser: https://incheol-kim.github.io/slow-light/** (click or press Space to play; it
needs a browser with WebGL2, and is drawn live, so a recent computer or phone).

**Watch the video on YouTube: https://www.youtube.com/watch?v=uP0u3hDcgF8** (*Slow Light (jazz vocal
cover)*, on the channel Incheol Kim - AI Lab).

**Status: the piece as its 4K video was exported from it on 2026-12-04; the video is on YouTube.**

The words of the song are never set as type. Every letter is taken apart into its lines and curves, and
each of those is a piece of its own: a bar, a band, a disc, an arc, a hair line of light. The pieces drift
through the picture as shapes, fall into place as a word while it is sung, and go on as shapes again. How
they are built and how they move comes from what the line says:

- a year "without a name" is four figures that keep turning into other figures and then lie down as dashes;
- "evening" is punched out of a band of evening colour, and "the same" is that band again and again, smaller, to the horizon;
- "glass" is panes that hang at different depths and line up only for a moment;
- "the lights of the world" is written in lamps on a plain far below, and the plain's lamps are the song's own lines;
- "a signal crosses the dark" is one line drawn by a point of light, and the line lifts off as the sentence;
- "nothing is ever over" lies on a ring that never stops turning; "traveling on" runs away down a floor;
- "dawn" rises on discs; "Still" stands as posts on a level line;
- "towers" is a skyline, "trains" a row of lit windows, "rain" falls inside one room only, "hum" goes on as a row of arches;
- the light arrives as a front that fills unlit glass letters as it passes;
- "day" stands behind the horizon and never quite comes up.

When a word is over, its pieces travel on into the depth of the picture and stay there as small far lights
until the end: the night sky of the film is made of the words already sung.

Nothing in the picture stands still. The plain of lamps far below streams toward the camera all the time,
as land passes under someone who travels. The camera walks slowly in an arc round the words, from one
side to the other with every line or two of the song: the words hold their place and turn a little, and
the far lights, the plain and the horizon slide across the frame behind them. In the saxophone's
interlude, where it flies low over the plain, it weaves and banks.

Everything is drawn in the browser by code (WebGL2, no library): no image, no footage, and no typeface:
the lyrics and the end card's lines are set in the piece's own letters (`src/type/font.js`). The
times at which words are sung were measured from the recording.

## Run

Requirements: Node.js 22.12 or later.

```
npm install
npm run dev
```

Then open http://localhost:5173/.

| Input | Action |
|---|---|
| Tap / click, or `Space` | Play / pause |
| Double-tap the left / right third, or `←` / `→` | 5 s back / forward |
| `,` / `.` | To the lyric line before / after |
| Drag the bar on the pause screen | Jump |

Page options: `#t=74.9` a still frame of that second; `?w=1920&h=1080` a fixed canvas size; `?hud=1` frames
per second and the GPU; `?thumb=1` the thumbnail for the video (`src/film/thumbnail.js`); `?specimen=0` … `6` sheets of the letters (`&build=hair|line|stems|bars|discs|blocks|solid|rings`).

## Tests and tools

```
npm test                                   # the film as a pure function of time
node tools/check_play.mjs                  # the page as a viewer uses it (headless Edge)
node tools/shot.mjs --t=70:78:0.25 --w=640 --h=360 --sheet=6 --out=strip   # stills, in local-only/temp/
node tools/export_video.mjs --workers=4    # the video: local-only/video/SlowLight_4K.mov and _1080p.mov
                                           # (--chunks=<folder> keeps its 95 GiB of chunks on another drive,
                                           #  --name=<name> makes another render beside an earlier one)
node tools/export_video.mjs --verify=local-only/video/SlowLight_4K.mov
node tools/thumbnail.mjs                   # the thumbnail, in local-only/video/thumbnail/
```

`tools/export_video.mjs` (the earlier pieces' export, adapted) renders the 4K and 1080p 60 fps video in
headless Microsoft Edge: frame k is drawn at k / 60 s as the average of 8 sub-frames over half a frame's
time, each shifted by a part of a pixel; the frames are read as raw bytes over a local connection, kept
first as lossless chunks (a stopped export goes on from its finished chunks), then encoded once into H.264
at both sizes with the WAV's own 16-bit samples copied in as they are (a QuickTime `.mov`). It needs
ffmpeg 5.1 or later on PATH and the laptop's high-performance GPU switched on. Measured 2026-12-04 on an
RTX 5070 Ti Laptop with 4 workers (2 give the same bytes): 0.078 s a frame to draw and read (the drawing
itself is 0.02 to 0.03 s of a worker's 0.3 s a frame; the rest is getting the frame's 33 MB out of the
browser), then 7.3 frames a second to encode: 50 minutes for the whole video (13,925 frames). The chunks
take 93 GiB (6.8 MiB a frame), the 4K file 9.3 GiB, the 1080p file 1.4 GiB.
`--chunks=<folder>` keeps the chunks elsewhere than `local-only/temp/export/` (a drive with more room);
the side file beside the videos remembers where, and they stay there until they are removed by hand
(or by `--drop-chunks`). To encode again from them: `--as=<new name> --crf4k=18 --chunks=<the same folder>`.

The analysis of the recording (Python, in `.venv`; the stems it makes are not published):

```
.venv/Scripts/python tools/analysis/separate.py      # the song into stems (Demucs)
.venv/Scripts/python tools/analysis/align.py         # the written lyrics aligned to the voice
.venv/Scripts/python tools/analysis/make_lyrics.py   # -> src/data/lyrics.js
.venv/Scripts/python tools/analysis/make_music.py    # -> src/data/music.js
```

## Structure

```
index.html              the page: canvas, loading notice, pause screen and controls
src/main.js             loading, the clock and playback, the page's options, renderFrame for the tools
src/audio.js            which sound file the page plays: the WAV where it is there, else the mp3
src/renderer.js         the WebGL2 renderer: strokes of light (lines, arcs, boxes), bloom, the print
src/gl/                 the strokes of a frame packed for the GPU (batch.js) and the shaders
src/type/font.js        the letters' skeletons: every letter as a few lines, arcs and dots
src/type/set.js         a line of text set in them
src/film/film.js        the film: everything that is drawn at a time t (a pure function)
src/film/pieces.js      pieces and their poses: place, direction, length, curvature, thickness; mixing two poses
src/film/phrase.js      a phrase of the lyrics as pieces with their four lives
src/film/caption.js     text that is not sung, laid as pieces (the end card's lines, a thumbnail's title)
src/film/thumbnail.js   the thumbnail for the video: a moment of the film with the title over it in the
                        piece's own letters (not part of the film; tools/thumbnail.mjs renders it)
src/film/endcard.js     the end card, after the audio's end: the title drawn as "arriving" was (pieces in
                        the colours of "day", still on their way, trailing hair lines), the credit lines as
                        "almost" was (hair lines), no glow
src/film/scenes/        the scenes, one file for a few lines of the song
src/film/plain.js       the plain of lamps far below, made of the song's lines
src/film/ripples.js     what the instruments do where there are no words: a note beginning is a drop on the
                        plain (a ring of lamps flares) and a flash among the far lights
src/film/world.js       the camera's journey, its own moves on top (the arc round the words, the flight's
                        weave and bank) and the plain's stream; sky.js the air and the lens; sound.js the sound's data
src/data/               lyrics.js (the words and their times) and music.js (loudness curves and the moments
                        at which the instruments' notes begin; no pitch): made by tools/analysis from the recording
assets/                 the song as an mp3 (the page plays it where the WAV is not there), the font of the
                        page's pause screen
resources/              the song as it was recorded (a WAV: the video's audio, and the page's where it is
                        there) and its lyrics as text; in the author's own copy only (see below)
tools/                  stills, the playback check, the analysis, the video export, the thumbnail, the
                        mp3's tags
                        (tag_mp3.mjs: what a player shows of assets/slow-light.mp3)
local-only/             never in the repository: the tools' scratch (temp/) and the exported videos (video/)
```

## The public repository

The public repository (`slow-light`) is a copy of the author's own without `resources/` (the WAV and the
lyrics' text), his working notes and the tools that make the copy. Everything the page needs is in it: the page
plays `assets/slow-light.mp3`. The video export copies the WAV's samples into the video, so it runs only
with a WAV at `resources/Slow Light.wav`; the analysis tools need it too.

The page at https://incheol-kim.github.io/slow-light/ is that repository's site: on every push to its
`main` a workflow (`.github/workflows/pages.yml`) builds the page under the repository's name
(`npx vite build --base=/slow-light/`) and GitHub Pages publishes it.

## 한국어 요약

김인철(Incheol Kim)의 노래 「Slow Light」에 맞춘 비주얼 아트입니다. 가사를 글꼴로 적지 않고,
글자를 이루는 선과 곡선 하나하나를 따로 움직이는 조각(막대, 띠, 원판, 호, 가는 빛줄기)으로 만들었습니다.
조각들은 도형으로 떠다니다가 그 단어가 불리는 순간에 맞물려 글자가 되고, 다시 도형으로 풀립니다. 어떤
모양으로 만들어지고 어떻게 움직이는지는 그 줄의 뜻에서 가져왔습니다. 불린 단어의 조각들은 사라지지 않고
화면 깊숙이 멀어져서 끝까지 작은 빛으로 남습니다.

- 모든 그림은 브라우저가 코드로 그립니다(이미지, 영상, 외부 라이브러리 없음). 가사가 불리는 시각은 녹음에서 재서 맞췄습니다.
- 배경은 멈춰 있지 않습니다. 아래의 등불 평원은 카메라 쪽으로 계속 흘러오고, 카메라는 가사 주위를 한두 줄마다
  방향을 바꾸며 천천히 호를 그리듯 돕니다(가사는 제자리에서 살짝 돌아 보이고, 먼 빛과 평원과 지평선이 그 뒤로
  흘러갑니다). 색소폰 간주의 저공 비행에서는 좌우로 선회하며 기울어집니다.
- 엔드 카드의 제목은 영화 속 "arriving"처럼(색이 다른 조각들이 아직 제자리에 닿지 않은 채로), 아래 두 줄은
  "almost"처럼 가는 선 글자로 그리고, 글자 둘레의 빛 번짐은 없습니다(여섯 시안 가운데 작가가 고른 것).
- 화면에 나오는 글자는 가사와 엔드 카드 모두 이 작품을 위해 선, 호, 점으로 직접 만든 알파벳(`src/type/font.js`)이고,
  글꼴 파일은 쓰지 않았습니다. 웹 페이지의 일시정지 화면 글씨에만 Cormorant Garamond(SIL OFL 1.1)를 쓰며, 이 글씨는 영상에 들어가지 않습니다.
- 유튜브 영상: https://www.youtube.com/watch?v=uP0u3hDcgF8 (「Slow Light (jazz vocal cover)」, 채널 Incheol Kim - AI Lab)
- 웹에서 바로 보기: https://incheol-kim.github.io/slow-light/ (클릭이나 스페이스로 재생. 브라우저가 실시간으로
  그리므로 WebGL2가 되는 최근 컴퓨터나 휴대폰이 필요합니다.)
- 실행: `npm install`, `npm run dev` 후 http://localhost:5173/
- 조작: 클릭이나 스페이스로 재생/일시정지, ←/→로 5초 이동, `,`/`.`로 앞뒤 가사 줄로 이동.
- 영상 추출: `node tools/export_video.mjs --workers=4` → `local-only/video/SlowLight_4K.mov`, `_1080p.mov`
  (원본 WAV의 16비트 샘플을 그대로 담은 mov). 전체에 50분쯤 걸리고, 임시 구간 파일이 93GiB쯤 쌓입니다
  (`--chunks=<폴더>`로 다른 드라이브에 둘 수 있고, 직접 지울 때까지 남습니다).
- 공개 저장소(`slow-light`)에는 원본 WAV와 가사 원문(`resources/`), 작업 메모가 없습니다. 웹 버전은 WAV가
  있으면 그것을, 없으면 `assets/slow-light.mp3`를 재생합니다. 영상 추출과 분석 도구는 WAV가 있어야 돕니다.

## Credits

Music: Incheol Kim. *Slow Light* is a cover of his own piano improvisation *Through the Wheat*; the voice
and the band of the cover were generated with Suno.

Visuals: Directed by Incheol Kim, coded with Claude Code.

Letters in the picture (the lyrics and the end card): the piece's own alphabet, written for it as lines,
arcs and dots in `src/type/font.js`; no typeface or font file is used, so the video holds none.

Typeface of the page's pause screen and loading notice (HTML over the picture, not in the video):
Cormorant Garamond (Google Fonts, SIL Open Font License, Version 1.1;
`assets/fonts/cormorant-garamond/OFL.txt`).

© 2026 Incheol Kim. All rights reserved.
