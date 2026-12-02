// The alerts runner: while the page is open it checks on start, on a timer up to the next midnight (capped) and when the
// page becomes visible, and shows one notification per stage crossing. It remembers what it showed in localStorage, so
// nothing repeats, and on the next open it reports what crossed while the page was closed.
//
// Limits, by design: no push server, no push subscription, no background sync and no network. Nothing fires while the
// page is closed; the next open catches up.
import type { Now } from '../engine/evaluate';
import { toDayNumber } from '../engine/iso-day';
import type { BoneSpec } from '../schema/bone-spec';
import { type AlertItem, type SpecSource, type StageCrossing, mostUrgent, nextCheckDelayMs, stageCrossings } from './crossings';
import { type AlertMessage, alertsToast, crossingMessage, summaryMessage } from './messages';
import { crossingKey, emptyMemory, hasAnnounced, pruneAnnounced, readMemory, writeMemory } from './memory';
import type { AlertsState } from './types';

export interface NotificationCtor {
  new (title: string, options?: NotificationOptions): unknown;
  readonly permission: NotificationPermission;
  requestPermission(): Promise<NotificationPermission>;
}

export interface ServiceWorkerLike {
  readonly controller: unknown;
  readonly ready: Promise<{ showNotification(title: string, options?: NotificationOptions): Promise<void> }>;
}

export interface DocumentLike {
  readonly visibilityState: string;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

/** The browser pieces the runner uses. Tests pass fakes; the defaults are the real browser, read when used. */
export interface AlertEnv {
  Notification?: NotificationCtor;
  serviceWorker?: ServiceWorkerLike;
  document?: DocumentLike;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
}

export interface AlertsOptions {
  /** Names the memory key and the notifications. */
  spec: BoneSpec;
  /** For an app whose items each have their own spec. Items it returns nothing for are skipped. */
  specFor?: (item: AlertItem) => BoneSpec | undefined;
  /** The items now, or undefined while they are not loaded yet (a check then does nothing and keeps its place). */
  items(): readonly AlertItem[] | undefined;
  clock(): Now;
  /** Defaults to localStorage. */
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
  env?: Partial<AlertEnv>;
  /** The longest wait between two checks. Default 30 minutes. */
  capMs?: number;
}

export interface Alerts {
  state(): AlertsState;
  /** The only call that asks the browser for permission. Call it from a press. */
  toggle(): Promise<AlertsState>;
  /** Begins checking when warnings are on. Safe to repeat: later calls run one check. */
  start(): Promise<void>;
  /** One check now. Resolves with how many crossings were announced. */
  check(): Promise<number>;
  subscribe(listener: (state: AlertsState) => void): () => void;
  /** Removes the timer and the listener. Safe to call twice. */
  stop(): void;
}

const MINUTE = 60_000;
export const DEFAULT_CAP_MS = 30 * MINUTE;

const minutesBetween = (a: Now, b: Now): number => (toDayNumber(b.day) - toDayNumber(a.day)) * 1440 + ((b.minuteOfDay ?? 0) - (a.minuteOfDay ?? 0));

export function createAlerts(options: AlertsOptions): Alerts {
  const { spec } = options;
  const capMs = options.capMs ?? DEFAULT_CAP_MS;
  const source: SpecSource = options.specFor ?? spec;

  const env = (): AlertEnv => {
    const given = options.env ?? {};
    const globals = globalThis as { Notification?: NotificationCtor; document?: DocumentLike; navigator?: { serviceWorker?: ServiceWorkerLike } };
    return {
      Notification: 'Notification' in given ? given.Notification : globals.Notification,
      serviceWorker: 'serviceWorker' in given ? given.serviceWorker : globals.navigator?.serviceWorker,
      document: 'document' in given ? given.document : globals.document,
      setTimer: given.setTimer ?? ((fn, ms) => setTimeout(fn, ms)),
      clearTimer: given.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>)),
    };
  };
  const storage = (): Pick<Storage, 'getItem' | 'setItem'> => options.storage ?? globalThis.localStorage;
  const remembered = () => {
    try {
      return readMemory(storage(), spec.id);
    } catch {
      return emptyMemory();
    }
  };
  const save = (memory: ReturnType<typeof readMemory>): boolean => {
    try {
      return writeMemory(storage(), spec.id, memory);
    } catch {
      return false;
    }
  };

  function state(): AlertsState {
    const N = env().Notification;
    if (!N) return 'unsupported';
    if (N.permission === 'denied') return 'blocked';
    return N.permission === 'granted' && remembered().on ? 'on' : 'off';
  }

  const listeners = new Set<(state: AlertsState) => void>();
  let last = state();
  /** Tells subscribers when the state is not the one they were last told. */
  function emit(): void {
    const now = state();
    if (now === last) return;
    last = now;
    for (const fn of [...listeners]) fn(now);
  }

  let started = false;
  let firstCheck = true;
  let timer: unknown;
  let inflight: Promise<number> | undefined;

  const onVisible = () => {
    if (env().document?.visibilityState === 'visible') void check();
  };

  function clearTimer(): void {
    if (timer !== undefined) env().clearTimer(timer);
    timer = undefined;
  }

  function schedule(): void {
    clearTimer();
    if (!started) return;
    timer = env().setTimer(() => void check(), nextCheckDelayMs(options.clock(), capMs));
  }

  /** Stops the timer and the visibility listener. The next start() counts as a fresh open. */
  function halt(): void {
    clearTimer();
    env().document?.removeEventListener('visibilitychange', onVisible);
    started = false;
    firstCheck = true;
  }

  /** Shows one notification. False when the browser refuses. */
  async function show(message: AlertMessage, tag: string): Promise<boolean> {
    const e = env();
    const notificationOptions: NotificationOptions = { body: message.body, tag, data: { specId: spec.id } };
    try {
      if (e.serviceWorker?.controller) {
        const registration = await e.serviceWorker.ready;
        await registration.showNotification(message.title, notificationOptions);
        return true;
      }
      if (!e.Notification) return false;
      void new e.Notification(message.title, notificationOptions);
      return true;
    } catch {
      return false;
    }
  }

  async function run(): Promise<number> {
    if (state() !== 'on') {
      halt();
      emit();
      return 0;
    }
    const items = options.items();
    if (!items) {
      schedule();
      return 0;
    }
    const now = options.clock();
    const memory = remembered();
    const since = memory.checked ?? now;
    const catchUp = firstCheck || minutesBetween(since, now) > (2 * capMs) / MINUTE;
    firstCheck = false;

    const fresh = stageCrossings(source, items, since, now).filter((c) => !hasAnnounced(memory, c));
    const shownKeys: StageCrossing[] = [];
    let allShown = true;
    if (fresh.length > 1 && catchUp) {
      if (await show(summaryMessage(spec.name, fresh), `${spec.id}:summary`)) shownKeys.push(...fresh);
      else allShown = false;
    } else {
      for (const c of fresh) {
        if (await show(crossingMessage(c), `${spec.id}:${c.itemId}:${c.lifespanId}`)) shownKeys.push(c);
        else allShown = false;
      }
    }

    const live = new Set(items.map((i) => i.id));
    save({ ...memory, checked: allShown ? now : since, announced: pruneAnnounced([...memory.announced, ...shownKeys.map(crossingKey)], live) });
    emit();
    schedule();
    return shownKeys.length;
  }

  function check(): Promise<number> {
    inflight ??= run().finally(() => {
      inflight = undefined;
    });
    return inflight;
  }

  async function start(): Promise<void> {
    if (started) {
      await check();
      return;
    }
    if (state() !== 'on') return;
    started = true;
    env().document?.addEventListener('visibilitychange', onVisible);
    await check();
  }

  async function toggle(): Promise<AlertsState> {
    const current = state();
    if (current === 'unsupported' || current === 'blocked') return current;
    if (current === 'on') {
      if (save({ ...remembered(), on: false })) {
        halt();
        emit();
      }
      return state();
    }
    const N = env().Notification;
    if (!N) return state();
    if (N.permission === 'default') {
      // The prompt must be the first thing a press does, so it stays inside the user's gesture.
      try {
        await N.requestPermission();
      } catch {
        return state();
      }
    }
    if (N.permission === 'denied') {
      emit();
      return state();
    }
    if (N.permission !== 'granted') return state();
    // Nothing from before the opt-in is announced: the baseline is now.
    if (!save({ ...remembered(), on: true, checked: options.clock() })) return state();
    emit();
    await start();
    await announceOptIn();
    return state();
  }

  /** One notification right after the opt-in, so the press visibly does something. Writes no memory. */
  async function announceOptIn(): Promise<void> {
    const found = mostUrgent(source, options.items() ?? [], options.clock());
    const message = found ? crossingMessage(found) : { title: alertsToast('on'), body: 'Nothing is due yet.' };
    await show(message, `${spec.id}:opt-in`);
  }

  return {
    state,
    toggle,
    start,
    check,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    stop: halt,
  };
}
