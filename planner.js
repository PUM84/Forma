import { FOODS } from './food-data.js';
import { offsetDay } from './journal.js?v=181';
import { slots, eligible } from './menu.js?v=183';

export const sports = {
  strength: 'Силовая',
  walk: 'Ходьба',
  run: 'Бег',
  hike: 'Хайкинг',
  swim: 'Плавание',
  bike: 'Велосипед',
  elliptical: 'Эллипс',
  rowing: 'Гребля',
};
const weekdays = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
const levels = { light: 'Лёгкая', moderate: 'Умеренная', vigorous: 'Высокая' };
const options = (items, key) =>
  Object.entries(items)
    .map(([v, t]) => `<option value="${v}" ${v === key ? 'selected' : ''}>${t}</option>`)
    .join('');
const validTime = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const fmt = (n) => n.toLocaleString('ru-RU', { maximumFractionDigits: 1 });
const date = (d, weekday = false) =>
  new Date(d + 'T12:00:00').toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short',
    ...(weekday ? { weekday: 'short' } : {}),
  });
export function planned(state, day) {
  const dow = (new Date(day + 'T12:00:00').getDay() + 6) % 7;
  const custom = state.plans?.[day] ?? (day >= (state.routineFrom || '') ? state.routine?.[dow] : null);
  if (custom?.id === 'rest') return { id: 'rest' };
  if (
    !custom ||
    !Object.hasOwn(sports, custom.id) ||
    !Object.hasOwn(levels, custom.intensity ?? 'moderate') ||
    !(custom.minutes >= 1 && custom.minutes <= 300)
  )
    return null;
  return {
    id: custom.id,
    minutes: Number(custom.minutes),
    intensity: custom.intensity ?? 'moderate',
    time: validTime(custom.time) ? custom.time : state.profile.time || '18:00',
  };
}
export function parseRoutine(v) {
  return weekdays.map((_, i) => {
    const id = v['sport' + i];
    if (!id) return null;
    if (id === 'rest') return { id };
    const time = v['time' + i],
      minutes = Number(v['minutes' + i]),
      intensity = v['effort' + i];
    if (
      !Object.hasOwn(sports, id) ||
      !Object.hasOwn(levels, intensity) ||
      !validTime(time) ||
      !Number.isInteger(minutes) ||
      minutes < 1 ||
      minutes > 300
    )
      throw Error('Проверь параметры занятия');
    return { id, minutes, time, intensity };
  });
}
export function routineForm(state) {
  return `<details class="panel routine" id="routine"><summary>Расписание по дням недели</summary><p class="sub">Повторяется каждую неделю. «Авто» оставляет подбор по профилю. Отдельный план на дату важнее расписания.</p>
 <form data-form="routine">${weekdays
   .map((name, i) => {
     const r = state.routine?.[i],
       time = validTime(r?.time) ? r.time : state.profile.time || '18:00';
     return `<div class="routine-day"><label>${name}<select data-weekday="${i}" name="sport${i}">${options({ '': 'Авто', rest: 'Отдых', ...sports }, r?.id)}</select></label>
 <fieldset ${!r || r.id === 'rest' ? 'hidden disabled' : ''}>
 <label>Начало<input type="time" required name="time${i}" value="${time}"></label>
 <label>Минуты<input type="number" min="1" max="300" required name="minutes${i}" value="${Number(r?.minutes) || 30}"></label>
 <label>Нагрузка<select name="effort${i}">${options(levels, r?.intensity || 'moderate')}</select></label></fieldset></div>`;
   })
   .join('')}<button class="primary wide">Сохранить расписание</button></form></details>`;
}

export const dates = (start) => Array.from({ length: 7 }, (_, i) => offsetDay(start, i));
const foods = new Map(FOODS.map((f) => [f.id, f]));
export const snapshot = (ideas) => ({
  selected: Object.fromEntries(ideas.filter((i) => i.recipe).map((i) => [i.slot, i.recipe.id])),
  sizes: Object.fromEntries(
    ideas.filter((i) => i.recipe).map((i) => [i.slot, { id: i.recipe.id, value: i.count }]),
  ),
});
export function changeDish(items, slot, id, count, prefs, nutrition) {
  const dish = eligible(prefs).find((r) => r.id === id && r.slot === slot);
  if (!dish || !items.some((i) => i.slot === slot)) throw Error('Проверь выбор блюда и ограничения');
  const old = items.find((i) => i.slot === slot);
  const portion =
    count ??
    (old.macros
      ? Math.max(0.5, Math.min(2, Math.round((10 * old.macros.kcal) / nutrition(id).kcal) / 10))
      : 1);
  if (!Number.isFinite(portion) || portion < 0.1 || portion > 2) throw Error('Проверь порцию');
  return items.map((x) =>
    x.slot !== slot ? x : { slot, recipe: dish, count: portion, macros: nutrition(id, portion) },
  );
}
export function groceries(days) {
  const totals = new Map();
  for (const items of days)
    for (const { recipe, count } of items) {
      if (!recipe) continue;
      for (const [id, g] of Object.entries(recipe.items))
        totals.set(id, (totals.get(id) || 0) + Math.round(g * count * 10));
    }
  return Array.from(totals, ([id, t]) => ({ ...foods.get(id), grams: t / 10 })).sort((a, b) =>
    a.name.localeCompare(b.name, 'ru'),
  );
}
export function swapControl(item, prefs, day = '', pool = eligible(prefs)) {
  const choices = pool.filter((x) => x.slot === item.slot && x.id !== item.recipe.id);
  return `<label class="swap"><select aria-label="Заменить · ${slots[item.slot]}" data-swap="${item.slot}" data-date="${day}" ${choices.length ? '' : 'disabled'}><option value="">${choices.length ? '⇄ Заменить блюдо' : 'Нет других вариантов'}</option>${choices.map((r) => `<option value="${r.id}">${r.name}</option>`).join('')}</select></label>`;
}
const ranges = {
  protein: 'Мясо, рыба и яйца',
  dairy: 'Молочные продукты',
  produce: 'Овощи, фрукты и ягоды',
  other: 'Бакалея и остальное',
};
function group(id) {
  if (
    'chicken turkey lean_beef pork chicken_liver cod salmon tuna pollock hake mackerel shrimp egg'
      .split(' ')
      .includes(id)
  )
    return 'protein';
  if (
    'cottage_5 cottage_0 greek_yogurt yogurt kefir milk cheese feta ricotta mozzarella sour_cream'
      .split(' ')
      .includes(id)
  )
    return 'dairy';
  if (
    'potato banana apple berries pear broccoli tomato cucumber carrot zucchini pepper onion cabbage avocado orange kiwi peach eggplant pumpkin beet sweet_potato red_cabbage asparagus green_peas green_beans cauliflower spinach mushrooms celery lettuce strawberry plum pineapple'
      .split(' ')
      .includes(id)
  )
    return 'produce';
  return 'other';
}
export const foodTabs = (tab) =>
  `<div class="food-tabs">${Object.entries({ day: 'Дневник', week: 'На неделю', shop: 'Покупки' })
    .map(
      ([k, v]) => `<button data-action="food-tab" data-id="${k}" aria-pressed="${tab === k}">${v}</button>`,
    )
    .join('')}</div>`;
export function weekView({ start, days, prefs, tab, open, ready, checked, plans }) {
  const span = dates(start),
    pool = eligible(prefs);
  const goods = groceries(days);
  const total = goods.filter((f) => checked[f.id] === f.grams).length;
  const full = days.every((items) => items.every((x) => x.recipe));
  const title = `<section class="panel week-head"><div class="split"><button data-action="shift-week" data-id="-7" class="round" aria-label="На неделю назад">‹</button><strong>${date(start)} – ${date(span[6])}</strong><button data-action="shift-week" data-id="7" class="round" aria-label="На неделю вперёд">›</button></div><label>Первый день<input type="date" id="week-start" value="${start}" min="2000-01-01" max="2099-12-24"></label>
 <p class="sub">${ready ? 'Сохранено · 7 дней, 28 блюд.' : 'Черновик. Сохрани меню, чтобы закрепить блюда и порции на эти даты.'} План ничего не записывает в дневник автоматически.</p></section>`;
  if (tab === 'shop') {
    if (!ready)
      return (
        title +
        '<div class="panel"><h2>Сначала утверди меню</h2><p class="sub">Проверь блюда и порции на все семь дней.</p><button class="primary wide" data-action="food-tab" data-id="week">Проверить меню</button></div>'
      );
    return (
      title +
      `<section class="panel purchases"><div class="split"><h2>Список покупок</h2><b id="bought">${total} / ${goods.length}</b></div><p class="sub">Сумма по рецептам в граммах. Для очищенных и готовых продуктов учти отходы или изменение веса при приготовлении.</p>
 <button class="secondary wide" data-action="copy-list">Скопировать список</button>
 ${Object.entries(ranges)
   .map(([k, v]) => {
     const rows = goods.filter((f) => group(f.id) === k);
     return rows.length
       ? `<h3>${v}</h3>` +
           rows
             .map(
               (f) =>
                 `<label class="product"><input type="checkbox" data-product="${f.id}" value="${f.grams}" ${checked[f.id] === f.grams ? 'checked' : ''}><span>${f.name}<small>${f.state}</small></span><b>${fmt(f.grams)} г</b></label>`,
             )
             .join('')
       : '';
   })
   .join('')}</section>`
    );
  }
  return (
    title +
    `<div class="week-days">${days
      .map((items, i) => {
        const d = span[i],
          kcal = items.reduce((sum, x) => sum + (x.macros?.kcal || 0), 0),
          plan = plans[i];
        return `<details class="panel menu-day" data-d="${d}" ${open === d ? 'open' : ''}><summary><span>${date(d, true)}</span><small>${Math.round(kcal)} ккал</small><span class="dish-preview">${items.map((x) => x.recipe?.name || 'Нет блюда').join(' · ')}</span></summary>
 ${plan ? `<p class="sub">${plan.id === 'rest' ? 'Отдых' : plan.time + ' · ' + sports[plan.id] + ' · ' + plan.minutes + ' мин'}</p>` : ''}
 ${items
   .map((x) =>
     !x.recipe
       ? `<p>${slots[x.slot]} · нет вариантов</p>`
       : `<div class="week-dish"><small>${slots[x.slot]} · ${fmt(Math.round(x.macros.kcal))} ккал</small><h3>${x.recipe.name}</h3>
 <details><summary>Ингредиенты</summary>${Object.entries(x.recipe.items)
   .map(([id, g]) => `<p>${foods.get(id).name} · ${fmt(g * x.count)} г · ${foods.get(id).state}</p>`)
   .join('')}<p>${x.recipe.how}</p></details>
 <div class="dish-tools">${swapControl(x, prefs, d, pool)}<select aria-label="Порция · ${slots[x.slot]}" data-portion="${x.slot}" data-date="${d}">${Array.from({ length: 20 }, (_, i) => `<option value="${(i + 1) / 10}" ${(i + 1) / 10 === x.count ? 'selected' : ''}>${fmt((i + 1) / 10)} порц.</option>`).join('')}</select></div></div>`,
   )
   .join('')}</details>`;
      })
      .join('')}</div>
 ${full ? '' : '<p class="callout">Для части приёмов пищи нет подходящих блюд. Проверь предпочтения. Исключения автоматически не снимаются.</p><button class="secondary" data-action="prefs">Предпочтения</button>'}
 <div class="save-week"><button class="primary wide" data-action="save-week" ${full ? '' : 'disabled'}>${ready ? 'Перейти к покупкам' : 'Сохранить меню и открыть покупки'}</button></div>`
  );
}
