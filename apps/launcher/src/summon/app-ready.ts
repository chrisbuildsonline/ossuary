// Tells the ritual when the app in the frame has drawn its samples (a burning candle, a ghost, a glass of sand on each card),
// so the finale can grow the real app and never a wireframe (requirement 40). The app is the same origin as this page, so its
// document can be read. Both functions take their clock as an argument and read nothing global.

/** Every element matching `selector` in `root` and in every open shadow root below it. */
function deepAll(root: ParentNode, selector: string): Element[] {
  const found: Element[] = [...root.querySelectorAll(selector)];
  const hosts = root.querySelectorAll('*');
  for (const host of hosts) {
    const inner = host.shadowRoot;
    if (inner) found.push(...deepAll(inner, selector));
  }
  return found;
}

/** Whether a motif element has drawn: its own shadow root holds an svg. */
const motifDrawn = (decay: Element): boolean => (decay.shadowRoot ? deepAll(decay.shadowRoot, 'svg').length > 0 : false);

/**
 * True when the document has at least one `oss-item` and every one of them has an `oss-decay` that has drawn its svg.
 * No items yet, or a motif not drawn yet, is not ready. Looks through open shadow roots at any depth.
 */
export function appDrawn(doc: Document): boolean {
  const items = deepAll(doc, 'oss-item');
  if (items.length === 0) return false;
  return items.every((item) => {
    const decays = item.shadowRoot ? deepAll(item.shadowRoot, 'oss-decay') : [];
    return decays.length > 0 && decays.every(motifDrawn);
  });
}

export interface WaitDeps {
  sleep(ms: number): Promise<void>;
  /** Milliseconds on any steady clock; only differences are used. */
  now(): number;
  /** How often to look, in ms. Default 50. */
  interval?: number;
  /** How long to wait before going on without it, in ms. Default 4000. */
  ceiling?: number;
}

/**
 * Resolves true when the frame's app has drawn its samples, or false when `ceiling` ms went by first (the ritual goes on
 * either way, so a frame that never draws cannot hold it). A document that cannot be read counts as ready.
 */
export async function waitForApp(iframe: HTMLIFrameElement, deps: WaitDeps): Promise<boolean> {
  const interval = deps.interval ?? 50;
  const ceiling = deps.ceiling ?? 4000;
  const start = deps.now();
  const drawn = (): boolean => {
    try {
      const doc = iframe.contentDocument;
      return doc === null ? true : appDrawn(doc);
    } catch {
      return true;
    }
  };
  if (drawn()) return true;
  while (deps.now() - start < ceiling) {
    await deps.sleep(interval);
    if (drawn()) return true;
  }
  return false;
}
