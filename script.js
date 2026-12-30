const root = document.documentElement;
const $ = id => document.getElementById(id);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ===== TITLE SIZE: fills the width in both languages =====
const title = document.querySelector('.hero-title');
function fitTitle() {
  title.style.fontSize = '100px';
  title.style.width = 'max-content';
  const textWidth = title.getBoundingClientRect().width;
  title.style.width = '';
  title.style.fontSize = Math.min(98 * title.parentElement.clientWidth / textWidth, innerHeight * 0.34) + 'px';
}

// ===== LANGUAGE BUTTON =====
$('lang').addEventListener('click', () => {
  root.lang = root.lang === 'ar' ? 'en' : 'ar';
  root.dir = root.lang === 'ar' ? 'rtl' : 'ltr';
  try { localStorage.setItem('lang', root.lang); } catch (e) {}
  fitTitle();
  placeCards();
  measureSkills();
  update();
});

// ===== FADE-IN =====
const seen = new IntersectionObserver(entries => entries.forEach(e => {
  if (!e.isIntersecting) return;
  setTimeout(() => e.target.classList.add('visible'), Number(e.target.dataset.delay || 0));
  seen.unobserve(e.target);
}), { rootMargin: '50px' });
document.querySelectorAll('.fade-in').forEach(el => seen.observe(el));

// ===== WAVE OF PICTURES =====
// The pictures ride on a sine wave. The canvas below draws the same pictures
// upside down in every frame, then bends the lines so it looks like water.
const stage = $('waveStage');
const water = $('waveWater');
const mirror = document.createElement('canvas');
const mctx = mirror.getContext('2d');
const tiles = [...stage.querySelectorAll('.wave-tile')].map((el, i) => ({ el, i, img: el.querySelector('img'), card: Number(el.dataset.card), grow: 0 }));
const DETAIL = 0.75;          // size of the water picture: lower is faster
let size = {};                // filled by measure()
let offset = 0;               // how far the strip has moved
let speed = 0;                // pixels in one millisecond
let goal = null;              // where the arrow buttons want to go
let drag = null;
let hovered = null;
let time = 0;
let last = 0;
let onScreen = false;

function measure() {
  const w = tiles[0].el.offsetWidth;
  const h = tiles[0].el.offsetHeight;
  const amp = w * 0.17;
  const line = amp * 2.35 + h * 1.24;      // height of the water line
  const width = stage.clientWidth;
  const depth = stage.clientHeight - line;
  size = { w, h, amp, line, width, depth, step: w * 1.13, total: w * 1.13 * tiles.length };
  water.style.top = line + 'px';
  water.style.height = depth + 'px';
  for (const c of [water, mirror]) { c.width = width * DETAIL; c.height = depth * DETAIL; }
  tiles.forEach(prepare);
}
// Keeps a small rounded copy of each picture, ready for the water
function prepare(t) {
  if (!t.img.complete || !t.img.naturalWidth) { t.img.onload = () => prepare(t); return; }
  const c = document.createElement('canvas');
  c.width = size.w * DETAIL;
  c.height = size.h * DETAIL;
  const g = c.getContext('2d');
  g.beginPath();
  g.roundRect(0, 0, c.width, c.height, 22 * DETAIL);
  g.clip();
  const k = Math.max(c.width / t.img.naturalWidth, c.height / t.img.naturalHeight);
  const iw = t.img.naturalWidth * k;
  const ih = t.img.naturalHeight * k;
  g.drawImage(t.img, (c.width - iw) / 2, (c.height - ih) / 2, iw, ih);
  t.copy = c;
}

function drawWave() {
  const { w, h, amp, line, width, step, total } = size;
  const curve = Math.PI * 2 / Math.max(width * 0.85, 900);
  mctx.setTransform(1, 0, 0, 1, 0, 0);
  mctx.clearRect(0, 0, mirror.width, mirror.height);
  for (const t of tiles) {
    let x = ((t.i * step - offset) % total + total) % total;
    if (x > total - step * 1.5) x -= total;          // comes back on the left side
    const mid = x + w / 2;
    const visible = x > -w * 1.4 && x < width + w * 0.4;
    t.el.style.visibility = visible ? '' : 'hidden';
    if (!visible) continue;
    const angle = mid * curve + time * 0.0007;
    const y = amp * 1.35 + h * 0.08 + Math.sin(angle) * amp;
    const tilt = Math.atan(Math.cos(angle) * amp * curve) * 0.9;
    t.grow += ((t === hovered ? 1 : 0) - t.grow) * 0.14;
    const scale = 1 + t.grow * 0.07;
    t.el.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${tilt}rad) scale(${scale})`;
    t.el.style.zIndex = t.grow > 0.05 ? 2 : 1;
    if (t.copy) {
      const down = line - (y + h / 2);               // same distance, but under the line
      mctx.setTransform(DETAIL, 0, 0, DETAIL, mid * DETAIL, down * DETAIL);
      mctx.scale(1, -1);
      mctx.rotate(tilt);
      mctx.scale(scale / DETAIL, scale / DETAIL);
      mctx.drawImage(t.copy, -t.copy.width / 2, -t.copy.height / 2);
    }
  }
}

// Draws "from" on "to" line by line, and moves every line a little: that is the water
function pour(to, from, wild, strength) {
  const g = to.getContext('2d');
  const W = to.width;
  const H = to.height;
  g.clearRect(0, 0, W, H);
  for (let y = 0; y < H; y += 2) {
    const deep = y / H;
    const shift = (Math.sin(y * 0.16 - time * 0.0035) * (0.8 + deep * 5) + Math.sin(y * 0.047 + time * 0.0021) * (0.6 + deep * 7)) * wild * DETAIL;
    const row = clamp(y + Math.sin(y * 0.11 - time * 0.003) * (1 + deep * 4), 0, H - 2);
    g.globalAlpha = strength * Math.pow(1 - deep, 1.5);
    g.drawImage(from, 0, row, W, 2, shift, y, W, 2);
  }
  // Soft light moving on the surface
  g.globalAlpha = 1;
  const light = g.createLinearGradient(0, 0, W, 0);
  light.addColorStop(0, 'rgba(182, 0, 168, 0)');
  light.addColorStop(0.5 + Math.sin(time * 0.0005) * 0.3, 'rgba(240, 190, 255, 0.75)');
  light.addColorStop(1, 'rgba(190, 76, 0, 0)');
  g.fillStyle = light;
  g.fillRect(0, 0, W, 1.5);
}
// Faster movement makes bigger ripples
const drawWater = () => pour(water, mirror, 1 + Math.min(Math.abs(speed) * 1.6, 2.5), 0.62);

function frame(now) {
  const dt = Math.min(now - last, 50);
  last = now;
  if (!calm) time += dt;
  if (onScreen) {
    if (goal !== null) {
      const before = offset;
      offset += (goal - offset) * Math.min(1, dt * 0.007);
      speed = (offset - before) / Math.max(dt, 1);
      if (Math.abs(goal - offset) < 0.5) goal = null;
    } else if (!drag) {
      const cruise = calm || hovered ? 0 : 0.05;     // moves alone, stops under the mouse
      speed += (cruise - speed) * Math.min(1, dt * 0.0028);
      offset += speed * dt;
    }
    drawWave();
    drawWater();
  }
  requestAnimationFrame(frame);
}
new IntersectionObserver(e => { onScreen = e[0].isIntersecting; }, { rootMargin: '100px' }).observe(stage);

// Drag with the mouse or the finger
stage.addEventListener('pointerdown', e => {
  if (e.button) return;
  drag = { id: e.pointerId, x: e.clientX, t: e.timeStamp, moved: 0 };
  goal = null;
  speed = 0;
});
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x;
  drag.moved += Math.abs(dx);
  if (drag.moved > 6) stage.classList.add('dragging');
  offset -= dx;
  speed = speed * 0.6 - dx / Math.max(e.timeStamp - drag.t, 8) * 0.4;
  drag.x = e.clientX;
  drag.t = e.timeStamp;
});
let wasDragged = false;
function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  wasDragged = drag.moved > 6;
  if (e.timeStamp - drag.t > 90) speed = 0;
  drag = null;
  stage.classList.remove('dragging');
}
addEventListener('pointerup', endDrag);
addEventListener('pointercancel', endDrag);
stage.addEventListener('dragstart', e => e.preventDefault());

// Sideways scroll (touchpad, or Shift with the wheel)
stage.addEventListener('wheel', e => {
  const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
  if (Math.abs(dx) <= Math.abs(e.deltaY) && !e.shiftKey) return;
  e.preventDefault();
  goal = null;
  offset += dx;
  speed = dx * 0.02;
}, { passive: false });

const go = n => { goal = (goal ?? offset) + n * size.step * (size.width > 900 ? 2 : 1); };
$('wavePrev').addEventListener('click', () => go(-1));
$('waveNext').addEventListener('click', () => go(1));
stage.addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft') go(-1);
  else if (e.key === 'ArrowRight') go(1);
  else return;
  e.preventDefault();
});

// The picture under the mouse: grows and shows its name
stage.addEventListener('pointerover', e => {
  if (e.pointerType !== 'mouse') return;
  const el = e.target.closest('.wave-tile');
  setHover(el ? tiles.find(t => t.el === el) : null);
});
stage.addEventListener('pointerleave', () => setHover(null));
function setHover(t) {
  hovered = t;
  tiles.forEach(o => o.el.classList.toggle('on', o === t));
}

// A click opens the project of that picture
stage.addEventListener('click', e => {
  const el = e.target.closest('.wave-tile');
  if (!el) return;
  e.preventDefault();
  if (wasDragged) return;
  const n = Number(el.dataset.card);
  showProjects('all');
  const box = document.querySelector('.project-stack');
  let y = scrollY + box.getBoundingClientRect().top - 16 - Math.min(n, 5) * 10;
  for (let i = 0; i < n; i++) y += cards[i].offsetHeight + 60;
  scrollTo({ top: y, behavior: calm ? 'auto' : 'smooth' });
});

// ===== SKILLS: horizontal scroll =====
// The section is taller than the screen. While you scroll through it, the pinned
// part does not leave the screen, and the scroll distance moves the track sideways.
const skillsSection = $('skills');
const track = $('skillsTrack');
const panels = [...track.querySelectorAll('.skill-panel')];
const navButtons = [...$('skillsNav').querySelectorAll('button')];
const skills = [...track.querySelectorAll('.skill')].map((el, i) => ({ el, i, near: 0, icon: el.querySelector('.skill-icon'), img: el.querySelector('img'), label: el.querySelector('bdi') }));
const pool = $('skillsWater');
const poolMirror = document.createElement('canvas');
let run = {};                 // sizes, filled by measureSkills()
let slide = 0;                // where the track is now, in pixels
let skillsOnScreen = false;

function measureSkills() {
  track.style.transform = 'none';
  const width = root.clientWidth;
  const rtl = root.dir === 'rtl';
  const box = track.getBoundingClientRect();
  run = { width, rtl, trackY: 0, far: Math.max(box.width - width, 0), view: skillsSection.firstElementChild.offsetHeight };
  skillsSection.style.height = run.view + run.far + 'px';
  // Distance of each thing from the side where reading starts
  const from = el => { const r = el.getBoundingClientRect(); return rtl ? width - r.right : r.left; };
  const line = pool.getBoundingClientRect().top;
  const middle = r => [r.left + r.width / 2, r.top + r.height / 2 - line];
  for (const c of [pool, poolMirror]) { c.width = pool.clientWidth * DETAIL; c.height = pool.clientHeight * DETAIL; }
  run.trackY = box.top + box.height / 2 - line;
  for (const s of skills) {
    s.el.style.transform = 'none';
    const card = s.el.getBoundingClientRect();
    const icon = s.icon.getBoundingClientRect();
    s.at = from(s.el);
    s.wide = card.width;
    s.turn = (s.i % 2 ? 34 : 20) * Math.PI / 180;
    [s.x, s.y] = middle(card);
    [s.ix, s.iy] = middle(icon);
    s.size = s.icon.offsetWidth;
    s.ty = s.label.getBoundingClientRect().top - line;
    s.near = 0;
    copyIcon(s);
  }
  run.font = getComputedStyle(skills[0].el).fontSize;
  // The scroll position of each group: the first is at the start, the last is at the end
  const starts = panels.map(from);
  run.stops = starts.map(x => run.far * (x - starts[0]) / (starts[starts.length - 1] - starts[0]));
  drawSkills(0);
}

// A ready picture of each icon, for the water
function copyIcon(s) {
  if (!s.img.complete || !s.img.naturalWidth) { s.img.loading = 'eager'; s.img.onload = () => copyIcon(s); return; }
  const c = document.createElement('canvas');
  const n = c.width = c.height = Math.max(Math.round(s.size), 1);
  const g = c.getContext('2d');
  const paint = g.createLinearGradient(0, 0, 0, n);
  paint.addColorStop(0, '#FFFFFF');
  paint.addColorStop(1, '#D5DEE8');
  g.fillStyle = paint;
  g.beginPath();
  g.roundRect(0, 0, n, n, n * 0.26);
  g.fill();
  g.drawImage(s.img, n * 0.19, n * 0.19, n * 0.62, n * 0.62);
  s.copy = c;
}

function drawSkills(dt) {
  const top = skillsSection.getBoundingClientRect().top;
  const target = clamp(-top, 0, run.far);
  const before = slide;
  slide = calm || !dt ? target : slide + (target - slide) * Math.min(1, dt * 0.011);   // follows softly
  if (Math.abs(target - slide) < 0.3) slide = target;
  const lean = dt ? clamp((slide - before) / dt * 2.2, -7, 7) : 0;                     // leans when fast
  const side = run.rtl ? 1 : -1;
  track.style.transform = `translate3d(${side * slide}px, 0, 0) skewX(${side * lean}deg)`;

  // Each icon rises out of the water and turns as it comes in from one side.
  // On the other side it does the same in reverse: it turns the other way and sinks.
  const arrive = clamp(1.25 - top / innerHeight * 1.5, 0, 1);
  const done = run.far ? slide / run.far : 1;
  const zone = run.width * 0.3;
  const g = poolMirror.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.clearRect(0, 0, poolMirror.width, poolMirror.height);
  for (const s of skills) {
    const x = s.at - slide;
    const enter = Math.max((run.width - x) / zone, (done - 0.72) / 0.25);    // the last icons finish before the end
    const leave = Math.max((x + s.wide) / zone, 1 - done / 0.2);             // the first icons start straight
    const e = 1 - Math.pow(1 - Math.min(clamp(Math.min(enter, leave), 0, 1), arrive), 3);
    const turn = (1 - e) * s.turn * (leave < enter ? -1 : 1) * -side;
    const sink = (1 - e) * 130;
    const scale = 0.5 + e * 0.5;
    s.el.style.opacity = e.toFixed(3);
    s.el.style.transform = `translateY(${sink}px) rotate(${turn}rad) scale(${scale})`;
    if (!s.copy || e < 0.02 || x > run.width + 60 || x + s.wide < -60) continue;
    // The same icon under the water line: same numbers, but the y axis is upside down
    g.setTransform(DETAIL, 0, 0, -DETAIL, 0, 0);
    const slant = Math.tan(side * lean * Math.PI / 180);
    g.transform(1, 0, slant, 1, -slant * run.trackY, 0);
    g.translate(s.x + side * slide, s.y + sink);
    g.rotate(turn);
    g.scale(scale, scale);
    g.globalAlpha = e;
    g.fillStyle = '#D7E2EA';
    g.font = `500 ${run.font} Kanit, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'top';
    const text = s.label.textContent;
    const lines = g.measureText(text).width > s.wide ? text.split(' ') : [text];
    lines.forEach((l, i) => g.fillText(l, 0, s.ty - s.y + i * parseFloat(run.font) * 1.3 + 2));
    g.translate(s.ix - s.x, s.iy - s.y - s.near * 10);
    const half = s.size / 2 * (1 + s.near * 0.18);
    g.drawImage(s.copy, -half, -half, half * 2, half * 2);
  }
  pour(pool, poolMirror, 0.7 + Math.min(Math.abs(lean) * 0.35, 2.2), 0.7);

  // Progress lines
  let now = 0;
  run.stops.forEach((stop, i) => {
    const next = run.stops[i + 1] ?? stop;
    const p = i === run.stops.length - 1 ? (slide >= stop - 2 ? 1 : 0) : clamp((slide - stop) / Math.max(next - stop, 1), 0, 1);
    navButtons[i].firstElementChild.style.setProperty('--p', p.toFixed(3));
    if (slide >= stop - run.far * 0.06) now = i;
  });
  navButtons.forEach((b, i) => b.classList.toggle('now', i === now));
}
let skillsLast = 0;
function skillsFrame(now) {
  const dt = Math.min(now - skillsLast, 50);
  skillsLast = now;
  if (skillsOnScreen) drawSkills(dt);
  requestAnimationFrame(skillsFrame);
}
new IntersectionObserver(e => { skillsOnScreen = e[0].isIntersecting; }, { rootMargin: '200px' }).observe(skillsSection);
navButtons.forEach((b, i) => b.addEventListener('click', () => {
  scrollTo({ top: scrollY + skillsSection.getBoundingClientRect().top + run.stops[i], behavior: calm ? 'auto' : 'smooth' });
}));

// Icons near the mouse rise a little
if (matchMedia('(hover: hover)').matches) {
  track.addEventListener('pointermove', e => {
    for (const s of skills) {
      const r = s.el.getBoundingClientRect();
      const d = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
      s.near = Math.pow(clamp(1 - d / 210, 0, 1), 1.4);
      s.el.style.setProperty('--near', s.near.toFixed(3));
    }
  }, { passive: true });
  track.addEventListener('pointerleave', () => skills.forEach(s => { s.near = 0; s.el.style.setProperty('--near', 0); }));
}

// ===== ABOUT TEXT: lights up while you scroll =====
function updateText() {
  const text = document.querySelector('.about-text.' + root.lang);
  const r = text.getBoundingClientRect();
  const progress = clamp((innerHeight * 0.8 - r.top) / (r.height + innerHeight * 0.3), 0, 1);
  const parts = text.querySelectorAll('.char');
  parts.forEach((el, i) => {
    el.style.opacity = 0.2 + 0.8 * clamp((progress - i / parts.length * 0.9) / 0.1, 0, 1);
  });
}

// ===== PROJECT CARDS: get smaller while the next one covers them =====
const allCards = [...document.querySelectorAll('.project-card')];
let cards = allCards;   // the ones the filter shows
// A card taller than the screen stops only when its bottom is visible
function placeCards() {
  cards.forEach((card, i) => {
    card.style.top = '';
    if (getComputedStyle(card).position !== 'sticky') return;   // short screens: plain list
    card.style.top = Math.min(16 + Math.min(i, 5) * 10, innerHeight - card.offsetHeight - 16) + 'px';
  });
}
function updateCards() {
  const tops = cards.map(c => c.getBoundingClientRect().top);
  cards.forEach((card, i) => {
    if (i === cards.length - 1 || !card.style.top) return;
    const covered = clamp(1 - (tops[i + 1] - tops[i]) / card.offsetHeight, 0, 1);
    card.style.transform = `scale(${1 - covered * 0.015 * (cards.length - 1 - i)})`;
  });
}

function update() { updateText(); updateCards(); }
let queued = false;
function onScroll() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; update(); });
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', () => { fitTitle(); placeCards(); measure(); measureSkills(); onScroll(); });

// ===== PORTRAIT FOLLOWS THE MOUSE (or the finger) =====
const wrap = $('magnetWrap');
const inner = $('magnetInner');
addEventListener('pointermove', e => {
  const r = wrap.getBoundingClientRect();
  const x = e.clientX - (r.left + r.width / 2);
  const y = e.clientY - (r.top + r.height / 2);
  const near = Math.abs(x) < r.width / 2 + 150 && Math.abs(y) < r.height / 2 + 150;
  inner.style.transition = near ? 'transform 0.3s ease-out' : 'transform 0.6s ease-in-out';
  inner.style.transform = near ? `translate3d(${x / 3}px, ${Math.max(y / 3, -60)}px, 0)` : 'none';
}, { passive: true });

fitTitle();
placeCards();
document.fonts.ready.then(() => { fitTitle(); placeCards(); measureSkills(); });
update();
measure();
requestAnimationFrame(frame);
measureSkills();
requestAnimationFrame(skillsFrame);

// ===== WATER UNDER THE INVITATION =====
// The box is redrawn upside down in every frame, then poured like the other water.
const invite = document.querySelector('.invite');
const inviteWater = $('inviteWater');
const inviteCopy = document.createElement('canvas');
const inviteMirror = document.createElement('canvas');
let inviteOnScreen = false;
let inviteWild = 1;

function paintInvite() {
  const box = invite.getBoundingClientRect();
  const W = Math.round(box.width * DETAIL);
  const H = Math.round(box.height * DETAIL);
  if (inviteCopy.width !== W || inviteCopy.height !== H) { inviteCopy.width = W; inviteCopy.height = H; }
  const g = inviteCopy.getContext('2d');
  g.setTransform(DETAIL, 0, 0, DETAIL, 0, 0);
  g.clearRect(0, 0, box.width, box.height);
  // border with colours that keep moving
  const turn = time * 0.0009;
  const cx = box.width / 2, cy = box.height / 2;
  const edge = g.createLinearGradient(cx - Math.cos(turn) * cx, cy - Math.sin(turn) * cy, cx + Math.cos(turn) * cx, cy + Math.sin(turn) * cy);
  edge.addColorStop(0, '#FF2BE6');
  edge.addColorStop(0.5, '#8B3BE0');
  edge.addColorStop(1, '#FF7A1A');
  g.beginPath();
  g.roundRect(2, 2, box.width - 4, box.height - 4, 38);
  g.fillStyle = 'rgba(182, 0, 168, 0.12)';
  g.fill();
  g.strokeStyle = edge;
  g.lineWidth = 4;
  g.stroke();
  // the button
  const btn = [...invite.querySelectorAll('.contact-btn')].find(el => el.offsetWidth);
  if (btn) {
    const r = btn.getBoundingClientRect();
    const fill = g.createLinearGradient(r.left - box.left, 0, r.right - box.left, 0);
    fill.addColorStop(0, '#4A0660');
    fill.addColorStop(0.4, '#D600C6');
    fill.addColorStop(1, '#E0621A');
    g.beginPath();
    g.roundRect(r.left - box.left, r.top - box.top, r.width, r.height, r.height / 2);
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = '#E3E3E3';
    g.lineWidth = 2;
    g.stroke();
  }
  // the words, each one where the page shows it
  const range = document.createRange();
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  g.direction = root.dir;
  invite.querySelectorAll('h3 span, p span, a').forEach(el => {
    if (!el.getClientRects().length) return;
    const style = getComputedStyle(el);
    g.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    g.fillStyle = style.color;
    const node = el.firstChild;
    for (const word of node.textContent.matchAll(/\S+/g)) {
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      const r = range.getBoundingClientRect();
      g.fillText(word[0], r.left - box.left + r.width / 2, r.top - box.top + r.height / 2);
    }
  });
}

function inviteFrame() {
  if (inviteOnScreen) {
    paintInvite();
    const w = inviteWater.clientWidth, h = inviteWater.clientHeight;
    for (const c of [inviteWater, inviteMirror]) {
      const W = Math.round(w * DETAIL), H = Math.round(h * DETAIL);
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    }
    const g = inviteMirror.getContext('2d');
    g.setTransform(1, 0, 0, -1, 0, inviteCopy.height);      // upside down, bottom edge first
    g.clearRect(0, 0, inviteCopy.width, inviteCopy.height);
    g.drawImage(inviteCopy, 0, 0);
    // stronger ripples while the mouse is on the box
    inviteWild += ((invite.matches(':hover') ? 2.4 : 1) - inviteWild) * 0.05;
    pour(inviteWater, inviteMirror, inviteWild, 0.75);
  }
  requestAnimationFrame(inviteFrame);
}
new IntersectionObserver(e => { inviteOnScreen = e[0].isIntersecting; }, { rootMargin: '200px' }).observe(inviteWater);
requestAnimationFrame(inviteFrame);

// ===== WATER SURFACE ON THE FIRST SCREEN =====
// A small grid of water heights: the mouse pushes it down and the waves travel on their own.
(() => {
  const hero = document.querySelector('.hero');
  const canvas = $('heroWater');
  const g = canvas.getContext('2d');
  let W = 0, H = 0, now, before, image, visible = true, last = null, clock = 0;

  function size() {
    const cell = Math.max(3.5, hero.clientWidth / 340);
    W = canvas.width = Math.ceil(hero.clientWidth / cell);
    H = canvas.height = Math.ceil(hero.clientHeight / cell);
    now = new Float32Array(W * H);
    before = new Float32Array(W * H);
    image = g.createImageData(W, H);
  }

  function drop(x, y, radius, force) {
    for (let j = -radius; j <= radius; j++) {
      for (let i = -radius; i <= radius; i++) {
        const px = x + i, py = y + j, d = Math.hypot(i, j) / radius;
        if (d <= 1 && px > 0 && py > 0 && px < W - 1 && py < H - 1) now[py * W + px] -= force * (1 - d * d);
      }
    }
  }

  function toCell(e) {
    const r = canvas.getBoundingClientRect();
    return { x: Math.round((e.clientX - r.left) / r.width * W), y: Math.round((e.clientY - r.top) / r.height * H) };
  }

  hero.addEventListener('pointermove', e => {
    const p = toCell(e);
    const from = last || p;
    const steps = Math.max(1, Math.ceil(Math.hypot(p.x - from.x, p.y - from.y) / 2));
    for (let s = 1; s <= steps; s++) {
      drop(Math.round(from.x + (p.x - from.x) * s / steps), Math.round(from.y + (p.y - from.y) * s / steps), 3, 0.55);
    }
    last = p;
  });
  hero.addEventListener('pointerdown', e => { const p = toCell(e); drop(p.x, p.y, 7, 5); });
  hero.addEventListener('pointerleave', () => { last = null; });

  function step() {
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1, i = y * W + 1; x < W - 1; x++, i++) {
        before[i] = ((now[i - 1] + now[i + 1] + now[i - W] + now[i + W]) / 2 - before[i]) * 0.975;
      }
    }
    [now, before] = [before, now];
  }

  function paint() {
    const d = image.data;
    const t = clock * 0.001;
    for (let y = 1; y < H - 1; y++) {
      const v = y / H;
      const depth = 0.35 + v * 0.65;            // flatter and finer far away
      for (let x = 1, i = y * W + 1; x < W - 1; x++, i++) {
        const u = x / W;
        const sx = now[i + 1] - now[i - 1];
        const sy = now[i + W] - now[i - W];
        const bx = x + sx * 9, by = y + sy * 9;  // the ripples bend the light
        const a = Math.sin(bx * 0.055 + by * 0.21 / depth + t * 1.1);
        const b = Math.sin(bx * -0.083 + by * 0.33 / depth - t * 0.8 + a);
        const c = Math.sin(bx * 0.031 - by * 0.12 + t * 0.5 + b * 1.6);
        let shine = 1 - Math.abs(a + b + c) / 1.4;
        shine = shine > 0 ? shine * shine * shine : 0;
        const wave = Math.min(1, Math.abs(sx + sy) * 0.9);
        const near = 1 - Math.min(1, Math.hypot((u - 0.5) * 1.5, v - 0.62) * 1.25); // brighter around the picture
        const alpha = wave * 0.35;                // only the ripples of the mouse show
        // violet on the left, magenta on the right
        const r = 140 + 70 * u, gr = 60 - 25 * u, bl = 225 - 10 * u;
        const white = Math.max(0, sy * 1.2) + shine * near * 0.25; // glints on the wave crests
        const p = i * 4;
        d[p] = r + white * 200;
        d[p + 1] = gr + white * 200;
        d[p + 2] = bl + white * 200;
        d[p + 3] = Math.min(1, alpha) * 255;
      }
    }
    g.putImageData(image, 0, 0);
  }

  let frames = 0;
  function loop(stamp) {
    if (visible) {
      clock = stamp;
      // a few drops now and then, so the water lives without a mouse
      if (++frames % 160 === 0) drop(2 + Math.random() * (W - 4) | 0, H * (0.4 + Math.random() * 0.45) | 0, 3, 1.6);
      step();
      paint();
    }
    requestAnimationFrame(loop);
  }

  size();
  addEventListener('resize', size);
  if (calm) { paint(); return; }
  new IntersectionObserver(e => { visible = e[0].isIntersecting; }).observe(hero);
  requestAnimationFrame(loop);
})();

// ===== THE LIGHT AND THE DEPTH THAT FOLLOW THE MOUSE =====
(() => {
  const hero = document.querySelector('.hero');
  const glow = $('heroGlow');
  const layer = hero.querySelector('.hero-float');
  let tx = 0, ty = 0, x = 0, y = 0, gx = 0, gy = 0, running = false;
  if (calm) return;

  function ease() {
    x += (tx - x) * 0.07;
    y += (ty - y) * 0.07;
    layer.style.setProperty('--mx', x.toFixed(3));
    layer.style.setProperty('--my', y.toFixed(3));
    running = Math.abs(tx - x) + Math.abs(ty - y) > 0.002;
    if (running) requestAnimationFrame(ease);
  }
  function move(e) {
    const r = hero.getBoundingClientRect();
    gx = e.clientX - r.left;
    gy = e.clientY - r.top;
    glow.style.transform = `translate(${gx}px, ${gy}px)`;
    glow.style.opacity = 1;
    tx = gx / r.width - 0.5;
    ty = gy / r.height - 0.5;
    if (!running) { running = true; requestAnimationFrame(ease); }
  }
  hero.addEventListener('pointermove', move);
  hero.addEventListener('pointerleave', () => {
    glow.style.opacity = 0;
    tx = ty = 0;
    if (!running) { running = true; requestAnimationFrame(ease); }
  });
})();

// ===== PROJECT FILTER =====
const filterButtons = [...document.querySelectorAll('.project-filter button')];
function showProjects(type) {
  filterButtons.forEach(b => b.setAttribute('aria-pressed', b.dataset.filter === type));
  allCards.forEach(c => { c.hidden = type !== 'all' && c.dataset.type !== type; c.style.transform = ''; });
  cards = allCards.filter(c => !c.hidden);
  cards.forEach((c, i) => {
    c.style.setProperty('--i', i);
    c.querySelector('.project-card-number').textContent = String(i + 1).padStart(2, '0');
  });
  placeCards();
  updateCards();
}
filterButtons.forEach(b => b.addEventListener('click', () => showProjects(b.dataset.filter)));

// ===== TASKY DEMO =====
(() => {
  const dialog = $('taskyDemo');
  const screen = $('taskyScreen');
  const words = {
    en: { title: 'My Tasks', details: 'Task Details', tasks: 'tasks', pending: 'Pending', progress: 'In Progress', done: 'Completed', place: 'Site location', start: 'Mark as In Progress', finish: 'Mark as Completed', add: 'New task', name: 'Task name', save: 'Save task', sector: 'Sector', back: 'Back' },
    ar: { title: 'مهامي', details: 'تفاصيل المهمة', tasks: 'مهام', pending: 'قيد الانتظار', progress: 'قيد التنفيذ', done: 'مكتملة', place: 'موقع العمل', start: 'ابدأ التنفيذ', finish: 'تم الإنجاز', add: 'مهمة جديدة', name: 'اسم المهمة', save: 'حفظ المهمة', sector: 'القطاع', back: 'رجوع' },
  };
  const colours = ['#FFE6D5', '#DCEBFF', '#DFF3E0', '#EDE3FF', '#FFE0E8'];
  const tasks = [
    { en: 'Solar Inverter Fault', ar: 'عطل في محوّل الطاقة الشمسية', place: 8, state: 'progress', icon: '☀️' },
    { en: 'Generator Maintenance', ar: 'صيانة المولّد', place: 3, state: 'pending', icon: '⚙️' },
    { en: 'Optical Splitter Re-patch', ar: 'إعادة توصيل موزّع الألياف', place: 9, state: 'done', icon: '🔌' },
    { en: 'Substation Backup Offline', ar: 'انقطاع احتياطي المحطة', place: 8, state: 'progress', icon: '🔋' },
    { en: 'Fiber Node Failure', ar: 'عطل في عقدة الألياف', place: 4, state: 'pending', icon: '📡' },
  ];
  let view = 'list', open = 0, lang = 'en';

  // text typed by the visitor goes in with textContent, never as HTML
  function make(tag, cls, text, onClick) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    if (tag === 'button') el.type = 'button';
    if (onClick) el.addEventListener('click', onClick);
    return el;
  }
  const go = (to, n) => { view = to; if (n !== undefined) open = n; draw(); };
  const tag = (t, w) => make('span', 'tk-tag tk-' + t.state, '● ' + w[t.state]);
  const where = (t, w) => w.sector + ' ' + t.place;

  function draw() {
    const w = words[lang];
    const head = make('div', 'tk-head');
    const body = make('div', 'tk-body');
    screen.replaceChildren(head);
    if (view !== 'list') {
      const back = make('button', 'tk-back', lang === 'ar' ? '→' : '←', () => go('list'));
      back.setAttribute('aria-label', w.back);
      head.append(back);
    }
    head.append(view === 'list' ? w.title : view === 'add' ? w.add : w.details);

    if (view === 'list') {
      const count = s => tasks.filter(t => t.state === s).length;
      screen.append(make('div', 'tk-sum', `${tasks.length} ${w.tasks} · ${count('pending')} ${w.pending} · ${count('done')} ${w.done}`));
      tasks.forEach((t, i) => {
        const item = make('button', 'tk-item', undefined, () => go('task', i));
        const pic = make('span', 'tk-pic', t.icon);
        pic.style.background = colours[i % colours.length];
        const text = make('span');
        text.append(make('b', '', t[lang]), make('small', '', '📍 ' + where(t, w)), tag(t, w));
        item.append(pic, text);
        body.append(item);
      });
      const plus = make('button', 'tk-add', '+', () => go('add'));
      plus.setAttribute('aria-label', w.add);
      screen.append(body, plus);
      return;
    }
    if (view === 'task') {
      const t = tasks[open];
      const big = make('div', 'tk-big', t.icon);
      big.style.background = colours[open % colours.length];
      const card = make('div', 'tk-card');
      card.append(make('b', '', t[lang]), make('br'), tag(t, w));
      const place = make('div', 'tk-card');
      place.append(make('small', '', w.place), make('div', '', '📍 ' + where(t, w)));
      body.append(big, card, place);
      const set = state => () => { t.state = state; draw(); };
      if (t.state === 'pending') body.append(make('button', 'tk-act', w.start, set('progress')));
      if (t.state !== 'done') body.append(make('button', 'tk-act fill', w.finish, set('done')));
    } else {
      const input = make('input', 'tk-input');
      input.placeholder = w.name;
      input.maxLength = 40;
      input.setAttribute('aria-label', w.name);
      const save = () => {
        const name = input.value.trim();
        if (!name) return input.focus();
        tasks.unshift({ en: name, ar: name, place: 1, state: 'pending', icon: '📝' });
        go('list');
      };
      input.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
      body.append(input, make('button', 'tk-act fill', w.save, save));
    }
    screen.append(body);
  }

  $('tryTasky').addEventListener('click', () => {
    lang = root.lang === 'ar' ? 'ar' : 'en';
    screen.dir = lang === 'ar' ? 'rtl' : 'ltr';
    view = 'list';
    draw();
    dialog.showModal();
  });
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
})();
