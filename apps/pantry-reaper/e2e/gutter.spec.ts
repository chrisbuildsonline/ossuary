// The gutter (design/DESIGN.md section 5): an item that dies while the app is closed takes its last breath on the next
// open, once, and under reduced motion is drawn as a ghost straight away. At 1280 and 390 px.
import { fileURLToPath } from 'node:url';
import { gutterSpecs } from '@ossuary/core/testing/haunt';

// Three days on, the chicken bought yesterday has died.
gutterSpecs('pantry-reaper', 3, fileURLToPath(new URL('../../../.backups/shots/haunt/', import.meta.url)));
