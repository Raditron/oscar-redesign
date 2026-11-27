import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vitest/config';

/**
 * Keeps one copy of Vitest in a run. On Windows, Node loads Vitest's entry under the spelling of the working
 * directory: a shell that starts in `c:\...` (lower-case drive) gives `c:/...` URLs, while Vite resolves the
 * `import 'vitest'` of a test file to `C:/...`. Node's module cache is keyed by URL, so the test file then gets a
 * second Vitest whose runner was never started, and every file fails at load ("failed to find the current suite").
 * Resolving `vitest` to the spelling the entry was loaded under makes the test file share the running copy.
 * Without the file (another install layout), nothing changes.
 */
const vitestEntry = join(process.cwd(), 'node_modules', 'vitest', 'dist', 'index.js');
const SINGLE_VITEST_COPY = {
  alias: existsSync(vitestEntry) ? [{ find: /^vitest$/, replacement: vitestEntry }] : [],
};

export default defineConfig({
  resolve: SINGLE_VITEST_COPY,
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/support/global-setup.ts'],
  },
});
