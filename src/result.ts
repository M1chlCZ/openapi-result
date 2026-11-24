import type { ApiProblem } from "./problem.js";

/**
 * Successful result of an API call.
 */
export type ApiSuccess<T> = {
  ok: true;
  status: number;
  data: T;
  headers: Headers;
};

/**
 * Failed result of an API call.
 */
export type ApiFailure = {
  ok: false;
  problem: ApiProblem;
  headers: Headers;
};

/**
 * Result of an API call. The union never throws for HTTP, timeout, abort or
 * network failures. Failures arrive as an {@link ApiProblem}.
 */
export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

/**
 * Narrows a result to its success branch.
 */
export function isOk<T>(result: ApiResult<T>): result is ApiSuccess<T> {
  return result.ok;
}

/**
 * Narrows a result to its failure branch.
 */
export function isErr<T>(result: ApiResult<T>): result is ApiFailure {
  return !result.ok;
}

/**
 * Maps the data of a successful result. Failures pass through unchanged.
 */
export function mapResult<T, U>(
  result: ApiResult<T>,
  map: (data: T, result: ApiSuccess<T>) => U,
): ApiResult<U> {
  if (!result.ok) return result;
  return { ...result, data: map(result.data, result) };
}

/**
 * Maps the problem of a failed result. Successes pass through unchanged.
 */
export function mapProblem<T>(
  result: ApiResult<T>,
  map: (problem: ApiProblem, result: ApiFailure) => ApiProblem,
): ApiResult<T> {
  if (result.ok) return result;
  return { ...result, problem: map(result.problem, result) };
}

/**
 * Folds both branches of a result into one value.
 */
export function matchResult<T, U>(
  result: ApiResult<T>,
  handlers: {
    ok: (data: T, result: ApiSuccess<T>) => U;
    err: (problem: ApiProblem, result: ApiFailure) => U;
  },
): U {
  if (result.ok) return handlers.ok(result.data, result);
  return handlers.err(result.problem, result);
}

/**
 * Returns the data of a successful result, or the fallback value.
 */
export function unwrapOr<T>(result: ApiResult<T>, fallback: T): T {
  return result.ok ? result.data : fallback;
}
