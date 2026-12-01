# Changelog

All notable changes to this project are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this
project uses semantic versioning.

## [0.3.0] - 2026-12-04

### Added

- `defaultHeaders` on the client options. Default headers are sent with every
  request and a per-call header wins on a case-insensitive name clash.
- `endpoint(path, method)` returns a reusable handle with the operation types,
  the path and the method. It calls the same request path as `fetch`.

## [0.2.0] - 2026-11-24

Initial tracked release: typed `createApi<paths>`, the `ApiResult` union,
bounded RFC 7807 problem normalization, combinators, interceptors, retry with
`Retry-After`, and the `openapi-result-sync` CLI.
