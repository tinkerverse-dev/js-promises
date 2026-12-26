# js-promises

[![CI](https://github.com/tinkerverse-dev/js-promises/actions/workflows/ci.yml/badge.svg)](https://github.com/tinkerverse-dev/js-promises/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A Promises/A+ specification implementation built from scratch in pure JavaScript ES modules with zero runtime dependencies.

Each `MyPromise` instance manages immutable `pending` -> `fulfilled` / `rejected` state transitions with single-resolution locking, asynchronous microtask scheduling via `queueMicrotask`, the recursive Promise Resolution Procedure (`[[Resolve]](promise, x)`) for both constructor resolution and `.then()` chaining, foreign thenable assimilation, iterable combinators (`all`, `race`, `allSettled`, `any`), and unhandled rejection hooks.

## Architecture

```text
new MyPromise((resolve, reject) => ...)
   |   [locks first settlement; rejects non-function executor with TypeError]
   v
[[Resolve]](promise, x)  (Promises/A+ Rule 2.3)
   |-- promise === x      --> reject(TypeError cycle)
   |-- x is MyPromise     --> adopt state recursively
   |-- x is thenable      --> single-call guard + x.then.call(x, ...)
   `-- primitive / plain  --> fulfill(x)
   |
   v
queueMicrotask()  --> .then() / .catch() / .finally() chaining
   `--> Combinators: MyPromise.all / race / allSettled / any (any iterable)
```

```text
src/
`-- promise.js             # MyPromise class, [[Resolve]] procedure, microtask runner, combinators
tests/
`-- promise_aplus.test.js  # 20 tests covering microtasks, assimilation, cycles, locks, Sets, errors
NOTICE                     # CC0-1.0 attribution for the Promises/A+ Specification
```

## Quick Start

Run the native Node.js test suite:

```bash
npm test
```

Sample output:

```text
# tests 20
# pass 20
# fail 0
```

## Programmatic Usage

```js
import MyPromise from "./src/promise.js";

const result = await MyPromise.all(
  new Set([
    MyPromise.resolve(10),
    new MyPromise((resolve) => setTimeout(() => resolve(20), 5)),
  ])
);
console.log(result); // [10, 20]
```

## Design Trade-Offs and Scope

- **Core Promises/A+ semantics**: Implements state immutability, single-resolution locking even when resolving with a pending promise, foreign thenable assimilation in both `resolve()` and `.then()`, and cycle detection (`TypeError`).
- **Focused verification suite**: Runs 20 targeted tests using `node:test` instead of pulling in the external 872-case `promises-aplus-tests` npm harness to maintain zero dependencies.
- **Specification attribution**: Follows the Promises/A+ Specification (CC0-1.0); see [NOTICE](NOTICE).

## License

MIT License. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
