// The entry the build turns into summoned-sw.js. The build step in vite.config.ts replaces __PRECACHE__ with the list of files
// that summoned.html loads. A classic script: no imports or exports are left in the built file.
import type { Precache } from '../../../../packages/ossuary-core/src/pwa/precache.ts';
import type { WorkerScope } from '../../../../packages/ossuary-core/src/pwa/worker.ts';
import { startSummonedWorker } from './summoned-worker';

declare const __PRECACHE__: Precache;
startSummonedWorker(self as unknown as WorkerScope, __PRECACHE__);
