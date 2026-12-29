---
type: Reference
title: What uvicorn's access log writes of a request's address
description: Which logger and arguments uvicorn's access log uses, that the address has its query, which lines a filter on that logger does not see, and that such a filter outlives uvicorn's logging set-up.
subject_version: "uvicorn 0.58.0, Python 3.15.3"
valid_for: "uvicorn 0.x"
generated:
  by: process:researching-references
  at: 2026-12-29T06:53:57+00:00
stale_after: 2027-06-29T00:00:00+00:00
verified:
  - by: process:researching-references
    at: 2026-12-29T07:03:57+00:00
status: stable
sources:
  - id: uv-utils-src
    title: uvicorn 0.58.0 source, uvicorn/protocols/utils.py (get_path_with_query_string)
    resource: https://github.com/Kludex/uvicorn/blob/0.58.0/uvicorn/protocols/utils.py
    accessed: 2026-12-29
  - id: uv-http-src
    title: uvicorn 0.58.0 source, uvicorn/protocols/http/ (auto.py, h11_impl.py, httptools_impl.py, zttp_impl.py, zttp_h2_impl.py)
    resource: https://github.com/Kludex/uvicorn/tree/0.58.0/uvicorn/protocols/http
    accessed: 2026-12-29
  - id: uv-ws-src
    title: uvicorn 0.58.0 source, uvicorn/protocols/websockets/ (auto.py, websockets_impl.py, websockets_sansio_impl.py, wsproto_impl.py)
    resource: https://github.com/Kludex/uvicorn/tree/0.58.0/uvicorn/protocols/websockets
    accessed: 2026-12-29
  - id: uv-config-src
    title: uvicorn 0.58.0 source, uvicorn/config.py (LOGGING_CONFIG, configure_logging)
    resource: https://github.com/Kludex/uvicorn/blob/0.58.0/uvicorn/config.py
    accessed: 2026-12-29
  - id: uv-logging-src
    title: uvicorn 0.58.0 source, uvicorn/logging.py (AccessFormatter)
    resource: https://github.com/Kludex/uvicorn/blob/0.58.0/uvicorn/logging.py
    accessed: 2026-12-29
  - id: uv-trace-src
    title: uvicorn 0.58.0 source, uvicorn/middleware/message_logger.py
    resource: https://github.com/Kludex/uvicorn/blob/0.58.0/uvicorn/middleware/message_logger.py
    accessed: 2026-12-29
  - id: py-logging
    title: Python 3.15 documentation, logging (Logger Objects, Filter Objects)
    resource: https://docs.python.org/3.15/library/logging.html
    accessed: 2026-12-29
  - id: py-config-src
    title: CPython 3.15.3 source, Lib/logging/config.py (common_logger_config, configure_logger)
    resource: https://github.com/python/cpython/blob/v3.15.3/Lib/logging/config.py
    accessed: 2026-12-29
---

# What uvicorn's access log writes of a request's address

What of a request's address reaches the log of a server that uvicorn runs,
and where a program can take the query off it.

## Scope

- Covers: the access log's logger, arguments and stream; the query in it;
  uvicorn's other lines with an address; whether a filter added before the
  start is still there after it.
- Does not cover: other servers' or proxies' access logs, log files,
  `--log-config`.
- Depended on by: `src/whatshisname/api/serve.py` (`serve`),
  `docs/design/architecture.md` § Server, `docs/design/threat-model.md` T25.

## Claims

### The line

- Each of the four HTTP implementations writes one line per answer, with
  `info` on the logger `uvicorn.access`, the format
  `%s - "%s %s HTTP/%s" %d` and five arguments: client address, method,
  address, HTTP version, status. [source: uv-http-src]
- The address is the raw path, then `?` and the query when there is one.
  [source: uv-utils-src] It comes from `scope["raw_path"]`, which each
  implementation fills with what stands before the first `?` of the request's
  target, so the first `?` in the address begins the query.
  [source: uv-http-src]
- uvicorn's formatter unpacks exactly those five arguments, so a filter must
  leave five. [source: uv-logging-src]
- The access log is on by default and goes to standard output; uvicorn's
  other lines go to standard error. [source: uv-config-src]

### uvicorn's other lines with an address

- The WebSocket implementations write the address with its query as well, on
  the logger `uvicorn.error`: a filter on `uvicorn.access` does not see these
  lines. [source: uv-ws-src]
- They are used only when the package `websockets` or `wsproto` is installed.
  [source: uv-ws-src] This project's `uv.lock` has neither, so its server
  takes no WebSocket. [observed: `grep -E 'websockets|wsproto' uv.lock` finds
  nothing]
- At the log level `trace`, uvicorn also logs each request's scope, the query
  in it, on `uvicorn.asgi`. [source: uv-config-src] [source: uv-trace-src]
  `serve` sets no log level, so uvicorn's own `info` stands.

### A filter on the logger

- A filter may change a record in place, may be a plain function, and sees
  what is logged on its own logger before any handler does.
  [source: py-logging]
- `uvicorn.run` sets up logging with `dictConfig` when it starts.
  [source: uv-config-src] For a logger it names, `dictConfig` removes the
  handlers and leaves the filters that are there. [source: py-config-src]
  This is read from the code; the documentation does not promise it.
- So a filter added to `uvicorn.access` before `uvicorn.run` works on every
  line of the access log.
  [observed: `whatshisname` and `scripts/developer_server.py` started with and
  without the filter and asked `/api/login/callback?code=example-code`: only
  without it the line had the query]
  [pins: tests/api/test_serve_process.py::test_the_access_log_has_each_request_without_its_query]

## Where this project departs from the subject

- The server's access log leaves out the query of every address, by the
  owner's decision of 27 December 2026
  ([#295](https://github.com/pvliesdonk/whatshisname/issues/295);
  [Architecture](../architecture.md), Server).

## Not covered

- A server that takes WebSockets: once one of the two packages is installed,
  the lines on `uvicorn.error` need the same filter.
