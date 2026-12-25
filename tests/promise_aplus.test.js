/**
 * Automated Test Suite for Promises/A+ Specification Engine.
 * Runs on Node.js native test runner.
 */

import test from "node:test";
import assert from "node:assert/strict";
import MyPromise from "../src/promise.js";

test("state transitions once and values are immutable", async () => {
  let p = new MyPromise((resolve, reject) => {
    resolve("first");
    resolve("second");
    reject("error");
  });

  const val = await new Promise((r) => p.then(r));
  assert.equal(val, "first");
});

test("then callbacks execute asynchronously on microtask queue", async () => {
  const executionOrder = [];

  const p = new MyPromise((resolve) => {
    executionOrder.push("executor");
    resolve("done");
  });

  p.then((val) => {
    executionOrder.push(`then: ${val}`);
  });

  executionOrder.push("after-then-registered");

  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.deepEqual(executionOrder, [
    "executor",
    "after-then-registered",
    "then: done",
  ]);
});

test("then chaining propagates transformed return values", async () => {
  const result = await new MyPromise((resolve) => resolve(5))
    .then((x) => x * 2)
    .then((x) => x + 10)
    .then((x) => `${x} items`);

  assert.equal(result, "20 items");
});

test("Promise resolution procedure adopts state of returned promise", async () => {
  const p = new MyPromise((resolve) => resolve("outer")).then((val) => {
    return new MyPromise((innerResolve) => {
      setTimeout(() => innerResolve(`${val} -> inner`), 10);
    });
  });

  const result = await new Promise((resolve) => p.then(resolve));
  assert.equal(result, "outer -> inner");
});

test("Promise resolution procedure unwraps thenable objects (Rule 2.3.3)", async () => {
  const thenable = {
    then(resolve) {
      resolve("from-thenable");
    },
  };

  const result = await new MyPromise((resolve) => resolve("start")).then(() => thenable);
  assert.equal(result, "from-thenable");
});

test("rejects with TypeError on chaining cycle (Rule 2.3.1)", async () => {
  let p2;
  const p1 = new MyPromise((resolve) => resolve(1));
  p2 = p1.then(() => p2);

  let caughtError = null;
  await new Promise((resolve) => {
    p2.catch((err) => {
      caughtError = err;
      resolve();
    });
  });

  assert.ok(caughtError instanceof TypeError);
  assert.match(caughtError.message, /cycle/i);
});

test("catch intercepts thrown exceptions and rejected promises", async () => {
  const errorMsg = await new MyPromise((resolve) => resolve("ok"))
    .then(() => {
      throw new Error("Something broke");
    })
    .catch((err) => err.message);

  assert.equal(errorMsg, "Something broke");
});

test("finally executes on both fulfilled and rejected promises", async () => {
  let finallyRanFulfilled = false;
  let finallyRanRejected = false;

  await MyPromise.resolve("value")
    .finally(() => {
      finallyRanFulfilled = true;
    });

  await MyPromise.reject("reason")
    .finally(() => {
      finallyRanRejected = true;
    })
    .catch(() => {});

  assert.ok(finallyRanFulfilled);
  assert.ok(finallyRanRejected);
});

test("static MyPromise.all resolves when all succeed and rejects on first error", async () => {
  const p1 = MyPromise.resolve(10);
  const p2 = new MyPromise((resolve) => setTimeout(() => resolve(20), 10));
  const p3 = 30;

  const results = await MyPromise.all([p1, p2, p3]);
  assert.deepEqual(results, [10, 20, 30]);

  // Rejection
  let rejectedError = null;
  try {
    await MyPromise.all([
      MyPromise.resolve("a"),
      MyPromise.reject("fail"),
      MyPromise.resolve("b"),
    ]);
  } catch (err) {
    rejectedError = err;
  }
  assert.equal(rejectedError, "fail");
});

test("static MyPromise.race resolves with the earliest settled promise", async () => {
  const fast = new MyPromise((resolve) => setTimeout(() => resolve("fast"), 5));
  const slow = new MyPromise((resolve) => setTimeout(() => resolve("slow"), 50));

  const winner = await MyPromise.race([slow, fast]);
  assert.equal(winner, "fast");
});

test("static MyPromise.allSettled reports all outcomes", async () => {
  const results = await MyPromise.allSettled([
    MyPromise.resolve("success"),
    MyPromise.reject("failure"),
  ]);

  assert.deepEqual(results, [
    { status: "fulfilled", value: "success" },
    { status: "rejected", reason: "failure" },
  ]);
});

test("static MyPromise.any resolves with first fulfilled promise", async () => {
  const p1 = new MyPromise((_, reject) => setTimeout(() => reject("e1"), 5));
  const p2 = new MyPromise((resolve) => setTimeout(() => resolve("first-success"), 10));
  const p3 = new MyPromise((resolve) => setTimeout(() => resolve("second-success"), 50));

  const val = await MyPromise.any([p1, p2, p3]);
  assert.equal(val, "first-success");
});

test("static MyPromise.any rejects with AggregateError when all fail", async () => {
  let aggregateErr = null;
  try {
    await MyPromise.any([
      MyPromise.reject("error-1"),
      MyPromise.reject("error-2"),
    ]);
  } catch (err) {
    aggregateErr = err;
  }

  assert.ok(aggregateErr instanceof AggregateError);
  assert.deepEqual(aggregateErr.errors, ["error-1", "error-2"]);
});

test("combinators support Set and non-array iterables", async () => {
  const mySet = new Set([
    MyPromise.resolve(10),
    MyPromise.resolve(20),
    30,
  ]);

  const allRes = await MyPromise.all(mySet);
  assert.deepEqual(allRes, [10, 20, 30]);

  const settledRes = await MyPromise.allSettled(mySet);
  assert.equal(settledRes.length, 3);
  assert.equal(settledRes[0].value, 10);
});

test("combinators reject with TypeError on non-iterable arguments", async () => {
  let thrown = null;
  try {
    await MyPromise.all(12345);
  } catch (err) {
    thrown = err;
  }
  assert.ok(thrown instanceof TypeError);
  assert.match(thrown.message, /not iterable/i);
});

test("unhandled rejection notification hook", async () => {
  let interceptedReason = null;
  let interceptedPromise = null;

  MyPromise.setUnhandledRejectionHandler((reason, p) => {
    interceptedReason = reason;
    interceptedPromise = p;
  });

  const abandonedPromise = new MyPromise((_, reject) => {
    reject("unhandled-failure-test");
  });

  // Give microtask tick time to process unhandled rejection
  await new Promise((resolve) => setTimeout(resolve, 30));

  assert.equal(interceptedReason, "unhandled-failure-test");
  assert.equal(interceptedPromise, abandonedPromise);

  // Clean up hook
  MyPromise.setUnhandledRejectionHandler(null);
});

test("deep multi-tier recursive promise unwrapping in constructor resolve", async () => {
  const deepPromise = new MyPromise((resolve) => {
    resolve(
      new MyPromise((res2) => {
        res2(
          new MyPromise((res3) => {
            setTimeout(() => res3("deep-leaf-value"), 10);
          })
        );
      })
    );
  });

  const val = await deepPromise;
  assert.equal(val, "deep-leaf-value");
});


test("constructor throws TypeError on non-function executor and locks first resolve(pendingPromise)", async () => {
  assert.throws(() => new MyPromise(123), TypeError);

  const delayed = new MyPromise((res) => setTimeout(() => res("from-pending"), 15));
  const locked = new MyPromise((resolve, reject) => {
    resolve(delayed);
    resolve("ignored-second");
    reject(new Error("ignored-reject"));
  });
  assert.equal(await locked, "from-pending");
});

test("MyPromise.resolve assimilates foreign thenables and finally(nonFn) passes through", async () => {
  const foreign = {
    then(onFulfilled) {
      onFulfilled(99);
    },
  };
  assert.equal(await MyPromise.resolve(foreign), 99);
  assert.equal(await MyPromise.resolve(7).finally(null), 7);

  let selfRef;
  const cyclic = new MyPromise((resolve) => {
    queueMicrotask(() => resolve(selfRef));
  });
  selfRef = cyclic;
  await assert.rejects(async () => {
    await cyclic;
  }, TypeError);
});

test("Rule 2.3.3.1: .then return value accesses x.then getter at most once", async () => {
  let nonThenableAccesses = 0;
  const plainWithGetter = {};
  Object.defineProperty(plainWithGetter, "then", {
    get() {
      nonThenableAccesses += 1;
      if (nonThenableAccesses > 1) {
        throw new Error("x.then accessed more than once");
      }
      return undefined;
    },
  });

  // Observe directly via MyPromise.then (native await itself probes x.then on its own resolution)
  await new Promise((done, fail) => {
    MyPromise.resolve(1)
      .then(() => plainWithGetter)
      .then((val) => {
        try {
          assert.equal(val, plainWithGetter);
          assert.equal(nonThenableAccesses, 1);
          done();
        } catch (err) {
          fail(err);
        }
      }, fail);
  });

  let thenableAccesses = 0;
  const foreignThenable = {};
  Object.defineProperty(foreignThenable, "then", {
    get() {
      thenableAccesses += 1;
      if (thenableAccesses > 1) {
        throw new Error("thenable.then accessed more than once");
      }
      return (onFulfilled) => onFulfilled("once-only");
    },
  });

  const resolvedForeign = await MyPromise.resolve(2).then(() => foreignThenable);
  assert.equal(resolvedForeign, "once-only");
  assert.equal(thenableAccesses, 1);
});
