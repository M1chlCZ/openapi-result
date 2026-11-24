import { describe, expect, it } from "vitest";
import {
  isErr,
  isOk,
  mapProblem,
  mapResult,
  matchResult,
  unwrapOr,
  type ApiResult,
} from "../src/client.js";
import type { ApiProblem } from "../src/problem.js";

const problem: ApiProblem = {
  status: 500,
  code: "boom",
  title: "Boom",
  detail: "",
  field_errors: {},
  request_id: "",
};

const success: ApiResult<number> = {
  ok: true,
  status: 200,
  data: 2,
  headers: new Headers({ "x-request-id": "req-1" }),
};

const failure: ApiResult<number> = {
  ok: false,
  problem,
  headers: new Headers(),
};

describe("result combinators", () => {
  it("narrows both branches", () => {
    expect(isOk(success)).toBe(true);
    expect(isErr(success)).toBe(false);
    expect(isOk(failure)).toBe(false);
    expect(isErr(failure)).toBe(true);
  });

  it("maps success data and passes failures through", () => {
    const mapped = mapResult(success, (data) => data * 10);
    expect(mapped).toEqual({ ...success, data: 20 });
    expect(mapResult(failure, (data: number) => data * 10)).toBe(failure);
  });

  it("maps problems and passes successes through", () => {
    const mapped = mapProblem(failure, (value) => ({
      ...value,
      code: "mapped",
    }));
    expect(mapped.ok).toBe(false);
    if (!mapped.ok) expect(mapped.problem.code).toBe("mapped");
    expect(mapProblem(success, () => problem)).toBe(success);
  });

  it("folds both branches", () => {
    const format = (result: ApiResult<number>): string =>
      matchResult(result, {
        ok: (data) => `ok:${data}`,
        err: (value) => `err:${value.code}`,
      });
    expect(format(success)).toBe("ok:2");
    expect(format(failure)).toBe("err:boom");
  });

  it("unwraps data or falls back", () => {
    expect(unwrapOr(success, 0)).toBe(2);
    expect(unwrapOr(failure, 0)).toBe(0);
  });
});
