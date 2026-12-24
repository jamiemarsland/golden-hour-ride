# Golden Hour Ride world kit (version 1)

This file is for an AI assistant (or a person) making a world for **Golden Hour Ride**, an indoor cycling game that runs in a web browser at https://golden-hour-ride.space.fast/. Read all of it before you start.

A world is the place someone rides through: the ground, the road surface, the sky, the light, trees, buildings, water, whatever you like. The game does everything else: it reads the rider's smart trainer, works out their speed from their power and the hills, runs workouts, counts laps, and draws the handlebars, the numbers and any other riders on top of your world.

## What you are making

A **folder** containing:

- `world.js` (required): a JavaScript module, described below.
- Any other files it uses: other `.js` modules, pictures (`.png`, `.jpg`, `.webp`), 3D models (`.glb` only), `.json` data. Up to 300 files and 80 MB in all.

The rider opens the folder in the game: **Course → Your worlds… → Open a world folder**. The world is copied into their browser and nowhere else. Nobody else can see it.

In Chrome and Edge the game keeps watching the folder while they ride: every time a file in it is saved, the world loads again in place, in a second or so. So the way to work is: change a file, save, look at the ride, repeat.

For what a finished world can look like, see `example/world.js` (Loch at dusk, https://golden-hour-ride.space.fast/world-kit/example/loch-at-dusk.zip: evening haze, a calm loch, dense swaying grass (real branched blades built from geometry along the verges where the rider looks, tufts on crossed cards further off), Scots pines, dry-stone dykes, a country road with ragged edges, sunbeams through the trees and a film-like finish. On a long ride the evening passes (it uses `state.time` and tells the game with `kit.light()`), and now and then something happens that the rider may only see once: deer crossing, a heron, a ferry, a rainbow, geese. It uses photo textures from its `textures` folder where they help most, and falls back to patterns drawn in code when world.js is used on its own). Start from `starter/world.js` in this kit (https://golden-hour-ride.space.fast/world-kit/starter/world.js). It is a complete, working world (grassy hills, a road, trees, a sky) written only with what this file describes. Copy it into a new folder and change it.

## Where your world runs, and what it cannot do

Your world runs in a sandboxed frame underneath the game, with no access to anything else. In practice:

- **three.js r160 is the only library.** Import it as `three`, and its add-ons as `three/addons/...` (for example `import { Sky } from 'three/addons/objects/Sky.js'`). Nothing else can be imported from the internet.
- **No network.** `fetch`, `XMLHttpRequest`, WebSockets and images from web addresses are all blocked. Everything your world uses must be a file in its folder, or made in code.
- **No storage.** `localStorage`, `sessionStorage`, cookies and IndexedDB are not available (they throw). Your world starts the same way every time.
- **No sound.** The game plays the wind, tyres and background sounds; you can choose which background in `look` (below).
- **No input.** The rider never clicks or types in your world. You find out what is happening from `kit.state`.
- **No compressed-asset decoders.** Draco, Meshopt and Basis/KTX2 decoders need files from the internet, so they will not load. Use plain `.glb` models and ordinary pictures.
- **Do not draw the rider, a bicycle, handlebars, numbers or any text on screen.** The game draws those.

## world.js

```js
import * as THREE from 'three';

export const name = 'Highland Glen';            // shown in the course menu. Up to 40 characters.

export const look = {                            // optional: how your world is lit, so the game can light the handlebars and other riders to match
  sun: [0.4, 0.5, -0.7],                         // the direction the sunlight comes from, [x, y, z]. It does not need to be normalised.
  sunColour: '#ffd6a0',                          // colours are '#rrggbb'
  sunStrength: 1,                                // 0 (night) to 3. 1 is a clear afternoon.
  sky: '#a9c4ee', ground: '#5a6b3a',             // the fill light from above and from below
  fog: '#c9d6e0', fogDensity: 0.0012,            // optional: the same fog colour and density you use, for riders far away
  sounds: 'birds',                               // the background the game plays: 'birds', 'pines', 'sea', 'winter' or 'none'
};

export const route = null;                       // optional: your own road (see "The road"). Leave it out to use the game's.

export default async function build(kit) {       // called once, after the road is known. May be async: the ride waits for it.
  const { scene, camera, renderer, road } = kit;
  // ... add your world to kit.scene ...
  kit.onFrame((state, dt) => { /* move water, clouds, flags... */ });
}
```

`build` may take a few seconds. The game shows its loading screen until it returns (up to a minute).

## The kit

`build(kit)` is given:

| | |
|---|---|
| `kit.THREE` | three.js, the same as `import * as THREE from 'three'` |
| `kit.scene` | a `THREE.Scene`. Add everything to it. It starts empty: no lights, no sky, no fog. |
| `kit.camera` | the rider's eyes. The game moves it every frame. Do not move it yourself; you may change `camera.far` (it starts at 20000 m). |
| `kit.renderer` | a `THREE.WebGLRenderer`, already full screen, with ACES filmic tone mapping and sRGB output. Change `toneMappingExposure`, shadows and so on as you like. |
| `kit.road` | the road (below) |
| `kit.state` | what is happening now: `s` (metres along the road, 0 to `road.length`), `lap` (laps ridden, with the fraction: 2.5 is halfway round the third lap), `speed` (metres a second), `time` (seconds of riding), `gradient` (percent, uphill positive), `dt` (seconds since the last frame) |
| `kit.onFrame(fn)` | `fn(state, dt)` is called every frame before drawing |
| `kit.setRender(fn)` | to draw the picture yourself, for example with an `EffectComposer`: `fn(dt)` is then called every frame instead of `renderer.render(scene, camera)`. The kit resizes the renderer and camera when the window changes size; resize your composer yourself with `addEventListener('resize', ...)`. The example world does this. |
| `kit.file(name)` | an address for a file in the world's folder (for loaders): `new GLTFLoader().load(kit.file('models/barn.glb'), ...)`. `null` if there is no such file. |
| `kit.texture(name, options)` | a `THREE.Texture` from a picture in the folder, ready to repeat. `options.repeat` is a number or `[x, y]`; `options.srgb` is `true` (colour pictures, the default) or `false` (normal, roughness and other data maps). |
| `kit.random(seed)` | a function giving repeatable random numbers from 0 to 1, so the world is the same every time |
| `kit.light(look)` | tells the game a new `look`, if your light changes as the rider goes round (sunset, a storm) |
| `kit.version` | `1` |

## Making a world worth riding

People ride the same world for hours, so give it life that rewards being there, not points or prizes:

- **Let time pass.** `state.time` is the seconds ridden so far. Change the light slowly over a long ride (a sunset, dusk, the stars coming out, morning mist lifting) and call `kit.light(look)` every few seconds so the game lights the handlebars and other riders the same. Stop changing before it gets too dark to ride.
- **Rare moments.** Every few minutes, something small and real that the rider may only see once: animals crossing ahead, a bird lifting off, a boat or a train going by, a passing shower. Put them ahead of the rider (`road.at(state.s + 60)`), never block the road, and don't repeat one until the others have happened.

## The road

Units are metres. `y` is up. The road is a closed loop.

`kit.road` has:

- `road.length`: the length of one lap, in metres.
- `road.at(s)`: where the road is at `s` metres along it (any number; it wraps round). Gives `{ p, t, r }`: `p` the centre line (a `Vector3`), `t` the direction of travel (unit, may tilt up or down), `r` the direction to the rider's right (unit, level). Pass a second argument to reuse an object: `road.at(s, pose)`.
- `road.near(x, z)`: the nearest point of the road to a place on the map: `{ d, s, y, side }`, where `d` is the distance across the ground in metres, `s` where along the road it is, `y` the road's height there, and `side` `1` on the right of the road, `-1` on the left. Fast enough to call hundreds of thousands of times while building.
- `road.points`: the centre line, a point every 1.5 m (an array of `Vector3`).
- `road.lane`: where the rider rides, across the road from the centre line, in metres (negative is left of centre). The camera is at `road.at(s).p + r * lane`, about 1.5 m above the road.
- `road.width`: 7. A road this wide fits the game. Make yours 5 to 9 m; a track can be narrower, down to about 4 m.

**Your road surface must follow `road.at(s).p` closely**: its centre on the centre line and its height within a few centimetres of `p.y`, or the rider will seem to float or sink. The surest way is a ribbon mesh built straight from `road.points`, as the starter does. Make the ground meet the road's edges and fall below it under the road, so the ground never pokes through.

**Without a route**, `kit.road` is the game's own valley loop: about 3.3 km round, heights between about 22 and 60 m, slopes up to about 10%, all within 600 m of the middle (0, 0). It winds around the middle with the middle of the loop on the rider's right, so the land inside the loop is always to their right and the open country outside it to their left.

**Find out the shape from `road.points`, not from these numbers.** For example: the lowest and highest points, the box around it, which side of the road is open, or the furthest the road reaches in some direction (to put a lake, the sea or a town beyond it). `road.near(x, z)` tells you which side of the road a place is on. The rider looks straight down the road, with a field of view of about 62° (up to about 77° at speed), and can drag the picture to turn their head up to 120° either way, so the view to the side matters too, but less. Remember the rider sits low on the road: hills next to the road hide anything behind them, so if something should be seen from the saddle (water, a view), keep the ground between it and the road low.

**With a route**, export `route` as an array of points, each `[x, height, z]` in metres, going round the loop once in the direction it is ridden:

- At least 8 points, at most 20000, all within 30 km of (0, 0) and with heights within 9 km.
- Do not repeat the first point at the end: the game joins the last point back to the first.
- The game draws a smooth curve through the points. Sharp corners become tight bends; keep corners gentle and points no closer than about 10 m.
- Keep slopes realistic: under 10% mostly, 15% at most. The rider feels them through their trainer.
- `kit.road` is then made from your route, so build everything from `kit.road`, not from your own copy of the points.
- If the route changes while the rider is riding it, the ride starts again from the beginning.

To make a route from a real ride (GPX, TCX or FIT file): take each point's latitude, longitude and elevation, choose a point near the middle (lat0, lon0), and use `x = (lon - lon0) * 111320 * cos(lat0 in radians)`, `z = -(lat - lat0) * 110574`, height = elevation. Drop points closer than 10 m to the last kept one, and smooth the heights over about 50 m. A route that does not end where it began is joined straight back to the start, so prefer loops, or ride out and back.

## Colours, fog and time

- Colours in `look`, and anything else you write as `'#rrggbb'`, are the colours as they look on screen.
- In three.js r160 fog is added after tone mapping. A sky drawn with tone mapping will not quite meet fog of the same colour at the horizon. Either draw the sky with `toneMapped: false` and match its horizon colour to the fog by eye, or use `three/addons/objects/Sky.js` and choose a fog colour that matches what you see.
- Your own `ShaderMaterial` needs `fog: true` and the `fog_pars` and `fog_fragment` chunks to be fogged. If you change a built-in material with `onBeforeCompile`, also give it `customProgramCacheKey` (returning a fixed string), or three.js may share the wrong program between materials.
- `state.time` is riding time: it stops when the rider stops. `dt` is real time between frames (at most 0.1 s) and never stops, so add up `dt` for things that move on their own, like water and clouds.
- `camera.far` starts at 20000 m. A sky dome or sphere should follow the camera and fit inside `far`.
- Canvas drawing (`document.createElement('canvas')`, `CanvasTexture`) and Web Workers made from your own code work as usual. `console.log` shows in the browser's developer tools.

## Making it look good and run smoothly

The rider is pedalling, often for an hour, and the game must stay smooth on an ordinary laptop. Aim for 60 frames a second.

- Keep to roughly 2 million triangles in view and a few hundred draw calls. Use `InstancedMesh` for anything repeated (trees, rocks, fence posts, grass clumps).
- Textures up to 2048 × 2048. Photo-scanned textures make stone, bark, tarmac and ground look real close up: free ones under CC0 (public domain) come from Poly Haven (https://polyhaven.com) and ambientCG (https://ambientcg.com). Save the colour and normal maps (1k or 2k JPEG) in the world's folder, load them with `kit.texture()`, and use them for what the rider sees up close. Everything else, and anything that covers large areas, is better drawn in code (vertex colours, canvas textures, shaders), so the world stays small and does not look tiled.
- Use fog, or haze in your sky, to hide the far edge of the world. The rider sees a few kilometres at most.
- Keep the road clear: nothing taller than a kerb within 4.5 m of the centre line (walls, posts, trees), because the game draws other riders and a pacer across the road.
- Of everything you build, usually a third to a half is in view at once; aim for under 2 million triangles in view. To check what you draw, `renderer.info.render.triangles` and `renderer.info.render.calls` count the last frame.
- Put detail near the road, where the rider looks. Far away, simple hills and colour are enough.
- The ground needs to stretch beyond the horizon in every direction the rider can look (about 3 to 5 km past the road), or they will see its edge.
- Shadows look good but cost a lot: one `DirectionalLight` with a 2048 shadow map that follows the camera is plenty.
- The light: a sun (`DirectionalLight`), a sky fill (`HemisphereLight`), and a sky (`three/addons/objects/Sky.js`, or a big sphere with a gradient). With tone mapping, a sun intensity of about 2 to 4 and a hemisphere of about 0.5 to 1.5 is a good start.
- Make everything with `kit.random(seed)`, never `Math.random()`, so the world looks the same each time.
- Things that move bring a world to life: water, clouds, grass in the wind, a flag. Use `kit.onFrame`.

## When something goes wrong

If `world.js` fails to load or throws an error, the game carries on riding without it and shows the error message (with a line number when there is one) and a **Copy for your AI** button. The rider pastes it back to you. Errors inside `kit.onFrame` are reported in the same way.

If `world.js` takes longer than 20 seconds to load, or `build` more than a minute, the ride starts anyway.

## Before you hand it over, check

1. The folder has `world.js` with `export default` (a function taking `kit`), and `export const name`.
2. Nothing is fetched from the internet, and nothing is imported except `three` and `three/addons/...` and the world's own files (as `./other.js`).
3. The road surface follows `kit.road` and the ground never covers it.
4. There is ground, sky and light in every direction, and fog or haze hides the edge.
5. Repeated things use `InstancedMesh`.
6. Every file it uses is in the folder, and every name in `kit.file()` and `kit.texture()` matches a file exactly (names are case-sensitive, paths use `/`).
7. If there is a `route`: it is a loop, its points are `[x, height, z]` in metres, and its slopes are rideable.

Then tell the person: open Golden Hour Ride in Chrome or Edge, choose **Course → Your worlds… → Open a world folder**, and pick the folder.
