#!/bin/sh
# Publish the ride to Spacefast.
# Builds dist/ from the ride and its data, plus the phone gear shifter in remote/ (a small relay on Spacefast's
# Zero runtime, the phone page, and the laptop script added to the ride). Spacefast builds it on its own servers,
# which needs dist/ to be a git repository, so dist/.git is kept between publishes, as is dist/.spacefast,
# which links dist/ to the live space.
# Left out on purpose: the old index.v*.html backups, the tools/ scripts, and assets/textures.js
# (a 21 MB embedded copy of the textures, only needed when the page is opened straight from disk).
#   ./deploy.sh "message"     publish and make it live
#   BUILD_ONLY=1 ./deploy.sh  only put dist/ together, to run here with its server:  sf dev --dir dist --port 4199
# Every publish goes live straight away. (Asking for a preview did not stop a build from the main branch going live.)
# To undo a bad publish, from dist/:  sf rollback v26   (or whichever version number was live before)
set -e
cd "$(dirname "$0")"
mkdir -p dist
find dist -mindepth 1 -maxdepth 1 ! -name .spacefast ! -name .git -exec rm -rf {} +
mkdir -p dist/assets dist/server
cp assets/*.jpg assets/leckhampton.js assets/leckhampton_osm.js dist/assets/
mkdir -p dist/assets/sound dist/assets/story && cp assets/sound/*.mp3 dist/assets/sound/ && cp assets/story/*.mp3 dist/assets/story/      # world sounds and music, and the voices of the story
cp remote/sf.jsonc remote/package.json remote/remote.html remote/remote-laptop.js dist/
cp strava.html dist/                                                       # where Strava sends a rider back to after sign-in
cp lakeside-world.js dist/                                                 # the world for Lakeside Pass (?theme=lakeside)
cp valley-snow.js dist/                                                    # the snow in the Christmas valley (?theme=christmas)
cp workouts.js together.js dist/                                           # the structured workouts, and riding with friends
cp world-sandbox.js my-worlds.js dist/ && cp -R world-kit journeys challenges story dist/            # your own worlds: the sandbox, the store, and the kit for making one
cp alpine-world.js alpine-village.js dist/ && cp assets/alp.bin dist/assets/                 # and for the Alpine Pass (?theme=alpine-pass), with its carved mountain, and its village on the winter evening (?theme=alpine-winter)
cp remote/server/index.ts dist/server/
cp -R assets/alpine-fir assets/fine dist/assets/                          # the trees of the Alpine Pass, and its finer hill and stones
# the ride, with the gear shifter's laptop script added just before </body>
sed 's|</body>|<script src="remote-laptop.js"></script>\n</body>|' index.html > dist/index.html
grep -q 'remote-laptop.js' dist/index.html
printf 'node_modules/\n.spacefast/\n' > dist/.gitignore
[ -z "$BUILD_ONLY" ] || exit 0
cd dist
[ -d .git ] || git init -q -b main
git add -A
git -c user.name="deploy" -c user.email="deploy@localhost" commit -q -m "${1:-Update}" --allow-empty
sf publish . --remote --space spc_44aaf9a3c5b44926a7c03eb58a900e6e --message "${1:-Update}" --wait --no-open      # (Spacefast 0.17: -y and -m are gone)
