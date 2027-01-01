// Dates and food amounts. No DOM here, so it can be tested in Node.
export const CATEGORIES = [
  { key: 'carb', name: 'Carbs' },
  { key: 'protein', name: 'Protein' },
  { key: 'veg', name: 'Veges' },
  { key: 'fruit', name: 'Fruit' },
  { key: 'other', name: 'Other' },
];
const isCategory = c => CATEGORIES.some(x => x.key === c);

// The user's own list starts with these. A food's id never changes, so it can be renamed.
export const STARTER_FOODS = [
  { id: 'oatmeal', name: 'Oatmeal', cat: 'carb' },
  { id: 'rice', name: 'Rice', cat: 'carb' },
  { id: 'beef', name: 'Beef', cat: 'protein' },
  { id: 'pork', name: 'Pork', cat: 'protein' },
  { id: 'egg', name: 'Eggs', cat: 'protein' },
  { id: 'broccoli', name: 'Broccoli', cat: 'veg' },
];
// Before foods could be named, a meal was { rice, beef, veg, egg }.
const OLD_IDS = ['rice', 'beef', 'veg', 'egg'];
const OLD_VEG = { id: 'veg', name: 'Veges', cat: 'veg' };

export const MAX_NAME = 30;
export const cleanName = n => typeof n === 'string' ? n.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME).trim() : '';
const sameName = (a, b) => cleanName(a).toLowerCase() === cleanName(b).toLowerCase();
export const findFood = (foods, name) => foods.find(f => sameName(f.name, name));

export const MAX_MEALS = 3;
export const MAX_GRAMS = 999;

const pad = n => String(n).padStart(2, '0');

export const toKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return toKey(d); };

export function daysBetween(from, to) {
  const out = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}

export const weekOf = k => { const s = addDays(k, -fromKey(k).getDay()); return daysBetween(s, addDays(s, 6)); };

// Whole weeks, Sunday first, covering the month.
export function monthWeeks(year, month) {
  const first = new Date(year, month, 1);
  const last = toKey(new Date(year, month + 1, 0));
  const weeks = [];
  for (let k = addDays(toKey(first), -first.getDay()); k <= last; k = addDays(k, 7))
    weeks.push(daysBetween(k, addDays(k, 6)));
  return weeks;
}

export function cleanAmount(v) {
  const n = Math.round(Number(v) * 10) / 10;
  return Number.isFinite(n) ? Math.min(MAX_GRAMS, Math.max(0, n)) : 0;
}

export const MAX_NOTE = 120;
// How much of a fed meal was eaten. Optional.
export const ATE = [
  { key: 'all', name: 'All', says: 'ate all' },
  { key: 'some', name: 'Some', says: 'ate some' },
  { key: 'none', name: 'None', says: 'ate none' },
];

// [{ id, g }], one entry per food, only foods with an amount.
function cleanItems(meal) {
  const raw = Array.isArray(meal?.items) ? meal.items : OLD_IDS.map(id => ({ id, g: meal?.[id] }));
  const sum = new Map();
  for (const item of raw) {
    const g = cleanAmount(item?.g);
    if (typeof item?.id === 'string' && item.id && g) sum.set(item.id, cleanAmount((sum.get(item.id) ?? 0) + g));
  }
  return [...sum].map(([id, g]) => ({ id, g }));
}

// Keeps up to three meals and drops those with no food in them, unless they were fed.
// `fed`, `ate` and `note` are only present when set.
export function cleanMeals(meals) {
  if (!Array.isArray(meals)) return [];
  return meals
    .map(m => {
      const out = { items: cleanItems(m) };
      const note = typeof m?.note === 'string' ? m.note.trim().slice(0, MAX_NOTE) : '';
      if (m?.fed === true) out.fed = true;
      if (ATE.some(a => a.key === m?.ate)) out.ate = m.ate;
      if (note) out.note = note;
      return out;
    })
    .filter(m => m.fed || m.items.length)
    .slice(0, MAX_MEALS);
}

export function cleanDays(days) {
  const out = {};
  for (const [k, meals] of Object.entries(days ?? {})) {
    if (!/^\d{4}-\d\d-\d\d$/.test(k) || toKey(fromKey(k)) !== k) continue;
    const m = cleanMeals(meals);
    if (m.length) out[k] = m;
  }
  return out;
}

// The days in a backup file. Throws if it isn't one, or if it has days but none can be read,
// so that a damaged file can't empty the calendar.
export function readBackup(data, app) {
  const raw = data?.app === app ? data.days : null;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('not a backup');
  const days = cleanDays(raw);
  if (Object.keys(raw).length && !Object.keys(days).length) throw new Error('damaged backup');
  return days;
}

// Every food used in `days` is in the result, whatever state the saved list is in.
export function cleanFoods(raw, days) {
  const out = [], ids = new Set();
  const add = f => { if (!ids.has(f.id)) { ids.add(f.id); out.push(f); } };
  if (Array.isArray(raw)) {
    for (const f of raw) {
      const name = cleanName(f?.name);
      if (typeof f?.id === 'string' && f.id && name) add({ id: f.id, name, cat: isCategory(f.cat) ? f.cat : 'other' });
    }
  } else STARTER_FOODS.forEach(f => add({ ...f }));
  for (const id of usedFoods(days).keys())
    add({ ...([...STARTER_FOODS, OLD_VEG].find(f => f.id === id) ?? { id, name: cleanName(id) || 'Food', cat: 'other' }) });
  return out;
}

// Food id -> on how many days it is used.
export function usedFoods(days) {
  const used = new Map();
  for (const meals of Object.values(days))
    for (const id of new Set(meals.flatMap(m => m.items.map(i => i.id)))) used.set(id, (used.get(id) ?? 0) + 1);
  return used;
}

export function newFoodId(foods, name) {
  const base = cleanName(name).toLowerCase();
  let id = base;
  for (let n = 2; foods.some(f => f.id === id); n++) id = `${base}-${n}`;
  return id;
}

// Turns what was typed ({ name, cat, g } per food) into meals, adding new foods to the list.
// A different category for a known food changes it in the list, so it changes everywhere.
export function namedMeals(foods, typed) {
  const list = foods.map(f => ({ ...f }));
  const meals = typed.map(meal => ({
    ...meal,
    items: meal.items.filter(i => cleanName(i.name)).map(i => {
      let food = findFood(list, i.name);
      if (!food) list.push(food = { id: newFoodId(list, i.name), name: cleanName(i.name), cat: 'other' });
      if (isCategory(i.cat)) food.cat = i.cat;
      return { id: food.id, g: i.g };
    }),
  }));
  return { foods: list, meals: cleanMeals(meals) };
}

const round = n => Math.round(n * 10) / 10;

// Food id -> grams, over all meals of the given days.
export function totals(days, keys) {
  const sum = new Map();
  for (const k of keys) for (const m of days[k] ?? []) for (const { id, g } of m.items) sum.set(id, round((sum.get(id) ?? 0) + g));
  return sum;
}

// Food id -> grams, over the planned meals that have not been fed.
export function toPrepare(days, keys) {
  const open = {};
  for (const k of keys) if (days[k]) open[k] = days[k].filter(m => !m.fed);
  return totals(open, keys);
}

// Groups { id: grams } entries: the categories that have food, each with its total and its foods.
export function byCategory(entries, foods) {
  const grams = new Map(entries);
  return CATEGORIES.map(c => {
    const list = foods.filter(f => f.cat === c.key && grams.has(f.id)).map(f => ({ ...f, g: grams.get(f.id) }));
    return { ...c, foods: list, g: round(list.reduce((s, f) => s + f.g, 0)) };
  }).filter(c => c.foods.length);
}

// The same amounts as a fresh plan, without the record of how it went.
export const asPlan = meals => cleanMeals(cleanMeals(meals).map(({ items }) => ({ items })));
export const hasFed = meals => (meals ?? []).some(m => m.fed);

export function countFed(days, keys) {
  const all = keys.flatMap(k => days[k] ?? []);
  return { fed: all.filter(m => m.fed).length, all: all.length };
}

export function toggleFed(days, key, index) {
  const meals = days[key].map((m, i) => i === index ? { ...m, fed: !m.fed } : m);
  return { ...days, [key]: cleanMeals(meals) };
}

// Choosing the same answer again clears it.
export function setAte(days, key, index, ate) {
  const meals = days[key].map((m, i) => i === index ? { ...m, ate: m.ate === ate ? undefined : ate } : m);
  return { ...days, [key]: cleanMeals(meals) };
}

export function countAte(days, keys, ate) {
  return keys.flatMap(k => days[k] ?? []).filter(m => m.fed && m.ate === ate).length;
}

// Fills the days of a week that have no plan from the same weekdays a week earlier.
export function copyPreviousWeek(days, week) {
  const out = { ...days };
  let filled = 0;
  for (const k of week) {
    const meals = asPlan(days[addDays(k, -7)]);
    if (days[k] || !meals.length) continue;
    out[k] = meals;
    filled++;
  }
  return { days: out, filled };
}

// `from` gets the meals as they are. Later days get them as a plan, and days already fed are left alone.
export function setRange(days, from, to, meals) {
  const out = { ...days };
  for (const k of daysBetween(from, to)) {
    if (k !== from && hasFed(days[k])) continue;
    const clean = k === from ? cleanMeals(meals) : asPlan(meals);
    if (clean.length) out[k] = clean;
    else delete out[k];
  }
  return out;
}

// A new day starts as the latest earlier planned day, so it also gets the same number of meals.
export function suggestDay(days, key) {
  const prev = Object.keys(days).filter(k => k < key).sort().pop();
  return prev ? asPlan(days[prev]) : [];
}

// Starting amounts for a new meal: the same meal on the latest earlier day.
export function suggestMeal(days, key, index) {
  const prev = Object.keys(days).filter(k => k < key && days[k][index]).sort().pop();
  return prev ? asPlan([days[prev][index]])[0] ?? null : null;
}
