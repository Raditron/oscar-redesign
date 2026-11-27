// Seam: the environment, as the backend reads it at startup, and the photos folder it names. An environment is
// either refused, with a message that names every variable to fix, or accepted. The message is the one main.ts
// prints, so refusals are checked here through loadConfig (and checkPhotosDir), without starting a process for every
// case. What an accepted value then does is checked on the running backend (the CORS tests, the startup test), never
// by reading the Config that loadConfig returns.
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { describe, expect, it, onTestFinished } from 'vitest';
import { checkPhotosDir, ConfigError, loadConfig } from '../../src/config.ts';
import { freshPhotosFolder } from '../support/test-backend.ts';
import { VALID_ENV, envWithout } from '../support/valid-env.ts';

const REQUIRED = Object.keys(VALID_ENV);

/** The message loadConfig refuses `env` with. Fails the test if it accepts it. */
function refusal(env: Readonly<Record<string, string | undefined>>): string {
  try {
    loadConfig(env);
  } catch (error) {
    if (error instanceof ConfigError) return error.message;
    throw error;
  }
  throw new Error('expected the environment to be refused, but it was accepted');
}

/** The variables a refusal names: one problem per line after the first, each line starting with its variable. */
const refusedVariables = (message: string) => message.split('\n').slice(1).map((line) => line.trim().split(' ')[0]);

describe('loadConfig', () => {
  it.each(REQUIRED)('refuses an environment without %s, naming it', (name) => {
    expect(refusal(envWithout(name))).toContain(`${name} is required`);
  });

  it.each(REQUIRED)('treats an empty %s as missing', (name) => {
    expect(refusal({ ...VALID_ENV, [name]: '' })).toContain(`${name} is required`);
  });

  it.each([
    ['PORT', 'abc'],
    ['PORT', '0'],
    ['PORT', '65536'],
    ['PORT', '3000.5'],
    ['MONGODB_URI', 'http://localhost:27017/oscar'],
    ['MONGODB_URI', 'mongodb://localhost:27017'], // no database name: the driver would quietly use "test"
    ['MONGODB_URI', 'mongodb://localhost:27017/'],
    ['JWT_SECRET', 'x'.repeat(31)],
    ['ADMIN_PASSWORD_HASH', 'correct horse battery staple'],
    ['CORS_ORIGINS', 'oscarclubsofia.com'],
    ['CORS_ORIGINS', 'https://oscarclubsofia.com/'],
    ['CORS_ORIGINS', 'https://oscarclubsofia.com/menu'],
    ['CORS_ORIGINS', 'https://OscarClubSofia.com'], // browsers send the host in lower case, so this never matches
    ['CORS_ORIGINS', '*'],
    ['CORS_ORIGINS', ' , '],
    ['CORS_ALLOW_LOCALHOST', 'yes'],
    ['TRUST_PROXY_HOPS', 'true'], // Express would read this as "trust every address", which lets a client choose its own
    ['TRUST_PROXY_HOPS', '-1'],
    ['TRUST_PROXY_HOPS', '1.5'],
  ])('refuses a malformed %s (%s), naming it', (name, value) => {
    expect(refusedVariables(refusal({ ...VALID_ENV, [name]: value }))).toEqual([name]);
  });

  it.each([
    ['http://localhost:4173', undefined],
    ['https://oscarclubsofia.com,http://127.0.0.1:5173', undefined],
    ['http://localhost:4173', 'true'],
  ])(
    'refuses the local address in CORS_ORIGINS=%s (CORS_ALLOW_LOCALHOST=%s) and names the switch that allows it',
    (origins, allowLocalhost) => {
      // Only the development switch, off unless set, may allow localhost: never a line in the production origin list.
      const message = refusal({ ...VALID_ENV, CORS_ORIGINS: origins, CORS_ALLOW_LOCALHOST: allowLocalhost });

      expect(refusedVariables(message)).toEqual(['CORS_ORIGINS']);
      expect(message).toContain('CORS_ALLOW_LOCALHOST=true');
    },
  );

  it.each([
    ['MONGODB_URI', 'mongodb://localhost:27017/oscar'],
    ['MONGODB_URI', 'mongodb://user:pass@db1.example.com:27017,db2.example.com:27017/oscar?replicaSet=rs0'],
    ['MONGODB_URI', 'mongodb+srv://user:pass@cluster0.example.mongodb.net/oscar?retryWrites=true&w=majority'],
    ['JWT_SECRET', 'x'.repeat(32)], // the shortest secret allowed
  ])('accepts %s=%s', (name, value) => {
    expect(() => loadConfig({ ...VALID_ENV, [name]: value })).not.toThrow();
  });

  it('lists every problem at once, so one deploy shows everything to fix', () => {
    const refused = refusedVariables(refusal({ PORT: 'abc', CORS_ORIGINS: '*' }));

    expect(new Set(refused)).toEqual(new Set(REQUIRED));
  });

  it('never repeats a secret value in its message', () => {
    const message = refusal({
      ...VALID_ENV,
      MONGODB_URI: 'http://admin:mongo-password-1@db.example.com/oscar',
      JWT_SECRET: 'short-jwt-secret',
      ADMIN_PASSWORD_HASH: 'plain-admin-password',
    });

    expect(refusedVariables(message)).toEqual(['MONGODB_URI', 'JWT_SECRET', 'ADMIN_PASSWORD_HASH']);
    for (const secret of ['mongo-password-1', 'short-jwt-secret', 'plain-admin-password']) expect(message).not.toContain(secret);
  });
});

// Root may write anywhere, whatever a folder's permissions say, so no folder is unwritable to it outside Windows.
const RUNS_AS_ROOT = process.platform !== 'win32' && process.getuid?.() === 0;

describe('checkPhotosDir', () => {
  // main.ts runs it right after loadConfig and prints its ConfigError as it is, like loadConfig's. Starting a process
  // on a missing folder is checked in startup.test.ts; the other folders it refuses are checked here, without one.

  /** The message checkPhotosDir refuses PHOTOS_DIR=`path` with. Fails the test if it accepts the folder. */
  async function photosDirRefusal(path: string): Promise<string> {
    const outcome = await checkPhotosDir(loadConfig({ ...VALID_ENV, PHOTOS_DIR: path })).then(
      () => new Error('expected PHOTOS_DIR to be refused, but it was accepted'),
      (error: unknown) => error,
    );
    if (outcome instanceof ConfigError) return outcome.message;
    throw outcome;
  }

  it('refuses a path that is a file, not a folder, naming PHOTOS_DIR', async () => {
    const file = join(freshPhotosFolder(), 'photos');
    writeFileSync(file, '');

    expect(await photosDirRefusal(file)).toContain(`PHOTOS_DIR has "${file}", which is not a folder the backend can write to`);
  });

  it.skipIf(RUNS_AS_ROOT)('refuses a folder the backend can’t write to, naming PHOTOS_DIR', async () => {
    const folder = unwritableFolder();

    expect(await photosDirRefusal(folder)).toContain(`PHOTOS_DIR has "${folder}", which is not a folder the backend can write to`);
  });

  it('accepts a folder it can write to, and leaves nothing behind in it', async () => {
    const folder = freshPhotosFolder();

    await checkPhotosDir(loadConfig({ ...VALID_ENV, PHOTOS_DIR: folder }));

    expect(readdirSync(folder)).toEqual([]);
  });
});

/**
 * An empty folder this process can read but not add files to, removed when the test ends. On Windows, a rule on the
 * folder denies this user writing to it (icacls); elsewhere its write permission is taken away (chmod).
 */
function unwritableFolder(): string {
  const folder = mkdtempSync(join(tmpdir(), 'oscar-photos-unwritable-'));
  if (process.platform === 'win32') {
    const system32 = join(process.env['SystemRoot'] ?? 'C:\\Windows', 'System32');
    // whoami's CSV line is "domain\user","S-1-5-…": the user's SID, which icacls takes with a leading *.
    const whoami = execFileSync(join(system32, 'whoami.exe'), ['/user', '/fo', 'csv', '/nh'], { encoding: 'utf8' });
    const sid = whoami.trim().split(',')[1]!.replaceAll('"', '');
    const icacls = (...args: string[]) => execFileSync(join(system32, 'icacls.exe'), [folder, ...args], { stdio: 'ignore' });
    // WD: create files in it; AD: create folders in it.
    icacls('/deny', `*${sid}:(WD,AD)`);
    onTestFinished(() => {
      icacls('/remove:d', `*${sid}`);
      rmSync(folder, { recursive: true, force: true });
    });
  } else {
    chmodSync(folder, 0o555);
    onTestFinished(() => {
      chmodSync(folder, 0o755);
      rmSync(folder, { recursive: true, force: true });
    });
  }
  return folder;
}

describe('.env.example', () => {
  it('lists every environment variable, and its placeholder secrets are refused, so a copy of it can never run as it is', () => {
    const example = parseEnv(readFileSync(new URL('../../.env.example', import.meta.url), 'utf8'));

    expect(refusedVariables(refusal(example))).toEqual(['JWT_SECRET', 'ADMIN_PASSWORD_HASH']);
  });
});
