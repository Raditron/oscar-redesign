/** The backend refused a request, couldn't be reached, or answered something the seed can't use. */
export class AdminApiError extends Error {
  override readonly name = 'AdminApiError';
  /** The error code the backend answered with (VENUE_SETTINGS_NOT_FOUND, …); undefined when it gave none. */
  readonly code: string | undefined;

  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
  }
}

/** A LocalizedText as the admin API takes and gives it. */
export interface LocalizedTextJson {
  readonly bg: string;
  readonly en: string;
}

/**
 * The admin API as the seed uses it: a logged-in client over plain HTTP (the fetch built into Node), the way the
 * admin panel talks to the backend. It knows paths, JSON and form uploads, never the backend's code, so the seed loads content
 * through exactly the rules an Admin's edits go through.
 */
export class AdminApi {
  private readonly backendUrl: string;
  /** Sent with every request: the session's token, once logged in. */
  private readonly headers: Readonly<Record<string, string>>;

  private constructor(backendUrl: string, headers: Readonly<Record<string, string>>) {
    this.backendUrl = backendUrl;
    this.headers = headers;
  }

  /** Logs in with the admin password. The password is sent once, to POST /auth/login, and kept nowhere. */
  static async logIn(backendUrl: string, password: string): Promise<AdminApi> {
    // Without a trailing slash, so `${backendUrl}${path}` never doubles one.
    const base = backendUrl.replace(/\/+$/, '');
    // Logging in is the one request made without a token, since it is where the token comes from.
    const notLoggedIn = new AdminApi(base, {});
    const { token } = (await notLoggedIn.post('/auth/login', { password })) as { token: string };
    return new AdminApi(base, { Authorization: `Bearer ${token}` });
  }

  get(path: string): Promise<unknown> {
    return this.request('GET', path);
  }

  post(path: string, body: unknown): Promise<unknown> {
    return this.request('POST', path, body);
  }

  put(path: string, body: unknown): Promise<unknown> {
    return this.request('PUT', path, body);
  }

  /** PUTs a form upload (multipart/form-data) rather than JSON: how a photo is sent. */
  putForm(path: string, form: FormData): Promise<unknown> {
    return this.request('PUT', path, form);
  }

  private async request(method: string, path: string, body?: unknown): Promise<unknown> {
    let response: Response;
    try {
      response = await fetch(`${this.backendUrl}${path}`, { method, ...requestBody(this.headers, body) });
    } catch (error) {
      throw new AdminApiError(`Could not reach the backend at ${this.backendUrl}: ${causeOf(error)}`);
    }
    const answer: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      // The shared error format: a code for programs, a message for people.
      const { code, message } = (answer ?? {}) as { code?: string; message?: string };
      const status = code === undefined ? `${response.status}` : `${response.status} ${code}`;
      throw new AdminApiError(`${method} ${path} answered ${status}: ${message ?? response.statusText}`, code);
    }
    return answer;
  }
}

/**
 * The headers and body of a request: none, JSON, or a form. fetch writes a form's own Content-Type, with the boundary
 * between its parts, so a form gets none from here.
 */
function requestBody(headers: Readonly<Record<string, string>>, body: unknown): { headers: Record<string, string>; body?: string | FormData } {
  if (body === undefined) return { headers: { ...headers } };
  if (body instanceof FormData) return { headers: { ...headers }, body };
  return { headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

/** fetch fails with "fetch failed" and keeps the reason (a refused connection, an unknown host) in its cause. */
function causeOf(error: unknown): string {
  const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
  return cause instanceof Error ? cause.message : String(cause);
}
