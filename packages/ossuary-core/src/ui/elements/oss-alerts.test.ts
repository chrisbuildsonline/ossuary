// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Alerts } from '../../alerts/runner';
import type { AlertsState } from '../../alerts/types';
import { glyph, glyphNames } from '../glyphs';
import { ALERTS_LIMITS, OssAlerts } from './oss-alerts';
import './oss-shell';
import type { OssShell } from './oss-shell';
import { widget } from '../../testing/ui-fixtures';

afterEach(() => {
  document.body.replaceChildren();
});

/** An Alerts that records what the element asks of it and never touches a browser. */
function fakeAlerts(initial: AlertsState, answer?: AlertsState) {
  let state = initial;
  const subs = new Set<(s: AlertsState) => void>();
  const set = (s: AlertsState) => {
    state = s;
    for (const fn of [...subs]) fn(s);
  };
  const toggle = vi.fn(async () => {
    if (state === 'unsupported' || state === 'blocked') return state;
    set(answer ?? (state === 'on' ? 'off' : 'on'));
    return state;
  });
  const alerts: Alerts = {
    state: () => state,
    toggle,
    start: vi.fn(async () => undefined),
    check: vi.fn(async () => 0),
    subscribe: (fn) => {
      subs.add(fn);
      return () => void subs.delete(fn);
    },
    stop: vi.fn(),
  };
  return { alerts, toggle, set, subs };
}

function mount(initial: AlertsState, answer?: AlertsState) {
  const fake = fakeAlerts(initial, answer);
  const el = document.createElement('oss-alerts') as OssAlerts;
  el.alerts = fake.alerts;
  document.body.append(el);
  return { ...fake, el };
}

const shadow = (el: Element) => el.shadowRoot as ShadowRoot;
const button = (el: Element) => shadow(el).querySelector('button') as HTMLButtonElement;
const word = (el: Element) => shadow(el).querySelector('.word')?.textContent;
const panel = (el: Element) => shadow(el).querySelector('.panel') as HTMLElement;
const flush = async () => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};

describe('oss-alerts', () => {
  it.each([
    ['off', 'Warn me', false],
    ['on', 'Warnings on', false],
    ['blocked', 'Warnings blocked', true],
    ['unsupported', 'Warnings unavailable', true],
  ] as const)('says %s in words: "%s"', (state, words, disabled) => {
    const { el } = mount(state);
    expect(word(el)).toBe(words);
    expect(button(el).getAttribute('aria-disabled')).toBe(disabled ? 'true' : null);
    expect(button(el).type).toBe('button');
  });

  it('draws a bell that assistive technology skips', () => {
    expect(glyphNames).toContain('bell');
    expect(glyph('bell')).toContain('aria-hidden="true"');
    const { el } = mount('off');
    expect(button(el).querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('asks for nothing when it is created or shown', () => {
    const { toggle } = mount('off');
    expect(toggle).not.toHaveBeenCalled();
  });

  it('turns on with one press, says so, and tells the page what changed', async () => {
    const { el, toggle } = mount('off');
    const heard: unknown[] = [];
    document.body.addEventListener('oss-alerts', (e) => heard.push((e as CustomEvent).detail));
    button(el).click();
    await flush();
    expect(toggle).toHaveBeenCalledTimes(1);
    expect(word(el)).toBe('Warnings on');
    expect(heard).toEqual([{ state: 'on' }]);
    expect(panel(el).hasAttribute('data-open')).toBe(true);
  });

  it('turns off with the next press', async () => {
    const { el } = mount('on');
    const heard: unknown[] = [];
    el.addEventListener('oss-alerts', (e) => heard.push((e as CustomEvent).detail));
    button(el).click();
    await flush();
    expect(word(el)).toBe('Warn me');
    expect(heard).toEqual([{ state: 'off' }]);
  });

  it('reports a denied prompt as blocked', async () => {
    const { el } = mount('off', 'blocked');
    const heard: unknown[] = [];
    el.addEventListener('oss-alerts', (e) => heard.push((e as CustomEvent).detail));
    button(el).click();
    await flush();
    expect(heard).toEqual([{ state: 'blocked' }]);
    expect(word(el)).toBe('Warnings blocked');
    expect(button(el).getAttribute('aria-disabled')).toBe('true');
  });

  it('sends no event when a press changes nothing (the prompt was dismissed)', async () => {
    const { el } = mount('off', 'off');
    const heard: unknown[] = [];
    el.addEventListener('oss-alerts', (e) => heard.push((e as CustomEvent).detail));
    button(el).click();
    await flush();
    expect(heard).toEqual([]);
  });

  it.each(['blocked', 'unsupported'] as const)('does nothing but explain when %s', async (state) => {
    const { el, toggle } = mount(state);
    const heard: unknown[] = [];
    el.addEventListener('oss-alerts', (e) => heard.push((e as CustomEvent).detail));
    button(el).click();
    await flush();
    expect(toggle).not.toHaveBeenCalled();
    expect(heard).toEqual([]);
    expect(panel(el).hasAttribute('data-open')).toBe(true);
  });

  it('puts the state in words and the honest limits in a hint the button points to', () => {
    const texts = (state: AlertsState) => {
      const { el } = mount(state);
      const hint = panel(el);
      expect(button(el).getAttribute('aria-describedby')).toBe(hint.id);
      expect(hint.id).not.toBe('');
      expect(hint.getAttribute('role')).toBeNull();
      expect(hint.getAttribute('aria-live')).toBeNull();
      return Array.from(hint.querySelectorAll('p')).map((p) => p.textContent);
    };
    expect(ALERTS_LIMITS).toBe(
      'Works while the app is open in a tab or an app window. When it is closed nothing is sent, and the next open catches up. For a warning while it is closed, use Add to calendar.',
    );
    expect(texts('off')).toEqual(['Warnings are off.', ALERTS_LIMITS]);
    expect(texts('on')).toEqual(['Warnings are on.', ALERTS_LIMITS]);
    expect(texts('blocked')).toEqual(['Blocked in browser settings.', ALERTS_LIMITS]);
    expect(texts('unsupported')).toEqual(['This browser has no notifications.', ALERTS_LIMITS]);
  });

  it('closes the opened hint on Escape and when the page is pressed elsewhere', async () => {
    const { el } = mount('off');
    button(el).click();
    await flush();
    expect(panel(el).hasAttribute('data-open')).toBe(true);
    button(el).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
    expect(panel(el).hasAttribute('data-open')).toBe(false);
    button(el).click();
    await flush();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true, composed: true }));
    expect(panel(el).hasAttribute('data-open')).toBe(false);
  });

  it('follows a state change it did not cause, such as permission taken away', () => {
    const { el, set } = mount('on');
    set('blocked');
    expect(word(el)).toBe('Warnings blocked');
    expect(button(el).getAttribute('aria-disabled')).toBe('true');
  });

  it('stops listening when it leaves the page', () => {
    const { el, subs } = mount('on');
    expect(subs.size).toBe(1);
    el.remove();
    expect(subs.size).toBe(0);
  });

  it('keeps focus on its button when it redraws', async () => {
    const { el } = mount('off');
    button(el).focus();
    button(el).click();
    await flush();
    expect(shadow(el).activeElement).toBe(button(el));
  });

  it('draws nothing without an alerts object, and no live region ever', () => {
    const el = document.createElement('oss-alerts');
    document.body.append(el);
    expect(shadow(el).querySelector('button')).toBeNull();
    const { el: live } = mount('off');
    expect(shadow(live).querySelector('[aria-live], [role="status"], [role="alert"]')).toBeNull();
  });

  it('is a 44px target that uses tokens only, with no motion of its own', () => {
    const css = OssAlerts.styles;
    expect(css).toMatch(/height:\s*44px/);
    expect(css).toMatch(/min-width:\s*44px/);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/rgb\(|hsl\(/);
    expect(css).not.toMatch(/\d(ms|s)\b/);
    expect(css).not.toMatch(/@keyframes|animation/);
  });

  it('sits in the shell top bar, in the actions slot, before the theme toggle', () => {
    const shell = document.createElement('oss-shell') as OssShell;
    shell.spec = widget;
    const el = document.createElement('oss-alerts') as OssAlerts;
    el.setAttribute('slot', 'actions');
    el.alerts = fakeAlerts('off').alerts;
    shell.append(el);
    document.body.append(shell);
    const actions = Array.from(shell.shadowRoot?.querySelector('.top .actions')?.children ?? []);
    expect(actions[0]?.tagName).toBe('SLOT');
    expect(actions[0]?.getAttribute('name')).toBe('actions');
    expect(actions[1]?.tagName.toLowerCase()).toBe('oss-mode-toggle');
    expect(el.closest('oss-shell')).toBe(shell);
  });
});
