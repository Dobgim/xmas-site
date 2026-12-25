{
const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};

/* Countdown: to Christmas, or to the end of the day when it is Christmas */
const isDay = d => d.getMonth() === 11 && d.getDate() === 25;
const units = ['days', 'hours', 'minutes', 'seconds'];
$('count').innerHTML = units.map(u => `<div id="u-${u}"><dt>${u}</dt><dd></dd></div>`).join('');
function tick() {
  const now = new Date(), y = now.getFullYear(), today = isDay(now);
  let end = today ? new Date(y, 11, 26) : new Date(y, 11, 25);
  if (end < now) end = new Date(y + 1, 11, 25);
  const s = Math.max(0, Math.floor((end - now) / 1000));
  const v = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60];
  units.forEach((u, i) => $('u-' + u).querySelector('dd').textContent = i ? String(v[i]).padStart(2, '0') : v[i]);
  $('u-days').hidden = today;
  $('u-days').style.display = today ? 'none' : '';
  $('when').textContent = today
    ? 'Left of Christmas Day'
    : `Until Christmas ${end.getFullYear()}`;
}
tick(); setInterval(tick, 1000);

/* New Year countdown. The first week of January shows the greeting instead */
{
  $('nyCount').innerHTML = units.map(u => `<div><dt>${u}</dt><dd></dd></div>`).join('');
  const out = $('nyCount').querySelectorAll('dd');
  const step = () => {
    const now = new Date(), y = now.getFullYear(), fresh = now.getMonth() === 0 && now.getDate() < 8;
    $('nyCount').style.display = fresh ? 'none' : '';
    $('nyWhen').textContent = fresh ? `${y} is here. May it be a kind one.` : `This is how long ${y} has left. Get your glass ready for ${y + 1}.`;
    const s = Math.max(0, Math.floor((new Date(y + 1, 0, 1) - now) / 1000));
    [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].forEach((n, i) => out[i].textContent = i ? String(n).padStart(2, '0') : n);
  };
  step(); setInterval(step, 1000);
}

/* Resolutions */
{
  let list = store.get('resolutions', []);
  const show = () => {
    store.set('resolutions', list);
    $('resList').replaceChildren(...list.map((r, i) => {
      const li = document.createElement('li'), l = document.createElement('label'), c = document.createElement('input'), t = document.createElement('span'), x = document.createElement('button');
      c.type = 'checkbox'; c.id = 'res-' + i; c.checked = r.done; t.textContent = r.text;
      c.onchange = () => { r.done = c.checked; store.set('resolutions', list); note(); };
      x.type = 'button'; x.textContent = 'Remove'; x.setAttribute('aria-label', 'Remove ' + r.text);
      x.onclick = () => { list.splice(i, 1); show(); $('resIn').focus(); };
      l.append(c, t); li.append(l, x); return li;
    }));
    note();
  };
  const note = () => $('resNote').textContent = list.length ? `${list.filter(r => r.done).length} of ${list.length} done` : 'Nothing on the list yet.';
  $('resForm').onsubmit = e => {
    e.preventDefault();
    const text = $('resIn').value.trim(); if (!text) return;
    list.push({ text, done: false }); $('resIn').value = ''; show();
  };
  show();
}

/* Hero scene: one canvas over the photo draws the fairy lights, stars, window glow and snow.
   The photo's slow zoom is set in the same loop, so stars and glow stay fixed to it. */
{
  const c = $('snow'), g = c.getContext('2d'), im = $('scene'), hero = $('top'), btn = $('snowBtn');
  const CABIN = [.665, .6]; // centre of the cabin, as a fraction of the photo
  let on = !matchMedia('(prefers-reduced-motion:reduce)').matches, seen = true, raf = 0, last = 0, t = 0;
  let W = 0, H = 0, flakes = [], stars = [], bulbs = [], wire = [], wind = 0, aim = 0, shot = null, nextShot = 4, map = null;

  // Soft round glows are drawn once and reused, which keeps every frame cheap
  const glow = rgb => {
    const s = document.createElement('canvas'), k = s.getContext('2d'); s.width = s.height = 128;
    const r = k.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, `rgba(${rgb},1)`); r.addColorStop(.25, `rgba(${rgb},.45)`); r.addColorStop(1, `rgba(${rgb},0)`);
    k.fillStyle = r; k.fillRect(0, 0, 128, 128); return s;
  };
  const white = glow('255,255,255'), amber = glow('255,176,64'), tints = [['#ffd98a', glow('255,190,90')], ['#ff6a5c', glow('255,70,60')]];
  const spot = (s, x, y, r, a) => { g.globalAlpha = a; g.drawImage(s, x - r, y - r, r * 2, r * 2); };
  const rnd = (a, b) => a + Math.random() * (b - a);

  const size = () => {
    const d = Math.min(devicePixelRatio || 1, 1.5);
    W = c.offsetWidth; H = c.offsetHeight; c.width = W * d; c.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
    // Where object-fit: cover puts the photo
    const w = im.offsetWidth, h = im.offsetHeight, iw = im.naturalWidth || 2000, ih = im.naturalHeight || 1335;
    const k = Math.max(w / iw, h / ih), [px, py] = getComputedStyle(im).objectPosition.split(' ').map(v => parseFloat(v) / 100);
    const ox = (w - iw * k) * px, oy = (h - ih * k) * py;
    map = (u, v) => [ox + u * iw * k, oy + v * ih * k]; map.w = iw * k;
    im.style.transformOrigin = map(...CABIN).map(v => v + 'px').join(' ');
    flakes = Array.from({ length: Math.min(190, W / 6) }, () => { const z = Math.random() ** 2.2; return { x: Math.random() * W, y: Math.random() * H, z, r: .9 + z * 4.2, p: rnd(0, 6) }; })
      .sort((a, b) => a.z - b.z);
    stars = Array.from({ length: 46 }, () => ({ u: rnd(.02, .74), v: rnd(.01, .26), r: rnd(2, 5.5), s: rnd(.7, 2.2), p: rnd(0, 6) }));
    // Fairy lights hang in even swags, running off both edges
    const n = Math.max(2, Math.round(W / 300)), sw = W / n, dip = 24, at = x => { const f = (x / sw % 1 + 1) % 1; return 3 + dip * 4 * f * (1 - f); };
    wire = []; for (let x = 0; x <= W; x += 6) wire.push([x, at(x)]);
    bulbs = []; const gap = sw / 7; for (let i = 0; i < n * 7; i++) { const x = gap * (i + .5); bulbs.push({ x, y: at(x), k: i % 4 === 2 ? 1 : 0, p: i * 1.7, s: rnd(.8, 1.8) }); }
  };

  const draw = dt => {
    t += dt; wind += (aim - wind) * Math.min(1, dt * 1.5);
    const zoom = 1 + .045 * (1 - Math.cos(t * .16)), [cx, cy] = map(...CABIN);
    im.style.transform = `scale(${zoom})`;
    const place = (u, v) => { const [x, y] = map(u, v); return [cx + (x - cx) * zoom, cy + (y - cy) * zoom]; };
    g.clearRect(0, 0, W, H);

    g.globalCompositeOperation = 'lighter';
    for (const s of stars) { const [x, y] = place(s.u, s.v); spot(white, x, y, s.r, .12 + .75 * Math.max(0, Math.sin(t * s.s + s.p)) ** 3); }
    // Firelight: three slow waves out of step never quite repeat
    const fire = .2 + .07 * Math.sin(t * 1.3) + .05 * Math.sin(t * 3.1 + 1) + .03 * Math.sin(t * 7.3);
    spot(amber, ...place(...CABIN), map.w * .17 * zoom, fire);
    spot(amber, ...place(.7, .68), map.w * .08 * zoom, fire * .9);

    if (!shot && t > nextShot) shot = { u: rnd(.3, .6), v: rnd(.02, .1), a: 0 };
    if (shot) {
      shot.a += dt / 1.1;
      const e = shot.a, [x, y] = place(shot.u + e * .2, shot.v + e * .1), l = map.w * .07 * Math.sin(Math.min(1, e) * Math.PI);
      const q = g.createLinearGradient(x, y, x - l, y - l * .33); q.addColorStop(0, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)');
      g.globalAlpha = Math.sin(Math.min(1, e) * Math.PI); g.strokeStyle = q; g.lineWidth = 2; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - l, y - l * .33); g.stroke(); spot(white, x, y, 7, g.globalAlpha);
      if (e >= 1) { shot = null; nextShot = t + rnd(7, 13); }
    }
    g.globalCompositeOperation = 'source-over';

    // Near flakes are bigger, faster and softer than far ones
    for (const f of flakes) {
      f.y += (14 + f.z * 62) * dt; f.p += dt * (.6 + f.z);
      f.x += (Math.sin(f.p) * 12 + (wind + Math.sin(t * .23) * 10) * (.3 + f.z)) * dt;
      if (f.y > H + 8) { f.y = -8; f.x = Math.random() * W; }
      if (f.x > W + 8) f.x = -8; else if (f.x < -8) f.x = W + 8;
      if (f.r < 2) { g.globalAlpha = .7; g.fillStyle = '#fff'; g.beginPath(); g.arc(f.x, f.y, f.r * .75, 0, 7); g.fill(); }
      else spot(white, f.x, f.y, f.r * 1.7, .85);
    }

    g.globalAlpha = 1; g.strokeStyle = '#1d2b22'; g.lineWidth = 2; g.beginPath(); wire.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
    for (const b of bulbs) {
      const lit = .55 + .45 * Math.sin(t * b.s + b.p), [col, halo] = tints[b.k], y = b.y + 6;
      g.globalCompositeOperation = 'lighter'; spot(halo, b.x, y, 19, .25 + .6 * lit); g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1; g.fillStyle = '#1d2b22'; g.fillRect(b.x - 2, b.y - 1, 4, 4);
      g.globalAlpha = .6 + .4 * lit; g.fillStyle = col; g.beginPath(); g.ellipse(b.x, y + 1, 3, 4.6, 0, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
  };
  const loop = now => { draw(Math.min(.05, (now - last) / 1000)); last = now; raf = requestAnimationFrame(loop); };
  const run = () => {
    cancelAnimationFrame(raf);
    if (on && seen) { last = performance.now(); raf = requestAnimationFrame(loop); } else if (map) draw(0);
    btn.textContent = on ? 'Pause the scene' : 'Play the scene';
  };
  btn.onclick = () => { on = !on; run(); };
  hero.onpointermove = e => { if (e.pointerType === 'mouse') aim = (e.clientX / W - .5) * 110; };
  hero.onpointerleave = () => aim = 0;
  const ro = new ResizeObserver(() => { size(); run(); }); ro.observe(c);
  im.addEventListener('load', () => { size(); run(); });
  const io = new IntersectionObserver(e => { seen = e[0].isIntersecting; if (map) run(); }); io.observe(c);
}

/* Turkey timer: 20 min per kg, plus 70 min under 4 kg or 90 min from 4 kg */
{
  const kg = $('kg'), eat = $('eat'), saved = store.get('turkey', {});
  if (saved.kg) kg.value = saved.kg;
  if (saved.eat) eat.value = saved.eat;
  const clock = m => { m = (m + 2880) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const show = () => {
    const w = +kg.value; $('kgOut').textContent = w + ' kg';
    if (!eat.value) return;
    const [h, m] = eat.value.split(':').map(Number), end = h * 60 + m;
    const cook = w * 20 + (w < 4 ? 70 : 90), rest = 45, start = end - rest - cook;
    const dur = `${Math.floor(cook / 60)} hr${cook % 60 ? ` ${cook % 60} min` : ''}`;
    $('plan').innerHTML = [
      [start - 60, 'Take the turkey out of the fridge'],
      [start - 20, 'Heat the oven'],
      [start, `Turkey goes in, for ${dur}`],
      [end - rest, 'Turkey comes out to rest. Potatoes go in'],
      [end, 'Carve, and sit down']
    ].map(([t, s]) => `<li><b>${clock(t)}</b><span>${s}</span></li>`).join('');
    store.set('turkey', { kg: kg.value, eat: eat.value });
  };
  $('calc').oninput = show; $('calc').onsubmit = e => e.preventDefault(); show();
}

/* Recipes */
$('recipeList').innerHTML = [
  { img: 'gingerbread', alt: 'Iced gingerbread biscuits on a white plate', name: 'Gingerbread biscuits', sum: 'Makes about 24. Ready in an hour, including chilling.',
    need: ['350 g plain flour', '1 tsp bicarbonate of soda', '2 tsp ground ginger', '1 tsp cinnamon', '125 g cold butter, cubed', '175 g light brown sugar', '1 egg', '4 tbsp golden syrup'],
    how: ['Mix the flour, bicarbonate and spices. Rub in the butter, then stir in the sugar.', 'Beat the egg with the syrup, add, and bring together into a dough. Wrap and chill for 15 minutes.', 'Roll out to 5 mm, cut into shapes and space out on lined trays.', 'Bake at 180°C (160°C fan) for 12 to 15 minutes. Cool fully before icing.'] },
  { img: 'mulled-wine', alt: 'A pot of mulled wine with orange slices and star anise', name: 'Mulled wine', sum: 'Serves 6. Ready in 25 minutes. Use red grape juice for an alcohol-free pot.',
    need: ['1 bottle (750 ml) fruity red wine', '1 orange, sliced', '60 g brown sugar', '1 cinnamon stick', '4 cloves', '2 star anise'],
    how: ['Put the sugar, spices and orange in a pan with a glass of the wine. Warm until the sugar melts.', 'Simmer gently for 5 minutes to draw out the spice.', 'Pour in the rest and heat for 10 minutes until steaming. Do not let it boil.', 'Strain into heatproof glasses.'] },
  { img: 'hot-chocolate', alt: 'Hot chocolate in green mugs with marshmallows and cinnamon', name: 'Proper hot chocolate', sum: 'Serves 2. Ready in 10 minutes.',
    need: ['500 ml whole milk', '100 g dark chocolate, chopped', '1 tbsp brown sugar', 'A pinch each of salt and cinnamon', 'Marshmallows'],
    how: ['Warm the milk with the sugar, salt and cinnamon until it steams.', 'Take off the heat, add the chocolate and leave for a minute.', 'Whisk hard until smooth and frothy.', 'Pour into mugs and pile on the marshmallows.'] }
].map(r => `<article><img src="images/${r.img}.webp" alt="${r.alt}" loading="lazy"><h3>${r.name}</h3><p>${r.sum}</p>
<details><summary>Show the recipe</summary><ul>${r.need.map(x => `<li>${x}</li>`).join('')}</ul><ol>${r.how.map(x => `<li>${x}</li>`).join('')}</ol></details></article>`).join('');

/* Carols. Tunes are "note beats" pairs, played as a music box */
{
  const songs = [
    { name: 'Silent Night', beat: .27, text: ['Silent night, holy night,\nAll is calm, all is bright\nRound yon Virgin, Mother and Child.\nHoly Infant so tender and mild,\nSleep in heavenly peace,\nSleep in heavenly peace.'],
      tune: 'G4 3 A4 1 G4 2 E4 6 G4 3 A4 1 G4 2 E4 6 D5 4 D5 2 B4 6 C5 4 C5 2 G4 6 A4 4 A4 2 C5 3 B4 1 A4 2 G4 3 A4 1 G4 2 E4 6 A4 4 A4 2 C5 3 B4 1 A4 2 G4 3 A4 1 G4 2 E4 6 D5 4 D5 2 F5 3 D5 1 B4 2 C5 6 E5 6 C5 2 G4 2 E4 2 G4 3 F4 1 D4 2 C4 10' },
    { name: 'Joy to the World', beat: .6, text: ['Joy to the world, the Lord is come!\nLet earth receive her King;\nLet every heart prepare Him room,\nAnd heaven and nature sing,\nAnd heaven and nature sing,\nAnd heaven, and heaven, and nature sing.'],
      tune: 'C5 1 B4 .75 A4 .25 G4 1.5 F4 .5 E4 1 D4 1 C4 1.5 G4 .5 A4 1.5 A4 .5 B4 1.5 B4 .5 C5 2.5 C5 .5 C5 .5 B4 .5 A4 .5 G4 .5 G4 .75 F4 .25 E4 .5 C5 .5 C5 .5 B4 .5 A4 .5 G4 .5 G4 .75 F4 .25 E4 .5 E4 .5 E4 .5 E4 .5 E4 .5 E4 .25 F4 .25 G4 1.5 F4 .25 E4 .25 D4 .5 D4 .5 D4 .5 D4 .25 E4 .25 F4 1.5 E4 .25 D4 .25 C4 .5 C5 1 A4 .5 G4 .75 F4 .25 E4 .5 F4 .5 E4 1 D4 1 C4 2' },
    { name: 'Deck the Halls', beat: .38, text: ['Deck the halls with boughs of holly,\nFa la la la la, la la la la.\n’Tis the season to be jolly,\nFa la la la la, la la la la.', 'Don we now our gay apparel,\nFa la la, la la la, la la la.\nTroll the ancient Yuletide carol,\nFa la la la la, la la la la.'],
      tune: 'G4 1.5 F4 .5 E4 1 D4 1 C4 1 D4 1 E4 1 C4 1 D4 .5 E4 .5 F4 .5 D4 .5 E4 1.5 D4 .5 C4 1 B3 1 C4 2 G4 1.5 F4 .5 E4 1 D4 1 C4 1 D4 1 E4 1 C4 1 D4 .5 E4 .5 F4 .5 D4 .5 E4 1.5 D4 .5 C4 1 B3 1 C4 2 D4 1.5 E4 .5 F4 1 D4 1 E4 1.5 F4 .5 G4 1 D4 1 E4 .5 F#4 .5 G4 1 A4 .5 B4 .5 C5 1 B4 1 A4 1 G4 2 G4 1.5 F4 .5 E4 1 D4 1 C4 1 D4 1 E4 1 C4 1 A4 .5 A4 .5 A4 .5 A4 .5 G4 1.5 F4 .5 E4 1 D4 1 C4 3' },
    { name: 'Auld Lang Syne', beat: .55, text: ['Should auld acquaintance be forgot,\nAnd never brought to mind?\nShould auld acquaintance be forgot,\nAnd auld lang syne?', 'For auld lang syne, my dear,\nFor auld lang syne,\nWe’ll tak’ a cup o’ kindness yet,\nFor auld lang syne.'],
      tune: 'G3 1 C4 1.5 C4 .5 C4 1 E4 1 D4 1.5 C4 .5 D4 1 E4 1 C4 1.5 C4 .5 E4 1 G4 1 A4 3 A4 1 G4 1.5 E4 .5 E4 1 C4 1 D4 1.5 C4 .5 D4 1 E4 1 C4 1.5 A3 .5 A3 1 G3 1 C4 3 A4 1 G4 1.5 E4 .5 E4 1 C4 1 D4 1.5 C4 .5 D4 1 A4 1 G4 1.5 E4 .5 E4 1 G4 1 A4 3 A4 1 G4 1.5 E4 .5 E4 1 C4 1 D4 1.5 C4 .5 D4 1 E4 1 C4 1.5 A3 .5 A3 1 G3 1 C4 3' }
  ];
  const semi = { C: 0, D: 2, E: 4, F: 5, 'F#': 6, G: 7, A: 9, B: 11 };
  let cur = 0, ctx = null, timer = 0;
  const stop = () => { if (ctx) { ctx.close(); ctx = null; } clearTimeout(timer); $('play').textContent = 'Play the tune'; };
  const play = () => {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    ctx.resume();
    const s = songs[cur], a = s.tune.split(' '); let t = ctx.currentTime + .1; const t0 = t;
    for (let i = 0; i < a.length; i += 2) {
      const hz = 261.63 * 2 ** (semi[a[i].slice(0, -1)] / 12 + (+a[i].slice(-1) - 3)); // sounds an octave up
      [[1, .2, 1.8], [2, .06, .9], [4, .03, .35]].forEach(([mul, vol, len]) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = hz * mul; o.connect(g).connect(ctx.destination);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + len);
        o.start(t); o.stop(t + len);
      });
      t += a[i + 1] * s.beat;
    }
    $('play').textContent = 'Stop the tune';
    timer = setTimeout(stop, (t - t0 + 1.5) * 1000);
  };
  const pick = i => {
    stop(); cur = i;
    [...$('tabs').children].forEach((b, n) => b.setAttribute('aria-pressed', n === i));
    $('lyrics').innerHTML = songs[i].text.map(v => `<p>${v}</p>`).join('');
  };
  $('tabs').innerHTML = songs.map(s => `<button type="button">${s.name}</button>`).join('');
  [...$('tabs').children].forEach((b, i) => b.onclick = () => pick(i));
  $('play').onclick = () => ctx ? stop() : play();
  pick(0);
}

/* Gallery */
{
  const pics = [
    ['forest', 'Morning sun on a snowy forest path', 'w t'], ['tree-night', 'The tree lit up after dark', 't'], ['blue-door', 'A pine cone wreath on a blue door', ''],
    ['gifts', 'Wrapping presents at the kitchen table', ''], ['roast', 'Roast turkey with orange and rosemary', 't'],
    ['table', 'The table, laid and waiting', 'w'], ['ornaments', 'A painted bauble on the tree', ''], ['cabin', 'Home, seen through the trees', 'w'], ['hot-chocolate', 'Hot chocolate, well earned', '']
  ];
  let i = 0;
  const show = n => { i = (n + pics.length) % pics.length; $('boxImg').src = `images/${pics[i][0]}.webp`; $('boxImg').alt = $('boxCap').textContent = pics[i][1]; };
  $('grid').innerHTML = pics.map(p => `<button type="button" class="${p[2]}" aria-label="View larger: ${p[1]}"><img src="images/${p[0]}.webp" alt="${p[1]}" loading="lazy"></button>`).join('');
  [...$('grid').children].forEach((b, n) => b.onclick = () => { show(n); $('box').showModal(); });
  $('prev').onclick = () => show(i - 1); $('next').onclick = () => show(i + 1); $('shut').onclick = () => $('box').close();
  $('box').onclick = e => { if (e.target === $('box')) $('box').close(); };
  $('box').onkeydown = e => { if (e.key === 'ArrowLeft') show(i - 1); if (e.key === 'ArrowRight') show(i + 1); };
}

/* Card maker. Photos come from card-photos.js as data so saving also works when index.html is opened straight from a folder */
{
  const names = { ornaments: 'Painted bauble', cabin: 'Cabin at night', forest: 'Snowy path', 'blue-door': 'Wreath on a door', fireworks: 'Fireworks over a city', sparkler: 'Sparkler' };
  const saved = store.get('card', {}), f = ['to', 'msg', 'from'];
  f.forEach(k => { if (saved[k] != null) $(k).value = saved[k]; });
  if (saved.greet === 'ny') $('greet-ny').checked = true;
  const first = names[saved.pic] ? saved.pic : 'ornaments';
  $('pics').innerHTML = Object.keys(names).map(k => `<label><input type="radio" name="pic" id="pic-${k}" value="${k}" aria-label="${names[k]}"${k === first ? ' checked' : ''}><img src="images/${k}.webp" alt="" loading="lazy"></label>`).join('');
  const c = document.createElement('canvas'), g = c.getContext('2d'), cache = {}; c.width = 1200; c.height = 800;
  const load = k => cache[k] ??= new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = window.CARD_PHOTOS[k]; });
  const lines = (text, max) => {
    const out = [];
    for (const para of text.split('\n')) {
      let l = '';
      for (let w of para.split(/\s+/)) {
        while (g.measureText(w).width > max) { let n = w.length; while (g.measureText(w.slice(0, n)).width > max) n--; if (l) out.push(l); l = ''; out.push(w.slice(0, n)); w = w.slice(n); }
        const t = l ? l + ' ' + w : w;
        if (g.measureText(t).width > max) { out.push(l); l = w; } else l = t;
      }
      out.push(l);
    }
    return out.slice(0, 6);
  };
  let job = 0;
  const draw = async () => {
    if (!window.CARD_PHOTOS) return; // drawn as soon as the photos arrive
    const me = ++job, pic = document.querySelector('[name=pic]:checked').value, ny = $('greet-ny').checked;
    const [im] = await Promise.all([load(pic), document.fonts.load('90px Gloock'), document.fonts.load('30px Figtree')]);
    if (me !== job) return;
    g.drawImage(im, 0, 0, 1200, 800);
    const s = g.createLinearGradient(0, 0, 1000, 0); s.addColorStop(0, 'rgba(12,14,24,.88)'); s.addColorStop(.55, 'rgba(12,14,24,.62)'); s.addColorStop(1, 'rgba(12,14,24,0)');
    g.fillStyle = s; g.fillRect(0, 0, 1200, 800);
    g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
    const to = $('to').value.trim(), from = $('from').value.trim();
    g.font = '34px Figtree'; if (to) g.fillText('Dear ' + to + ',', 80, 130);
    g.font = '118px Gloock'; g.fillText(ny ? 'Happy' : 'Merry', 74, 290); g.fillText(ny ? 'New Year' : 'Christmas', 74, 400);
    g.font = '32px Figtree'; let y = 480; for (const l of lines($('msg').value.trim(), 560)) { g.fillText(l, 80, y); y += 44; }
    if (from) { g.font = '40px Gloock'; g.fillText('From ' + from, 80, Math.max(y + 24, 710)); }
    $('cardOut').src = c.toDataURL('image/jpeg', .9);
    $('cardOut').alt = `Your card: ${to ? 'Dear ' + to + ', ' : ''}${ny ? 'Happy New Year' : 'Merry Christmas'}. ${$('msg').value} ${from ? 'From ' + from : ''}`;
    store.set('card', { greet: ny ? 'ny' : 'xmas', pic, to: $('to').value, msg: $('msg').value, from: $('from').value });
  };
  // Choosing a greeting suggests a matching photo; the photo can still be changed after
  document.querySelectorAll('[name=greet]').forEach(r => r.onchange = () => { $(r.value === 'ny' ? 'pic-fireworks' : 'pic-ornaments').checked = true; draw(); });
  $('cardForm').oninput = draw;
  $('cardForm').onsubmit = async e => {
    e.preventDefault(); await draw();
    if (!$('cardOut').src) { $('saved').textContent = 'The card is still loading. Try again in a moment.'; return; }
    const a = document.createElement('a'); a.href = $('cardOut').src; a.download = $('greet-ny').checked ? 'new-year-card.jpg' : 'christmas-card.jpg'; document.body.append(a); a.click(); a.remove();
    $('saved').textContent = 'Look for ' + a.download + ' in your downloads. If it is not there, right-click the card, or press and hold it, to save it.';
  };
  const boot = new IntersectionObserver(e => {
    if (!e.some(x => x.isIntersecting)) return;
    boot.disconnect();
    const s = document.createElement('script'); s.src = 'card-photos.js'; s.onload = draw;
    s.onerror = () => $('saved').textContent = 'The card pictures did not load. Refresh the page to try again.';
    document.body.append(s);
  }, { rootMargin: '1200px' });
  boot.observe($('card'));
}
}
