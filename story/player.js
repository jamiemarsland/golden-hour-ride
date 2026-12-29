// Tells a story along a journey (see seven-letters.js for the words). Each piece begins at its place on the road, once, in order.
// It waits while the road is steep, begins again from its first word if the ride stopped in the middle, and lowers the wind and the
// music while someone speaks. Without recordings the words are shown as captions, at the pace they would be spoken.
const WAIT = 7, SLACK = 1500, WPS = 2.4, STEEP = 7.4, HOLD = 350;       // quiet between pieces (s); how far past its place a piece may still begin (m); words a second; too steep to talk (%), for at most this far (m)

export async function start({ id, st, finish, toast, audio, duck, cue, grade }) {
  const S = await import('./' + id + '.js?v=2'), KEY = 'golden-hour-ride-story-' + id, pieces = S.pieces, by = Object.fromEntries(pieces.map(p => [p.id, p]));
  let save = null; try { save = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (!save || !Array.isArray(save.heard)) save = { heard: [], on: true, captions: true };
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} };
  // the words in caption-sized lines, each with its share of the time
  const lines = p => { const out = []; for (const para of p.text.split('\n')) { let cur = ''; for (const bit of para.match(/[^.?!]+[.?!]*\s*/g) || [para]) { if (cur && (cur + bit).length > 92) { out.push(cur.trim()); cur = ''; } cur += bit; } if (cur.trim()) out.push(cur.trim()); }
    const w = out.map(t => t.split(/\s+/).length + 1.6), sum = w.reduce((a, b) => a + b, 0); let at = 0; return { list: out.map((t, i) => { const o = { t, at: at / sum }; at += w[i]; return o; }), secs: sum / WPS }; };

  const cap = document.createElement('div'); cap.id = 'story-cap'; cap.setAttribute('aria-live', 'polite');
  cap.style.cssText = 'position:fixed;left:50%;bottom:27%;transform:translateX(-50%);z-index:4;width:min(720px,calc(100vw - 40px));text-align:center;pointer-events:none;opacity:0;transition:opacity .5s;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.75),0 2px 18px rgba(0,0,0,.6);font:500 21px/1.42 Georgia,"Times New Roman",serif';
  cap.innerHTML = '<div id="story-who" style="font:600 11px/1 -apple-system,Segoe UI,sans-serif;letter-spacing:.12em;text-transform:uppercase;opacity:.8;margin-bottom:8px"></div><div id="story-line"></div>';
  const css = document.createElement('style'); css.textContent = '#story-line{text-wrap:balance}@media(max-width:640px){#story-cap{bottom:auto!important;top:92px;font-size:18px!important}}'; document.head.appendChild(css);      // on a phone: above the road, clear of the numbers
  document.body.appendChild(cap);
  const who = cap.querySelector('#story-who'), line = cap.querySelector('#story-line');

  let now = null, quiet = 3, pausedAt = false;
  const stop = heard => { if (!now) return; if (now.src) { try { now.src.stop(); } catch (e) {} } if (heard && !now.again && !save.heard.includes(now.p.id)) { save.heard.push(now.p.id); keep(); } now = null; quiet = WAIT; cap.style.opacity = 0; duck(1); };
  const play = (p, again = false) => {
    stop(false); const L = lines(p); now = { p, L, t: 0, secs: L.secs, i: -1, again, cued: false, ready: !S.voiced, src: null };
    who.textContent = p.letter ? 'Letter ' + p.letter + ' · ' + S.voices[p.who] : S.voices[p.who];
    const me = now, a = audio(); if (!S.voiced || !a) { me.ready = true; return; }
    fetch(`assets/story/${p.id}.mp3`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => a.ac.decodeAudioData(b)).then(buf => {
      if (now !== me) return; const src = a.ac.createBufferSource(); src.buffer = buf; src.connect(a.ac.destination); duck(0.32); src.start(a.ac.currentTime + 0.6); me.t = -0.6; me.secs = buf.duration; me.src = src; me.from = a.ac.currentTime + 0.6; me.ac = a.ac; me.ready = true;
      const at = S.times && S.times[p.id]; if (at && at.length === L.list.length) L.list.forEach((l, i) => { l.at = at[i] / buf.duration; });      // each line shows as it is spoken
    }).catch(() => { if (now === me) me.ready = true; }); };      // no recording: the captions carry it

  // the next piece that is due here. One the rider skipped well past is left for the map, not told in the wrong place.
  const due = s => pieces.find(p => !save.heard.includes(p.id) && s >= p.at && s < p.at + SLACK);
  const step = dt => {
    if (now) {
      if (st.stopped && !me.arrived() && !now.again) { stop(false); return; }      // the ride has stopped: it will begin again from its first word
      if (!now.ready) return; now.t = now.src ? now.ac.currentTime - now.from : now.t + dt; const u = now.t / now.secs;
      if (now.p.cue && !now.cued && u >= now.p.cue[1] && !now.again) { now.cued = true; cue(now.p.cue[0]); }
      let i = -1; for (let k = 0; k < now.L.list.length; k++) if (u >= now.L.list[k].at) i = k;
      if (i !== now.i && i >= 0) { now.i = i; line.textContent = now.L.list[i].t; }
      cap.style.opacity = i >= 0 && (save.captions || !now.src) ? 1 : 0;
      if (u >= 1 + 0.8 / now.secs) stop(true);
      return; }
    quiet -= dt; if (!save.on || st.stopped || quiet > 0) return;
    const p = due(st.s); if (!p) return;
    if (grade() > STEEP && st.s < p.at + HOLD) return;
    play(p); };

  // the part of the journey map that belongs to the story: the letters found so far, to read or hear again, and the switches
  const panel = document.createElement('div'); panel.id = 'story-panel'; panel.style.cssText = 'margin-top:16px;border-top:1px solid rgba(255,255,255,.16);padding-top:12px';
  let open = null;
  const btn = 'font:inherit;color:#fff;background:none;border:1px solid rgba(255,255,255,.4);border-radius:999px;padding:4px 12px;cursor:pointer';
  const draw = () => {
    const found = pieces.filter(p => p.letter && (save.heard.includes(p.id) || st.s > p.at + SLACK)), n = pieces.filter(p => p.letter).length, L = open && by[open];
    panel.innerHTML = `<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><b style="margin-right:auto">${S.title} · ${found.length} of ${n} found</b>
      <button data-k="on" role="switch" aria-checked="${save.on}" style="${btn}">Story ${save.on ? 'on' : 'off'}</button><button data-k="captions" role="switch" aria-checked="${save.captions}" style="${btn}">Captions ${save.captions ? 'on' : 'off'}</button></div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px">${found.map(p => `<button data-l="${p.id}" aria-expanded="${open === p.id}" style="${btn};${open === p.id ? 'background:#ffcf8f;color:#2a1b0a' : ''}">${p.letter} · ${p.place}</button>`).join('') || '<span style="opacity:.7">The letters you come to are kept here, to read again.</span>'}</div>
      ${L ? `<div style="margin-top:12px;padding:16px 18px;border-radius:10px;background:#f3ead6;color:#33291c;font:16px/1.55 Georgia,serif;white-space:pre-line">${L.text}</div>${S.voiced ? `<button data-again="${L.id}" style="${btn};margin-top:8px">Hear it again</button>` : ''}` : ''}`; };
  panel.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
    if (b.dataset.k) { save[b.dataset.k] = !save[b.dataset.k]; keep(); if (b.dataset.k === 'on' && !save.on) stop(false); } else if (b.dataset.l) open = open === b.dataset.l ? null : b.dataset.l; else if (b.dataset.again) play(by[b.dataset.again], true);
    draw(); });
  const me = { panel, draw, step, arrived: () => st.journey && st.journey.arrived, get speaking() { return !!now && !now.again; }, get now() { return now && now.p.id; }, get left() { return pieces.filter(p => !save.heard.includes(p.id) && st.s >= p.at && st.s < p.at + SLACK).length; },
    reset() { stop(false); save.heard = []; keep(); open = null; quiet = 3; draw(); }, get save() { return save; } };
  draw(); return me;
}
