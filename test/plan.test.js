import test from 'node:test';
import assert from 'node:assert/strict';
import { monthWeeks, daysBetween, cleanMeals, cleanDays, totals, setRange, suggestMeal, toggleFed, countFed, copyPreviousWeek, weekOf } from '../public/plan.js';

const meal = (o, rest) => ({ items: Object.entries(o).map(([id, g]) => ({ id, g })), ...rest });
const A = meal({ rice: 40, beef: 15, veg: 20 });
const A60 = meal({ rice: 60, beef: 15, veg: 20 });

test('month weeks cover the month in whole weeks', () => {
  for (let i = 0; i < 48; i++) {
    const w = monthWeeks(2026, i);
    assert.ok(w.every(x => x.length === 7));
    assert.equal(new Set(w.flat()).size, w.length * 7);
  }
  assert.equal(monthWeeks(2026, 1).length, 4); // Feb 2026 starts on a Sunday
  assert.equal(monthWeeks(2027, 0)[0][0], '2026-12-27');
});
test('ranges cross years and leap days', () => {
  assert.deepEqual(daysBetween('2026-12-31', '2027-01-01'), ['2026-12-31', '2027-01-01']);
  assert.equal(daysBetween('2028-02-28', '2028-03-01').length, 3);
});
test('at most three meals, no empty or bad amounts', () => {
  assert.equal(cleanMeals([A, A, A, A]).length, 3);
  assert.deepEqual(cleanMeals([meal({ rice: '' }), meal({ rice: '12.34', beef: -5, veg: 'x', egg: 5000 })]), [meal({ rice: 12.3, egg: 999 })]);
  assert.deepEqual(Object.keys(cleanDays({ '2027-02-30': [A], bad: [A], '2027-02-01': [A], '2027-02-02': [] })), ['2027-02-01']);
});
test('repeat, clear and totals', () => {
  let d = setRange({}, '2027-01-01', '2027-01-03', [A, A]);
  assert.deepEqual(totals(d, daysBetween('2027-01-01', '2027-01-31')), new Map([['rice', 240], ['beef', 90], ['veg', 120]]));
  d = setRange(d, '2027-01-02', '2027-01-02', []);
  assert.deepEqual(Object.keys(d), ['2027-01-01', '2027-01-03']);
  assert.deepEqual(suggestMeal(d, '2027-01-05', 1), A);
  assert.equal(suggestMeal(d, '2027-01-01', 0), null);
});
test('fed record stays on its own day', () => {
  let d = setRange({}, '2027-01-01', '2027-01-03', [A]);
  d = toggleFed(d, '2027-01-02', 0);
  assert.deepEqual(countFed(d, Object.keys(d)), { fed: 1, all: 3 });
  const B = { ...A60, fed: true, note: 'ate half' };
  d = setRange(d, '2027-01-01', '2027-01-04', [B]);
  assert.deepEqual(d['2027-01-01'], [B]);
  assert.deepEqual(d['2027-01-02'], [{ ...A, fed: true }]); // already fed: untouched
  assert.deepEqual(d['2027-01-03'], [A60]);
  assert.deepEqual(suggestMeal(d, '2027-01-02', 0), A60);
  const back = toggleFed(d, '2027-01-01', 0)['2027-01-01'][0];
  assert.equal(back.fed, undefined);
  assert.equal(back.note, 'ate half');
});
test('copy previous week fills only empty days', () => {
  const d = { '2027-01-04': [{ ...A, fed: true }], '2027-01-05': [A], '2027-01-12': [A60] };
  const r = copyPreviousWeek(d, weekOf('2027-01-13'));
  assert.equal(r.filled, 1);
  assert.deepEqual(r.days['2027-01-11'], [A]);
  assert.equal(r.days['2027-01-12'][0].items[0].g, 60);
});
