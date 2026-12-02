// Seam: the photo migration, run from a terminal as `npm run migrate-photos -- --from <folder>` starts it, against the
// database MONGODB_URI names. What it did comes out on standard output; a photo the database points at but doesn't
// have, and a refusal, on standard error with exit code 1. What the migration itself imports, skips and finds is
// checked once, at its own seam (tests/migrations/); these tests check only what the command line adds to it.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MongoClient } from 'mongodb';
import { describe, expect, inject, it, onTestFinished } from 'vitest';
import { testImage } from '../support/images.ts';
import { BACKEND_DIR, nodeArgs } from '../support/source-process.ts';

interface Run {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/** A database of the test's own on the in-memory MongoDB, by its URI, dropped when the test ends. */
async function freshDatabaseUri(): Promise<{ uri: string; client: MongoClient }> {
  const uri = `${inject('mongoUri')}migrate-test-${randomUUID()}`;
  const client = await new MongoClient(uri).connect();
  onTestFinished(async () => {
    await client.db().dropDatabase();
    await client.close();
  });
  return { uri, client };
}

/** An empty folder of the test's own, removed with everything in it when the test ends. */
function freshFolder(): string {
  const folder = mkdtempSync(join(tmpdir(), 'oscar-photos-'));
  onTestFinished(() => rm(folder, { recursive: true, force: true, maxRetries: 10 }));
  return folder;
}

/**
 * Runs the migration script with `args`, and MONGODB_URI as given (never one a developer may have exported). From the
 * backend's folder, but without its .env: Node reads one only when told to, and `npm run` tells it, not this test.
 */
function runMigration(args: readonly string[], mongoUri?: string): Promise<Run> {
  const { MONGODB_URI: _ignored, ...inherited } = process.env;
  const env = mongoUri === undefined ? inherited : { ...inherited, MONGODB_URI: mongoUri };
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [...nodeArgs('src/scripts/migrate-photos.ts'), ...args], { cwd: BACKEND_DIR, env });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('error', reject);
    child.on('close', (status) => resolve({ status, stdout, stderr }));
  });
}

const PHOTO = '3f2a9c1e-7b4d-4c2a-9e1f-0a1b2c3d4e5f.webp';

describe('npm run migrate-photos', () => {
  it('imports the folder, says what it imported, and on a second run what it skipped', async () => {
    const { uri, client } = await freshDatabaseUri();
    const folder = freshFolder();
    writeFileSync(join(folder, PHOTO), await testImage({ width: 20, height: 20, format: 'webp' }));

    const first = await runMigration(['--from', folder], uri);
    const second = await runMigration(['--from', folder], uri);

    expect(first.status).toBe(0);
    expect(first.stdout).toContain(`Imported ${PHOTO}`);
    expect(first.stdout).toContain('Imported 1 photo(s), skipped 0.');
    expect(await client.db().collection('photos').countDocuments()).toBe(1);
    expect(second.status).toBe(0);
    expect(second.stdout).toContain(`Skipped ${PHOTO}: already in the database`);
    expect(second.stdout).toContain('Imported 0 photo(s), skipped 1.');
  }, 20_000);

  it('stops with exit code 1 when a photo the database points at is not there, naming it and what uses it', async () => {
    const { uri, client } = await freshDatabaseUri();
    await client.db().collection<{ _id: string; slug: string; photo: object }>('cocktails').insertOne({
      _id: 'c1',
      slug: 'tarator',
      photo: { file: PHOTO, width: 20, height: 20, alt: { bg: 'а', en: 'a' } },
    });

    const run = await runMigration(['--from', freshFolder()], uri);

    expect(run.status).toBe(1);
    expect(run.stderr).toContain(`${PHOTO}, used by the cocktail "tarator"`);
  }, 20_000);

  it('stops with exit code 1 and its usage without --from', async () => {
    const run = await runMigration([], 'mongodb://127.0.0.1:1/oscar');

    expect(run.status).toBe(1);
    expect(run.stderr).toContain('Usage: npm run migrate-photos -- --from <folder>');
  }, 20_000);

  it('stops with exit code 1 when the folder is not there', async () => {
    const missing = join(freshFolder(), 'not-there');

    const run = await runMigration(['--from', missing], 'mongodb://127.0.0.1:1/oscar');

    expect(run.status).toBe(1);
    expect(run.stderr).toContain(`There is no folder "${missing}"`);
  }, 20_000);

  it('stops with exit code 1 and names MONGODB_URI when it is not set', async () => {
    const run = await runMigration(['--from', freshFolder()]);

    expect(run.status).toBe(1);
    expect(run.stderr).toContain('MONGODB_URI is required');
    expect(run.stderr, 'a configuration problem is reported without a stack trace').not.toMatch(/^\s+at /m);
  }, 20_000);
});
