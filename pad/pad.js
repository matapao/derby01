// Derby's controller page: Skalet's controller page sends a phone here while Derby runs (zirbel.json controls.page),
// as the same player in the same seat. The left thumb steers anywhere on the left half (where it lands is straight
// ahead; drag sideways to steer, 'ls.x'); the right thumb works the pedals, GAS ('rt') and BRAKE/REVERSE ('lt'), each
// harder the lower the thumb sits on it, with the HAND BRAKE ('a') over the brake and NITRO ('x') over the gas, at the
// edge, away from the steering. CAM is 'b', pause 'start'. EDIT turns it for the left hand and moves the steering and
// the pedals (arrange.js). Plain ES2017 for old phones: no ?., ?? or object spread.
import { controls } from '/.skalet/controls.js';
import { arrange } from './arrange.js';

const surface = document.getElementById('surface');
const $ = (id) => document.getElementById(id);

// Held upright, the surface turns a quarter so it lies landscape; 1rem is a hundredth of its short side.
let turned = false;
function lay() {
  turned = innerHeight > innerWidth;
  const w = turned ? innerHeight : innerWidth;
  const h = turned ? innerWidth : innerHeight;
  surface.style.width = w + 'px';
  surface.style.height = h + 'px';
  surface.classList.toggle('turned', turned);
  document.documentElement.style.fontSize = Math.min(h, w / 1.6) / 100 + 'px';
  arranged.apply();
}
function measure() {
  for (const c of all) c.box = boxOf(c.el);
}
/** A screen point on the surface, as it lies. */
const onSurface = (x, y) => (turned ? { x: y, y: innerWidth - x } : { x: x, y: y });
function boxOf(el) {
  let x = 0;
  let y = 0;
  for (let e = el; e && e !== surface; e = e.offsetParent) {
    x += e.offsetLeft;
    y += e.offsetTop;
  }
  return { x: x, y: y, w: el.offsetWidth, h: el.offsetHeight };
}
const inside = (b, p) => p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const round = (v) => Math.round(v * 100) / 100;

// The controls: each takes fingers and says what it sends.
function button(el) {
  return {
    el: el,
    box: null,
    held: 0,
    down() {
      this.held++;
    },
    move() {},
    up() {
      this.held--;
    },
    out(state) {
      el.classList.toggle('down', this.held > 0);
      if (this.held > 0) state[el.dataset.id] = 1;
    },
  };
}

/** A pedal: a third of the way at its top, all the way from just over half way down. */
function pedal(el) {
  const fill = el.querySelector('.fill');
  return {
    el: el,
    box: null,
    fingers: [],
    value(f) {
      return clamp(0.35 + (0.65 * (f.y - this.box.y)) / (this.box.h * 0.55), 0.35, 1);
    },
    down(f) {
      this.fingers.push(f);
    },
    move() {},
    up(f) {
      this.fingers.splice(this.fingers.indexOf(f), 1);
    },
    out(state) {
      let v = 0;
      for (const f of this.fingers) v = Math.max(v, this.value(f));
      el.classList.toggle('down', v > 0);
      fill.style.height = v * 100 + '%';
      if (v > 0) state[el.dataset.id] = round(v);
    },
  };
}

/** The wheel: the thumb's first point is straight ahead; a quarter of the half's width either way is full lock, and
 *  past it the point comes along, so turning back answers at once. */
function wheel(el) {
  const art = $('wheel');
  const anchor = $('anchor');
  return {
    el: el,
    box: null,
    finger: null,
    x0: 0,
    steer: 0,
    down(f) {
      if (this.finger) return;
      this.finger = f;
      this.x0 = f.x;
      this.steer = 0;
      anchor.style.left = f.x - this.box.x + 'px';
      anchor.style.top = f.y - this.box.y + 'px';
    },
    move(f) {
      if (f !== this.finger) return;
      const full = this.box.w * 0.25;
      let s = (f.x - this.x0) / full;
      if (s > 1) this.x0 = f.x - full;
      if (s < -1) this.x0 = f.x + full;
      s = clamp(s, -1, 1);
      this.steer = Math.abs(s) < 0.04 ? 0 : s;
    },
    up(f) {
      if (f !== this.finger) return;
      this.finger = null;
      this.steer = 0;
    },
    out(state) {
      el.classList.toggle('on', !!this.finger);
      art.style.transform = 'rotate(' + this.steer * 120 + 'deg)';
      if (this.steer) state['ls.x'] = round(this.steer);
    },
  };
}

const steer = wheel($('steer'));
const all = [
  steer,
  button($('hand')),
  pedal($('brake')),
  button($('nitro')),
  pedal($('gas')),
  button($('cam')),
  button($('pause')),
];

// Fingers by touch id ('m' the mouse): each on one control, the wheel's for good, any other's until it slides onto
// the next (from the gas up to the nitro, say).
const fingers = {};
let pad = null;
function at(p) {
  for (const c of all) if (inside(c.box, p)) return c;
  return null;
}
function down(id, x, y) {
  const p = onSurface(x, y);
  const f = { x: p.x, y: p.y, on: at(p) };
  fingers[id] = f;
  if (f.on) f.on.down(f);
  send();
}
function move(id, x, y) {
  const f = fingers[id];
  if (!f) return;
  const p = onSurface(x, y);
  f.x = p.x;
  f.y = p.y;
  if (f.on !== steer) {
    const next = at(p);
    if (next && next !== f.on && next !== steer) {
      if (f.on) f.on.up(f);
      f.on = next;
      next.down(f);
    }
  }
  if (f.on) f.on.move(f);
  send();
}
function up(id) {
  const f = fingers[id];
  if (!f) return;
  delete fingers[id];
  if (f.on) f.on.up(f);
  send();
}
function letGo() {
  for (const id of Object.keys(fingers)) up(id);
}
function send() {
  const state = {};
  for (const c of all) c.out(state);
  if (pad) pad.link.input(state);
}

const each = (fn) => (e) => {
  if (e.cancelable) e.preventDefault();
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i];
    fn('t' + t.identifier, t.clientX, t.clientY);
  }
};
const opts = { passive: false };
document.addEventListener('touchstart', each(down), opts);
document.addEventListener('touchmove', each(move), opts);
document.addEventListener('touchend', each(up), opts);
document.addEventListener('touchcancel', each(up), opts);
document.addEventListener('mousedown', (e) => down('m', e.clientX, e.clientY));
document.addEventListener('mousemove', (e) => move('m', e.clientX, e.clientY));
document.addEventListener('mouseup', () => up('m'));
document.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('blur', letGo);
// Left- or right-handed, and the steering and the pedals where this player's thumbs want them (arrange.js).
const arranged = arrange({
  game: 'derby',
  surface: surface,
  sections: [$('steer'), $('pedals')],
  toSurface: onSurface,
  button: $('top'),
  buttonClass: 'edit',
  words: {
    edit: 'EDIT',
    left: 'LEFT-HANDED',
    right: 'RIGHT-HANDED',
    reset: 'RESET',
    done: 'DONE',
    hint: 'Drag the wheel and the pedals to where your thumbs want them',
  },
  onEdit: letGo,
  onLaid: measure,
});
addEventListener('resize', lay);
addEventListener('orientationchange', () => setTimeout(lay, 150));
lay();

// Where it stands, when it can't play.
const SAY = {
  'no-link': ['NO GAME', 'Scan the code on the screen to drive.'],
  connecting: ['CONNECTING', 'Is the phone on the same wifi as the screen?'],
  reconnecting: ['RECONNECTING', 'Hang on …'],
  ended: ['GAME OVER', 'Scan the code on the screen again to drive.'],
  away: ['SCREEN GONE', 'Waiting for it to come back …'],
  seat: ['NO CAR FREE', 'You get one as soon as one is free.'],
  wait: ['WAITING', 'For the screen …'],
};
function show(link) {
  const playing = link.status === 'connected' && link.seat !== null && link.displays.length > 0 && !link.away;
  const key =
    link.status !== 'connected'
      ? link.status
      : link.away
        ? 'away'
        : link.seat === null
          ? 'seat'
          : playing
            ? ''
            : 'wait';
  $('seat').textContent = link.seat === null ? 'P–' : 'P' + link.seat;
  $('status').hidden = !key;
  if (key) {
    $('status-title').textContent = SAY[key][0];
    $('status-text').textContent = SAY[key][1];
    letGo();
  }
}

pad = controls.controller({
  onChange: show,
  onRumble: (r) => {
    if (navigator.vibrate) navigator.vibrate(Math.min(r.ms, 400));
  },
});
