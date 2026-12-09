// How a player arranges a controller for their hands: left- or right-handed (the sections and what is in them mirror
// across), and each section dragged a little closer or further. Kept on this phone alone, per game (localStorage),
// and nowhere else. While arranging, the controller sends nothing: this takes the fingers first. A part of a section
// marked data-fixed keeps its side within it as the rest mirrors.
// Plain ES2017 for old phones: no ?., ?? or object spread.

const STYLE = `
.arrange-edit{position:absolute;z-index:5;box-sizing:border-box}
.arranging [data-section-name]{outline:0.6rem dashed var(--arrange, #fff);outline-offset:-0.6rem;background-color:rgba(255,255,255,0.08)}
.arranging [data-section-name]:after{content:attr(data-section-name);position:absolute;z-index:4;left:0;top:0;padding:0 2rem;background:var(--arrange, #fff);color:#fff;font-size:4.5rem;line-height:6rem;pointer-events:none}
.arrange-bar{position:absolute;z-index:6;left:0;top:0;width:100%;height:15%;box-sizing:border-box;padding:1.5rem 3% 0;text-align:center;background:rgba(0,0,0,0.88);color:#fff}
.arrange-bar button{display:inline-block;height:8rem;margin:0 1.2rem;padding:0 4rem;border:0.4rem solid #fff;border-radius:5rem;background:transparent;color:#fff;font:inherit;font-size:4.5rem;line-height:7.2rem;vertical-align:top}
.arrange-bar button.on{background:#fff;color:#111}
.arrange-hint{margin:0.8rem 0 0;font-size:3.6rem;line-height:4.2rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
`;

function load(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (saved && typeof saved === 'object') return saved;
  } catch (e) {
    // none kept, or none to keep
  }
  return null;
}

/**
 * o.game: the key it keeps under; o.surface; o.sections: the elements a player moves, each with data-section-name;
 * o.toSurface(x, y): a screen point on the surface as it lies; o.button: where the Edit button goes, and o.buttonClass
 * its look; o.words: { edit, left, right, reset, done, hint }; o.onEdit(on): arranging began or ended; o.onLaid():
 * the sections moved, so the controls' boxes are to be measured again.
 */
export function arrange(o) {
  const key = 'pad-arrange.' + o.game;
  const kept = load(key) || {};
  let left = kept.hand === 'left';
  let moved = kept.moved && typeof kept.moved === 'object' ? kept.moved : {};
  let editing = false;
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.appendChild(style);

  const edit = document.createElement('button');
  edit.type = 'button';
  edit.className = 'arrange-edit ' + (o.buttonClass || '');
  edit.textContent = o.words.edit;
  o.button.appendChild(edit);

  const bar = document.createElement('div');
  bar.className = 'arrange-bar';
  bar.hidden = true;
  const make = (text, act) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.dataset.act = act;
    bar.appendChild(b);
    return b;
  };
  const lefty = make(o.words.left, 'left');
  const righty = make(o.words.right, 'right');
  make(o.words.reset, 'reset');
  make(o.words.done, 'done');
  const hint = document.createElement('p');
  hint.className = 'arrange-hint';
  hint.textContent = o.words.hint;
  bar.appendChild(hint);
  o.surface.appendChild(bar);

  function keep() {
    try {
      localStorage.setItem(key, JSON.stringify({ hand: left ? 'left' : 'right', moved: moved }));
    } catch (e) {
      // a phone that keeps nothing arranges again next time
    }
  }

  // Each section and what is positioned in it, as the page's own CSS lays them (their inline position put back).
  const parts = () => {
    const list = [];
    for (const s of o.sections) {
      list.push(s);
      for (let i = 0; i < s.children.length; i++) {
        const c = s.children[i];
        // A part marked data-fixed keeps its place within its section (a rocker's left half stays the left).
        if (!c.hasAttribute('data-fixed') && getComputedStyle(c).position === 'absolute') list.push(c);
      }
    }
    return list;
  };
  function restore(el) {
    if (!el.__base) el.__base = { left: el.style.left, right: el.style.right, top: el.style.top };
    el.style.left = el.__base.left;
    el.style.right = el.__base.right;
    el.style.top = el.__base.top;
  }
  /** Lays the sections out: as the page draws them, mirrored for the left hand, then moved as the player moved them. */
  function apply() {
    const all = parts();
    for (const el of all) restore(el);
    const unit = Math.min(o.surface.offsetWidth, o.surface.offsetHeight) / 100;
    const at = all.map((el) => ({
      el: el,
      x: el.offsetLeft,
      y: el.offsetTop,
      w: el.offsetWidth,
      h: el.offsetHeight,
    }));
    for (const p of at) {
      const parent = p.el.offsetParent || o.surface;
      const W = parent.offsetWidth;
      const H = parent.offsetHeight;
      let x = left ? W - p.x - p.w : p.x;
      let y = p.y;
      const name = p.el.dataset.sectionName;
      if (name && moved[name]) {
        x += (left ? -1 : 1) * moved[name].x * unit;
        y += moved[name].y * unit;
        x = Math.max(0, Math.min(W - p.w, x));
        y = Math.max(0, Math.min(H - p.h, y));
      }
      if (left || (name && moved[name])) {
        p.el.style.right = 'auto';
        p.el.style.left = x + 'px';
        p.el.style.top = y + 'px';
      }
    }
    o.surface.classList.toggle('left-handed', left);
    lefty.classList.toggle('on', left);
    righty.classList.toggle('on', !left);
    if (o.onLaid) o.onLaid();
  }

  function setEditing(on) {
    editing = on;
    bar.hidden = !on;
    o.surface.classList.toggle('arranging', on);
    o.onEdit(on);
  }

  // While arranging, a finger on a section drags it; the bar's buttons answer taps. Before the page's own listeners.
  let drag = null;
  const sectionAt = (target) => {
    for (let e = target; e && e !== o.surface; e = e.parentElement)
      if (e.dataset && e.dataset.sectionName) return e;
    return null;
  };
  function start(id, x, y, target) {
    if (!editing) {
      if (target === edit || (target && target.parentElement === edit)) {
        setEditing(true);
        return true;
      }
      return false;
    }
    const act = target && target.dataset ? target.dataset.act : null;
    if (act === 'left' || act === 'right') {
      left = act === 'left';
      keep();
      apply();
    } else if (act === 'reset') {
      moved = {};
      left = false;
      keep();
      apply();
    } else if (act === 'done') {
      setEditing(false);
    } else {
      const s = sectionAt(target);
      if (s) {
        const p = o.toSurface(x, y);
        const was = moved[s.dataset.sectionName] || { x: 0, y: 0 };
        drag = { id: id, name: s.dataset.sectionName, x: p.x, y: p.y, from: { x: was.x, y: was.y } };
      }
    }
    return true;
  }
  function go(id, x, y) {
    if (!editing) return false;
    if (drag && drag.id === id) {
      const p = o.toSurface(x, y);
      const unit = Math.min(o.surface.offsetWidth, o.surface.offsetHeight) / 100;
      // Dragged as it looks: for the left hand, x is mirrored back to how it is kept.
      const dx = ((p.x - drag.x) / unit) * (left ? -1 : 1);
      moved[drag.name] = {
        x: Math.round(drag.from.x + dx),
        y: Math.round(drag.from.y + (p.y - drag.y) / unit),
      };
      apply();
    }
    return true;
  }
  function end(id) {
    if (!editing) return false;
    if (drag && drag.id === id) {
      drag = null;
      keep();
    }
    return true;
  }
  const take = (handle) => (e) => {
    const handled = handle(e);
    if (handled) {
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
    }
  };
  const touches = (fn) =>
    take((e) => {
      let any = false;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (fn('t' + t.identifier, t.clientX, t.clientY, document.elementFromPoint(t.clientX, t.clientY)))
          any = true;
      }
      return any;
    });
  const opts = { capture: true, passive: false };
  window.addEventListener('touchstart', touches(start), opts);
  window.addEventListener('touchmove', touches(go), opts);
  window.addEventListener('touchend', touches(end), opts);
  window.addEventListener('touchcancel', touches(end), opts);
  window.addEventListener(
    'mousedown',
    take((e) => start('m', e.clientX, e.clientY, e.target)),
    opts,
  );
  window.addEventListener(
    'mousemove',
    take((e) => go('m', e.clientX, e.clientY)),
    opts,
  );
  window.addEventListener(
    'mouseup',
    take(() => end('m')),
    opts,
  );

  return {
    apply: apply,
    editing: () => editing,
  };
}
