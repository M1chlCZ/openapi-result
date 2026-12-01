import {
  normalizeProblem,
  syntheticProblem,
  type ApiProblem,
} from "./problem.js";
import type { ApiResult } from "./result.js";

export * from "./result.js";

/**
 * Union of every path that the `Paths` type declares.
 */
export type PathKey<Paths> = keyof Paths & string;

type HttpMethod = "get" | "put" | "post" | "delete" | "patch" | "head";

type Index<T, K> = K extends keyof T ? T[K] : never;

/**
 * HTTP methods that the `Paths` type declares for the path `P`. This type
 * excludes a method when the generated schema maps it to `never`.
 */
export type MethodOf<Paths, P extends PathKey<Paths>> = {
  [M in HttpMethod]: Index<Paths[P], M> extends never ? never : M;
}[HttpMethod];

/**
 * Operation object that the `Paths` type declares for the path `P` and the
 * method `M`.
 */
export type OperationOf<
  Paths,
  P extends PathKey<Paths>,
  M extends MethodOf<Paths, P>,
> = Index<Paths[P], M>;

/**
 * Path parameters that an operation declares.
 */
export type PathParamsOf<Op> = Op extends { parameters: { path: infer PP } }
  ? PP extends Record<string, unknown>
    ? PP
    : never
  : never;

/**
 * Query parameters that an operation declares.
 */
export type QueryOf<Op> = Op extends { parameters: { query?: infer Q } }
  ? Q extends Record<string, unknown>
    ? Q
    : never
  : never;

/**
 * Header parameters that an operation declares.
 */
export type HeaderParamsOf<Op> = Op extends { parameters: { header?: infer H } }
  ? H extends Record<string, unknown>
    ? H
    : never
  : never;

/**
 * Request body content map that an operation declares.
 */
export type ContentOf<Op> = Op extends { requestBody: { content: infer C } }
  ? C
  : never;

/**
 * JSON request body that an operation declares, or `never`.
 */
export type JsonBodyOf<Op> = [ContentOf<Op>] extends [never]
  ? never
  : ContentOf<Op> extends { "application/json": infer B }
    ? B
    : never;

/**
 * Raw request body that an operation accepts when the contract has no JSON
 * body. Raw bytes are valid only for uploads of non-JSON data.
 */
export type BinaryBodyOf<Op> = [ContentOf<Op>] extends [never]
  ? never
  : ContentOf<Op> extends { "application/json": unknown }
    ? never
    : ArrayBuffer | Blob;

/**
 * Keys of `T` whose property type does not permit `undefined`.
 */
export type RequiredKeysOf<T> = {
  [K in keyof T]-?: undefined extends T[K] ? never : K;
}[keyof T];

/**
 * Init fragment for the path parameters of an operation.
 */
export type PathInitOf<Op> = [PathParamsOf<Op>] extends [never]
  ? { pathParams?: never }
  : { pathParams: PathParamsOf<Op> };

/**
 * Init fragment for the query of an operation. The `query` key is optional
 * only when the operation declares no required query parameter.
 */
export type QueryInitOf<Op> = [QueryOf<Op>] extends [never]
  ? { query?: never }
  : [RequiredKeysOf<QueryOf<Op>>] extends [never]
    ? { query?: QueryOf<Op> }
    : { query: QueryOf<Op> };

/**
 * Init fragment for the body of an operation. A declared JSON body is
 * mandatory. A non-JSON contract accepts `ArrayBuffer` or `Blob` bytes.
 */
export type BodyInitOf<Op> = [JsonBodyOf<Op>] extends [never]
  ? [BinaryBodyOf<Op>] extends [never]
    ? { body?: never }
    : { body: BinaryBodyOf<Op> }
  : { body: JsonBodyOf<Op> };

/**
 * Init fragment for the headers of an operation. The caller can always add
 * free-form headers. Declared headers are mandatory when the operation marks
 * at least one of them as required.
 */
export type HeadersInitOf<Op> = [HeaderParamsOf<Op>] extends [never]
  ? { headers?: Record<string, string> }
  : [RequiredKeysOf<HeaderParamsOf<Op>>] extends [never]
    ? { headers?: HeaderParamsOf<Op> & Record<string, string> }
    : { headers: HeaderParamsOf<Op> & Record<string, string> };

/**
 * Complete init object for one operation.
 */
export type ApiInit<
  Paths,
  P extends PathKey<Paths>,
  M extends MethodOf<Paths, P>,
> = PathInitOf<OperationOf<Paths, P, M>> &
  QueryInitOf<OperationOf<Paths, P, M>> &
  BodyInitOf<OperationOf<Paths, P, M>> &
  HeadersInitOf<OperationOf<Paths, P, M>> & {
    /** Caller signal. The client combines it with the timeout signal. */
    signal?: AbortSignal;
    /** Timeout in milliseconds. Valid values are integers from 0 to 2147483647. */
    timeoutMs?: number;
    /** Base URL for this call. This value wins over the client base URL. */
    baseUrl?: string;
  };

/**
 * Variadic argument tuple for one operation. The init argument is optional
 * only when the operation declares no mandatory fragment.
 */
export type ApiArgs<
  Paths,
  P extends PathKey<Paths>,
  M extends MethodOf<Paths, P>,
> = [RequiredKeysOf<ApiInit<Paths, P, M>>] extends [never]
  ? [init?: ApiInit<Paths, P, M>]
  : [init: ApiInit<Paths, P, M>];

/**
 * Request data that a request interceptor can inspect and change.
 */
export interface ApiRequestContext {
  /** Path of the operation, without the base URL. */
  path: string;
  /** Upper-case HTTP method. */
  method: string;
  /** Absolute or relative request URL. */
  url: string;
  /** Request init passed to `fetch`. */
  init: RequestInit;
}

/**
 * Runs before a request. The interceptor may mutate the context or return a
 * partial init that the client merges over the current init.
 */
export type ApiRequestInterceptor = (
  context: ApiRequestContext,
) => void | RequestInit | Promise<void | RequestInit>;

/**
 * Response data that a response interceptor can inspect and replace.
 */
export interface ApiResponseContext {
  /** Request that produced the response. */
  request: ApiRequestContext;
  /** Response after every retry finished. */
  response: Response;
}

/**
 * Runs after the final response. The interceptor may return a replacement
 * response.
 */
export type ApiResponseInterceptor = (
  context: ApiResponseContext,
) => void | Response | Promise<void | Response>;

/**
 * Retry policy for idempotent requests.
 */
export interface RetryOptions {
  /** Total attempts including the first. Default 1. */
  attempts?: number;
  /** First backoff delay in milliseconds. Default 100. */
  baseDelayMs?: number;
  /** Upper bound for a backoff delay in milliseconds. Default 30000. */
  maxDelayMs?: number;
  /** HTTP statuses that are retried. Default 408, 425, 429, 500, 502, 503 and 504. */
  statuses?: readonly number[];
  /** Methods that are retried. Default GET, HEAD, PUT, DELETE and OPTIONS. */
  methods?: readonly string[];
  /** Retry network failures. Default true. */
  retryNetworkErrors?: boolean;
  /** Retry timeouts. Default false. */
  retryTimeouts?: boolean;
}

/**
 * Options for {@link createApi}.
 */
export interface ApiClientOptions {
  /** Prefix for every request URL. A per-call `baseUrl` wins over this value. */
  baseUrl?: string;
  /** Headers sent with every request. A per-call header wins on a name clash. */
  defaultHeaders?: HeadersInit;
  /** Called after a `401` response. Receives the request path. */
  onUnauthorized?: (path: string) => void;
  /** Interceptors that run before every request. */
  requestInterceptors?: readonly ApiRequestInterceptor[];
  /** Interceptors that run after the final response. */
  responseInterceptors?: readonly ApiResponseInterceptor[];
  /** Retry policy. The default retries nothing. */
  retry?: RetryOptions;
}

/**
 * Typed client that {@link createApi} returns.
 */
export interface ApiClient<Paths> {
  /**
   * Performs one request. TypeScript requires the path parameters, query
   * values, JSON body and required headers that the operation declares.
   */
  fetch<P extends PathKey<Paths>, M extends MethodOf<Paths, P>>(
    path: P,
    method: M,
    ...args: ApiArgs<Paths, P, M>
  ): Promise<ApiResult<DataOf<OperationOf<Paths, P, M>>>>;

  /**
   * Returns a reusable handle for one path and method. The handle keeps the
   * operation types and calls {@link fetch} with the same result contract.
   */
  endpoint<P extends PathKey<Paths>, M extends MethodOf<Paths, P>>(
    path: P,
    method: M,
  ): ApiEndpoint<Paths, P, M>;
}

/**
 * Reusable handle for one operation. It carries no state; every call resolves
 * the same path and method against the client configuration.
 */
export interface ApiEndpoint<
  Paths,
  P extends PathKey<Paths>,
  M extends MethodOf<Paths, P>,
> {
  /** Path of the endpoint. */
  readonly path: P;
  /** Lower-case HTTP method of the endpoint. */
  readonly method: M;
  /** Calls the endpoint with the operation init. */
  fetch(
    ...args: ApiArgs<Paths, P, M>
  ): Promise<ApiResult<DataOf<OperationOf<Paths, P, M>>>>;
}

/**
 * Response data of an operation, mapped from the success statuses. A status
 * without content maps to `undefined`.
 */
export type DataOf<Op> = Op extends { responses: infer R }
  ? {
      [S in keyof R]: S extends 200 | 201 | 202 | 203 | 204 | 205 | 206 | 304
        ? R[S] extends { content: infer C }
          ? C extends { "application/json": infer J }
            ? J
            : ArrayBuffer
          : undefined
        : never;
    }[keyof R]
  : never;

const MAX_ERROR_BODY_BYTES = 64 * 1024;
const MAX_TIMEOUT_MS = 2_147_483_647;
const DEFAULT_RETRY_STATUSES = [408, 425, 429, 500, 502, 503, 504];
const DEFAULT_RETRY_METHODS = ["GET", "HEAD", "PUT", "DELETE", "OPTIONS"];

interface BuildUrlInput {
  pathParams?: Record<string, unknown>;
  query?: Record<string, unknown>;
  baseUrl?: string;
}

interface NormalizedRetry {
  attempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  statuses: readonly number[];
  methods: readonly string[];
  retryNetworkErrors: boolean;
  retryTimeouts: boolean;
}

function buildUrl(path: string, init: BuildUrlInput, defaultBaseUrl: string): string {
  let url: string = path;
  for (const [name, value] of Object.entries(init.pathParams ?? {})) {
    url = url.replace(`{${name}}`, encodeURIComponent(String(value)));
  }
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(init.query ?? {})) {
    if (value === undefined || value === null) continue;
    params.append(name, String(value));
  }
  const qs = params.toString();
  if (qs) url += `?${qs}`;
  return `${init.baseUrl ?? defaultBaseUrl}${url}`;
}

function isRawBody(body: unknown): body is ArrayBuffer | Blob {
  return body instanceof ArrayBuffer || body instanceof Blob;
}

function isValidTimeout(timeoutMs: number): boolean {
  return (
    Number.isInteger(timeoutMs) &&
    timeoutMs >= 0 &&
    timeoutMs <= MAX_TIMEOUT_MS
  );
}

function invalidTimeoutProblem(): ApiProblem {
  return syntheticProblem(
    0,
    "client_invalid_timeout",
    "Invalid timeout",
    `timeoutMs must be an integer between 0 and ${MAX_TIMEOUT_MS}`,
  );
}

function normalizeRetry(options: RetryOptions | undefined): NormalizedRetry {
  const retry = options ?? {};
  const attempts = retry.attempts ?? 1;
  const baseDelayMs = retry.baseDelayMs ?? 100;
  const maxDelayMs = retry.maxDelayMs ?? 30_000;
  const statuses = retry.statuses ?? DEFAULT_RETRY_STATUSES;
  const methods = (retry.methods ?? DEFAULT_RETRY_METHODS).map((method) =>
    method.toUpperCase(),
  );

  if (!Number.isInteger(attempts) || attempts < 1) {
    throw new TypeError("retry.attempts must be an integer of at least 1");
  }
  if (!Number.isInteger(baseDelayMs) || baseDelayMs < 0) {
    throw new TypeError("retry.baseDelayMs must be a non-negative integer");
  }
  if (!Number.isInteger(maxDelayMs) || maxDelayMs < 0) {
    throw new TypeError("retry.maxDelayMs must be a non-negative integer");
  }
  if (
    statuses.some(
      (status) => !Number.isInteger(status) || status < 100 || status > 599,
    )
  ) {
    throw new TypeError("retry.statuses must contain HTTP status codes");
  }
  if (methods.some((method) => !/^[A-Z]+$/.test(method))) {
    throw new TypeError("retry.methods must contain HTTP method names");
  }

  return {
    attempts,
    baseDelayMs,
    maxDelayMs,
    statuses,
    methods,
    retryNetworkErrors: retry.retryNetworkErrors ?? true,
    retryTimeouts: retry.retryTimeouts ?? false,
  };
}

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(value);
  if (Number.isNaN(date)) return undefined;
  return Math.max(0, date - Date.now());
}

function retryDelay(
  retry: NormalizedRetry,
  attempt: number,
  response?: Response,
): number {
  const retryAfter = response
    ? parseRetryAfter(response.headers.get("retry-after"))
    : undefined;
  if (retryAfter !== undefined) {
    return Math.min(retryAfter, retry.maxDelayMs);
  }
  return Math.min(retry.baseDelayMs * 2 ** (attempt - 1), retry.maxDelayMs);
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function combineSignals(
  caller: AbortSignal | undefined,
  timeoutMs: number | undefined,
): AbortSignal | undefined {
  const signals: AbortSignal[] = [];
  if (caller) signals.push(caller);
  if (timeoutMs !== undefined) signals.push(AbortSignal.timeout(timeoutMs));
  if (signals.length === 0) return undefined;
  if (signals.length === 1) return signals[0];
  return AbortSignal.any(signals);
}

async function readBoundedText(response: Response, max: number): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const remaining = max - total;
      if (remaining <= 0) break;
      chunks.push(value.subarray(0, remaining));
      total += Math.min(value.length, remaining);
      if (total >= max) break;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return new TextDecoder().decode(merged);
}

/**
 * Creates a typed API client for the generated `Paths` type.
 *
 * The client stores no application schema. Pass the `paths` type of your
 * OpenAPI generator as the generic argument. Every call returns an
 * {@link ApiResult} and never throws for HTTP or network failures.
 */
export function createApi<Paths>(
  options: ApiClientOptions = {},
): ApiClient<Paths> {
  const retry = normalizeRetry(options.retry);

  async function clientFetch<
    P extends PathKey<Paths>,
    M extends MethodOf<Paths, P>,
  >(
    path: P,
    method: M,
    ...args: ApiArgs<Paths, P, M>
  ): Promise<ApiResult<DataOf<OperationOf<Paths, P, M>>>> {
    const init: ApiInit<Paths, P, M> = args[0] ?? ({} as ApiInit<Paths, P, M>);

    if (init.timeoutMs !== undefined && !isValidTimeout(init.timeoutMs)) {
      return {
        ok: false,
        problem: invalidTimeoutProblem(),
        headers: new Headers(),
      };
    }

    const headers = new Headers(options.defaultHeaders);
    for (const [name, value] of new Headers(init.headers)) {
      headers.set(name, value);
    }
    let body: BodyInit | undefined;
    const declaredBody = (init as { body?: unknown }).body;
    if (declaredBody !== undefined) {
      if (isRawBody(declaredBody)) {
        body = declaredBody;
      } else {
        if (!headers.has("content-type")) {
          headers.set("content-type", "application/json");
        }
        body = JSON.stringify(declaredBody);
      }
    }

    const requestContext: ApiRequestContext = {
      path,
      method: method.toUpperCase(),
      url: buildUrl(path, init as BuildUrlInput, options.baseUrl ?? ""),
      init: {
        method: method.toUpperCase(),
        credentials: "same-origin",
        redirect: "error",
        headers,
        body,
      },
    };

    for (const interceptor of options.requestInterceptors ?? []) {
      const replacement = await interceptor(requestContext);
      if (replacement) {
        requestContext.init = { ...requestContext.init, ...replacement };
      }
    }

    const requestMethod = String(
      requestContext.init.method ?? requestContext.method,
    ).toUpperCase();
    const maxAttempts = retry.methods.includes(requestMethod)
      ? retry.attempts
      : 1;

    let response: Response;
    for (let attempt = 1; ; attempt += 1) {
      const signal = combineSignals(init.signal, init.timeoutMs);
      try {
        response = await globalThis.fetch(requestContext.url, {
          ...requestContext.init,
          signal,
        });
      } catch (error) {
        const name =
          error instanceof DOMException || error instanceof Error
            ? error.name
            : "";
        const code =
          name === "TimeoutError"
            ? "client_timeout"
            : name === "AbortError"
              ? "client_aborted"
              : "client_network_error";
        const retryable =
          code === "client_timeout"
            ? retry.retryTimeouts
            : code === "client_network_error"
              ? retry.retryNetworkErrors
              : false;
        if (attempt >= maxAttempts || !retryable) {
          return {
            ok: false,
            problem: syntheticProblem(0, code, "Request failed"),
            headers: new Headers(),
          };
        }
        await sleep(retryDelay(retry, attempt));
        continue;
      }

      if (attempt < maxAttempts && retry.statuses.includes(response.status)) {
        const delay = retryDelay(retry, attempt, response);
        await response.body?.cancel().catch(() => {});
        await sleep(delay);
        continue;
      }
      break;
    }

    for (const interceptor of options.responseInterceptors ?? []) {
      const replacement = await interceptor({
        request: requestContext,
        response,
      });
      if (replacement) response = replacement;
    }

    if (response.status === 401 && options.onUnauthorized) {
      try {
        options.onUnauthorized(path);
      } catch {}
    }

    const requestId = response.headers.get("x-request-id") ?? "";

    if (!response.ok && response.status !== 304) {
      let parsed: unknown;
      const contentType = (
        response.headers.get("content-type") ?? ""
      ).toLowerCase();
      if (contentType.includes("json")) {
        try {
          parsed = JSON.parse(
            await readBoundedText(response, MAX_ERROR_BODY_BYTES),
          );
        } catch {
          parsed = undefined;
        }
      } else {
        await response.body?.cancel().catch(() => {});
      }
      return {
        ok: false,
        problem: normalizeProblem(response.status, parsed, requestId),
        headers: response.headers,
      };
    }

    try {
      if (
        response.status === 204 ||
        response.status === 304 ||
        requestMethod === "HEAD"
      ) {
        return {
          ok: true,
          status: response.status,
          data: undefined as unknown as DataOf<OperationOf<Paths, P, M>>,
          headers: response.headers,
        };
      }
      const contentType = (
        response.headers.get("content-type") ?? ""
      ).toLowerCase();
      if (contentType.includes("application/json")) {
        const data = (await response.json()) as DataOf<
          OperationOf<Paths, P, M>
        >;
        return {
          ok: true,
          status: response.status,
          data,
          headers: response.headers,
        };
      }
      const data = (await response.arrayBuffer()) as unknown as DataOf<
        OperationOf<Paths, P, M>
      >;
      return {
        ok: true,
        status: response.status,
        data,
        headers: response.headers,
      };
    } catch {
      return {
        ok: false,
        problem: syntheticProblem(
          response.status,
          "invalid_response",
          "Invalid response",
          "The response body could not be decoded",
          requestId,
        ),
        headers: response.headers,
      };
    }
  }

  function endpoint<
    P extends PathKey<Paths>,
    M extends MethodOf<Paths, P>,
  >(path: P, method: M): ApiEndpoint<Paths, P, M> {
    const bound = (
      ...args: ApiArgs<Paths, P, M>
    ): Promise<ApiResult<DataOf<OperationOf<Paths, P, M>>>> =>
      clientFetch(path, method, ...args);
    return { path, method, fetch: bound };
  }

  return { fetch: clientFetch, endpoint };
}
