import { D } from './data.ts';

export const ONBOARDING_KEY = 'derby01.onboarding';
export const ONBOARDING_VERSION = '2'; // 2: one person per car, so a page on driving and one on the hood gun
/** The guide's pages, in order: one person per car, who drives and fires the hood gun. */
export interface OnboardingRole {
  id: 'drive' | 'shoot';
  title: string;
  subtitle: string;
  responsibilities: readonly string[];
  controls: readonly { device: string; actions: string }[];
  points: string;
}
type GuidePoints = Pick<typeof D.points, 'damage' | 'wreck' | 'radarHit' | 'radar' | 'win'>;
/** Text uses the current room's scoring values, including rooms with custom tuning. */
export function onboardingRoles(points: GuidePoints): readonly OnboardingRole[] {
  return [
    {
      id: 'drive',
      title: 'Drive',
      subtitle: 'One car each. You drive it.',
      responsibilities: [
        'Steer, ram opponents and line the car up on a target. Watch fuel, tyres and glass; a supply drop mends its part as you drive over it.',
        'Bank drifts and donuts by ending cleanly; hard crashes lose the burn. Nitro uses extra fuel.',
      ],
      controls: [
        {
          device: 'Keyboard + mouse',
          actions: 'WASD drive · Space handbrake · left Shift nitro · V camera.',
        },
        {
          device: 'Arrow keys',
          actions: 'Arrows drive · Enter handbrake · right Shift nitro · comma camera.',
        },
        {
          device: 'Gamepad',
          actions: 'Left stick steers · RT/LT pedals · A handbrake · X nitro · B camera.',
        },
        {
          device: 'Touch / mouse only',
          actions: 'Touch: steer + pedals. Mouse: move steers · left gas · right brake.',
        },
      ],
      points: `Team points: +${points.wreck} credited wreck · clean drifts/donuts earn burn points · +${points.win} round win.`,
    },
    {
      id: 'shoot',
      title: 'Hood gun',
      subtitle: 'It points where the car points.',
      responsibilities: [
        'Aim by steering and tilt the gun up or down for range. Hit bodywork for damage or the roof radar for a bonus; paint on a windshield blocks the view.',
        'Fire in short bursts: a hot gun sprays wider, and an overheated one stops until it cools.',
      ],
      controls: [
        {
          device: 'Keyboard + mouse',
          actions: 'Left click fires · move the mouse up/down to tilt.',
        },
        {
          device: 'Keys only',
          actions: 'Space or Enter fires (the handbrake too) · W/S or up/down tilt.',
        },
        { device: 'Gamepad', actions: 'RT fires (the gas too) · right stick tilts.' },
        {
          device: 'Touch / mouse only',
          actions: 'Touch: no fire button yet. Mouse: left fires (the gas too).',
        },
      ],
      points: `Team points: ${points.damage} per enemy chassis damage · +${points.radarHit} radar hit · +${points.radar} radar destroyed.`,
    },
  ];
}
const LAST = 1; // the last page's index: onboardingRoles has two

type GuideStorage = Pick<Storage, 'getItem' | 'setItem'>;
/** Progress stays in memory. Only an explicit Finish or Skip marks this version as seen. */
export function createOnboardingState(storage?: GuideStorage) {
  let index = 0;
  let active = false;
  function start(force = false): boolean {
    if (active) return false;
    if (!force) {
      try {
        if (storage?.getItem(ONBOARDING_KEY) === ONBOARDING_VERSION) return false;
      } catch {
        /* Unavailable storage leaves the guide usable for this visit. */
      }
    }
    index = 0;
    active = true;
    return true;
  }
  function move(direction: -1 | 1): void {
    if (active) index = Math.max(0, Math.min(LAST, index + direction));
  }
  function close(remember: boolean): void {
    if (!active) return;
    active = false;
    if (remember) {
      try {
        storage?.setItem(ONBOARDING_KEY, ONBOARDING_VERSION);
      } catch {
        /* A denied preference must not prevent closing the guide. */
      }
    }
  }
  function finish(): boolean {
    if (!active || index !== LAST) return false;
    close(true);
    return true;
  }
  return {
    start,
    move,
    finish,
    skip: () => close(true),
    dismiss: () => close(false),
    get index() {
      return index;
    },
    get active() {
      return active;
    },
  };
}

export function mountOnboarding(
  doc: Document = document,
  storage?: Storage,
): {
  start(force?: boolean): void;
  destroy(): void;
} {
  let preferences: GuideStorage | undefined = storage;
  if (!preferences) {
    try {
      preferences = doc.defaultView?.localStorage;
    } catch {
      /* Private/device policies may deny localStorage. */
    }
  }
  const state = createOnboardingState(preferences);
  let destroyed = false;
  let previousFocus: Element | null = null;
  const dialog = doc.createElement('dialog');
  dialog.className = 'derby-guide';
  dialog.setAttribute('aria-label', 'Learn to play Derby');
  dialog.setAttribute('aria-modal', 'true');
  const style = doc.createElement('style');
  style.textContent = `
.derby-guide{box-sizing:border-box;width:min(960px,calc(100vw - 24px));max-height:calc(100dvh - 24px);padding:0;border:1px solid #536473;border-radius:14px;background:#10202b;color:#edf5f7;box-shadow:0 20px 70px #0007;font:14px/1.4 system-ui,sans-serif;z-index:10000}
.derby-guide::backdrop{background:#030b13c9}
.derby-guide *{box-sizing:border-box}.derby-guide header,.derby-guide footer{padding:12px 22px;display:flex;align-items:center;justify-content:space-between;gap:12px}.derby-guide header{border-bottom:1px solid #ffffff20}.derby-guide footer{border-top:1px solid #ffffff20;flex-wrap:wrap}.derby-guide main{padding:14px 22px;max-height:calc(100dvh - 160px);overflow:auto}.derby-guide h2{font-size:26px;line-height:1.15;margin:2px 0 6px}.derby-guide h3{font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:#a6dce9;margin:12px 0 7px}.derby-guide p{margin:6px 0;color:#c7d7df}.derby-guide ul{padding-left:18px;margin:10px 0}.derby-guide li{margin:6px 0}.derby-guide .guide-controls{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.derby-guide .guide-control,.derby-guide .guide-points{background:#ffffff08;border:1px solid #ffffff12;border-radius:8px;padding:9px}.derby-guide .guide-control strong{display:block;color:#fff;margin-bottom:4px}.derby-guide .guide-control p{font-size:13px;margin:0}.derby-guide .guide-points{border-color:#9ce6a344}.derby-guide .guide-progress{font-size:12px;font-weight:750;text-transform:uppercase;letter-spacing:.12em;color:#a6dce9}.derby-guide button{font:inherit;font-weight:700;cursor:pointer;padding:8px 14px;border:1px solid #7c929d;border-radius:8px;background:#263b48;color:#fff}.derby-guide button:disabled{opacity:.35;cursor:default}.derby-guide button:focus-visible{outline:3px solid #a9edf8;outline-offset:3px}.derby-guide .guide-next{background:#c5ed7c;border-color:#c5ed7c;color:#122116}.derby-guide .guide-skip{border-color:transparent;background:transparent;color:#c7d7df}.derby-guide .guide-actions{display:flex;gap:8px}.derby-guide .guide-shared{font-size:12px;color:#9db7c5;margin-top:12px}.derby-guide [hidden]{display:none}
@media(max-width:780px){.derby-guide .guide-controls{grid-template-columns:1fr 1fr}}
@media(max-width:540px){.derby-guide header,.derby-guide footer,.derby-guide main{padding:12px}.derby-guide .guide-controls{grid-template-columns:1fr}.derby-guide h2{font-size:24px}.derby-guide main{max-height:calc(100dvh - 160px)}}
@media(max-height:560px){.derby-guide{font-size:12.5px;line-height:1.25}.derby-guide header,.derby-guide footer{padding:6px 14px}.derby-guide main{padding:6px 14px;max-height:calc(100dvh - 104px)}.derby-guide h2{font-size:19px;margin:0}.derby-guide h3{margin:6px 0 4px;font-size:11px}.derby-guide p{margin:2px 0}.derby-guide ul{margin:3px 0;padding-left:16px}.derby-guide li{margin:1px 0}.derby-guide .guide-controls{grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:5px}.derby-guide .guide-control,.derby-guide .guide-points{padding:5px 7px;border-radius:6px}.derby-guide .guide-control strong{margin-bottom:1px}.derby-guide .guide-control p{font-size:11.5px}.derby-guide .guide-shared{font-size:11px;margin-top:5px}.derby-guide button{padding:5px 11px}.derby-guide footer>span{display:none}}`;
  function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string): HTMLElementTagNameMap[K] {
    const node = doc.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  const header = element('header');
  const progress = element('div');
  progress.className = 'guide-progress';
  const skip = element('button', 'Skip guide');
  skip.type = 'button';
  skip.className = 'guide-skip';
  header.append(progress, skip);
  const main = element('main');
  main.tabIndex = -1;
  const title = element('h2');
  title.id = 'derby-guide-title';
  dialog.setAttribute('aria-labelledby', title.id);
  const subtitle = element('p');
  const responsibilities = element('ul');
  const controls = element('div');
  controls.className = 'guide-controls';
  const points = element('p');
  points.className = 'guide-points';
  const shared = element(
    'p',
    'The computer drives the cars nobody takes. In-game pause: Esc / Start / ❚❚. Esc skips this guide.',
  );
  shared.className = 'guide-shared';
  main.append(
    title,
    subtitle,
    responsibilities,
    element('h3', 'Controls'),
    controls,
    element('h3', 'Team points'),
    points,
    shared,
  );
  const footer = element('footer');
  const note = element('span', 'One car each.');
  const actions = element('div');
  actions.className = 'guide-actions';
  const back = element('button', 'Back');
  back.type = 'button';
  const next = element('button', 'Next');
  next.type = 'button';
  next.className = 'guide-next';
  actions.append(back, next);
  footer.append(note, actions);
  dialog.append(header, main, footer);
  doc.head.append(style);
  doc.body.append(dialog);
  function render(): void {
    const role = onboardingRoles(D.points)[state.index];
    if (!role) throw new Error('Missing onboarding role');
    progress.textContent = `How to play · ${state.index + 1} of ${LAST + 1}`;
    title.textContent = role.title;
    subtitle.textContent = role.subtitle;
    responsibilities.replaceChildren(...role.responsibilities.map((text) => element('li', text)));
    controls.replaceChildren(
      ...role.controls.map((control) => {
        const card = element('div');
        card.className = 'guide-control';
        card.append(element('strong', control.device), element('p', control.actions));
        return card;
      }),
    );
    points.textContent = role.points;
    back.disabled = state.index === 0;
    next.textContent = state.index === LAST ? 'Ready to play' : 'Next';
    main.scrollTop = 0;
  }
  function restoreFocus(): void {
    if (previousFocus?.isConnected && 'focus' in previousFocus && typeof previousFocus.focus === 'function')
      previousFocus.focus();
    previousFocus = null;
  }
  function hide(): void {
    if (dialog.open && typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
    restoreFocus();
  }
  function skipGuide(): void {
    state.skip();
    hide();
  }
  // A gamepad has nothing to work the guide's buttons with (on a TV, a phone may be one): while the guide is open, a
  // button going down on any gamepad closes it for this visit, as an unfinished visit closes, and the press goes on to
  // the game, where the start screen seats a player with it.
  const view = doc.defaultView;
  let watching = 0;
  function padButtons(): Set<string> {
    const down = new Set<string>();
    let pads: readonly (Gamepad | null)[] = [];
    try {
      pads = view?.navigator.getGamepads?.() ?? [];
    } catch {
      /* a frame that isn't allowed gamepads */
    }
    for (const pad of pads)
      pad?.buttons.forEach((button, index) => {
        if (button.pressed) down.add(`${pad.index}:${index}`);
      });
    return down;
  }
  function watchPads(): void {
    if (watching || typeof view?.requestAnimationFrame !== 'function') return;
    let held = padButtons();
    const look = (): void => {
      watching = 0;
      if (destroyed || !state.active) return;
      const now = padButtons();
      if ([...now].some((button) => !held.has(button))) {
        state.dismiss();
        hide();
        return;
      }
      held = now;
      watching = view.requestAnimationFrame(look);
    };
    watching = view.requestAnimationFrame(look);
  }
  function advance(): void {
    if (state.index === LAST) {
      if (state.finish()) hide();
    } else {
      state.move(1);
      render();
      main.focus();
    }
  }
  const onBack = () => {
    state.move(-1);
    render();
    main.focus();
  };
  const stop = (event: Event) => event.stopPropagation();
  const onKey = (event: KeyboardEvent) => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      skipGuide();
    } else if (event.key === 'ArrowRight' && state.index < LAST) {
      event.preventDefault();
      state.move(1);
      render();
      main.focus();
    } else if (event.key === 'ArrowLeft' && state.index > 0) {
      event.preventDefault();
      onBack();
    } else if (event.key === 'Tab') {
      const buttons = [skip, back, next].filter((button) => !button.disabled);
      const first = buttons[0];
      const last = buttons.at(-1);
      if (event.shiftKey && (doc.activeElement === first || doc.activeElement === main)) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && doc.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
  };
  const onCancel = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
    skipGuide();
  };
  skip.addEventListener('click', skipGuide);
  back.addEventListener('click', onBack);
  next.addEventListener('click', advance);
  dialog.addEventListener('keydown', onKey);
  dialog.addEventListener('keyup', stop);
  dialog.addEventListener('cancel', onCancel);
  for (const name of ['pointerdown', 'pointerup', 'click', 'wheel']) dialog.addEventListener(name, stop);
  function start(force = false): void {
    if (destroyed || !state.start(force)) return;
    previousFocus = doc.activeElement;
    render();
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    main.focus();
    watchPads();
  }
  function destroy(): void {
    if (destroyed) return;
    destroyed = true;
    if (watching) view?.cancelAnimationFrame(watching);
    watching = 0;
    state.dismiss();
    hide();
    skip.removeEventListener('click', skipGuide);
    back.removeEventListener('click', onBack);
    next.removeEventListener('click', advance);
    dialog.removeEventListener('keydown', onKey);
    dialog.removeEventListener('keyup', stop);
    dialog.removeEventListener('cancel', onCancel);
    for (const name of ['pointerdown', 'pointerup', 'click', 'wheel']) dialog.removeEventListener(name, stop);
    dialog.remove();
    style.remove();
  }
  return { start, destroy };
}
