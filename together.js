// Ride together: up to eight friends on the same road, by a private link.
//
// Each rider's game posts where they are about once a second to a small relay (remote/server/index.ts) and gets back where
// everyone else is. Between posts each friend is carried on at the speed they were going, so they move smoothly.
// A place on the road is kept as metres ridden along the course without wrapping at the end of a lap, so a friend a lap up is a lap up.
//
// Keep us together: everyone's legs still count, but the group goes at the average of the speeds they would each be doing alone.
// Anyone behind the front is eased back up to it, and anyone a long way behind is put back on it. Somebody who stops
// pedalling and slows right down, or presses Stop, drops out of the average and rejoins when they pedal again.
// Your friends are then drawn a little ahead of you, on every screen: really they are level with you, where you could not see them.

export const COLOURS = ['#e8503f', '#3f8ff0', '#43b55a', '#f3c733', '#b26be0', '#ff8fc4', '#22bdb4', '#f4f1ea'];
const SEND_MS = 1000, STALE_MS = 6000, GONE_MS = 25000, JUMP = 120, SLACK = 2.5;

export const gapWords = (gap, v, mine, len) => {           // gap in metres, plus when they are up the road
  const t = Math.round(Math.abs(gap) / Math.max(1.5, gap > 0 ? mine : v)), way = gap > 0 ? ' ahead' : ' behind', laps = Math.floor(Math.abs(gap) / len);
  if (laps) return laps + (laps > 1 ? ' laps' : ' lap') + way;
  return t < 1 ? 'beside you' : (t < 100 ? t + ' s' : Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0')) + way + (gap > 0 ? ' of you' : ' you');
};
export const nth = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
export const clock = ms => { const t = Math.round(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = String(t % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + s : m + ':' + s; };
const COUNT_MS = 15000, RACE_SHOW_MS = 120000;
export const names = list => list.length < 2 ? list[0] || '' : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];

// What the group is doing, from where one rider sits: the speed this rider should go, and whether to be put back on the group.
// me: { pos, free, on }, others: [{ pos, free, on }] with positions already carried on to now.
export function pack(me, others) {
  const on = others.filter(o => o.on);
  if (!me.on || !on.length) return null;
  const v = (me.free + on.reduce((a, o) => a + o.free, 0)) / (on.length + 1), front = Math.max(me.pos, ...on.map(o => o.pos)), gap = front - me.pos;
  return { v: v + Math.min(5, Math.max(0, gap - SLACK) * 0.25), front, jump: gap > JUMP };
}

const CSS = `
  #grp { position: fixed; left: 50%; top: calc((100vh - var(--notice, 0px)) / 2); transform: translate(-50%, -50%); z-index: 6; width: min(430px, calc(100vw - 36px)); max-height: calc(100vh - 40px - var(--notice, 0px)); overflow: auto; box-sizing: border-box; padding: 20px 22px 22px; border-radius: 18px;
    background: rgba(20,16,12,.92); border: 1px solid rgba(255,255,255,.3); backdrop-filter: blur(10px); color: #fff; font-size: 14px; line-height: 1.45; }
  #grp[hidden], #grp [hidden], body:has(#loading) #grp { display: none !important; }
  #grp h3 { margin: 0 36px 6px 0; font-size: 20px; font-weight: 300; } #grp p { margin: 0 0 16px; opacity: .8; }
  #grp button, #grp input { font: inherit; color: inherit; } #grp label.f { display: block; font-size: 12px; opacity: .75; margin-bottom: 5px; }
  #grp input[type=text] { width: 100%; box-sizing: border-box; background: rgba(255,255,255,.1); border: 1px solid rgba(255,255,255,.3); border-radius: 10px; padding: 10px 12px; margin-bottom: 14px; }
  #grp .pill { border: 1px solid rgba(255,255,255,.35); border-radius: 999px; background: none; padding: 9px 18px; cursor: pointer; white-space: nowrap; } #grp .pill:hover { background: rgba(255,255,255,.14); }
  #grp .gold { background: #ffcf8f; border-color: #ffcf8f; color: #2a1b0a; font-weight: 600; } #grp .gold:hover { background: #ffdcae; } #grp .gold:disabled { opacity: .5; cursor: default; }
  #grp .x { position: absolute; top: 14px; right: 14px; width: 28px; height: 28px; border-radius: 50%; border: 1px solid rgba(255,255,255,.3); background: none; cursor: pointer; line-height: 1; padding: 0; }
  #grp .link { display: flex; gap: 8px; margin-bottom: 16px; } #grp .link input { margin: 0; flex: 1; min-width: 0; font-size: 13px; }
  #grp .opt { display: flex; align-items: center; gap: 14px; padding: 12px 0; border-top: 1px solid rgba(255,255,255,.14); } #grp .opt div { flex: 1; } #grp .opt small { display: block; font-size: 12px; opacity: .72; }
  #grp .switch { position: relative; flex: none; width: 40px; height: 24px; padding: 0; border: 0; border-radius: 999px; background: rgba(255,255,255,.2); cursor: pointer; }
  #grp .switch::after { content: ""; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff; transition: transform .15s; }
  #grp .switch[aria-checked=true] { background: #ffcf8f; } #grp .switch[aria-checked=true]::after { transform: translateX(16px); background: #2a1b0a; }
  #grp .end { display: flex; justify-content: space-between; align-items: center; padding-top: 14px; border-top: 1px solid rgba(255,255,255,.14); } #grp .bad { color: #ffb38f; opacity: 1; margin: 12px 0 0; }
  #grp button:focus-visible, #grp input:focus-visible { outline: 2px solid #ffcf8f; outline-offset: 2px; }
  #grp-list { position: fixed; top: 64px; left: 18px; min-width: 190px; max-width: 260px; box-sizing: border-box; padding: 9px 13px 10px; border-radius: 14px; background: rgba(20,16,12,.5); backdrop-filter: blur(4px); color: #fff; font-size: 13px; line-height: 1.3; font-variant-numeric: tabular-nums; text-shadow: 0 1px 6px rgba(0,0,0,.5); pointer-events: none; }
  #grp-list[hidden], body.clean #grp-list, body.clean #grp-tags, body:has(#loading) #grp-list, body:has(#places:not([hidden])) #grp-list, body.grp #newcourse { display: none; }
  #grp-list div { display: grid; grid-template-columns: 10px 1fr auto; gap: 0 8px; align-items: center; padding: 3px 0; } #grp-list i { width: 10px; height: 10px; border-radius: 50%; }
  #grp-list b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } #grp-list small { grid-column: 2 / 4; font-size: 11px; opacity: .8; } #grp-list p { margin: 4px 0 0; font-size: 12px; color: #ffcf8f; }
  body.stream #grp-list { top: 142px; }
  #grp-tags { position: fixed; inset: 0; overflow: hidden; pointer-events: none; } body:has(#loading) #grp-tags { display: none; }
  #grp-tags span { position: absolute; left: 0; top: 0; padding: 2px 9px 3px; border-radius: 999px; background: rgba(20,16,12,.6); border-bottom: 2px solid; color: #fff; font-size: 12px; font-weight: 600; white-space: nowrap; will-change: transform; }
  #done #d-group { margin: -6px 0 18px; padding-top: 14px; border-top: 1px solid rgba(255,255,255,.18); font-size: 14px; }
  #grp .seg { display: flex; gap: 2px; padding: 3px; border-radius: 10px; background: rgba(255,255,255,.08); margin: 2px 0 12px; } #grp .seg button { flex: 1; border: 0; background: none; border-radius: 7px; padding: 7px 0; cursor: pointer; font-size: 12px; opacity: .78; white-space: nowrap; }
  #grp .seg button:hover { opacity: 1; background: rgba(255,255,255,.08); } #grp .seg button.on { background: rgba(255,255,255,.24); opacity: 1; font-weight: 600; } #grp .racego { display: flex; justify-content: flex-end; padding-bottom: 14px; }
  #grp-list canvas { display: block; width: 100%; height: 34px; margin: 2px 0 6px; } #grp-list h4 { margin: 0 0 6px; font-size: 11px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; opacity: .85; } #grp-list div.done b { color: #ffcf8f; }
  #grp-count { position: fixed; left: 0; right: 0; top: 24%; text-align: center; color: #fff; pointer-events: none; text-shadow: 0 2px 18px rgba(0,0,0,.55); opacity: 0; transition: opacity .5s; }
  #grp-count.on { opacity: 1; } #grp-count small { display: block; font-size: 12px; letter-spacing: .18em; text-transform: uppercase; opacity: .85; margin-bottom: 4px; } #grp-count b { display: block; font-size: clamp(54px, 8vw, 92px); font-weight: 200; line-height: 1; font-variant-numeric: tabular-nums; }
  #grp-count b.go { color: #ffcf8f; } body.clean #grp-count, body:has(#loading) #grp-count { display: none; }
  #ctl .short { display: none; }
  @media (max-width: 1240px) { body.work #grp-list { top: 264px; } }
  @media (max-width: 700px) { #ctl .long { display: none; } #ctl .short { display: inline; } #grp-list { max-width: 200px; min-width: 150px; } }
  @media (prefers-reduced-motion: reduce) { #grp .switch::after { transition: none; } }`;

// g: what the ride hands over: st, at, mkPose, LEN, lanes (how far right of you friends ride), scene, camera, buildRider, THREE, toast, physics, cad, closeAll, devices
export function createTogether(g) {
  const { st, at, LEN, THREE } = g, $ = id => document.getElementById(id), mod = s => ((s % LEN) + LEN) % LEN;
  const QS = new URLSearchParams(location.search), NAME = 'golden-hour-ride-name', IN = 'golden-hour-ride-group';
  const rnd = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
  const store = (s, k, v) => { try { if (v === undefined) return s.getItem(k); v === null ? s.removeItem(k) : s.setItem(k, v); } catch { return null; } };
  const who = rnd(16), course = st.place + '|' + Math.round(LEN);
  const me = { in: false, room: '', slot: -1, pos: st.s, lastS: st.s, free: st.v, on: true, together: true, set: null, fails: 0, rtt: 0, met: new Map(), race: null, ask: null, skew: 0, best: 1e9 };
  const friends = new Map(), rigs = new Map();
  let invited = /^[a-z0-9]{8}$/.test(QS.get('ride') || '') ? QS.get('ride') : '', timer = 0, round = 0;

  /* ---------- on screen ---------- */
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const btn = document.createElement('button'); btn.id = 'grpbtn'; btn.title = 'Ride this course with up to seven friends, by a private link'; btn.innerHTML = '<span class="long">Ride together</span><span class="short">Together</span>';
  $('workbtn').before(btn);
  const box = document.createElement('div');
  box.innerHTML = `<div id="grp" hidden role="dialog" aria-label="Ride together"><h3 id="grp-h"></h3><button class="x" id="grp-x" aria-label="Close">✕</button><p id="grp-p"></p>
    <form id="grp-a"><label class="f" for="grp-name">Your name, as your friends will see it</label><input type="text" id="grp-name" maxlength="16" autocomplete="nickname" placeholder="Rider"><button class="pill gold" id="grp-go"></button></form>
    <div id="grp-b"><div class="link"><input type="text" id="grp-link" readonly aria-label="Invite link"><button class="pill gold" id="grp-copy">Copy link</button></div>
      <div class="opt"><div>Keep us together<small id="grp-why"></small></div><button class="switch" id="grp-tog" role="switch" aria-label="Keep us together"></button></div>
      <div class="opt"><div>Race<small id="grp-rwhy"></small></div></div>
      <div class="seg" id="grp-dist"><button data-d="2000">2 km</button><button data-d="5000" class="on">5 km</button><button data-d="10000">10 km</button><button data-d="lap" id="grp-lap"></button></div>
      <div class="racego"><button class="pill gold" id="grp-race">Start a race</button></div>
      <div class="end"><span id="grp-n"></span><button class="pill" id="grp-leave">Leave the group</button></div></div>
    <p class="bad" id="grp-bad" role="alert" hidden></p></div>
    <div id="grp-list" hidden></div><div id="grp-count" aria-live="assertive"><small id="grp-cs"></small><b id="grp-cn"></b></div><div id="grp-tags" aria-hidden="true"></div>`;
  while (box.firstChild) document.body.append(box.firstChild);
  $('c').after($('grp-tags'));                              // the names sit on the scenery, under every panel
  const line = document.createElement('div'); line.id = 'd-group'; line.hidden = true; $('d-work').after(line);
  for (const id of ['grp-name', 'grp-link']) $(id).addEventListener('keydown', e => e.stopPropagation());      // typing a name must not press the ride's keys
  $('grp-name').value = store(localStorage, NAME) || '';
  $('grp-link').addEventListener('focus', () => $('grp-link').select());

  const link = () => { const q = new URLSearchParams(); for (const k of ['course', 'theme', 'season']) if (QS.has(k)) q.set(k, QS.get(k)); q.set('ride', me.room); return location.origin + location.pathname + '?' + q; };
  const bad = t => { $('grp-bad').hidden = !t; $('grp-bad').textContent = t || ''; };
  const near = () => [...friends.values()].filter(f => performance.now() - f.heard + f.age < GONE_MS);
  const draw = () => {
    $('grp-a').hidden = me.in; $('grp-b').hidden = !me.in;
    if (me.in) {
      const n = near().length;
      $('grp-h').textContent = 'Ride together'; $('grp-p').textContent = 'Send this link to your friends. Opening it puts them on this road beside you.';
      $('grp-link').value = link(); $('grp-tog').setAttribute('aria-checked', me.together);
      $('grp-why').textContent = me.together ? 'On for everyone. The group rides at its average speed, so nobody is left behind.' : 'Off for everyone. Each of you rides at your own speed.';
      const rc = me.race && !me.race.over;
      $('grp-race').textContent = rc ? 'Call off the race' : 'Start a race'; $('grp-dist').hidden = rc;
      $('grp-rwhy').textContent = rc ? `${me.race.by} called a ${km(me.race.dist)} race.` : 'Everyone lines up where you are now and sets off together after a countdown, each at their own speed. Keep us together turns off.';
      $('grp-n').textContent = n ? 'You and ' + (n === 1 ? near()[0].name : n + ' friends') : 'Waiting for your friends';
    } else if (invited) {
      $('grp-h').textContent = 'Join the ride'; $('grp-go').textContent = 'Join the ride';
    } else {
      $('grp-h').textContent = 'Ride together'; $('grp-go').textContent = 'Start a group ride';
      $('grp-p').textContent = `Ride ${st.place} with up to seven friends, by a private link. Those with the link see your name, your place on the road, your power and your cadence while you ride.`;
    }
  };
  const open = on => { if (on) { g.closeAll(); draw(); } $('grp').hidden = !on; btn.classList.toggle('on', on); if (on) notice(); };
  const notice = () => { const n = document.querySelector('spacefast-privacy'), h = n ? Math.max(0, innerHeight - n.getBoundingClientRect().top) : 0; $('grp').style.setProperty('--notice', (h < innerHeight / 2 ? h : 0) + 'px'); };      // clear of the host's privacy notice
  setInterval(() => { if (!$('grp').hidden) { notice(); if (me.in) draw(); } }, 500);
  btn.addEventListener('click', () => { bad(); open($('grp').hidden); });
  $('grp-x').addEventListener('click', () => open(false)); $('c').addEventListener('click', () => open(false));
  addEventListener('keydown', e => { if (e.key === 'Escape' && !$('grp').hidden) open(false); });
  for (const id of ['devbtn', 'menubtn', 'workbtn', 'course']) $(id).addEventListener('click', () => open(false));
  $('grp-copy').addEventListener('click', async () => {
    const b = $('grp-copy'), done = () => { b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy link'; }, 2000); };
    try { if (g.touch && navigator.share) { await navigator.share({ title: 'Golden Hour Ride', url: link() }); return; } await navigator.clipboard.writeText(link()); done(); }
    catch (e) { if (e && e.name === 'AbortError') return; $('grp-link').focus(); $('grp-link').select(); if (document.execCommand('copy')) done(); else b.textContent = 'Press ⌘C or Ctrl+C'; }
  });
  $('grp-tog').addEventListener('click', () => { setTogether(!me.together); });
  const setTogether = on => { me.together = me.set = on; draw(); kick(); };
  $('grp-leave').addEventListener('click', () => leave(true));
  const km = d => Math.abs(d - LEN) < 1 ? 'one-lap' : (d / 1000).toFixed(d % 1000 ? 1 : 0) + ' km';
  $('grp-lap').textContent = '1 lap · ' + (LEN / 1000).toFixed(1) + ' km'; $('grp-lap').dataset.d = LEN;
  for (const b of $('grp-dist').children) b.addEventListener('click', () => { for (const c of $('grp-dist').children) c.classList.toggle('on', c === b); });
  $('grp-race').addEventListener('click', () => {
    if (me.race && !me.race.over) me.ask = 'off';
    else me.ask = { dist: +$('grp-dist').querySelector('.on').dataset.d, from: Math.round(me.pos * 10) / 10 };
    $('grp-race').disabled = true; setTimeout(() => { $('grp-race').disabled = false; }, 1500); kick(); open(false);
  });

  /* ---------- the relay ---------- */
  const ask = async (url, opts = {}) => { const c = new AbortController(), t = setTimeout(() => c.abort(), 7000); try { const r = await fetch(url, { cache: 'no-store', signal: c.signal, ...opts }); if (!r.ok) throw new Error('relay ' + r.status); return await r.json(); } finally { clearTimeout(t); } };
  const post = body => ask('/api/group/ride', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ room: me.room, who, ...body }) });
  const NO_RELAY = 'Could not reach the group. Check your connection and try again.';
  const refusal = e => e === 'full' ? 'This ride is full: eight riders is the most.' : e === 'course' ? 'Your friends are riding a different course. Ask them for a new link.' : NO_RELAY;

  const join = async room => {
    if (me.in) return false;
    const name = $('grp-name').value.trim().slice(0, 16) || 'Rider'; store(localStorage, NAME, name === 'Rider' ? null : name);
    $('grp-go').disabled = true; bad();
    try {
      const look = await ask('/api/group/look?room=' + room);
      if (!look.ok) throw new Error('look');
      const here = look.riders, error = here.length >= look.max ? 'full' : here.length && look.course !== course ? 'course' : '';
      if (error) { bad(refusal(error)); return false; }
      Object.assign(me, { in: true, room, name, slot: -1, together: look.together, set: null, free: st.v, pos: st.s, lastS: st.s, fails: 0 }); friends.clear(); me.met.clear();
      // start beside whoever is furthest up the road and riding, or failing that beside anyone
      const by = here.slice().sort((a, b) => (b.on - a.on) || b.pos - a.pos)[0];
      if (by) { goTo(by.pos + (by.stop ? 0 : by.v * by.age / 1000) - 4); if (!st.stopped) st.v = me.free = Math.max(3, by.v); }
      document.body.classList.add('grp'); store(sessionStorage, IN, room);
      const q = new URLSearchParams(location.search); q.set('ride', room); history.replaceState(null, '', '?' + q);
      btn.querySelector('.long').textContent = btn.querySelector('.short').textContent = 'Group'; clearTimeout(timer); round++; send(round);
      return true;
    } catch { bad(location.protocol === 'file:' ? 'Riding together only works on the website.' : NO_RELAY); return false; }
    finally { $('grp-go').disabled = false; draw(); }
  };
  const leave = say => {
    if (!me.in) return;
    bye(me.room); clearTimeout(timer); round++; me.in = false; friends.clear(); invited = ''; for (const r of rigs.values()) { r.rig.visible = false; r.tag.hidden = true; }
    document.body.classList.remove('grp'); store(sessionStorage, IN, null);
    const q = new URLSearchParams(location.search); q.delete('ride'); history.replaceState(null, '', location.pathname + (q.size ? '?' + q : ''));
    btn.querySelector('.long').textContent = 'Ride together'; btn.querySelector('.short').textContent = 'Together'; $('grp-list').hidden = true; open(false);
    if (say) g.toast('You left the group');
  };
  const bye = room => { navigator.sendBeacon('/api/group/ride', new Blob([JSON.stringify({ room, who, leave: true })], { type: 'application/json' })); };
  addEventListener('pagehide', () => { if (me.in) bye(me.room); });
  document.addEventListener('visibilitychange', () => kick());      // a tab left behind stands still: say so at once
  const kick = () => { if (me.busy) me.again = true; else if (me.in) { clearTimeout(timer); send(round); } };      // one message at a time: the relay turns away two at once from the same rider
  const send = async mine => {
    const t0 = performance.now(), set = me.set, room = me.room, ask = me.ask; me.busy = true; me.again = false;
    try {
      const j = await post({ name: me.name, course, pos: me.pos, v: document.hidden ? 0 : st.v, free: me.free, w: st.power, c: g.cad() ?? (st.power > 15 ? 85 : 0), on: me.on && !document.hidden, stop: st.stopped || document.hidden, ...(set === null ? {} : { together: set }), ...(ask ? { race: ask } : {}), rid: me.race && me.race.in ? me.race.id : 0, fin: me.race && me.race.in ? me.race.fin : 0 });
      if (!me.in) { bye(room); return; }                     // left while this was on its way: make sure it did not put us back
      if (mine !== round) return;
      if (!j.ok) { const t = refusal(j.error); leave(false); invited = ''; open(true); bad(t); return; }
      if (me.set === set) me.set = null;
      if (me.ask === ask) me.ask = null;
      me.fails = 0; me.rtt = performance.now() - t0; me.trip = me.trip ? me.trip + (me.rtt - me.trip) * 0.2 : me.rtt; me.slot = j.slot;
      if (me.rtt < me.best + 40) { me.best = Math.min(me.best, me.rtt); me.skew = j.now - (Date.now() - me.rtt / 2); }      // the relay's clock against ours, from the quickest trips, so a race starts at the same moment everywhere
      heardRace(j.race);
      if (me.set === null && j.together !== me.together) { me.together = j.together; g.toast(j.together ? 'Keeping the group together' : 'Everyone at their own speed'); draw(); }
      hear(j.riders);
    } catch { if (mine !== round) return; me.fails++; }
    finally { me.busy = false; }
    if (me.in) timer = setTimeout(() => send(mine), me.again && !me.fails ? 0 : me.fails ? Math.min(8000, 1000 * 2 ** (me.fails - 1)) : Math.max(250, SEND_MS - (performance.now() - t0)));
  };
  const hear = list => {
    const now = performance.now(), late = Math.min(1500, (me.rtt + me.trip) / 2);      // half of this trip to get here and, near enough, half of a usual one for theirs to the relay
    for (const r of list) {
      let f = friends.get(r.slot);
      if (!f || f.name !== r.name) { f = { slot: r.slot, shown: null, lead: 0, near: 0, lane: g.lanes[0], crank: r.slot, pose: g.mkPose() }; friends.set(r.slot, f); if (!me.met.has(r.name)) g.toast(r.name + ' is riding with you'); }
      const same = f.sent === r.pos && f.age <= r.age && f.heard;      // nothing new from them since last time: keep carrying them on from where we had them
      Object.assign(f, r, { v: r.stop ? 0 : r.v });
      if (!same || r.stop) f.from = r.pos + f.v * (r.age + late) / 1000, f.t0 = now;
      f.sent = r.pos; f.heard = now; me.met.set(r.name, (me.met.get(r.name) || 0) + 1);
    }
    for (const [slot, f] of friends) if (!list.some(r => r.slot === slot)) { friends.delete(slot); g.toast(f.name + ' has left'); }
  };
  // a race the relay knows about: line up and wait if there is time before the start, otherwise watch it
  const heardRace = rc => {
    if (!rc) { if (me.race && !me.race.over) { if (!me.race.done) g.toast('The race was called off'); me.race.over = true; draw(); } return; }
    if (me.race && me.race.id === rc.id) return;
    const left = rc.at - me.skew - Date.now(), stale = Date.now() + me.skew - rc.at > 2 * 3600000;
    me.race = { ...rc, to: rc.from + rc.dist, in: left > 1500 && !st.stopped && !stale, fin: 0, done: 0, over: stale, said: '' };
    if (me.race.in) { goTo(rc.from); st.v = 0; me.free = 0; if (st.lapVoid) st.lapVoid(); g.toast(`${rc.by} called a ${km(rc.dist)} race`); }
    else if (!stale) g.toast(`${rc.by} started a ${km(rc.dist)} race. You can watch this one.`);
    me.together = false; draw();
  };
  const raceClock = () => me.race ? Date.now() + me.skew - me.race.at : 0;       // ms since the start; below nothing while counting down
  const racers = () => { const rc = me.race; if (!rc) return [];
    const list = [...friends.values()].filter(f => f.rid === rc.id).map(f => ({ f, name: f.name, slot: f.slot, pos: (f.shown ?? whereIs(f)) - rc.from, fin: f.fin, v: f.v }));
    if (rc.in) list.push({ me: true, name: me.name, slot: me.slot, pos: me.pos - rc.from, fin: rc.fin, v: st.v });
    return list.sort((a, b) => (a.fin && b.fin ? a.fin - b.fin : a.fin ? -1 : b.fin ? 1 : b.pos - a.pos)); };
  const ageOf = f => performance.now() - f.heard + f.age, fresh = f => ageOf(f) < STALE_MS;
  const whereIs = f => f.from + f.v * Math.min(5, (performance.now() - f.t0) / 1000);

  /* ---------- the road ---------- */
  const goTo = pos => { me.pos = pos; st.s = me.lastS = mod(pos); if (st.lapVoid) st.lapVoid(); };
  // called by the ride each frame with the speed its own sums came to; gives back the speed to go
  const speed = (own, before, climb, dt) => {
    if (!me.in) return own;
    if (me.race && me.race.in && raceClock() < 0) { me.free = 0; me.on = !st.stopped; return 0; }      // on the start line, waiting for Go
    me.free = st.stopped ? Math.max(0, me.free - 5 * dt) : g.physics(me.free, climb, dt);
    me.on = !st.stopped && !(st.power < 15 && me.free < 4);
    const p = me.together ? pack(me, [...friends.values()].filter(fresh).map(f => ({ pos: whereIs(f), free: f.free, on: f.on && !f.stop }))) : null;
    if (!p) { if (!st.stopped) me.free = own; return own; }
    if (p.jump) { goTo(p.front - 4); g.toast('Back with the group'); return p.v; }
    return Math.max(0.5, before + (p.v - before) * Math.min(1, dt * 1.5));
  };

  // A friend's rider: the pacer's, in their own colour, with everything that does not move on its own joined up, so eight of them are cheap to draw
  const rigFor = slot => {
    let r = rigs.get(slot); if (r) return r;
    const c = new THREE.Color(COLOURS[slot]);
    r = { rig: new THREE.Group(), legs: [], crank: 0, jersey: [c.r, c.g, c.b] }; g.buildRider(r, false); join3(r);
    r.tag = document.createElement('span'); r.tag.style.borderColor = COLOURS[slot]; r.tag.hidden = true; $('grp-tags').append(r.tag);
    rigs.set(slot, r); return r;
  };
  const join3 = r => {
    const moves = new Set(); for (const l of r.legs) for (const m of [...l.m, l.kn, l.shoe]) moves.add(m);
    r.rig.position.set(0, 0, 0); r.rig.rotation.set(0, 0, 0); r.rig.updateMatrixWorld(true);
    for (const part of [r.rig, ...r.wheels, r.cranks]) {
      const inv = part.matrixWorld.clone().invert(), by = new Map(), gone = [];
      const walk = o => { for (const k of o.children) { if (moves.has(k) || r.wheels.includes(k) || k === r.cranks) continue; if (k.isMesh) { by.set(k.material, [...(by.get(k.material) || []), k]); gone.push(k); } walk(k); } };
      walk(part);
      for (const [mat, list] of by) {
        const geo = g.merge(list.map(m => { let q = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); for (const a of Object.keys(q.attributes)) if (a !== 'position' && a !== 'normal' && !(a === 'color' && mat.vertexColors)) q.deleteAttribute(a); return q.applyMatrix4(inv.clone().multiply(m.matrixWorld)); }));
        const one = new THREE.Mesh(geo, mat); one.castShadow = true; one.frustumCulled = false; part.add(one);
      }
      for (const m of gone) { m.removeFromParent(); m.geometry.dispose(); }
    }
  };

  const look = new THREE.Vector3(), tip = new THREE.Vector3();
  let listT = 0, under = 0;                              // under: the bottom of the workout strip, which a name should not hide behind
  const step = dt => {
    // how far we have come, however we got there: ridden, skipped or restarted
    let d = st.s - me.lastS; if (d > LEN / 2) d -= LEN; if (d < -LEN / 2) d += LEN; me.pos += d; me.lastS = st.s;
    if (!me.in) return;
    const all = [...friends.values()].sort((a, b) => a.slot - b.slot), rc = me.race && !me.race.over ? me.race : null, rt = raceClock();
    if (rc) raceStep(rc, rt);
    lines(rc, rt);
    let place = 0;
    for (const f of all) {
      const to = whereIs(f);
      if (f.shown === null || Math.abs(to - f.shown) > 80) f.shown = to;
      else { const off = to - f.shown, most = Math.abs(off) > 15 ? 20 : 2.5; f.shown += Math.max(0, (fresh(f) ? f.v : 0) * dt + Math.max(-most, Math.min(most, off)) * Math.min(1, dt)); }      // eased into place, never backwards
      const real = f.shown - me.pos, grid = rc && rc.in && f.rid === rc.id && rt < 0 && Math.abs(real) < 40;      // lined up for a start: drawn a little ahead, where you can see them
      const inPack = grid || me.together && me.on && f.on && !f.stop && fresh(f) && Math.abs(real) < 40;
      f.lead += ((inPack ? 5 + (place >> 1) * 3.2 + (place & 1) * 1.5 : 0) - f.lead) * Math.min(1, dt * (rc && rt >= 0 && rt < 20000 ? 0.25 : 0.8));      // after Go they drop back gently, as you ride into the bunch
      f.near += ((inPack ? 1 : 0) - f.near) * Math.min(1, dt * 0.8);      // kept together, the last few metres are mostly the connection's doing: show little of them
      f.pack = inPack; f.gap = f.lead + real + (Math.max(-2, Math.min(2, real * 0.3)) - real) * f.near; f.want = inPack ? place & 1 : 0; if (inPack) place++;
    }
    for (const f of all) if (!f.pack) { const busy = k => all.some(o => o !== f && o.slot < f.slot && o.want === k && Math.abs(o.gap - f.gap) < 2.6) || (k === 0 && g.pacerGap() !== null && Math.abs(g.pacerGap() - f.gap) < 2.6); if (busy(0) && !busy(1)) f.want = 1; }      // two abreast, not one inside the other
    const used = new Set(), tags = [];
    g.camera.updateMatrixWorld();
    for (const f of all) {
      const r = rigFor(f.slot); used.add(f.slot);
      f.lane += (g.lanes[f.want] - f.lane) * Math.min(1, dt * 1.2);
      const gap = f.gap, seen = gap > -14 && gap < 400;
      r.rig.visible = seen; r.tag.hidden = true;
      if (!seen) continue;
      const v = fresh(f) ? f.v : 0;
      if (v > 0.3) { if (f.w > 12) f.crank += dt * Math.PI * 2 * Math.min(130, f.c || 80) / 60; r.roll(dt, v); }
      r.crank = f.crank; r.pedal();
      const p = at(st.s + gap, f.pose);
      r.rig.position.copy(p.p).addScaledVector(p.r, g.LANE + f.lane); look.copy(r.rig.position).add(p.t); r.rig.lookAt(look);
      if (gap > 1.5 && gap < 150) {
        tip.copy(r.rig.position); tip.y += 1.68; tip.project(g.camera);
        if (tip.z < 1 && Math.abs(tip.x) < 1.05 && Math.abs(tip.y) < 1) {
          r.tag.hidden = false; if (r.tag.textContent !== f.name) r.tag.textContent = f.name;
          r.tag.style.opacity = Math.min(1, (150 - gap) / 40);
          if (r.wide !== f.name) { r.wide = f.name; r.w = r.tag.offsetWidth; }
          tags.push({ r, gap, x: (tip.x * 0.5 + 0.5) * innerWidth, y: Math.max((0.5 - tip.y * 0.5) * innerHeight, tip.x > -0.5 && tip.x < 0.5 ? under : 0) });
        }
      }
    }
    // names that would land on each other are stacked, the nearest rider's lowest
    tags.sort((a, b) => a.gap - b.gap);
    tags.forEach((t, i) => {
      let y = t.y; for (let go = true; go;) { go = false; for (const o of tags.slice(0, i)) if (Math.abs(o.x - t.x) < (o.r.w + t.r.w) / 2 + 4 && Math.abs(o.at - y) < 23) { y = o.at - 23.5; go = true; } }
      t.at = y; t.r.up = t.r.up === undefined ? y - t.y : t.r.up + (y - t.y - t.r.up) * Math.min(1, dt * 6);
      t.r.tag.style.transform = `translate(${t.x.toFixed(1)}px, ${(t.y + t.r.up).toFixed(1)}px) translate(-50%, -100%)`;
    });
    for (const [slot, r] of rigs) if (!used.has(slot)) { r.rig.visible = false; r.tag.hidden = true; }
    listT -= dt; if (listT <= 0) { listT = 0.4; under = document.body.classList.contains('work') ? $('work').getBoundingClientRect().bottom + 26 : 0; drawList(all); }
  };
  const raceStep = (rc, rt) => {
    const c = $('grp-count');
    let small = '', big = '', go = false;
    if (rc.in && rt < 0) { const left = Math.ceil(-rt / 1000); small = `${km(rc.dist)} race`; big = left > 5 ? 'Get ready' : String(left); }
    else if (rc.in && rt < 1600) { small = `${km(rc.dist)} race`; big = 'Go'; go = true; }
    else if (rc.in && rc.fin && Date.now() - rc.finAt < 4500) { small = 'Finished'; big = nth(rc.place); go = true; }
    if (big) { if ($('grp-cn').textContent !== big) { $('grp-cn').textContent = big; $('grp-cs').textContent = small; } $('grp-cn').classList.toggle('go', go); if (big === 'Get ready') $('grp-cn').style.fontSize = 'clamp(34px, 4vw, 48px)'; else $('grp-cn').style.fontSize = ''; }
    c.classList.toggle('on', !!big);
    if (rc.in && !rc.fin && rt >= 0 && me.pos - rc.from >= rc.dist) {
      rc.fin = Math.max(1, Math.round(rt)); rc.finAt = Date.now(); rc.place = racers().findIndex(x => x.me) + 1;
      g.toast(`You finished ${nth(rc.place)} in ${clock(rc.fin)}`); kick();
    }
    const field = racers();
    if (!rc.done && rt > 0 && field.length && field.every(x => x.fin || (x.f && !fresh(x.f)))) { rc.done = Date.now(); if (field.length > 1) g.toast(`${field[0].name} won the race`); }
    if (rc.done && Date.now() - rc.done > RACE_SHOW_MS) rc.over = true;
  };
  // the start and finish, painted across the road: chequers, only while there is a race
  const flag = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 8; const x = c.getContext('2d');
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#1a1a1a' : '#f2efe8'; x.fillRect(i * 4, j * 4, 4, 4); }
    const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const paint = () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(g.roadW, g.roadW / 16 * 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: flag, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4, transparent: true, opacity: 0.92 }));
    m.receiveShadow = true; m.visible = false; g.scene.add(m); return m; };
  // the finish also gets a slim banner on two poles, so it can be seen coming from far off, by day or night
  const arch = () => { const m = paint(), w = g.roadW + 1.2, pole = new THREE.MeshStandardMaterial({ color: 0x2a2b2e, roughness: 0.5, metalness: 0.6 });
    for (const x of [-w / 2, w / 2]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 3.9, 10), pole); p.position.set(x, 1.95, 0); p.castShadow = true; m.add(p); }
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.55), new THREE.MeshStandardMaterial({ map: flag, roughness: 0.7, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: flag, emissiveIntensity: 0.35 }));
    banner.position.set(0, 3.55, 0); banner.castShadow = true; m.add(banner); return m; };
  const marks = { start: null, end: null }, mp = g.mkPose();
  // (the start is painted a few metres up the road from where you wait, among the riders lined up there, so you can see it)
  const lines = (rc, rt) => {
    for (const [k, s, on] of [['start', rc && rc.from + 7, rc && rt < 20000], ['end', rc && rc.to, !!rc]]) {
      if (!on) { if (marks[k]) marks[k].visible = false; continue; }
      const m = marks[k] || (marks[k] = k === 'end' ? arch() : paint()); at(s, mp); m.position.copy(mp.p).addScaledVector(mp.r, g.roadMid); m.position.y += 0.05; m.rotation.y = Math.atan2(mp.t.x, mp.t.z); m.visible = true;
    }
  };
  // a slim picture of the road ahead: the race from start to finish, or else one lap, with everyone on it as a coloured dot
  const map = document.createElement('canvas'), mctx = map.getContext('2d'), prof = { key: '' };
  const drawMap = (rc, rows) => {
    const w = Math.max(150, $('grp-list').clientWidth - 26), h = 34, dpr = Math.min(2, devicePixelRatio || 1), from = rc ? rc.from : 0, len = rc ? rc.dist : LEN, key = from + ':' + len;
    if (map.width !== Math.round(w * dpr)) { map.width = Math.round(w * dpr); map.height = h * dpr; }
    if (prof.key !== key) { prof.key = key; prof.y = []; for (let i = 0; i <= 96; i++) prof.y.push(at(from + len * i / 96, mp).p.y); prof.lo = Math.min(...prof.y); prof.hi = Math.max(prof.lo + 12, ...prof.y); }
    const X = f => 4 + Math.max(0, Math.min(1, f)) * (w - 8), Y = f => { const i = Math.max(0, Math.min(96, f * 96)), a = Math.floor(i), b = Math.min(96, a + 1), y = prof.y[a] + (prof.y[b] - prof.y[a]) * (i - a); return h - 5 - (y - prof.lo) / (prof.hi - prof.lo) * (h - 12); };
    const c = mctx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    c.beginPath(); c.moveTo(X(0), h); for (let i = 0; i <= 96; i++) c.lineTo(X(i / 96), Y(i / 96)); c.lineTo(X(1), h); c.closePath(); c.fillStyle = 'rgba(255,255,255,.1)'; c.fill();
    c.beginPath(); for (let i = 0; i <= 96; i++) c[i ? 'lineTo' : 'moveTo'](X(i / 96), Y(i / 96)); c.strokeStyle = 'rgba(255,255,255,.38)'; c.lineWidth = 1; c.stroke();
    if (rc) { c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(X(1) - 0.5, Y(1) - 9, 1, 9); }      // the finish
    const at01 = p => rc ? p / len : mod(p) / LEN;
    for (const r of rows.slice().sort((a, b) => (a.me ? 1 : 0) - (b.me ? 1 : 0))) {
      const f = at01(r.pos), x = X(f), y = Y(Math.max(0, Math.min(1, f))) - 1;
      c.beginPath(); c.arc(x, y, r.me ? 4.2 : 3.4, 0, Math.PI * 2); c.fillStyle = COLOURS[r.slot] || '#fff'; c.fill();
      c.lineWidth = r.me ? 1.6 : 1; c.strokeStyle = r.me ? '#fff' : 'rgba(20,16,12,.7)'; c.stroke();
    }
    return map;
  };
  const drawList = all => {
    const rc = me.race && !me.race.over ? me.race : null;
    if (rc) return drawRace(rc);
    const rows = [{ me: true, slot: me.slot, name: me.name, pos: me.pos, w: st.power }, ...all.map(f => ({ ...f, pos: f.shown }))];
    rows.sort((a, b) => me.together ? (b.me ? 1 : 0) - (a.me ? 1 : 0) || a.slot - b.slot : b.pos - a.pos);
    const out = rows.map(r => {
      const row = el('div'), dot = el('i'), say = r.me ? (!me.on && me.together && all.length ? (st.stopped ? 'stopped' : 'pedal to rejoin the group') : '') : !fresh(r) ? 'connection lost' : r.stop ? 'stopped' : !r.on ? 'not pedalling' : r.pack ? '' : gapWords(r.pos - me.pos, r.v, st.v, LEN);
      dot.style.background = COLOURS[r.slot] || 'transparent'; row.append(dot, el('b', r.name + (r.me ? ' (you)' : '')), el('span', Math.round(r.w) + ' W')); if (say) row.append(el('small', say)); return row; });
    if (me.fails > 2) out.push(el('p', 'Lost the group. Trying again…')); else if (!all.length) out.push(el('p', 'Waiting for your friends'));
    $('grp-list').replaceChildren(drawMap(null, rows.map(r => ({ ...r, pos: r.pos }))), ...out); $('grp-list').hidden = false;
  };
  const el = (t, text) => { const e = document.createElement(t); if (text !== undefined) e.textContent = text; return e; };
  const metres = d => d < 1000 ? Math.max(1, Math.round(d)) + ' m' : (d / 1000).toFixed(1) + ' km';      // in a race, how far: seconds mean little while everyone is still getting going
  const drawRace = rc => {
    const rt = raceClock(), field = racers(), mine = field.findIndex(x => x.me), out = [];
    const head = rc.done ? 'Race result' : rt < 0 ? `${km(rc.dist)} race · starts in ${Math.ceil(-rt / 1000)} s` : rc.fin ? `You finished ${nth(rc.place)} · ${clock(rc.fin)}`
      : rc.in ? `${km(rc.dist)} race · ${(Math.max(0, rc.dist - (me.pos - rc.from)) / 1000).toFixed(1)} km to go` : `${km(rc.dist)} race · watching`;
    out.push(el('h4', head), drawMap(rc, field));
    const lead = field[0];
    field.forEach((x, i) => {
      const row = el('div'), dot = el('i'); dot.style.background = COLOURS[x.slot] || '#fff'; if (x.fin) row.className = 'done';
      const say = x.fin ? nth(i + 1) + ' · ' + clock(x.fin) : rt < 0 ? 'on the line' : x.f && !fresh(x.f) ? 'connection lost' : nth(i + 1) + (i && lead && !lead.fin ? ' · ' + metres(lead.pos - x.pos) + ' behind ' + lead.name : i && lead.fin ? ' · ' + ((rc.dist - x.pos) / 1000).toFixed(1) + ' km to go' : '');
      row.append(dot, el('b', x.name + (x.me ? ' (you)' : '')), el('span', Math.round(x.me ? st.power : x.f.w) + ' W'), el('small', say)); out.push(row);
    });
    const watching = [...friends.values()].filter(f => f.rid !== rc.id).map(f => f.name);
    if (!rc.in) watching.unshift(me.name + ' (you)');
    if (watching.length) out.push(el('p', 'Not racing: ' + names(watching)));
    $('grp-list').replaceChildren(...out); $('grp-list').hidden = false;
  };

  $('grp-a').addEventListener('submit', async e => {
    e.preventDefault(); const guest = !!invited;
    if (await join(invited || rnd(8))) { if (guest) { open(false); if (!g.bike()) g.devices(true); } else { draw(); } }
  });

  // opened from an invitation: say who is riding. Reloaded in the middle of a group ride: straight back in.
  if (invited) (async () => {
    if (store(sessionStorage, IN) === invited) { if (await join(invited)) return; }
    document.body.classList.add('grp'); $('grp-p').textContent = `You are invited to a group ride. The course is ${st.place}.`; open(true);
    try { const j = await ask('/api/group/look?room=' + invited), n = (j.riders || []).map(r => r.name);
      $('grp-p').textContent = (n.length ? `${names(n)} ${n.length > 1 ? 'are' : 'is'} riding now. The course is ${st.place}. ` : `You are invited to a group ride. The course is ${st.place}. Nobody is here yet. `) + 'Those with the link see your name, your place on the road, your power and your cadence while you ride.'; }
    catch { bad(NO_RELAY); }
  })();
  draw();

  return { me, friends, rigs, step, speed, join, leave, open, setTogether, link, goTo, whereIs,
    marks: () => Object.fromEntries(Object.entries(marks).map(([k, m]) => [k, m && { on: m.visible, x: +m.position.x.toFixed(1), z: +m.position.z.toFixed(1) }])), cam: () => [+g.camera.position.x.toFixed(1), +g.camera.position.z.toFixed(1)],
    get in() { return me.in; }, get held() { return me.in && (me.together && near().length > 0 || !!(me.race && me.race.in && !me.race.over && !me.race.fin)); }, racers, raceClock,
    result: () => { const n = [...me.met].filter(([, s]) => s > 20).map(([k]) => k); line.hidden = !n.length; line.textContent = n.length ? 'You rode with ' + names(n) : ''; } };
}
