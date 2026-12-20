import test from "node:test";
import assert from "node:assert/strict";
import { sample, run, transition } from "./public/engine.mjs";
test("reject incomplete and empty batches", () => {
  assert.throws(() => run([]));
  assert.throws(() => run([[""]]));
});
test("CloudGuard sample and edge cases", () => {
  const result = run(sample);
  assert.equal(result.stats["Idle spend"], "$317.90");
  assert.throws(() => run([["x", "y", "1", "745", "1"]]));
});
