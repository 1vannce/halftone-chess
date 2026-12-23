import assert from 'node:assert/strict';
import { test } from 'node:test';

test('CI fails on a broken test (temporary)', () => {
  assert.equal(1 + 1, 3);
});
