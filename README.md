# js-promises

A Promises/A+ specification implementation built from scratch in pure ES modules with zero runtime dependencies.

Each promise manages explicit `pending`, `fulfilled`, and `rejected` transitions, microtask continuation scheduling via `queueMicrotask`, the recursive Promise Resolution Procedure (`[[Resolve]](promise, x)`), custom iterable support for `all`/`race`/`allSettled`/`any`, and unhandled rejection tracking hooks.

## Architecture

```text
src/
`-- promise.js             # CustomPromise class, resolution procedure, and combinators
tests/
`-- promise_aplus.test.js  # 17 unit tests covering assimilation, cycles, Sets, and errors
```

## Quick Start

```bash
npm test
```

## Specification Credit and Scope

Behavior conforms to the core Promises/A+ state machine and 2.3 resolution rules (`NOTICE` records the CC0-1.0 specification dedication). The test runner covers 17 focused verification scenarios rather than wrapping the full 872-case official compliance harness.

## License

MIT License. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
