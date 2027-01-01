import { readBackup } from './plan.js';
import { FOODS, MAX_MEALS, MAX_GRAMS, MAX_NOTE, weekOf, asPlan, hasFed, countFed, toggleFed, copyPreviousWeek, toKey, fromKey, addDays, daysBetween, monthWeeks,
  cleanMeals, cleanDays, cleanPerDay, totals, setRange, suggestMeal } from './plan.js';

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
  return { days: cleanDays(saved?.days), perDay: cleanPerDay(saved?.mealsPerDay) };
}
let { days, perDay } = load();

const SAVE_FAILED = 'Could not save. This browser is blocking storage or it is full.';
function store(next, message, nextPerDay = perDay) {
  const before = days, beforePerDay = perDay;
  try { localStorage.setItem(STORE, JSON.stringify({ version: 1, mealsPerDay: nextPerDay, days: next })); }
  catch { toast(SAVE_FAILED); return false; }
  days = next;
  perDay = nextPerDay;
  refresh();
  // An older Undo would also take back this change, so it goes away.
  hideToast();
  if (message) toast(message, () => store(before, '', nextPerDay === beforePerDay ? perDay : beforePerDay));
  return true;
}
addEventListener('storage', e => {
  if (e.key !== STORE && e.key !== null) return;
  const before = JSON.stringify(days[editing]);
  ({ days, perDay } = load());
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

const describe = meals => meals.length
  ? meals.map((m, i) => `meal ${i + 1}${m.fed ? ' fed' : ''}: ` + (FOODS.filter(f => m[f.key]).map(f => `${f.name} ${m[f.key]} g`).join(', ') || 'no amounts')
    + (m.fed && m.ate ? `, ${ATE.find(a => a.key === m.ate).says}` : '')
    + (m.fed && m.note ? `, note: ${m.note}` : '')).join('; ')
  : 'no meals planned';

const openButton = (key, today) => `<button class="open" data-key="${key}" ${key === today ? 'aria-current="date"' : ''}
  aria-label="${longDate(fromKey(key))}, ${esc(describe(days[key] ?? []))}"></button>`;

const ateButtons = (m, attrs) => `<div class="ate" role="group" aria-label="How much was eaten">${ATE.map(a =>
  `<button type="button" ${attrs(a)} aria-pressed="${m.ate === a.key}" title="${a.says[0].toUpperCase() + a.says.slice(1)}">${a.name}</button>`).join('')}</div>`;

const fedBox = (key, i, m, today) => `<input type="checkbox" class="check${m.fed && m.ate ? ` ate-${m.ate}` : ''}" data-fed="${key}/${i}" ${m.fed ? 'checked' : ''}
  ${key > today && !m.fed ? 'disabled title="You can check this on the day"' : ''} aria-label="Meal ${i + 1} fed, ${longDate(fromKey(key))}">`;

function dayCell(key, month, today) {
  const d = fromKey(key), meals = days[key] ?? [];
  const lines = meals.map((m, i) => `<div class="meal${m.fed ? ' fed' : ''}">${fedBox(key, i, m, today)}${FOODS.map(f =>
    `<span class="amt ${f.key}${m[f.key] ? '' : ' none'}${String(m[f.key]).length > 4 ? ' long' : ''}" style="--n:${m[f.key]}" aria-hidden="true">${m[f.key] || ''}</span>`).join('')}</div>`).join('');
  const allFed = meals.length && meals.every(m => m.fed);
  const left = ['none', 'some'].find(a => meals.some(m => m.fed && m.ate === a));
  return `<div class="day${d.getMonth() === month ? '' : ' other'}${key === today ? ' today' : ''}${allFed ? ' all-fed' : ''}${left ? ` had-${left}` : ''}">
    ${openButton(key, today)}<span class="num" aria-hidden="true">${d.getDate()}</span>${meals.some(m => m.fed && m.note) ? '<span class="has-note" aria-hidden="true">Note</span>' : ''}${lines}</div>`;
}

function weekDay(key, today) {
  const d = fromKey(key), meals = days[key] ?? [];
  const cards = meals.map((m, i) => `<div class="card${m.fed ? ' fed' : ''}">
      <label>${fedBox(key, i, m, today)}<span>Meal ${i + 1}${m.fed ? ' fed' : ''}</span></label>
      <div class="foods" aria-hidden="true">${FOODS.filter(f => m[f.key]).map(f => `<span class="amt ${f.key}">${f.name} <b>${m[f.key]} g</b></span>`).join('')}</div>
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
        const t = totals(days, w), any = FOODS.some(f => t[f.key]);
        return `<div class="week">${w.map(k => dayCell(k, m, today)).join('')}
          <div class="prep${any ? '' : ' empty'}">${any ? FOODS.map(f => `<span class="${f.key}"><i>${f.name}</i> <b>${grams(t[f.key])} g</b></span>`).join('') : ''}</div></div>`;
      }).join('')}
    </div>`;
}

function buildPage({ view, key }) {
  const today = toKey(new Date()), date = fromKey(key), y = date.getFullYear(), m = date.getMonth();
  const month = view === 'month', week = weekOf(key), end = fromKey(week[6]);
  const keys = month ? daysBetween(toKey(new Date(y, m, 1)), toKey(new Date(y, m + 1, 0))) : week;
  const some = countAte(days, keys, 'some'), none = countAte(days, keys, 'none');
  const went = [some && `<span class="went-some">${some} ate some</span>`, none && `<span class="went-none">${none} ate none</span>`].filter(Boolean).join(' ');
  const sum = totals(days, keys), count = countFed(days, keys);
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
        ${FOODS.map(f => `<div class="${f.key}"><dt>${f.name}</dt><dd>${grams(sum[f.key])} g</dd></div>`).join('')}
      </dl>
    </header>
    ${month ? monthGrid(y, m, today) : `<div class="days">${week.map(k => weekDay(k, today)).join('')}</div>
      <button class="copy">Copy last week to empty days</button>`}`;
  return el;
}

function refresh() {
  finishFlip();
  const { key, fed, ate } = document.activeElement?.dataset ?? {};
  $('pages').replaceChildren(buildPage(shown));
  $('view').querySelector(`[value="${shown.view}"]`).checked = true;
  $('perday').querySelector(`[value="${perDay}"]`).checked = true;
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
  if ($('editor').open || e.target.matches?.('[type=radio]') || e.ctrlKey || e.metaKey || e.altKey) return;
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
    store(setAte(days, k, Number(i), ate));
  }
  if (e.target.closest('.copy')) {
    const { days: next, filled } = copyPreviousWeek(days, weekOf(shown.key));
    if (filled) store(next, `Copied last week to ${filled} ${filled === 1 ? 'day' : 'days'}`);
    else toast('Nothing to copy. Last week has no plan for the empty days.');
  }
});
$('pages').addEventListener('change', e => {
  const [key, i] = e.target.dataset.fed?.split('/') ?? [];
  if (key && !store(toggleFed(days, key, Number(i)))) refresh();
});

function openDay(key) {
  editing = key;
  changedElsewhere = false;
  draft = (days[key] ?? []).map(m => ({ ...m }));
  if (!draft.length) for (let i = 0; i < perDay; i++) addMeal();
  $('ed-title').textContent = longDate(fromKey(key));
  $('until').min = $('until').value = key;
  $('until').max = addDays(key, 365);
  drawMeals();
  $('editor').showModal();
  $('meals').querySelector('input')?.select();
}

function addMeal() {
  const last = draft.at(-1);
  draft.push(suggestMeal(days, editing, draft.length) ?? (last ? asPlan([last])[0] : null) ?? { rice: 0, beef: 0, veg: 0, egg: 0 });
}

function drawMeals() {
  $('meals').innerHTML = draft.length ? `
    <div class="row heads" aria-hidden="true"><span></span>${FOODS.map(f => `<span class="${f.key}">${f.name}</span>`).join('')}<span>Fed</span><span></span></div>
    ${draft.map((m, i) => `<div class="row" role="group" aria-label="Meal ${i + 1}">
      <span class="which">Meal ${i + 1}</span>
      ${FOODS.map(f => `<label class="field"><input type="number" inputmode="decimal" min="0" max="${MAX_GRAMS}" step="any"
        data-i="${i}" data-food="${f.key}" value="${m[f.key] || ''}" placeholder="0" aria-label="${f.name}, grams"><span>g</span></label>`).join('')}
      <input type="checkbox" class="check" data-i="${i}" data-check ${m.fed ? 'checked' : ''} ${editing > toKey(new Date()) && !m.fed ? 'disabled title="You can check this on the day"' : ''} aria-label="Fed">
      <button type="button" class="remove" data-remove="${i}" aria-label="Remove meal ${i + 1}">×</button>
      <div class="how went" ${m.fed ? '' : 'hidden'}><span aria-hidden="true">Ate</span>${ateButtons(m, a => `data-i="${i}" data-eat="${a.key}"`)}</div>
      <input type="text" class="how" data-i="${i}" data-note maxlength="${MAX_NOTE}" value="${esc(m.note ?? '')}" placeholder="How was it? (optional)" aria-label="How was it?" ${m.fed ? '' : 'hidden'}>
    </div>`).join('')}` : '<p class="nomeals">No meals on this day.</p>';
  $('add').hidden = draft.length >= MAX_MEALS;
  updateHint();
}

function badInput() { return [...$('meals').querySelectorAll('input')].find(i => !i.validity.valid); }

function updateHint() {
  const until = $('until'), hint = $('hint');
  let text = changedElsewhere ? 'This day was just changed in another tab. Saving replaces that change.' : '', bad = false;
  if (badInput()) { text = `Amounts must be between 0 and ${MAX_GRAMS} g.`; bad = true; }
  else if (!until.validity.valid) { text = `Pick a date from ${shortDate(fromKey(editing))} up to one year later.`; bad = true; }
  else if (until.value > editing) {
    const later = daysBetween(addDays(editing, 1), until.value);
    const kept = later.filter(k => hasFed(days[k])).length;
    const planned = later.filter(k => days[k]).length - kept;
    if (text) text += ' ';
    text += asPlan(draft).length ? `Plans the same meals on ${later.length + 1 - kept} days.` : `Clears ${later.length + 1 - kept} days.`;
    if (planned) text += ` Replaces what is planned on ${planned} later ${planned === 1 ? 'day' : 'days'}.`;
    if (kept) text += ` Leaves ${kept} already fed ${kept === 1 ? 'day' : 'days'} as ${kept === 1 ? 'it is' : 'they are'}.`;
  }
  hint.textContent = text;
  hint.classList.toggle('bad', bad);
  return !bad;
}

$('meals').addEventListener('input', e => {
  const { i, food, check, note } = e.target.dataset;
  if (note !== undefined) draft[i].note = e.target.value;
  if (check !== undefined) {
    draft[i].fed = e.target.checked;
    for (const el of e.target.closest('.row').querySelectorAll('.how')) el.hidden = !e.target.checked;
  }
  if (food) { draft[i][food] = e.target.value; updateHint(); }
});
$('meals').addEventListener('click', e => {
  const { eat } = e.target.dataset;
  if (eat) {
    const meal = draft[e.target.dataset.i];
    meal.ate = meal.ate === eat ? undefined : eat;
    for (const b of e.target.parentElement.children) b.setAttribute('aria-pressed', b.dataset.eat === meal.ate);
  }
  const i = e.target.dataset.remove;
  if (i === undefined) return;
  draft.splice(i, 1);
  drawMeals();
  ($('meals').querySelector('input') ?? $('add')).focus();
});
$('add').onclick = () => {
  addMeal();
  drawMeals();
  $('meals').querySelector('.row:last-child input').select();
};
$('until').addEventListener('input', updateHint);
$('cancel').onclick = () => $('editor').close();
$('form').addEventListener('submit', e => {
  e.preventDefault();
  if (!updateHint()) { (badInput() ?? $('until')).focus(); return; }
  const until = $('until').value, meals = cleanMeals(draft);
  if (until === editing && !meals.length && !days[editing]) { $('editor').close(); return; }
  const range = until > editing ? `${shortDate(fromKey(editing))} to ${shortDate(fromKey(until))}` : shortDate(fromKey(editing));
  if (store(setRange(days, editing, until, meals), `${meals.length ? 'Saved' : 'Cleared'} ${range}`)) {
    $('editor').close();
    $('pages').querySelector(`[data-key="${editing}"]`)?.focus();
  } else {
    hideToast(); // it would be behind the editor
    $('hint').textContent = SAVE_FAILED;
    $('hint').classList.add('bad');
  }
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
$('perday').addEventListener('change', e => { if (!store(days, '', cleanPerDay(e.target.value))) refresh(); });

/* ---------- backup ---------- */
$('backup').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: STORE, version: 1, mealsPerDay: perDay, days }, null, 1)], { type: 'application/json' }));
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
    store(next, `Opened backup with ${n} planned ${n === 1 ? 'day' : 'days'}`, cleanPerDay(data.mealsPerDay ?? perDay));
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
