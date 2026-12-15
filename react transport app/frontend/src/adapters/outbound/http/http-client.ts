import {
  AppError, type FieldIssue, Forbidden, Unauthenticated, ValidationFailed,
} from '../../../domain';

export interface HttpClientOptions {
  /** Base URL including the API prefix, e.g. http://localhost:3000/api/v1 */
  readonly baseUrl: string;
  readonly timeoutMs: number;
  readonly getToken: () => string | null;
  /** Called when a request made with a token comes back 401 (expired or revoked session). */
  readonly onUnauthorized: () => void;
  readonly fetchImpl?: typeof fetch;
}

export interface HttpRequest {
  readonly method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  readonly path: string;
  readonly query?: Readonly<Record<string, string | number | boolean | undefined>>;
  readonly body?: unknown;
}

export interface HttpResponse<T> {
  readonly data: T;
  readonly meta?: { total: number; limit: number; offset: number };
}

interface ErrorBody {
  error?: { code?: string; message?: string; details?: FieldIssue[] };
}

/** Thin fetch wrapper: JSON in/out, bearer token, timeout, and API errors mapped to `AppError`. */
export class HttpClient {
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: HttpClientOptions) {
    this.fetchImpl = options.fetchImpl ?? ((...args) => fetch(...args));
  }

  async request<T = unknown>({ method, path, query, body }: HttpRequest): Promise<HttpResponse<T>> {
    const token = this.options.getToken();
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.options.timeoutMs);
    let response: Response;
    try {
      response = await this.fetchImpl(this.url(path, query), {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
    } catch {
      throw new AppError('NETWORK_ERROR', 'Cannot reach the server. Check your connection and try again.');
    } finally {
      clearTimeout(timer);
    }

    const payload = await readJson(response);
    if (response.ok) return (payload ?? { data: undefined }) as HttpResponse<T>;
    throw this.toError(response.status, payload as ErrorBody | null, token !== null);
  }

  private url(path: string, query?: HttpRequest['query']): string {
    const base = this.options.baseUrl.replace(/\/+$/, '');
    const params = Object.entries(query ?? {})
      .filter(([, value]) => value !== undefined && value !== '')
      .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
    return `${base}${path}${params.length > 0 ? `?${params.join('&')}` : ''}`;
  }

  private toError(status: number, body: ErrorBody | null, hadToken: boolean): AppError {
    const code = body?.error?.code;
    const message = body?.error?.message;
    if (status === 401) {
      if (hadToken) this.options.onUnauthorized();
      return new Unauthenticated(message);
    }
    if (status === 403) return new Forbidden(message);
    if (code === 'VALIDATION_ERROR') return new ValidationFailed(body?.error?.details ?? [], message);
    if (code && message) return new AppError(code, message);
    if (status === 404) return new AppError('NOT_FOUND', message ?? 'Not found');
    return new AppError('UNKNOWN_ERROR', message ?? `The server returned an error (${status})`);
  }
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text === '') return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
