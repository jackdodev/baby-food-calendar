import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanMeals, setRange, toggleFed, copyPreviousWeek, weekOf, setAte, countAte } from '../public/plan.js';

const A = { items: [{ id: 'rice', g: 40 }, { id: 'beef', g: 15 }] };

test('how much was eaten is recorded, cleared and never copied', () => {
  let d = setAte({ '2027-01-04': [{ ...A, fed: true }] }, '2027-01-04', 0, 'some');
  assert.equal(d['2027-01-04'][0].ate, 'some');
  assert.equal(countAte(d, ['2027-01-04'], 'some'), 1);
  assert.deepEqual(copyPreviousWeek(d, weekOf('2027-01-11')).days['2027-01-11'], [A]);
  assert.deepEqual(setRange(d, '2027-01-04', '2027-01-05', d['2027-01-04'])['2027-01-05'], [A]);
  assert.equal(countAte(toggleFed(d, '2027-01-04', 0), ['2027-01-04'], 'some'), 0); // not fed after all
  d = setAte(d, '2027-01-04', 0, 'some');
  assert.equal('ate' in d['2027-01-04'][0], false);
  assert.equal('ate' in cleanMeals([{ ...A, ate: '<b>' }])[0], false);
});
