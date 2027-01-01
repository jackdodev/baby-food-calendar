import test from 'node:test';
import assert from 'node:assert/strict';
import { readBackup } from '../public/plan.js';

const A = { items: [{ id: 'rice', g: 40 }, { id: 'beef', g: 15 }] };

test('a damaged backup is refused', () => {
  const ok = { app: 'x', days: { '2027-01-04': [A] } };
  assert.deepEqual(readBackup(ok, 'x'), ok.days);
  assert.deepEqual(readBackup({ app: 'x', days: {} }, 'x'), {});
  for (const bad of [null, {}, { app: 'y', days: {} }, { app: 'x' }, { app: 'x', days: [] }, { app: 'x', days: { a: 1 } }])
    assert.throws(() => readBackup(bad, 'x'));
});
