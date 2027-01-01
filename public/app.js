import { readBackup } from './plan.js';
import { CATEGORIES, MAX_MEALS, MAX_GRAMS, MAX_NOTE, MAX_NAME, weekOf, asPlan, hasFed, countFed, toggleFed, copyPreviousWeek, toKey, fromKey, addDays, daysBetween, monthWeeks,
  cleanMeals, cleanDays, cleanFoods, cleanName, findFood, newFoodId, usedFoods, namedMeals, totals, toPrepare, byCategory, setRange, suggestDay, suggestMeal } from './plan.js';

import { ATE, setAte, countAte } from './plan.js';

const $ = id => document.getElementById(id);
const STORE = 'baby-food-calendar';
const fmt = opts => d => d.toLocaleDateString('en-US', opts);
const longDate = fmt({ weekday: 'long', month: 'long', day: 'numeric' });
const shortDate = fmt({ month: 'short', day: 'numeric' });
const monthName = fmt({ month: 'long' });
const esc = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const grams = n => n.toLocaleString('en-US');

/* ---------- storage ---------- */
function load() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(STORE)); } catch { /* start empty */ }
  return clean(saved);
}
function clean(saved) {
  const days = cleanDays(saved?.days);
  return { days, foods: cleanFoods(saved?.foods, days) };
}
let { days, foods } = load();
const asFile = s => ({ version: 2, foods: s.foods, days: s.days });

const SAVE_FAILED = 'Could not save. This browser is blocking storage or it is full.';
// `change` holds days, foods or both.
function store(change, message) {
  const before = { days, foods }, next = { ...before, ...change };
  try { localStorage.setItem(STORE, JSON.stringify(asFile(next))); }
  catch { toast(SAVE_FAILED); return false; }
  ({ days, foods } = next);
  refresh();
  // An older Undo would also take back this change, so it goes away.
  hideToast();
  if (message) toast(message, () => store(before));
  return true;
}
addEventListener('storage', e => {
  if (e.key !== STORE && e.key !== null) return;
  const before = JSON.stringify(days[editing]);
  ({ days, foods } = load());
  hideToast();
  refresh();
  if ($('editor').open) {
    if (JSON.stringify(days[editing]) !== before) changedElsewhere = true;
    updateHint();
  }
});

/* ---------- calendar page ---------- */
// `key` is any date on the shown page.
let shown = { view: 'month', key: toKey(new Date()) };
try { if (localStorage.getItem(STORE + '-view') === 'week') shown.view = 'week'; } catch { /* month */ }
const pageStart = ({ view, key }) => view === 'month' ? key.slice(0, 7) : weekOf(key)[0];

const foodName = id => foods.find(f => f.id === id)?.name ?? id;
const describe = meals => meals.length
  ? meals.map((m, i) => `meal ${i + 1}${m.fed ? ' fed' : ''}: ` + (m.items.map(i => `${foodName(i.id)} ${i.g} g`).join(', ') || 'no amounts')
    + (m.fed && m.ate ? `, ${ATE.find(a => a.key === m.ate).says}` : '')
    + (m.fed && m.note ? `, note: ${m.note}` : '')).join('; ')
  : 'no meals planned';

const openButton = (key, today) => `<button class="open" data-key="${key}" ${key === today ? 'aria-current="date"' : ''}
  aria-label="${longDate(fromKey(key))}, ${esc(describe(days[key] ?? []))}" ${shown.view === 'month' && days[key] ? `title="${esc(describe(days[key]).replaceAll('; ', '\n'))}"` : ''}></button>`;

const ateButtons = (m, attrs) => `<div class="ate" role="group" aria-label="How much was eaten">${ATE.map(a =>
  `<button type="button" ${attrs(a)} aria-pressed="${m.ate === a.key}" title="${a.says[0].toUpperCase() + a.says.slice(1)}">${a.name}</button>`).join('')}</div>`;

const fedBox = (key, i, m, today) => `<input type="checkbox" class="check${m.fed && m.ate ? ` ate-${m.ate}` : ''}" data-fed="${key}/${i}" ${m.fed ? 'checked' : ''}
  ${key > today && !m.fed ? 'disabled title="You can check this on the day"' : ''} aria-label="Meal ${i + 1} fed, ${longDate(fromKey(key))}">`;

const mealCategories = m => byCategory(m.items.map(i => [i.id, i.g]), foods);

function dayCell(key, month, today) {
  const d = fromKey(key), meals = days[key] ?? [];
  const lines = meals.map((m, i) => {
    const cats = mealCategories(m);
    return `<div class="meal${m.fed ? ' fed' : ''}${cats.length > 4 ? ' many' : ''}">${fedBox(key, i, m, today)}${cats.map(c =>
      `<span class="amt c-${c.key}${String(c.g).length > 4 ? ' long' : ''}" style="--n:${c.g}" aria-hidden="true">${c.g}</span>`).join('')}</div>`;
  }).join('');
  const allFed = meals.length && meals.every(m => m.fed);
  const left = ['none', 'some'].find(a => meals.some(m => m.fed && m.ate === a));
  return `<div class="day${d.getMonth() === month ? '' : ' other'}${key === today ? ' today' : ''}${allFed ? ' all-fed' : ''}${left ? ` had-${left}` : ''}">
    ${openButton(key, today)}<span class="num" aria-hidden="true">${d.getDate()}</span>${meals.some(m => m.fed && m.note) ? '<span class="has-note" aria-hidden="true">Note</span>' : ''}${lines}</div>`;
}

function weekDay(key, today) {
  const d = fromKey(key), meals = days[key] ?? [];
  const cards = meals.map((m, i) => `<div class="card${m.fed ? ' fed' : ''}">
      <label>${fedBox(key, i, m, today)}<span>Meal ${i + 1}${m.fed ? ' fed' : ''}</span></label>
      <div class="foods" aria-hidden="true">${mealCategories(m).flatMap(c => c.foods).map(f => `<span class="amt c-${f.cat}"><span>${esc(f.name)}</span> <b>${f.g} g</b></span>`).join('')}</div>
      ${m.fed ? `<div class="went"><span aria-hidden="true">Ate</span>${ateButtons(m, a => `data-ate="${key}/${i}/${a.key}"`)}</div>` : ''}
      ${m.fed && m.note ? `<p class="note">${esc(m.note)}</p>` : ''}
    </div>`).join('');
  return `<div class="day wday${key === today ? ' today' : ''}">${openButton(key, today)}
    <div class="date" aria-hidden="true">${d.toLocaleDateString('en-US', { weekday: 'short' })} <span class="num">${d.getDate()}</span></div>
    <div class="cards">${cards || '<span class="plan" aria-hidden="true">Plan meals</span>'}</div></div>`;
}

function monthGrid(y, m, today) {
  const weeks = monthWeeks(y, m);
  return `<div class="grid" style="--weeks:${weeks.length}">
      <div class="week names">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(n => `<span>${n}</span>`).join('')}<span class="prep-name">Week total</span></div>
      ${weeks.map(w => {
        const cats = byCategory(totals(days, w), foods);
        return `<div class="week">${w.map(k => dayCell(k, m, today)).join('')}
          <div class="prep${cats.length ? '' : ' empty'}">${cats.map(c => `<span class="c-${c.key}"><i>${c.name}</i> <b>${grams(c.g)} g</b></span>`).join('')}</div></div>`;
      }).join('')}
    </div>`;
}

function buildPage({ view, key }) {
  const today = toKey(new Date()), date = fromKey(key), y = date.getFullYear(), m = date.getMonth();
  const month = view === 'month', week = weekOf(key), end = fromKey(week[6]);
  const keys = month ? daysBetween(toKey(new Date(y, m, 1)), toKey(new Date(y, m + 1, 0))) : week;
  const some = countAte(days, keys, 'some'), none = countAte(days, keys, 'none');
  const went = [some && `<span class="went-some">${some} ate some</span>`, none && `<span class="went-none">${none} ate none</span>`].filter(Boolean).join(' ');
  const cats = byCategory(totals(days, keys), foods), count = countFed(days, keys);
  const prepare = byCategory(toPrepare(days, keys), foods).flatMap(c => c.foods);
  const sameMonth = week[0].slice(0, 7) === week[6].slice(0, 7);
  const name = month ? monthName(date) : `${shortDate(fromKey(week[0]))} – ${sameMonth ? end.getDate() : shortDate(end)}`;
  const el = document.createElement('section');
  el.className = 'page';
  el.innerHTML = `
    <header>
      <div>
        <h2>${name} <span class="year">${month ? y : end.getFullYear()}</span></h2>
        <p class="count">${count.all ? `${count.fed} of ${count.all} meals fed` : 'No meals planned yet. Pick a day to start.'} ${went}
          <span class="key" aria-hidden="true"><i></i>To feed <i class="fed"></i>Fed</span></p>
      </div>
      <dl aria-label="Planned for this ${view}">
        ${cats.map(c => `<div class="c-${c.key}"><dt>${c.name}</dt><dd>${grams(c.g)} g</dd></div>`).join('')}
      </dl>
    </header>
    ${month ? monthGrid(y, m, today) : `<div class="days">${week.map(k => weekDay(k, today)).join('')}</div>
      <button class="copy">Copy last week to empty days</button>`}
    ${prepare.length ? `<section class="prepare"><h3>Foods to prepare this ${view}</h3><ul>${prepare.map(f =>
      `<li class="c-${f.cat}">${esc(f.name)} <b>${grams(f.g)} g</b></li>`).join('')}</ul></section>` : ''}`;
  return el;
}

function refresh() {
  finishFlip();
  const { key, fed, ate } = document.activeElement?.dataset ?? {};
  $('pages').replaceChildren(buildPage(shown));
  $('view').querySelector(`[value="${shown.view}"]`).checked = true;
  const again = key ? `[data-key="${key}"]` : fed ? `[data-fed="${fed}"]` : ate ? `[data-ate="${ate}"]` : '';
  if (again) $('pages').querySelector(again)?.focus();
}

/* ---------- flipping ---------- */
let flip = null;
function finishFlip() { if (flip) { flip.after = null; flip.done(); } }

function goTo(target) {
  const from = pageStart(shown), to = pageStart(target);
  if (from === to) return;
  finishFlip();
  const old = $('pages').firstElementChild, fresh = buildPage(target);
  shown = target;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { $('pages').replaceChildren(fresh); return; }

  // Forward: the old page lifts over the rings. Back: the new page drops down over the old one.
  const forward = to > from, mover = forward ? old : fresh, still = forward ? fresh : old;
  $('pages').replaceChildren(still, mover);
  old.inert = true;
  mover.classList.add('moving');
  const frames = [
    { transform: 'rotateX(0deg)', filter: 'brightness(1)' },
    { transform: 'rotateX(90deg)', filter: 'brightness(.72)' },
  ];
  const anim = mover.animate(forward ? frames : frames.reverse(),
    { duration: 520, easing: forward ? 'cubic-bezier(.5,0,.85,.6)' : 'cubic-bezier(.15,.4,.5,1)', fill: 'both' });
  const mine = flip = { done() {
    if (flip !== mine) return;
    flip = null;
    anim.cancel();
    fresh.classList.remove('moving');
    old.remove();
    mine.after?.();
  } };
  anim.onfinish = mine.done;
}
function turn(n) {
  const d = fromKey(shown.key);
  goTo({ view: shown.view, key: shown.view === 'week' ? addDays(shown.key, 7 * n) : toKey(new Date(d.getFullYear(), d.getMonth() + n, 1)) });
}
$('prev').onclick = () => turn(-1);
$('next').onclick = () => turn(1);
$('today').onclick = () => { goTo({ view: shown.view, key: toKey(new Date()) }); showToday(); };

// On a phone the week is one long column, so bring today up unless all of it is already on screen.
function showToday(behavior = 'smooth') {
  if (flip) { flip.after = showToday; return; } // positions are only right once the page is flat
  if (shown.view !== 'week' || !matchMedia('(max-width: 760px)').matches) return;
  const el = $('pages').querySelector('.wday.today');
  if (!el) return;
  const { top, bottom } = el.getBoundingClientRect();
  if (top >= 0 && bottom <= innerHeight) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) behavior = 'auto';
  scrollTo({ top: scrollY + top - 12, behavior });
}
addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]') || e.target.matches?.('[type=radio]') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'ArrowLeft') turn(-1);
  if (e.key === 'ArrowRight') turn(1);
});
let touch = null;
$('pages').addEventListener('touchstart', e => {
  touch = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
}, { passive: true });
$('pages').addEventListener('touchend', e => {
  if (!touch) return;
  const dx = e.changedTouches[0].clientX - touch.x, dy = e.changedTouches[0].clientY - touch.y;
  touch = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) turn(dx < 0 ? 1 : -1);
});

/* ---------- day editor ---------- */
let editing = null, draft = [], changedElsewhere = false;

$('pages').addEventListener('click', e => {
  const key = e.target.closest('.open')?.dataset.key;
  if (key) openDay(key);
  if (e.target.dataset.ate) {
    const [k, i, ate] = e.target.dataset.ate.split('/');
    store({ days: setAte(days, k, Number(i), ate) });
  }
  if (e.target.closest('.copy')) {
    const { days: next, filled } = copyPreviousWeek(days, weekOf(shown.key));
    if (filled) store({ days: next }, `Copied last week to ${filled} ${filled === 1 ? 'day' : 'days'}`);
    else toast('Nothing to copy. Last week has no plan for the empty days.');
  }
});
$('pages').addEventListener('change', e => {
  const [key, i] = e.target.dataset.fed?.split('/') ?? [];
  if (key && !store({ days: toggleFed(days, key, Number(i)) })) refresh();
});

// While editing, a food is { name, cat, g } as typed. It is matched to the food list on saving.
const toTyped = m => ({ ...m, items: m.items.map(i => {
  const f = foods.find(x => x.id === i.id);
  return { name: f.name, cat: f.cat, g: i.g };
}) });
const emptyItem = () => ({ name: '', cat: '', g: '' });

function openDay(key) {
  editing = key;
  changedElsewhere = false;
  draft = (days[key] ?? suggestDay(days, key)).map(toTyped);
  if (!draft.length) addMeal();
  $('ed-title').textContent = longDate(fromKey(key));
  $('until').min = $('until').value = key;
  $('until').max = addDays(key, 365);
  $('known').innerHTML = foods.map(f => `<option value="${esc(f.name)}"></option>`).join('');
  drawMeals();
  $('editor').showModal();
  const first = $('meals').querySelector(draft[0].items[0]?.name ? '[data-f=g]' : 'input');
  first?.focus();
  first?.select();
}

// Starts from the same meal on an earlier day, or else from the meal above it.
function addMeal() {
  const earlier = suggestMeal(days, editing, draft.length), last = draft.at(-1);
  const items = earlier ? toTyped(earlier).items : last ? last.items.map(i => ({ ...i })) : [];
  draft.push({ items: items.length ? items : [emptyItem()] });
}

const categorySelect = (cat, attrs) => `<select ${attrs} class="cat${cat ? ` c-${cat}` : ''}" aria-label="Category">
  <option value="" ${cat ? '' : 'selected'} disabled>Category</option>
  ${CATEGORIES.map(c => `<option value="${c.key}" ${c.key === cat ? 'selected' : ''}>${c.name}</option>`).join('')}</select>`;
function setCategory(select, cat) { select.value = cat; select.className = `cat${cat ? ` c-${cat}` : ''}`; }

function drawMeals() {
  const future = editing > toKey(new Date());
  $('meals').innerHTML = draft.length ? draft.map((m, i) => `<fieldset class="edit-meal" data-i="${i}">
      <legend class="sr">Meal ${i + 1}</legend>
      <div class="meal-top">
        <b aria-hidden="true">Meal ${i + 1}</b>
        <label><input type="checkbox" class="check" data-check ${m.fed ? 'checked' : ''} ${future && !m.fed ? 'disabled title="You can check this on the day"' : ''}> Fed</label>
        <button type="button" class="quiet" data-remove aria-label="Remove meal ${i + 1}">Remove meal</button>
      </div>
      ${m.items.map((item, j) => `<div class="item" data-j="${j}">
        <input type="text" class="box" data-f="name" list="known" maxlength="${MAX_NAME}" autocomplete="off" value="${esc(item.name)}" placeholder="Food" aria-label="Food">
        <label class="field"><input type="number" inputmode="decimal" min="0" max="${MAX_GRAMS}" step="any" data-f="g" value="${item.g || ''}" placeholder="0" aria-label="Grams"><span>g</span></label>
        ${categorySelect(item.cat, 'data-f="cat"')}
        <button type="button" class="remove" data-drop aria-label="Remove ${esc(item.name) || 'food'}">×</button>
      </div>`).join('')}
      <button type="button" class="add-food" aria-label="Add food to meal ${i + 1}"><span aria-hidden="true">+</span> Add food</button>
      <div class="how went" ${m.fed ? '' : 'hidden'}><span aria-hidden="true">Ate</span>${ateButtons(m, a => `data-eat="${a.key}"`)}</div>
      <input type="text" class="how box" data-note maxlength="${MAX_NOTE}" value="${esc(m.note ?? '')}" placeholder="How was it? (optional)" aria-label="How was it?" ${m.fed ? '' : 'hidden'}>
    </fieldset>`).join('') : '<p class="nomeals">No meals on this day.</p>';
  $('add').hidden = draft.length >= MAX_MEALS;
  $('add').textContent = `Add meal ${draft.length + 1}`;
  updateHint();
}

// The first thing that has to be put right before saving: its field and what to say.
function problem() {
  for (const row of $('meals').querySelectorAll('.item')) {
    const item = itemOf(row), name = cleanName(item.name), g = row.querySelector('[data-f=g]');
    if (!g.validity.valid) return { el: g, text: `Amounts must be between 0 and ${MAX_GRAMS} g.` };
    if (!name && !Number(item.g)) continue;
    if (!name) return { el: row.querySelector('[data-f=name]'), text: `Name the food with ${item.g} g.` };
    if (!Number(item.g)) return { el: g, text: `Enter an amount for ${name}, or remove it.` };
    if (!item.cat) return { el: row.querySelector('[data-f=cat]'), text: `Choose a category for ${name}.` };
  }
}
const itemOf = row => draft[row.parentElement.dataset.i].items[row.dataset.j];

// Problems with single foods are only pointed out on saving, not while someone is still typing.
function updateHint(saving = false) {
  const until = $('until'), hint = $('hint'), wrong = saving ? problem() : null;
  const parts = [];
  let bad = null;
  if (wrong) bad = wrong;
  else if (!until.validity.valid) bad = { el: until, text: `Pick a date from ${shortDate(fromKey(editing))} up to one year later.` };
  else {
    if (changedElsewhere) parts.push('This day was just changed in another tab. Saving replaces that change.');
    const moved = new Map();
    for (const { name, cat } of draft.flatMap(m => m.items)) {
      const f = findFood(foods, name);
      if (f && cat && cat !== f.cat) moved.set(f.name, CATEGORIES.find(c => c.key === cat).name);
    }
    for (const [name, cat] of moved) parts.push(`${name} moves to ${cat} on every day.`);
    if (until.value > editing) {
      const later = daysBetween(addDays(editing, 1), until.value);
      const kept = later.filter(k => hasFed(days[k])).length;
      const planned = later.filter(k => days[k]).length - kept;
      const any = draft.some(m => m.items.some(i => cleanName(i.name)));
      parts.push(any ? `Plans the same meals on ${later.length + 1 - kept} days.` : `Clears ${later.length + 1 - kept} days.`);
      if (planned) parts.push(`Replaces what is planned on ${planned} later ${planned === 1 ? 'day' : 'days'}.`);
      if (kept) parts.push(`Leaves ${kept} already fed ${kept === 1 ? 'day as it is' : 'days as they are'}.`);
    }
  }
  hint.textContent = bad ? bad.text : parts.join(' ');
  hint.classList.toggle('bad', Boolean(bad));
  return bad;
}

$('meals').addEventListener('input', e => {
  const t = e.target, block = t.closest('.edit-meal'), meal = draft[block.dataset.i], row = t.closest('.item');
  if (t.matches('[data-note]')) meal.note = t.value;
  if (t.matches('[data-check]')) {
    meal.fed = t.checked;
    for (const el of block.querySelectorAll('.how')) el.hidden = !t.checked;
  }
  if (!row) return;
  const item = itemOf(row), { f } = t.dataset;
  item[f] = t.value;
  if (f === 'name') {
    // A food that is already in the list, or in another row, brings its category.
    const same = draft.flatMap(m => m.items).find(i => i !== item && i.cat && cleanName(i.name) && cleanName(i.name).toLowerCase() === cleanName(t.value).toLowerCase());
    const known = same ?? findFood(foods, t.value);
    if (known) item.cat = known.cat;
    setCategory(row.querySelector('[data-f=cat]'), item.cat);
  }
  if (f === 'cat') {
    // The same food has one category, so its other rows follow.
    for (const other of $('meals').querySelectorAll('.item')) {
      const o = itemOf(other);
      if (o !== item && (!cleanName(item.name) || cleanName(o.name).toLowerCase() !== cleanName(item.name).toLowerCase())) continue;
      o.cat = t.value;
      setCategory(other.querySelector('[data-f=cat]'), o.cat);
    }
  }
  updateHint();
});
$('meals').addEventListener('click', e => {
  const t = e.target, block = t.closest('.edit-meal');
  if (!block) return;
  const i = Number(block.dataset.i), meal = draft[i], { eat } = t.dataset;
  const again = () => $('meals').querySelector(`[data-i="${i}"]`);
  if (eat) {
    meal.ate = meal.ate === eat ? undefined : eat;
    for (const b of t.parentElement.children) b.setAttribute('aria-pressed', b.dataset.eat === meal.ate);
  } else if (t.closest('.add-food')) {
    meal.items.push(emptyItem());
    drawMeals();
    [...again().querySelectorAll('[data-f=name]')].pop().focus();
  } else if (t.matches('[data-drop]')) {
    meal.items.splice(t.closest('.item').dataset.j, 1);
    drawMeals();
    again().querySelector('.add-food').focus();
  } else if (t.matches('[data-remove]')) {
    draft.splice(i, 1);
    drawMeals();
    ($('meals').querySelector('[data-remove]') ?? $('add')).focus();
  }
});
$('add').onclick = () => {
  addMeal();
  drawMeals();
  const block = $('meals').lastElementChild;
  block.scrollIntoView({ block: 'nearest' });
  block.querySelector('input[type=text]').focus();
};
$('until').addEventListener('input', () => updateHint());
$('cancel').onclick = () => $('editor').close();
$('form').addEventListener('submit', e => {
  e.preventDefault();
  const wrong = updateHint(true);
  if (wrong) { wrong.el.focus(); return; }
  const until = $('until').value, named = namedMeals(foods, draft), { meals } = named;
  if (until === editing && !meals.length && !days[editing]) { $('editor').close(); return; }
  const range = until > editing ? `${shortDate(fromKey(editing))} to ${shortDate(fromKey(until))}` : shortDate(fromKey(editing));
  if (store({ foods: named.foods, days: setRange(days, editing, until, meals) }, `${meals.length ? 'Saved' : 'Cleared'} ${range}`)) {
    $('editor').close();
    $('pages').querySelector(`[data-key="${editing}"]`)?.focus();
  } else {
    hideToast(); // it would be behind the editor
    $('hint').textContent = SAVE_FAILED;
    $('hint').classList.add('bad');
  }
});

/* ---------- food list ---------- */
let list = [];
function drawFoods() {
  const used = usedFoods(days);
  $('food-list').innerHTML = list.map((f, i) => {
    const n = used.get(f.id);
    return `<li data-i="${i}">
      <input type="text" class="box" maxlength="${MAX_NAME}" autocomplete="off" value="${esc(f.name)}" placeholder="Food" aria-label="Food">
      ${categorySelect(f.cat, '')}
      <button type="button" class="remove" ${n ? `disabled title="Used on ${n} ${n === 1 ? 'day' : 'days'}"` : ''} aria-label="Remove ${esc(f.name) || 'food'}">×</button></li>`;
  }).join('');
}
function foodHint(text = '') { $('food-hint').textContent = text; $('food-hint').classList.toggle('bad', Boolean(text)); }
$('foods').onclick = () => {
  list = foods.map(f => ({ ...f }));
  drawFoods();
  foodHint();
  $('food-dialog').showModal();
};
$('food-add').onclick = () => {
  list.push({ id: null, name: '', cat: '' });
  drawFoods();
  $('food-list').lastElementChild.querySelector('input').focus();
};
$('food-cancel').onclick = () => $('food-dialog').close();
$('food-list').addEventListener('input', e => {
  const f = list[e.target.closest('li').dataset.i];
  if (e.target.matches('select')) { f.cat = e.target.value; setCategory(e.target, f.cat); }
  else f.name = e.target.value;
  foodHint();
});
$('food-list').addEventListener('click', e => {
  if (!e.target.matches('.remove')) return;
  list.splice(e.target.closest('li').dataset.i, 1);
  drawFoods();
  $('food-add').focus();
});
$('food-form').addEventListener('submit', e => {
  e.preventDefault();
  const rows = [...$('food-list').children], next = [];
  for (const [i, f] of list.entries()) {
    const name = cleanName(f.name), stop = (el, text) => { foodHint(text); rows[i].querySelector(el).focus(); };
    if (!name && !f.id && !f.cat) continue; // an added row left empty
    if (!name) return stop('input', 'Every food needs a name.');
    if (findFood(next, name)) return stop('input', `${name} is in the list twice.`);
    if (!f.cat) return stop('select', `Choose a category for ${name}.`);
    next.push({ id: f.id ?? newFoodId([...list.filter(x => x.id), ...next], name), name, cat: f.cat });
  }
  // A food another tab has started using meanwhile must stay.
  if (store({ foods: cleanFoods(next, days) }, 'Saved foods')) $('food-dialog').close();
  else { hideToast(); foodHint(SAVE_FAILED); }
});

$('view').addEventListener('change', e => {
  // From a month to a week: this week if it is in that month, otherwise the month's first week.
  const today = toKey(new Date());
  const key = shown.view === 'month' && pageStart(shown) === today.slice(0, 7) ? today : shown.key;
  shown = { view: e.target.value, key };
  try { localStorage.setItem(STORE + '-view', shown.view); } catch { /* not remembered */ }
  refresh();
  showToday();
});
// A page left open overnight should move on to the new day, on screen or not.
let lastDay = toKey(new Date());
function checkDay() {
  const d = toKey(new Date());
  if (!document.hidden && d !== lastDay) { lastDay = d; refresh(); }
}
addEventListener('visibilitychange', checkDay);
setInterval(checkDay, 30_000);

/* ---------- backup ---------- */
$('backup').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: STORE, ...asFile({ days, foods }) }, null, 1)], { type: 'application/json' }));
  a.download = `baby-food-${toKey(new Date())}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('restore').onclick = () => $('file').click();
$('file').onchange = async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const next = readBackup(data, STORE), n = Object.keys(next).length;
    store(clean(data), `Opened backup with ${n} planned ${n === 1 ? 'day' : 'days'}`);
  } catch { toast('That file is not a baby food calendar backup, or it is damaged. Nothing was changed.'); }
};

/* ---------- toast ---------- */
let timer;
function hideToast() { $('toast').classList.remove('on'); }
function toast(text, undo) {
  const t = $('toast');
  t.firstElementChild.textContent = text;
  $('undo').hidden = !undo;
  $('undo').onclick = () => { hideToast(); undo(); };
  t.classList.add('on');
  clearTimeout(timer);
  timer = setTimeout(hideToast, 8000);
}

refresh();
showToday('auto');
