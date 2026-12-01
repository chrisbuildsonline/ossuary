// The launcher opens in the crypt, so the browser chrome around it is the crypt canvas, not a light bar over a dark page.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const tokens = readFileSync(new URL('../../../packages/ossuary-core/src/ui/tokens.css', import.meta.url), 'utf8');
const cryptCanvas = /--canvas:\s*(#[0-9a-f]{6})/i.exec(tokens)?.[1];

describe('launcher head', () => {
  it('sets theme-color to the crypt canvas', () => {
    expect(cryptCanvas).toBe('#0d0f14');
    expect(html).toContain(`<meta name="theme-color" content="${cryptCanvas}" />`);
  });
});
