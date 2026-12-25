/**
 * Promises/A+ Compliant Specification Engine from Scratch.
 * Implements 3 states, microtask queuing, then chaining, and the Promise Resolution Procedure [[Resolve]].
 */

const PENDING = "pending";
const FULFILLED = "fulfilled";
const REJECTED = "rejected";

/**
 * Schedule callback execution asynchronously on the microtask queue.
 */
function runAsync(callback) {
  if (typeof queueMicrotask === "function") {
    queueMicrotask(callback);
  } else if (typeof process !== "undefined" && typeof process.nextTick === "function") {
    process.nextTick(callback);
  } else {
    setTimeout(callback, 0);
  }
}

/**
 * The Promise Resolution Procedure: [[Resolve]](promise2, x)
 * Evaluates x to fulfill or reject promise2 according to Promises/A+ Rule 2.3.
 */
function resolvePromise(promise2, x, resolve, reject) {
  // Rule 2.3.1: If promise2 and x refer to the same object, reject promise2 with a TypeError
  if (promise2 === x) {
    return reject(new TypeError("Chaining cycle detected for promise"));
  }

  // Rule 2.3.2: If x is a promise, adopt its state
  if (x instanceof MyPromise) {
    return x.then(
      (y) => resolvePromise(promise2, y, resolve, reject),
      (r) => reject(r)
    );
  }

  // Rule 2.3.3: If x is an object or function
  if (x !== null && (typeof x === "object" || typeof x === "function")) {
    let called = false;
    try {
      // Rule 2.3.3.1: Retrieve x.then
      const then = x.then;

      if (typeof then === "function") {
        // Rule 2.3.3.3: Call then with x as this
        then.call(
          x,
          (y) => {
            if (called) return;
            called = true;
            resolvePromise(promise2, y, resolve, reject);
          },
          (r) => {
            if (called) return;
            called = true;
            reject(r);
          }
        );
      } else {
        // Rule 2.3.3.4: If then is not a function, fulfill promise with x
        resolve(x);
      }
    } catch (error) {
      // Rule 2.3.3.2 & 2.3.3.3.4: If retrieving or calling x.then throws
      if (called) return;
      called = true;
      reject(error);
    }
  } else {
    // Rule 2.3.4: If x is not an object or function, fulfill promise with x
    resolve(x);
  }
}

export class MyPromise {
  static onUnhandledRejection = null;

  static setUnhandledRejectionHandler(fn) {
    MyPromise.onUnhandledRejection = fn;
  }

  constructor(executor) {
    if (typeof executor !== "function") {
      throw new TypeError(`Promise resolver ${executor} is not a function`);
    }

    this.state = PENDING;
    this.value = undefined;
    this.reason = undefined;
    this.hasRejectionHandler = false;
    this.onFulfilledCallbacks = [];
    this.onRejectedCallbacks = [];

    let settled = false;

    const fulfill = (value) => {
      if (this.state === PENDING) {
        this.state = FULFILLED;
        this.value = value;
        const callbacks = this.onFulfilledCallbacks;
        this.onFulfilledCallbacks = [];
        this.onRejectedCallbacks = [];
        callbacks.forEach((cb) => cb());
      }
    };

    const fail = (reason) => {
      if (this.state === PENDING) {
        this.state = REJECTED;
        this.reason = reason;
        const callbacks = this.onRejectedCallbacks;
        this.onFulfilledCallbacks = [];
        this.onRejectedCallbacks = [];
        callbacks.forEach((cb) => cb());

        runAsync(() => {
          if (!this.hasRejectionHandler && typeof MyPromise.onUnhandledRejection === "function") {
            MyPromise.onUnhandledRejection(reason, this);
          }
        });
      }
    };

    const resolve = (value) => {
      if (settled) return;
      settled = true;
      resolvePromise(this, value, fulfill, fail);
    };

    const reject = (reason) => {
      if (settled) return;
      settled = true;
      fail(reason);
    };

    try {
      executor(resolve, reject);
    } catch (error) {
      reject(error);
    }
  }

  /**
   * Register onFulfilled and onRejected callbacks, returning a new Promise (Rule 2.2).
   */
  then(onFulfilled, onRejected) {
    if (typeof onRejected === "function") {
      this.hasRejectionHandler = true;
    }

    const realOnFulfilled = typeof onFulfilled === "function" ? onFulfilled : (v) => v;
    const realOnRejected =
      typeof onRejected === "function"
        ? onRejected
        : (err) => {
            throw err;
          };

    const promise2 = new MyPromise((resolve, reject) => {
      if (this.state === FULFILLED) {
        runAsync(() => {
          try {
            const x = realOnFulfilled(this.value);
            resolvePromise(promise2, x, resolve, reject);
          } catch (error) {
            reject(error);
          }
        });
      } else if (this.state === REJECTED) {
        runAsync(() => {
          try {
            const x = realOnRejected(this.reason);
            resolvePromise(promise2, x, resolve, reject);
          } catch (error) {
            reject(error);
          }
        });
      } else if (this.state === PENDING) {
        this.onFulfilledCallbacks.push(() => {
          runAsync(() => {
            try {
              const x = realOnFulfilled(this.value);
              resolvePromise(promise2, x, resolve, reject);
            } catch (error) {
              reject(error);
            }
          });
        });

        this.onRejectedCallbacks.push(() => {
          runAsync(() => {
            try {
              const x = realOnRejected(this.reason);
              resolvePromise(promise2, x, resolve, reject);
            } catch (error) {
              reject(error);
            }
          });
        });
      }
    });

    return promise2;
  }

  /**
   * Catch rejection handler shorthand.
   */
  catch(onRejected) {
    return this.then(null, onRejected);
  }

  /**
   * Finally callback invoked when promise settles.
   */
  finally(callback) {
    if (typeof callback !== "function") {
      return this.then(callback, callback);
    }
    return this.then(
      (value) => MyPromise.resolve(callback()).then(() => value),
      (reason) =>
        MyPromise.resolve(callback()).then(() => {
          throw reason;
        })
    );
  }

  static resolve(value) {
    if (value instanceof MyPromise) {
      return value;
    }
    return new MyPromise((resolve) => resolve(value));
  }

  static reject(reason) {
    return new MyPromise((_, reject) => reject(reason));
  }

  static all(iterable) {
    return new MyPromise((resolve, reject) => {
      if (iterable == null || typeof iterable[Symbol.iterator] !== "function") {
        return reject(new TypeError("Argument is not iterable"));
      }
      const items = Array.from(iterable);
      if (items.length === 0) {
        return resolve([]);
      }

      const results = new Array(items.length);
      let completed = 0;

      items.forEach((item, index) => {
        MyPromise.resolve(item).then(
          (val) => {
            results[index] = val;
            completed += 1;
            if (completed === items.length) {
              resolve(results);
            }
          },
          (err) => {
            reject(err);
          }
        );
      });
    });
  }

  static race(iterable) {
    return new MyPromise((resolve, reject) => {
      if (iterable == null || typeof iterable[Symbol.iterator] !== "function") {
        return reject(new TypeError("Argument is not iterable"));
      }
      const items = Array.from(iterable);
      items.forEach((item) => {
        MyPromise.resolve(item).then(resolve, reject);
      });
    });
  }

  static allSettled(iterable) {
    return new MyPromise((resolve, reject) => {
      if (iterable == null || typeof iterable[Symbol.iterator] !== "function") {
        return reject(new TypeError("Argument is not iterable"));
      }
      const items = Array.from(iterable);
      if (items.length === 0) {
        return resolve([]);
      }

      const results = new Array(items.length);
      let completed = 0;

      items.forEach((item, index) => {
        MyPromise.resolve(item).then(
          (value) => {
            results[index] = { status: "fulfilled", value };
            completed += 1;
            if (completed === items.length) resolve(results);
          },
          (reason) => {
            results[index] = { status: "rejected", reason };
            completed += 1;
            if (completed === items.length) resolve(results);
          }
        );
      });
    });
  }

  static any(iterable) {
    return new MyPromise((resolve, reject) => {
      if (iterable == null || typeof iterable[Symbol.iterator] !== "function") {
        return reject(new TypeError("Argument is not iterable"));
      }
      const items = Array.from(iterable);
      if (items.length === 0) {
        return reject(new AggregateError([], "All promises were rejected"));
      }

      const errors = new Array(items.length);
      let rejectedCount = 0;

      items.forEach((item, index) => {
        MyPromise.resolve(item).then(
          (val) => {
            resolve(val);
          },
          (err) => {
            errors[index] = err;
            rejectedCount += 1;
            if (rejectedCount === items.length) {
              reject(new AggregateError(errors, "All promises were rejected"));
            }
          }
        );
      });
    });
  }
}

export default MyPromise;
