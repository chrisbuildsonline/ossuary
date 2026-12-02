import { describe, expect, it, vi } from 'vitest';
import type { Now } from '../engine/evaluate';
import { widget } from '../testing/ui-fixtures';
import type { AlertItem } from './crossings';
import { alertsKey, emptyMemory, readMemory, writeMemory } from './memory';
import { type AlertEnv, createAlerts } from './runner';
import type { AlertsState } from './types';

// Widget: made 2026-11-04, kept cold, ends 2026-11-18. Soon from 11-11, Urgent from 11-16, Gone from 11-19.
const blue: AlertItem = { id: 'w1', values: { name: 'Blue widget', place: 'cold', made: '2026-11-04' } };
const red: AlertItem = { id: 'w2', values: { name: 'Red widget', place: 'cold', made: '2026-11-04' } };

const MIN = 60_000;
const CAP = 30 * MIN;
const morning: Now = { day: '2026-11-10', minuteOfDay: 600 };
const lateNight: Now = { day: '2026-11-10', minuteOfDay: 1430 }; // 23:50
const midnight: Now = { day: '2026-11-11', minuteOfDay: 0 }; // ten minutes later: Soon begins
const later: Now = { day: '2026-11-19', minuteOfDay: 0 }; // eight days later: Gone

interface Shown {
  via: 'page' | 'sw';
  title: string;
  options: NotificationOptions | undefined;
}

function memoryStorage() {
  const data = new Map<string, string>();
  const store = {
    data,
    failWrites: false,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (store.failWrites) throw new Error('quota');
      data.set(k, v);
    },
  };
  return store;
}

interface Rig {
  permission?: NotificationPermission;
  /** What the browser answers when asked. "default" means the prompt was dismissed. */
  answer?: NotificationPermission;
  rejects?: boolean;
  serviceWorker?: 'none' | 'free' | 'controlled';
  supported?: boolean;
  items?: AlertItem[] | undefined;
  now?: Now;
  capMs?: number;
  storage?: ReturnType<typeof memoryStorage>;
}

/** Everything the runner touches is fake and local: the Notification class, a service worker, the document, timers and the clock. */
function rig(o: Rig = {}) {
  const log = { asked: 0, shown: [] as Shown[], fail: new Set<string>() };
  class FakeNotification {
    static permission: NotificationPermission = o.permission ?? 'default';
    static async requestPermission(): Promise<NotificationPermission> {
      log.asked += 1;
      if (o.rejects) throw new Error('prompt failed');
      FakeNotification.permission = o.answer ?? 'granted';
      return FakeNotification.permission;
    }
    constructor(title: string, options?: NotificationOptions) {
      if (log.fail.has(title)) throw new TypeError('Illegal constructor');
      log.shown.push({ via: 'page', title, options });
    }
  }
  const worker =
    o.serviceWorker === 'controlled' || o.serviceWorker === 'free'
      ? {
          controller: o.serviceWorker === 'controlled' ? {} : null,
          ready: Promise.resolve({
            showNotification: async (title: string, options?: NotificationOptions) => {
              if (log.fail.has(title)) throw new Error('worker refused');
              log.shown.push({ via: 'sw', title, options });
            },
          }),
        }
      : undefined;
  const handlers = new Set<() => void>();
  const doc = {
    visibilityState: 'visible',
    addEventListener: (_type: string, fn: () => void) => void handlers.add(fn),
    removeEventListener: (_type: string, fn: () => void) => void handlers.delete(fn),
  };
  const timers = new Map<number, { fn: () => void; ms: number }>();
  let nextTimer = 1;
  const env: Partial<AlertEnv> = {
    Notification: o.supported === false ? undefined : FakeNotification,
    serviceWorker: worker,
    document: doc,
    setTimer: (fn, ms) => {
      timers.set(nextTimer, { fn, ms });
      return nextTimer++;
    },
    clearTimer: (id) => void timers.delete(id as number),
  };
  const clock = { now: o.now ?? morning, items: 'items' in o ? o.items : [blue, red] };
  const storage = o.storage ?? memoryStorage();
  const alerts = createAlerts({ spec: widget, items: () => clock.items, clock: () => clock.now, storage, env, ...(o.capMs ? { capMs: o.capMs } : {}) });
  const flush = async () => {
    for (let i = 0; i < 30; i += 1) await Promise.resolve();
  };
  return {
    alerts,
    env,
    log,
    clock,
    storage,
    doc,
    handlers,
    timers,
    FakeNotification,
    memory: () => readMemory(storage, widget.id),
    titles: () => log.shown.map((s) => s.title),
    /** Runs the one pending timer, as the browser would, and lets the check finish. */
    async fireTimer() {
      const [id, t] = [...timers][0] ?? [];
      if (id === undefined || !t) throw new Error('no timer is pending');
      timers.delete(id);
      t.fn();
      await flush();
    },
    async fireVisibility() {
      for (const h of [...handlers]) h();
      await flush();
    },
  };
}

describe('createAlerts: state', () => {
  it('is unsupported when the browser has no Notification API', () => {
    expect(rig({ supported: false }).alerts.state()).toBe('unsupported');
  });

  it('is off, blocked, off or on from the permission and the saved choice', () => {
    const saved = (permission: NotificationPermission, on: boolean): AlertsState => {
      const r = rig({ permission });
      writeMemory(r.storage, widget.id, { ...emptyMemory(), on, checked: morning });
      return r.alerts.state();
    };
    expect(saved('default', false)).toBe('off');
    expect(saved('granted', false)).toBe('off'); // permission from earlier, never opted in here
    expect(saved('granted', true)).toBe('on');
    expect(saved('denied', false)).toBe('blocked');
    expect(saved('denied', true)).toBe('blocked');
    expect(saved('default', true)).toBe('off'); // permission was reset in the browser
  });

  it('never asks for permission on creation, start or check', async () => {
    const r = rig({ permission: 'default' });
    writeMemory(r.storage, widget.id, { ...emptyMemory(), on: true, checked: morning });
    await r.alerts.start();
    await r.alerts.check();
    expect(r.log.asked).toBe(0);
    expect(r.log.shown).toEqual([]);
    expect(r.alerts.state()).toBe('off');
  });
});

describe('createAlerts: toggle', () => {
  it('asks once, saves the choice and a baseline, and starts when permission is granted', async () => {
    const r = rig({ permission: 'default', answer: 'granted' });
    const seen: AlertsState[] = [];
    r.alerts.subscribe((s) => seen.push(s));
    expect(await r.alerts.toggle()).toBe('on');
    expect(r.log.asked).toBe(1);
    expect(r.alerts.state()).toBe('on');
    expect(r.memory()).toEqual({ v: 1, on: true, checked: morning, announced: [] });
    expect(seen).toEqual(['on']);
    expect(r.handlers.size).toBe(1);
    expect(r.timers.size).toBe(1);
  });

  it('does not ask again when permission is already granted', async () => {
    const r = rig({ permission: 'granted' });
    expect(await r.alerts.toggle()).toBe('on');
    expect(r.log.asked).toBe(0);
  });

  it('becomes blocked when the prompt is denied, and never asks again', async () => {
    const r = rig({ permission: 'default', answer: 'denied' });
    expect(await r.alerts.toggle()).toBe('blocked');
    expect(r.storage.data.size).toBe(0);
    expect(await r.alerts.toggle()).toBe('blocked');
    expect(r.log.asked).toBe(1);
  });

  it('stays off, and saves nothing, when the prompt is dismissed', async () => {
    const r = rig({ permission: 'default', answer: 'default' });
    expect(await r.alerts.toggle()).toBe('off');
    expect(r.storage.data.size).toBe(0);
    expect(r.timers.size).toBe(0);
  });

  it('stays off when the prompt throws', async () => {
    const r = rig({ permission: 'default', rejects: true });
    expect(await r.alerts.toggle()).toBe('off');
    expect(r.storage.data.size).toBe(0);
  });

  it('stays off when the choice cannot be saved', async () => {
    const storage = memoryStorage();
    storage.failWrites = true;
    const r = rig({ permission: 'granted', storage });
    expect(await r.alerts.toggle()).toBe('off');
    expect(r.timers.size).toBe(0);
    expect(r.handlers.size).toBe(0);
  });

  it('does nothing when unsupported or blocked', async () => {
    const unsupported = rig({ supported: false });
    expect(await unsupported.alerts.toggle()).toBe('unsupported');
    expect(unsupported.storage.data.size).toBe(0);
    const blocked = rig({ permission: 'denied' });
    expect(await blocked.alerts.toggle()).toBe('blocked');
    expect(blocked.log.asked).toBe(0);
    expect(blocked.storage.data.size).toBe(0);
  });

  it('turns off on the next press, and stops the timer and the listener', async () => {
    const r = rig({ permission: 'granted' });
    await r.alerts.toggle();
    const seen: AlertsState[] = [];
    r.alerts.subscribe((s) => seen.push(s));
    expect(await r.alerts.toggle()).toBe('off');
    expect(r.memory().on).toBe(false);
    expect(r.timers.size).toBe(0);
    expect(r.handlers.size).toBe(0);
    expect(seen).toEqual(['off']);
    expect(await r.alerts.toggle()).toBe('on');
    expect(r.log.asked).toBe(0);
  });

  it('announces nothing that happened before the opt-in', async () => {
    const r = rig({ permission: 'granted', items: [blue], now: { day: '2026-11-16', minuteOfDay: 600 } }); // Urgent already
    await r.alerts.toggle();
    r.log.shown.length = 0; // the opt-in notification
    expect(await r.alerts.check()).toBe(0);
    expect(r.log.shown).toEqual([]);
    r.clock.now = { day: '2026-11-19', minuteOfDay: 600 };
    expect(await r.alerts.check()).toBe(1);
    expect(r.titles()).toEqual(['Blue widget']);
    expect(r.log.shown[0]?.options?.body).toBe('Gone. Use by ended yesterday.');
  });

  it('stops telling a subscriber once it unsubscribes', async () => {
    const r = rig({ permission: 'granted' });
    const seen: AlertsState[] = [];
    const off = r.alerts.subscribe((s) => seen.push(s));
    off();
    await r.alerts.toggle();
    expect(seen).toEqual([]);
  });
});

describe('createAlerts: checking while the app is open', () => {
  const opened = async (o: Rig = {}) => {
    const r = rig({ permission: 'granted', now: lateNight, ...o });
    await r.alerts.toggle();
    expect(r.log.shown).toHaveLength(1); // the opt-in notification (see "the opt-in notification" below)
    r.log.shown.length = 0;
    return r;
  };

  it('shows one notification per crossing, with the item, the stage, a tag and the spec id', async () => {
    const r = await opened();
    r.clock.now = midnight;
    expect(await r.alerts.check()).toBe(2);
    expect(r.log.shown).toEqual([
      { via: 'page', title: 'Blue widget', options: { body: 'Soon. Use by ends in 7 days.', tag: 'widget-tracker:w1:main', data: { specId: 'widget-tracker' } } },
      { via: 'page', title: 'Red widget', options: { body: 'Soon. Use by ends in 7 days.', tag: 'widget-tracker:w2:main', data: { specId: 'widget-tracker' } } },
    ]);
  });

  it('does not repeat on the next check, or after a reload with the same storage', async () => {
    const r = await opened();
    r.clock.now = midnight;
    await r.alerts.check();
    expect(await r.alerts.check()).toBe(0);
    expect(r.log.shown).toHaveLength(2);
    const reloaded = rig({ permission: 'granted', now: midnight, storage: r.storage });
    await reloaded.alerts.start();
    expect(reloaded.log.shown).toEqual([]);
    expect(reloaded.alerts.state()).toBe('on');
  });

  it('announces the next stage of the same item with the same tag, so it replaces the earlier one', async () => {
    const r = await opened({ items: [blue] });
    r.clock.now = midnight;
    await r.alerts.check();
    r.clock.now = { day: '2026-11-16', minuteOfDay: 0 };
    await r.alerts.check();
    expect(r.log.shown.map((s) => s.options?.tag)).toEqual(['widget-tracker:w1:main', 'widget-tracker:w1:main']);
    expect(r.log.shown.map((s) => s.options?.body)).toEqual(['Soon. Use by ends in 7 days.', 'Urgent. Use by ends in 2 days.']);
  });

  it('announces again when an item moves to a new date and crosses again', async () => {
    const r = await opened({ items: [blue] });
    r.clock.now = midnight;
    await r.alerts.check();
    r.clock.items = [{ id: 'w1', values: { name: 'Blue widget', place: 'cold', made: '2026-11-10' } }]; // ends 11-24
    r.clock.now = { day: '2026-11-17', minuteOfDay: 0 }; // 7 days left: Soon again
    await r.alerts.check();
    expect(r.log.shown).toHaveLength(2);
  });

  it('shows what crossed while the app was closed as one summary when there are several', async () => {
    const first = await opened();
    first.alerts.stop();
    const reopened = rig({ permission: 'granted', now: later, storage: first.storage });
    await reopened.alerts.start();
    expect(reopened.log.shown).toEqual([
      {
        via: 'page',
        title: 'Widget Tracker: 2 things changed while you were away',
        options: { body: 'Blue widget (Gone), Red widget (Gone)', tag: 'widget-tracker:summary', data: { specId: 'widget-tracker' } },
      },
    ]);
    expect(reopened.memory().announced).toHaveLength(2);
    expect(reopened.memory().checked).toEqual(later);
    await reopened.alerts.check();
    expect(reopened.log.shown).toHaveLength(1);
  });

  it('shows one crossing found on opening as its own notification, not a summary', async () => {
    const first = await opened({ items: [blue] });
    first.alerts.stop();
    const reopened = rig({ permission: 'granted', now: later, storage: first.storage, items: [blue] });
    await reopened.alerts.start();
    expect(reopened.log.shown.map((s) => [s.title, s.options?.body])).toEqual([['Blue widget', 'Gone. Use by ended yesterday.']]);
  });

  it('shows several crossings of a short gap one by one, and of a long gap while open as a summary', async () => {
    const r = await opened();
    r.clock.now = midnight;
    await r.alerts.check();
    expect(r.titles()).toEqual(['Blue widget', 'Red widget']);
    r.clock.now = later; // the tab sat in the background for days
    await r.alerts.check();
    expect(r.titles().slice(2)).toEqual(['Widget Tracker: 2 things changed while you were away']);
  });

  it('shows through the service worker when one controls the page, else through new Notification', async () => {
    const controlled = await opened({ serviceWorker: 'controlled', items: [blue] });
    controlled.clock.now = midnight;
    await controlled.alerts.check();
    expect(controlled.log.shown.map((s) => [s.via, s.title])).toEqual([['sw', 'Blue widget']]);
    expect(controlled.log.shown[0]?.options?.tag).toBe('widget-tracker:w1:main');

    const free = await opened({ serviceWorker: 'free', items: [blue] });
    free.clock.now = midnight;
    await free.alerts.check();
    expect(free.log.shown.map((s) => s.via)).toEqual(['page']);

    const none = await opened({ serviceWorker: 'none', items: [blue] });
    none.clock.now = midnight;
    await none.alerts.check();
    expect(none.log.shown.map((s) => s.via)).toEqual(['page']);
  });

  it('retries a notification that failed, without repeating the ones that were shown', async () => {
    const r = await opened();
    r.log.fail.add('Red widget');
    r.clock.now = midnight;
    expect(await r.alerts.check()).toBe(1);
    expect(r.titles()).toEqual(['Blue widget']);
    expect(r.memory().checked).toEqual(lateNight); // not advanced, so the failed one is found again
    r.log.fail.clear();
    expect(await r.alerts.check()).toBe(1);
    expect(r.titles()).toEqual(['Blue widget', 'Red widget']);
    expect(r.memory().checked).toEqual(midnight);
  });

  it('retries when the service worker refuses', async () => {
    const r = await opened({ serviceWorker: 'controlled', items: [blue] });
    r.log.fail.add('Blue widget');
    r.clock.now = midnight;
    expect(await r.alerts.check()).toBe(0);
    r.log.fail.clear();
    expect(await r.alerts.check()).toBe(1);
  });

  it('runs one check at a time, so a crossing is shown once', async () => {
    const r = await opened();
    r.clock.now = midnight;
    await Promise.all([r.alerts.check(), r.alerts.check()]);
    expect(r.log.shown).toHaveLength(2);
  });

  it('drops memory of items that are gone', async () => {
    const r = await opened();
    r.clock.now = midnight;
    await r.alerts.check();
    expect(r.memory().announced.map((k) => k[0]).sort()).toEqual(['w1', 'w2']);
    r.clock.items = [blue];
    await r.alerts.check();
    expect(r.memory().announced.map((k) => k[0])).toEqual(['w1']);
  });

  it('uses the spec function when the app has one spec per item, and skips an item with none', async () => {
    const storage = memoryStorage();
    const log: string[] = [];
    const items = [blue, red];
    let now = lateNight;
    const shown: string[] = [];
    class N {
      static permission: NotificationPermission = 'granted';
      static requestPermission = async () => 'granted' as const;
      constructor(title: string) {
        shown.push(title);
      }
    }
    const alerts = createAlerts({
      spec: widget,
      specFor: (item) => {
        log.push(item.id);
        return item.id === 'w1' ? widget : undefined;
      },
      items: () => items,
      clock: () => now,
      storage,
      env: { Notification: N, serviceWorker: undefined, document: undefined, setTimer: () => 0, clearTimer: () => undefined },
    });
    await alerts.toggle();
    shown.length = 0; // the opt-in notification
    now = midnight;
    await alerts.check();
    expect(shown).toEqual(['Blue widget']);
    expect(log).toContain('w2');
  });
});

describe('createAlerts: when it checks', () => {
  it('sets the timer from the time to the next midnight, capped at 30 minutes', async () => {
    const day = rig({ permission: 'granted', now: morning });
    await day.alerts.toggle();
    expect([...day.timers.values()].map((t) => t.ms)).toEqual([CAP]);

    const night = rig({ permission: 'granted', now: { day: '2026-11-10', minuteOfDay: 1439 } });
    await night.alerts.toggle();
    expect([...night.timers.values()].map((t) => t.ms)).toEqual([MIN + 1000]);

    const short = rig({ permission: 'granted', now: morning, capMs: 5 * MIN });
    await short.alerts.toggle();
    expect([...short.timers.values()].map((t) => t.ms)).toEqual([5 * MIN]);
  });

  it('checks when the timer fires, then sets the next one, with only one pending', async () => {
    const r = rig({ permission: 'granted', now: { day: '2026-11-10', minuteOfDay: 1439 } });
    await r.alerts.toggle();
    r.log.shown.length = 0; // the opt-in notification
    r.clock.now = { day: '2026-11-11', minuteOfDay: 0 };
    await r.fireTimer();
    expect(r.titles()).toEqual(['Blue widget', 'Red widget']);
    expect([...r.timers.values()].map((t) => t.ms)).toEqual([CAP]);
  });

  it('checks when the page becomes visible, and not when it is hidden', async () => {
    const r = rig({ permission: 'granted', now: lateNight });
    await r.alerts.toggle();
    r.log.shown.length = 0; // the opt-in notification
    r.clock.now = midnight;
    r.doc.visibilityState = 'hidden';
    await r.fireVisibility();
    expect(r.log.shown).toEqual([]);
    r.doc.visibilityState = 'visible';
    await r.fireVisibility();
    expect(r.titles()).toEqual(['Blue widget', 'Red widget']);
  });

  it('does nothing, and keeps its place, while the items are not loaded', async () => {
    const r = rig({ permission: 'granted', now: lateNight });
    await r.alerts.toggle();
    r.clock.items = undefined;
    r.clock.now = midnight;
    expect(await r.alerts.check()).toBe(0);
    expect(r.memory().checked).toEqual(lateNight);
    r.clock.items = [blue, red];
    expect(await r.alerts.check()).toBe(2);
  });

  it('start() is safe to repeat: one listener, and each call runs a check', async () => {
    const r = rig({ permission: 'granted', now: lateNight });
    await r.alerts.toggle();
    r.log.shown.length = 0; // the opt-in notification
    r.clock.now = midnight;
    await r.alerts.start();
    await r.alerts.start();
    expect(r.handlers.size).toBe(1);
    expect(r.timers.size).toBe(1);
    expect(r.log.shown).toHaveLength(2);
  });

  it('stops being blocked-silent: permission revoked while open reports blocked and stops the timer', async () => {
    const r = rig({ permission: 'granted', now: lateNight });
    await r.alerts.toggle();
    r.log.shown.length = 0; // the opt-in notification
    const seen: AlertsState[] = [];
    r.alerts.subscribe((s) => seen.push(s));
    r.FakeNotification.permission = 'denied';
    r.clock.now = midnight;
    expect(await r.alerts.check()).toBe(0);
    expect(r.alerts.state()).toBe('blocked');
    expect(seen).toEqual(['blocked']);
    expect(r.timers.size).toBe(0);
    expect(r.handlers.size).toBe(0);
    expect(r.log.shown).toEqual([]);
  });

  it('stop() removes the timer and the listener, is safe twice, and start() resumes', async () => {
    const r = rig({ permission: 'granted' });
    await r.alerts.toggle();
    r.alerts.stop();
    r.alerts.stop();
    expect(r.timers.size).toBe(0);
    expect(r.handlers.size).toBe(0);
    expect(r.alerts.state()).toBe('on');
    await r.alerts.start();
    expect(r.timers.size).toBe(1);
    expect(r.handlers.size).toBe(1);
  });

  it('makes no network request', async () => {
    const fetched = vi.fn();
    vi.stubGlobal('fetch', fetched);
    try {
      const r = rig({ permission: 'default', answer: 'granted', serviceWorker: 'controlled', now: lateNight });
      await r.alerts.toggle();
      r.clock.now = later;
      await r.alerts.check();
      await r.alerts.toggle();
      expect(fetched).not.toHaveBeenCalled();
      expect(r.storage.data.has(alertsKey('widget-tracker'))).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('createAlerts: the opt-in notification', () => {
  const tag = 'widget-tracker:opt-in';
  const data = { specId: 'widget-tracker' };

  it('shows one notification for the most urgent live item when a granted prompt turns warnings on', async () => {
    const old: AlertItem = { id: 'w0', values: { name: 'Old widget', place: 'cold', made: '2026-11-01' } }; // ends 11-15
    const r = rig({ permission: 'default', answer: 'granted', items: [blue, old], now: morning });
    expect(await r.alerts.toggle()).toBe('on');
    expect(r.log.shown).toEqual([{ via: 'page', title: 'Old widget', options: { body: 'Soon. Use by ends in 5 days.', tag, data } }]);
  });

  it('shows it when permission was already granted', async () => {
    const r = rig({ permission: 'granted', now: morning });
    await r.alerts.toggle();
    expect(r.log.asked).toBe(0);
    expect(r.log.shown).toHaveLength(1);
    expect(r.log.shown[0]).toMatchObject({ title: 'Blue widget', options: { body: 'Fresh. Use by ends in 8 days.', tag } });
  });

  it('uses the stage label and the lifespan end word, and drops a label the end word makes redundant', async () => {
    const first = widget.lifespans[0] as (typeof widget.lifespans)[number];
    const due = { ...widget, lifespans: [{ ...first, endWord: 'Due' }] };
    const r = rig({ permission: 'granted', items: [blue], now: { day: '2026-11-16', minuteOfDay: 600 } });
    const alerts = createAlerts({ spec: due, items: () => [blue], clock: () => r.clock.now, storage: memoryStorage(), env: r.env });
    await alerts.toggle();
    expect(r.log.shown.map((s) => [s.title, s.options?.body])).toEqual([['Blue widget', 'Urgent. Due in 2 days.']]);
  });

  it('shows the most recently dead item when everything is dead', async () => {
    const old: AlertItem = { id: 'w0', values: { name: 'Old widget', place: 'cold', made: '2026-11-01' } };
    const r = rig({ permission: 'granted', items: [old, blue], now: { day: '2026-11-20', minuteOfDay: 600 } });
    await r.alerts.toggle();
    expect(r.log.shown.map((s) => [s.title, s.options?.body])).toEqual([['Blue widget', 'Gone. Use by ended 2 days ago.']]);
  });

  it('says warnings are on and nothing is due yet when there are no items, or they are not loaded', async () => {
    for (const items of [[], undefined]) {
      const r = rig({ permission: 'granted', items, now: morning });
      expect(await r.alerts.toggle()).toBe('on');
      expect(r.log.shown).toEqual([{ via: 'page', title: 'Warnings on', options: { body: 'Nothing is due yet.', tag, data } }]);
    }
  });

  it('goes through the service worker when one controls the page', async () => {
    const r = rig({ permission: 'granted', serviceWorker: 'controlled', now: morning });
    await r.alerts.toggle();
    expect(r.log.shown.map((s) => [s.via, s.title])).toEqual([['sw', 'Blue widget']]);
  });

  it('shows nothing when the prompt is dismissed or denied, when the choice cannot be saved, or when turning off', async () => {
    for (const answer of ['default', 'denied'] as const) {
      const r = rig({ permission: 'default', answer, now: morning });
      await r.alerts.toggle();
      expect(r.log.shown).toEqual([]);
    }
    const storage = memoryStorage();
    storage.failWrites = true;
    const unsaved = rig({ permission: 'granted', storage, now: morning });
    await unsaved.alerts.toggle();
    expect(unsaved.log.shown).toEqual([]);
    const r = rig({ permission: 'granted', now: morning });
    await r.alerts.toggle();
    r.log.shown.length = 0;
    await r.alerts.toggle();
    expect(r.log.shown).toEqual([]);
  });

  it('is not shown by start(), check() or a reload', async () => {
    const r = rig({ permission: 'granted', now: morning });
    await r.alerts.toggle();
    expect(r.log.shown).toHaveLength(1);
    await r.alerts.start();
    await r.alerts.check();
    expect(r.log.shown).toHaveLength(1);
    const reloaded = rig({ permission: 'granted', now: morning, storage: r.storage });
    await reloaded.alerts.start();
    await reloaded.alerts.check();
    expect(reloaded.log.shown).toEqual([]);
  });

  it('leaves announced and checked alone, and the later behaviour as it was', async () => {
    const r = rig({ permission: 'granted', now: lateNight });
    await r.alerts.toggle();
    expect(r.log.shown).toHaveLength(1);
    expect(r.memory()).toEqual({ v: 1, on: true, checked: lateNight, announced: [] });
    r.clock.now = midnight;
    expect(await r.alerts.check()).toBe(2);
    expect(r.log.shown.slice(1).map((s) => s.options?.tag)).toEqual(['widget-tracker:w1:main', 'widget-tracker:w2:main']);
    expect(await r.alerts.check()).toBe(0);
    expect(r.log.shown).toHaveLength(3);
  });

  it('stays on, and changes nothing else, when showing it fails', async () => {
    const r = rig({ permission: 'granted', now: morning });
    r.log.fail.add('Blue widget');
    expect(await r.alerts.toggle()).toBe('on');
    expect(r.log.shown).toEqual([]);
    expect(r.memory()).toEqual({ v: 1, on: true, checked: morning, announced: [] });
    expect(r.timers.size).toBe(1);
  });
});
