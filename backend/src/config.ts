// The backend's env config, read from environment variables once at startup and checked before anything else runs.
// A missing or malformed value stops the process with a message naming the variable, so a misconfiguration fails
// at deploy time instead of quietly at runtime. Every variable is described in .env.example.
//
// This file sits outside the four layers (see ARCHITECTURE.md): only main.ts calls loadConfig, and the composition
// root hands each part of the Config to the object that needs it.
import { randomUUID } from 'node:crypto';
import { rm, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { isLocalhost, type CorsOptions } from './interface/http/cors.ts';

export interface Config {
  readonly port: number;
  /** The MongoDB connection string, including the database name. */
  readonly mongoUri: string;
  readonly auth: {
    /** Signs and verifies admin session tokens. */
    readonly jwtSecret: string;
    /** The bcrypt hash of the one shared admin password (never the password itself). */
    readonly adminPasswordHash: string;
  };
  /** The browser origins allowed to call the API (the site's own addresses), and the development switch. */
  readonly cors: CorsOptions;
  /** How many reverse proxies stand between the internet and the backend, to find each client's own IP address. */
  readonly trustProxyHops: number;
  /**
   * The folder photos are kept in (Cocktails' photos, Special nights' Banners), as an absolute path. It must outlive
   * deploys: see checkPhotosDir.
   */
  readonly photosDir: string;
}

/** The environment cannot run the backend. The message lists every problem, one per line, each naming its variable. */
export class ConfigError extends Error {
  override readonly name = 'ConfigError';
}

// Messages never repeat the value they reject: several of these variables hold secrets, and the message ends up in
// deploy logs. There are two exceptions, neither of them secret: CORS origins, which are public and the bad one hard
// to spot otherwise, and the PHOTOS_DIR folder checkPhotosDir refuses, a path that shows where the disk isn't mounted.

// An unset variable and an empty one (`JWT_SECRET=` in a .env file) are the same mistake.
const required = () => z.string({ error: 'is required' }).min(1, { error: 'is required', abort: true });

const PORT_RULE = 'must be a whole number from 1 to 65535';
const port = required()
  .regex(/^\d+$/, { error: PORT_RULE })
  .transform(Number)
  .refine((value) => value >= 1 && value <= 65535, { error: PORT_RULE });

// The database name must be in the URI: without one the driver silently uses a database called "test".
const mongoUri = required().regex(/^mongodb(\+srv)?:\/\/[^/?#]+\/[^/?#]+/, {
  error: 'must be a mongodb:// or mongodb+srv:// URI that names the database, e.g. mongodb://localhost:27017/oscar',
});

// 32 characters is the floor for an HMAC-SHA256 signing key that can't be guessed.
const jwtSecret = required().min(32, { error: 'must be at least 32 characters long' });

// $2a$/$2b$/$2y$, a two-digit cost, then 53 characters of salt and hash.
const bcryptHash = required().regex(/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/, {
  error: 'must be a bcrypt hash (it starts with $2b$), never the password itself',
});

/** An origin as a browser sends it in the Origin header: scheme, host and optional port, nothing else. */
function isOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.origin === value;
  } catch {
    return false;
  }
}

const origin = z
  .string()
  .refine(isOrigin, {
    error: (issue) => `has "${String(issue.input)}", which is not an origin: write scheme://host[:port], with no path or trailing slash`,
    abort: true,
  })
  // Listed here, localhost would be allowed in production too: only the switch, off unless set, may allow it.
  .refine((value) => !isLocalhost(value), {
    error: (issue) => `has "${String(issue.input)}", a local address: set CORS_ALLOW_LOCALHOST=true instead, for development only`,
  });

const corsOrigins = required()
  .transform((list) => list.split(',').map((entry) => entry.trim()).filter((entry) => entry !== ''))
  .pipe(z.array(origin).min(1, { error: 'must list at least one origin' }));

// Optional and off by default, so production never allows localhost by accident.
const allowLocalhost = z
  .enum(['true', 'false', ''], { error: 'must be true or false' })
  .optional()
  .transform((value) => value === 'true');

// Optional, 0 when unset: with no proxy in front, trusting X-Forwarded-For would let any client claim any address
// and so escape the login rate limit. A count, never "true", for the same reason: only the hops that are really
// there are trusted.
const trustProxyHops = z
  .string()
  .regex(/^\d*$/, { error: 'must be a whole number: how many reverse proxies stand in front of the backend (0 for none)' })
  .optional()
  .transform((value) => (value ? Number(value) : 0));

// Required, with no default: a default folder would be on the app's own disk, which many hosts wipe on every deploy,
// and the photos would vanish without a word. Made absolute here, so the folder never depends on where the process
// was started from.
const photosDir = required().transform((path) => resolve(path));

const EnvSchema = z.object({
  PORT: port,
  MONGODB_URI: mongoUri,
  JWT_SECRET: jwtSecret,
  ADMIN_PASSWORD_HASH: bcryptHash,
  CORS_ORIGINS: corsOrigins,
  CORS_ALLOW_LOCALHOST: allowLocalhost,
  TRUST_PROXY_HOPS: trustProxyHops,
  PHOTOS_DIR: photosDir,
});

const CANNOT_START = 'The backend cannot start. Fix these environment variables:';

/** Reads and checks the env config. Throws a ConfigError listing every problem when the environment is not usable. */
export function loadConfig(env: Readonly<Record<string, string | undefined>>): Config {
  const result = EnvSchema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `  ${String(issue.path[0])} ${issue.message}`);
    throw new ConfigError(`${CANNOT_START}\n${problems.join('\n')}`);
  }
  const vars = result.data;
  return {
    port: vars.PORT,
    mongoUri: vars.MONGODB_URI,
    auth: { jwtSecret: vars.JWT_SECRET, adminPasswordHash: vars.ADMIN_PASSWORD_HASH },
    cors: { origins: vars.CORS_ORIGINS, allowLocalhost: vars.CORS_ALLOW_LOCALHOST },
    trustProxyHops: vars.TRUST_PROXY_HOPS,
    photosDir: vars.PHOTOS_DIR,
  };
}

/**
 * Checks that PHOTOS_DIR is a folder the backend can write to, by writing a file there and removing it. Throws a
 * ConfigError naming PHOTOS_DIR when it isn't. main.ts runs it at startup, after loadConfig, which reads only the
 * environment.
 *
 * It never creates the folder: on a host, a missing folder usually means its persistent disk isn't mounted where
 * PHOTOS_DIR says, and a folder made in its place would sit on the app's own disk, wiped on the next deploy.
 */
export async function checkPhotosDir(config: Config): Promise<void> {
  const folder = config.photosDir;
  try {
    if (!(await stat(folder)).isDirectory()) throw new Error('not a folder');
    const probe = join(folder, `.write-check-${randomUUID()}`);
    await writeFile(probe, '');
    await rm(probe);
  } catch {
    throw new ConfigError(
      `${CANNOT_START}\n  PHOTOS_DIR has "${folder}", which is not a folder the backend can write to: create it, on a disk the host keeps across deploys`,
    );
  }
}
