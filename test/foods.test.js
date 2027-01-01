import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_FOODS, cleanDays, cleanFoods, cleanMeals, namedMeals, newFoodId, byCategory, totals, toPrepare, suggestDay, usedFoods } from '../public/plan.js';

const old = { '2027-01-04': [{ rice: 40, beef: 15, veg: 20, egg: 0, fed: true, ate: 'some', note: 'ok' }, { rice: 0, beef: 0, veg: 0, egg: 10 }] };

test('plans saved before foods had names still open', () => {
  const days = cleanDays(old);
  assert.deepEqual(days['2027-01-04'], [
    { items: [{ id: 'rice', g: 40 }, { id: 'beef', g: 15 }, { id: 'veg', g: 20 }], fed: true, ate: 'some', note: 'ok' },
    { items: [{ id: 'egg', g: 10 }] },
  ]);
  assert.deepEqual(cleanDays(days), days);
  assert.equal(cleanFoods(undefined, days).find(f => f.id === 'veg').name, 'Veges');
  assert.deepEqual(cleanFoods(undefined, {}), STARTER_FOODS);
});
test('the food list is cleaned and keeps every food in use', () => {
  const days = { '2027-01-04': [{ items: [{ id: 'kiwi', g: 5 }] }] };
  const raw = [{ id: 'a', name: '  Sweet   potato ', cat: 'carb' }, { id: 'a', name: 'Again', cat: 'veg' }, { id: 'b', name: '' }, { id: 'c', name: 'Tofu', cat: 'nope' }, null];
  assert.deepEqual(cleanFoods(raw, days), [{ id: 'a', name: 'Sweet potato', cat: 'carb' }, { id: 'c', name: 'Tofu', cat: 'other' }, { id: 'kiwi', name: 'kiwi', cat: 'other' }]);
  assert.deepEqual([...usedFoods(days)], [['kiwi', 1]]);
  assert.deepEqual(cleanFoods([], {}), []);
});
test('typed foods match the list, add to it, and carry their category', () => {
  const r = namedMeals(STARTER_FOODS, [
    { items: [{ name: ' BEEF ', cat: 'protein', g: '15' }, { name: 'Salmon', cat: 'protein', g: 10 }, { name: '', cat: '', g: '' }], fed: true },
    { items: [{ name: 'salmon', cat: 'protein', g: 5 }, { name: 'Oatmeal', cat: 'other', g: 30 }] },
  ]);
  assert.equal(r.foods.length, STARTER_FOODS.length + 1);
  assert.equal(r.foods.find(f => f.id === 'oatmeal').cat, 'other');
  assert.equal(STARTER_FOODS[0].cat, 'carb');
  assert.deepEqual(r.meals, [{ items: [{ id: 'beef', g: 15 }, { id: 'salmon', g: 10 }], fed: true }, { items: [{ id: 'salmon', g: 5 }, { id: 'oatmeal', g: 30 }] }]);
});
test('a name freed by renaming gets a new id', () => {
  assert.equal(newFoodId([{ id: 'beef', name: 'Minced beef' }], 'Beef'), 'beef-2');
});
test('the same food twice in a meal is added up, and amounts group by category', () => {
  const [m] = cleanMeals([{ items: [{ id: 'beef', g: 10 }, { id: 'egg', g: 5.5 }, { id: 'beef', g: 2.1 }, { id: 'rice', g: 40 }] }]);
  assert.equal(m.items.length, 3);
  const cats = byCategory(totals({ x: [m] }, ['x']), STARTER_FOODS);
  assert.deepEqual(cats.map(c => [c.key, c.g, c.foods.map(f => f.name)]), [['carb', 40, ['Rice']], ['protein', 17.6, ['Beef', 'Eggs']]]);
});
test('only meals still to feed have to be prepared', () => {
  const beef = { items: [{ id: 'beef', g: 10 }] };
  const d = { a: [{ ...beef, fed: true }, beef], b: [beef], c: [beef] };
  assert.deepEqual([...toPrepare(d, ['a', 'b'])], [['beef', 20]]);
  assert.equal(toPrepare({ a: [{ ...beef, fed: true }] }, ['a']).size, 0);
  assert.equal(toPrepare({}, ['a']).size, 0);
});
test('a new day starts like the last planned day, without its record', () => {
  const m = g => ({ items: [{ id: 'beef', g }] });
  const d = { '2027-01-04': [m(1)], '2027-01-06': [{ ...m(2), fed: true, ate: 'some', note: 'x' }, m(3)], '2027-01-09': [m(4)] };
  assert.deepEqual(suggestDay(d, '2027-01-08'), [m(2), m(3)]);
  assert.deepEqual(suggestDay(d, '2027-01-04'), []);
});
