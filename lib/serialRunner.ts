// Runs jobs strictly one after another, in the order they were handed in, however long each takes. A job that fails never blocks the next.
// Used so photos picked or taken one after another are stored in that order, even when an earlier one is slower than a later one.
export function createSerialRunner() {
  let tail: Promise<unknown> = Promise.resolve();
  return function run<T>(job: () => Promise<T>): Promise<T> {
    const result = tail.then(() => job());
    tail = result.catch(() => undefined);
    return result;
  };
}
