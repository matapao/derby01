import { createRoleTransitions, routeRoomMessage, spaceToJoin, whenActive } from './router.ts';
import type * as ZN from '/.skalet/net.js';
import { setRole, currentRole } from './role.ts';
import {} from './protocol.ts';
import { session, setSession } from './context.ts';
import { lifecycle } from '../lifecycle.ts';
import {
  hostAsk,
  hostControls,
  hostLost,
  hostPeerJoined,
  hostPeerLeft,
  hostResend,
  hostStart,
  hostStop,
} from './host.ts';
import { replicaMessage, replicaResync, replicaStart, replicaStop, replicaLinkDown } from './replica.ts';
/**
 * derby01 in a space: connecting, who runs the game, and handing messages to the host's or the
 * replica's side. Without a host that serves the net module (the plain web build) startNet() leaves
 * the game offline, as it always was. The net module comes from the host at run time
 * (/.skalet/net.js); it isn't bundled. The host's part is the space's leader's.
 */
type NetModule = typeof ZN;

const status = (text: string): void => {
  const el = document.getElementById('netStatus');
  if (el) {
    el.textContent = text;
    el.classList.toggle('hidden', !text);
  }
};

/** Connects when a host serves the game in a space; resolves when this screen knows its part. */
export async function startNet(): Promise<void> {
  // A plain web build plays offline: it never asks the site for /.skalet/net.js (there, that could be anything).
  if (!__ZIRBEL__) return;
  const join = spaceToJoin(window.parent !== window, location.hash);
  if (!join) return; // no space: offline
  let zn: NetModule;
  try {
    zn = (await import('/.skalet/net.js')) as NetModule;
  } catch {
    return; // no host's net module: offline
  }
  const net = zn.connect({ ...join, loopback: false });
  // Served by a host in a space, so the space is there: give a slow link time rather than playing alone.
  // A link that drops and comes back keeps the member: that's "resume", not "open".
  status('Connecting…');
  const opened = await new Promise<boolean>((done) => {
    const t = setTimeout(() => done(false), 30000);
    const yes = (): void => {
      clearTimeout(t);
      done(true);
    };
    net.on('open', yes);
    net.on('resume', yes);
    net.on('close', () => {
      clearTimeout(t);
      done(false);
    });
  });
  status('');
  // A space in the page itself (no network) has nobody else in it: this screen plays offline.
  if (!opened || net.space?.local) {
    net.close();
    return; // the space never answered: offline
  }
  setSession({ zn, net });
  const roles = createRoleTransitions({
    current: currentRole,
    set: setRole,
    hostStart,
    hostStop,
    hostLost,
    replicaStart,
    replicaStop,
    replicaUi: (on) => document.body.classList.toggle('replica', on),
    toMenu: () => lifecycle().toMenu(),
    clock: () => lifecycle().checkHiddenClock(),
  });
  const active = () => session?.net === net;

  // a later "open" means the old member was lost and this is a new one: find out our part again
  net.on(
    'open',
    whenActive(active, () => {
      status('');
      roles.decide(net.isLeader());
      if (currentRole() === 'replica') replicaResync();
    }),
  );
  net.on(
    'leader',
    whenActive(active, () => roles.decide(net.isLeader())),
  );
  net.on(
    'peer',
    whenActive(active, (id) => {
      if (currentRole() === 'host') hostPeerJoined(id);
    }),
  );
  net.on(
    'leave',
    whenActive(active, (id) => {
      if (currentRole() === 'host') hostPeerLeft(id);
    }),
  );
  net.on(
    'disconnect',
    whenActive(active, () => {
      status('Reconnecting…');
      if (currentRole() === 'replica') replicaLinkDown();
    }),
  );
  net.on(
    'resume',
    whenActive(active, () => {
      status('');
      // messages in flight when the link dropped may be lost: the host sends everything again, others ask for it
      if (currentRole() === 'host') hostResend();
      else if (currentRole() === 'replica') replicaResync();
    }),
  );
  // the space ended for this screen (it is full, refused it, or closed): this screen goes on alone
  net.on(
    'close',
    whenActive(active, (_reason, message) => {
      status(message ? `Disconnected: ${message}` : 'Disconnected');
      setSession(null);
      roles.disconnected();
    }),
  );
  net.on(
    'message',
    whenActive(active, (from, type, r) => {
      routeRoomMessage(currentRole(), from, net.leaderId, type, r, { hostControls, hostAsk, replicaMessage });
    }),
  );
  roles.decide(net.isLeader());
}
