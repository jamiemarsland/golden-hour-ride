# Phone gear shifter

Lets a rider use their phone as a gear shifter while the ride runs on a laptop.

- `remote.html` is the phone page, opened from the QR code. Both sides remember the pairing code (the laptop and the phone each keep it in local storage), so a phone paired once connects again on the next ride without scanning; the laptop listens for it slowly until it hears from it. "Pair a different phone" makes a new code.
- On the downhill challenge the phone shows **Steer by tilting the phone**: hold it like handlebars and tilt it, a thumb on the screen brakes. It sends `steer:<-100..100>:<0|1>` about eight times a second; the ride lets go of the steering and the brake if it hears nothing for a second and a half.
- `remote-laptop.js` is added to the ride when it is published. It shows the pairing code and acts on taps.
- `server/index.ts` is a small relay on Spacefast's Zero runtime. The phone posts taps under a one-off pairing code; the laptop asks for new ones. Taps are kept for a minute. It also carries what the ride is doing back to the phone (gear, weather, pacer, sound, and the ride's totals and lap times once stopped), and, when the phone asks after a stop, the ride file: gzipped, in parts, and cleared from the relay as soon as the phone has it.

It needs that relay, so it only works on a host that runs it. `deploy.sh` builds the published site from the ride plus these files. The ride itself still runs without them, for example straight from a local folder.

# Ride together

Up to eight friends ride the same course by a private link. `together.js` (beside the ride) does the riding; `server/index.ts` has the relay: `/api/group/ride`, which each rider posts to about once a second and which answers with where everyone else is, and `/api/group/look`, which the invitation uses to say who is riding. A rider's row holds a name, a place on the road, speed, power and cadence. It is deleted when they leave; rows left behind are cleared later.

To try it here, with the real server: `BUILD_ONLY=1 ./deploy.sh`, then `sf dev --dir dist --port 4199`.
