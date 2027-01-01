// Dates and food amounts. No DOM here, so it can be tested in Node.
export const FOODS = [
  { key: 'rice', name: 'Rice' },
  { key: 'beef', name: 'Beef' },
  { key: 'veg', name: 'Veges' },
  { key: 'egg', name: 'Eggs' },
];
export const MAX_MEALS = 3;
export const MAX_GRAMS = 999;

const pad = n => String(n).padStart(2, '0');
// How many meals a new day opens with.
export const cleanPerDay = v => [1, 2, 3].includes(Number(v)) ? Number(v) : 1;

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

// Keeps up to three meals and drops those with no food in them, unless they were fed.
// `fed`, `ate` and `note` are only present when set.
export function cleanMeals(meals) {
  if (!Array.isArray(meals)) return [];
  return meals
    .map(m => {
      const out = Object.fromEntries(FOODS.map(f => [f.key, cleanAmount(m?.[f.key])]));
      const note = typeof m?.note === 'string' ? m.note.trim().slice(0, MAX_NOTE) : '';
      if (m?.fed === true) out.fed = true;
      if (ATE.some(a => a.key === m?.ate)) out.ate = m.ate;
      if (note) out.note = note;
      return out;
    })
    .filter(m => m.fed || FOODS.some(f => m[f.key] > 0))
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

export function totals(days, keys) {
  const sum = Object.fromEntries(FOODS.map(f => [f.key, 0]));
  for (const k of keys) for (const m of days[k] ?? []) for (const f of FOODS) sum[f.key] += m[f.key];
  for (const f of FOODS) sum[f.key] = Math.round(sum[f.key] * 10) / 10;
  return sum;
}

// The same amounts as a fresh plan, without the record of how it went.
export const asPlan = meals => cleanMeals(cleanMeals(meals).map(({ fed, ate, note, ...amounts }) => amounts));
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

// Starting amounts for a new meal: the same meal on the latest earlier day.
export function suggestMeal(days, key, index) {
  const prev = Object.keys(days).filter(k => k < key && days[k][index]).sort().pop();
  return prev ? asPlan([days[prev][index]])[0] ?? null : null;
}
