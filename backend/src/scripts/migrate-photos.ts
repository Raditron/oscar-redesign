// `npm run migrate-photos -- --from <folder>`: copies every photo of the folder the backend used to keep them in
// (PHOTOS_DIR, before #51) into the database's `photos` collection, under the same names, then says what it imported
// and skipped, and checks the database: a photo something points at that isn't there, and one nothing points at. See
// src/migrations/photos-from-folder.ts. It talks to the database named by MONGODB_URI, read from the environment or
// from backend/.env; the backend need not be running. It can be run again: it skips every photo already there.
//
// Exit code 0 when every photo the database points at is there; 1 when one is missing, or the command can't run.
//
// Like main.ts, this sits outside the four layers: a tool run by hand.
import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { MongoClient } from 'mongodb';
import { ConfigError, loadMongoUri } from '../config.ts';
import { migratePhotos, type MigrationReport } from '../migrations/photos-from-folder.ts';

const USAGE = `Usage: npm run migrate-photos -- --from <folder>
  --from  the photos folder to import, the one PHOTOS_DIR named, e.g. ./photos
The database is the one MONGODB_URI names, in the environment or in backend/.env.`;

async function main(): Promise<number> {
  const folder = readFolder();
  if (folder === undefined) {
    console.error(USAGE);
    return 1;
  }
  if (!(await isFolder(folder))) {
    console.error(`There is no folder "${folder}" to import photos from.`);
    return 1;
  }
  let mongoUri: string;
  try {
    mongoUri = loadMongoUri(process.env);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    console.error(error.message);
    return 1;
  }

  const client = await new MongoClient(mongoUri).connect();
  try {
    const report = await migratePhotos({ db: client.db(), folder });
    for (const line of described(report)) console.log(line);
    for (const line of warnings(report)) console.error(line);
    return report.missing.length === 0 ? 0 : 1;
  } finally {
    await client.close();
  }
}

/** The folder named by --from, made absolute, or undefined when it is missing or the command line isn't understood. */
function readFolder(): string | undefined {
  try {
    const { values } = parseArgs({ options: { from: { type: 'string' } } });
    return values.from === undefined || values.from === '' ? undefined : resolve(values.from);
  } catch {
    return undefined;
  }
}

async function isFolder(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

/** What the migration did, for standard output: one line per file, then the totals. */
function described({ imported, skipped, unused }: MigrationReport): string[] {
  return [
    ...imported.map((file) => `Imported ${file}`),
    ...skipped.map(({ file, reason }) => `Skipped ${file}: ${reason}`),
    `Imported ${imported.length} photo(s), skipped ${skipped.length}.`,
    ...(unused.length === 0
      ? []
      : [`${unused.length} photo(s) in the database are used by nothing; they can be removed by hand: ${unused.join(', ')}`]),
  ];
}

/** What needs looking at, for standard error: each photo the database points at that it doesn't have. */
function warnings({ missing }: MigrationReport): string[] {
  if (missing.length === 0) return [];
  return [
    `${missing.length} photo(s) the database points at are not there, and the site shows them broken:`,
    ...missing.map(({ file, usedBy }) => `  ${file}, used by ${usedBy}`),
    'Import them from another copy of the folder, or upload a new photo for each in the admin panel.',
  ];
}

process.exitCode = await main();
