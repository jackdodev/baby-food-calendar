import test from 'node:test';
import assert from 'node:assert/strict';
import { daysBetween, leftToPrepare } from '../public/plan.js';

const A = { rice: 40, beef: 15, veg: 20, egg: 0 };

test('left to prepare skips fed and past meals', () => {
  const d = { '2027-01-04': [A], '2027-01-05': [{ ...A, fed: true }, A], '2027-01-06': [A] };
  const keys = daysBetween('2027-01-03', '2027-01-09');
  assert.deepEqual(leftToPrepare(d, keys, '2027-01-05'), { rice: 80, beef: 30, veg: 40, egg: 0 });
  assert.equal(leftToPrepare(d, keys, '2027-02-01').rice, 0);
});
