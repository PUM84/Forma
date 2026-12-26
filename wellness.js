import {
  sports,
  planned,
  parseRoutine,
  dates,
  snapshot,
  changeDish,
  groceries,
  swapControl,
  foodTabs,
  weekView,
} from './planner.js?v=183';
import { offsetDay } from './journal.js?v=181';
import { normalizeProfile } from './bmi.js';
import { validateGoal, progress, schedule } from './goals.js?v=17';
import { FOODS, RECIPES } from './food-data.js';
import { isoDay, validDay } from './journal.js?v=181';
export const WELLNESS_KEY = 'forma-local-wellness-v1';
import { slots, bans, eligible, preferences, dailyMenu } from './menu.js?v=183';
import { assessment, sessionPlan, weightAt, workoutEnergy, energy } from './training.js?v=16';
import { BY_ID } from './exercises.js';
const foodMap = new Map(FOODS.map((f) => [f.id, f]));
const recipes = new Map(RECIPES.map((r) => [r.id, r]));
const keys = ['kcal', 'p', 'f', 'c'];
const zero = () => ({ kcal: 0, p: 0, f: 0, c: 0 });
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const fmt = (v) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(v);
const num = (v, min, max) => {
  const n = Number(v);
  if (v == null || String(v).trim() === '' || !Number.isFinite(n) || n < min || n > max)
    throw Error('Проверь введённые числа');
  return n;
};
const day = (v, today) => {
  if (!validDay(v, today)) throw Error('Проверь дату');
  return v;
};
const initial = () => ({
  version: 1,
  profile: { name: '', height: '', age: '', kcal: '' },
  weights: [],
  meals: [],
});
export function recipeNutrition(id, portions = 1) {
  const r = recipes.get(id);
  if (!r) throw Error('Блюдо не найдено');
  const n = num(portions, 0.1, 10),
    out = zero();
  for (const [id, g] of Object.entries(r.items)) {
    const f = foodMap.get(id);
    if (!f) throw Error('Нет данных о продукте');
    for (const k of keys) out[k] += (f[k] * g * n) / 100;
  }
  return out;
}
export function mealTotals(rows) {
  return rows.reduce((a, r) => {
    for (const k of keys) a[k] += r[k];
    return a;
  }, zero());
}
export function putWeight(state, values, today = isoDay()) {
  const date = day(values.date, today),
    kg = num(values.kg, 25, 350);
  return {
    ...state,
    weights: [...state.weights.filter((r) => r.date !== date), { date, kg }].sort((a, b) =>
      a.date.localeCompare(b.date),
    ),
  };
}
export function putMeal(state, values, today = isoDay(), makeId = () => crypto.randomUUID()) {
  const date = day(values.date, today),
    slot = values.slot;
  if (!Object.hasOwn(slots, slot)) throw Error('Выбери приём пищи');
  let name, macros;
  if (values.recipe) {
    const r = recipes.get(values.recipe);
    if (!r) throw Error('Блюдо не найдено');
    name = r.name;
    macros = recipeNutrition(r.id, values.portions);
  } else {
    name = String(values.name ?? '').trim();
    if (!name || name.length > 100) throw Error('Укажи название блюда');
    macros = Object.fromEntries(keys.map((k) => [k, num(values[k], 0, k === 'kcal' ? 15000 : 1000)]));
  }
  return { ...state, meals: [...state.meals, { id: makeId(), date, slot, name, ...macros }] };
}
export function putProfile(state, v) {
  const name = String(v.name ?? '').trim();
  if (name.length > 60) throw Error('Имя слишком длинное');
  const optional = (key, min, max) => (String(v[key] ?? '').trim() === '' ? '' : num(v[key], min, max));
  const pick = (key, allowed) => (allowed.includes(v[key]) ? v[key] : '');
  return {
    ...state,
    profile: {
      name,
      time: /^([01]\d|2[0-3]):[0-5]\d$/.test(v.time) ? v.time : '18:00',
      ...(v.until && /^\d{4}-\d{2}-\d{2}$/.test(v.until)
        ? { target: +v.target, weeks: +v.weeks, start: +v.start, until: v.until }
        : {}),
      height: optional('height', 100, 250),
      age: optional('age', 18, 100),
      kcal: optional('kcal', 500, 10000),
      goal: pick('goal', ['loss', 'gain', 'keep', 'stamina']),
      sex: pick('sex', ['m', 'f']),
      level: pick('level', ['new', 'trained']),
      activity: pick('activity', ['low', 'medium', 'high']),
      place: pick('place', ['gym', 'home']),
      caution: !!v.caution,
      agreed: !!v.agreed,
    },
  };
}
export function readWellness(storage) {
  try {
    const raw = storage.getItem(WELLNESS_KEY);
    if (raw === null) return initial();
    const s = JSON.parse(raw);
    if (s?.version !== 1 || !Array.isArray(s.weights) || !Array.isArray(s.meals) || !s.profile) throw Error();
    const clean = putProfile(initial(), s.profile);
    const latest = offsetDay(isoDay(), 2);
    if (
      s.water &&
      (typeof s.water !== 'object' ||
        Array.isArray(s.water) ||
        Object.entries(s.water).some(([d, n]) => !validDay(d, latest) || !Number.isSafeInteger(n) || n < 0))
    )
      throw Error();
    for (const r of s.weights) {
      day(r.date, latest);
      num(r.kg, 25, 350);
    }
    for (const r of s.meals) {
      day(r.date, latest);
      if (!Object.hasOwn(slots, r.slot) || typeof r.id !== 'string' || typeof r.name !== 'string')
        throw Error();
      for (const k of keys) num(r[k], 0, 1e7);
    }
    const pref = s.prefs;
    return {
      ...clean,
      ...(s.water ? { water: s.water } : {}),
      weights: s.weights,
      meals: s.meals,
      ...(pref
        ? {
            prefs: preferences(
              pref.groups,
              pref.excluded,
              pref.favorites,
              pref.likedDishes,
              pref.dislikedDishes,
            ),
          }
        : {}),
      ...(s.menus ? { menus: s.menus } : {}),
      ...(s.routine ? { routine: s.routine, routineFrom: s.routineFrom } : {}),
      ...(s.shop ? { shop: s.shop } : {}),
      ...(s.weekStart ? { weekStart: s.weekStart } : {}),
      ...(s.plans ? { plans: s.plans } : {}),
    };
  } catch {
    return { ...initial(), readError: true };
  }
}
export function createWellness({ storage, today, render, notice, history, account }) {
  let state = readWellness(storage),
    mealDay = today,
    filter = '',
    query = '',
    limit = 18,
    editing = false;
  const cleanGoals = (data) => ({ ...data, profile: normalizeProfile(data.profile, weightAt(data, today)) });
  state = cleanGoals(state);
  const save = (next) => {
    next = cleanGoals(next);
    if (state.readError)
      throw Error('Не удалось прочитать данные профиля. Запись отключена, чтобы сохранить прежние данные.');
    storage.setItem(WELLNESS_KEY, JSON.stringify(next));
    state = next;
  };
  const heading = (tag, title, sub) =>
    `<div class="heading"><p class="eyebrow">${tag}</p><h1>${title}</h1><p class="sub">${sub}</p></div>`;
  const slotOptions = (selected) =>
    Object.entries(slots)
      .map(([v, l]) => `<option value="${v}" ${v === selected ? 'selected' : ''}>${l}</option>`)
      .join('');
  const macroText = (r) => `${fmt(r.kcal)} ккал · Б ${fmt(r.p)} г · Ж ${fmt(r.f)} г · У ${fmt(r.c)} г`;
  function list() {
    const found = eligible(state.prefs).filter(
      (r) => (!filter || r.slot === filter) && r.name.toLowerCase().includes(query.trim().toLowerCase()),
    );
    return `<p class="sub result-count">Найдено: ${found.length}</p><div class="food-grid">${found
      .slice(0, limit)
      .map(
        (r) =>
          `<article class="catalog-item food-card"><span class="chip">${slots[r.slot]}</span><h3>${esc(r.name)}</h3><p>${macroText(recipeNutrition(r.id))}</p><details><summary>Состав и приготовление</summary><ul>${Object.entries(
            r.items,
          )
            .map(
              ([id, g]) => `<li>${esc(foodMap.get(id).name)} · ${g} г (${esc(foodMap.get(id).state)})</li>`,
            )
            .join(
              '',
            )}</ul><p>${esc(r.how)}</p></details><form data-form="meal-recipe" data-id="${r.id}" class="portion"><label>Порции<input type="number" name="portions" value="1" min="0.1" max="10" step="0.1" required></label><button class="primary" type="submit">+ В рацион</button></form></article>`,
      )
      .join(
        '',
      )}</div>${found.length > limit ? '<button class="secondary wide more" data-action="more-food">Показать ещё</button>' : ''}`;
  }
  const tastesButton =
    '<button type="button" class="secondary wide taste-open" data-action="prefs">Изменить предпочтения <span aria-hidden="true">›</span></button>';
  function survey() {
    const p = state.prefs || preferences([], [], []);
    const rows = (items, kind, likes, dislikes) =>
      items
        .map(({ id, name, slot }) => {
          const value = dislikes.includes(id) ? 'no' : likes.includes(id) ? 'yes' : '';
          return `<label class="taste-row" data-kind="${kind}" data-title="${esc(name)}">
        <span>${slot ? '<small>' + slots[slot] + '</small>' : ''}${esc(name)}</span>
        <select name="${kind}:${id}">${[
          ['', 'Нейтрально'],
          ['yes', 'Люблю'],
          ['no', 'Исключить'],
        ]
          .map(([v, t]) => `<option value="${v}" ${value === v ? 'selected' : ''}>${t}</option>`)
          .join('')}</select>
      </label>`;
        })
        .join('');
    return (
      heading(
        '04 / ПИТАНИЕ',
        state.prefs ? 'Мои предпочтения' : 'Что ты ешь?',
        'Любимые продукты и блюда чаще попадают в новые меню. Исключения всегда важнее.',
      ) +
      `<form data-form="survey" class="panel stack-form">
      <details ${state.prefs ? '' : 'open'}><summary>Исключить группы продуктов · <span id="group-count">${p.groups.length}</span></summary>
      <p class="sub">Отметь группы, которые нужно полностью убрать из меню.</p>
      <div class="choices">${Object.keys(bans)
        .map(
          (k) =>
            `<label class="choice"><input type="checkbox" name="groups" value="${esc(k)}" ${p.groups.includes(k) ? 'checked' : ''}>${esc(k)}</label>`,
        )
        .join('')}</div></details>
      <div class="taste-tools">
        <label>Продукты и блюда<input type="search" id="taste-search" placeholder="Например, гречка" autocomplete="off"></label>
        <label>Показать<select id="taste-filter"><option value="">Все</option><option value="yes">Любимые</option><option value="no">Исключённые</option></select></label>
      </div>
      <div class="taste-types">${['Продукты', 'Блюда'].map((t, i) => `<button type="button" class="secondary" data-action="taste-tab" data-id="${i ? 'dish' : 'food'}" aria-pressed="${!i}">${t}</button>`).join('')}</div>
      <p class="sub" id="taste-count" role="status"></p>
      <div class="taste-items">${rows(FOODS, 'food', p.favorites, p.excluded)}${rows(RECIPES, 'dish', p.likedDishes, p.dislikedDishes)}</div>
      <p class="sub">Чтобы вернуть продукт, выбери «Нейтрально» или «Люблю». Если исключена вся группа, сними отметку выше. При аллергии проверяй состав и возможные следы аллергенов.</p>
      <div class="taste-save"><button class="primary wide">${state.prefs ? 'Сохранить изменения' : 'Сохранить и подобрать блюда'}</button>
      ${state.prefs ? '<button type="button" class="text-btn" data-action="cancel-prefs">Отмена</button>' : ''}</div></form>`
    );
  }
  function filterTastes(form, reset = true) {
    const normalize = (s) => s.trim().toLowerCase().replaceAll('ё', 'е');
    const query = normalize(form.querySelector('#taste-search').value);
    const filter = form.querySelector('#taste-filter').value;
    const kind = form.querySelector('[data-action="taste-tab"][aria-pressed="true"]').dataset.id;
    const groups = [...form.querySelectorAll('[name="groups"]:checked')].map((x) => x.value);
    form.querySelector('#group-count').textContent = groups.length;
    const blocked = new Set(groups.flatMap((g) => bans[g].split(' ')));
    const excluded = new Set(blocked);
    const rows = [...form.querySelectorAll('.taste-row')];
    for (const row of rows) {
      const select = row.querySelector('select');
      if (row.dataset.kind === 'food' && select.value === 'no') excluded.add(select.name.split(':')[1]);
    }
    let count = 0;
    for (const row of rows) {
      const select = row.querySelector('select');
      const id = select.name.split(':')[1];
      const restricted =
        row.dataset.kind === 'food'
          ? blocked.has(id)
          : Object.keys(recipes.get(id).items).some((key) => excluded.has(key));
      const status = restricted ? 'no' : select.value;
      row.hidden =
        row.dataset.kind !== kind ||
        !normalize(row.dataset.title).includes(query) ||
        (!!filter && filter !== status);
      if (!row.hidden) count++;
      row.dataset.status = status;
      row.classList.toggle('restricted', restricted);
    }
    form.querySelector('#taste-count').textContent = count
      ? 'Найдено · ' + count
      : 'Ничего не найдено. Измени поиск или фильтр.';
    if (reset) form.querySelector('.taste-items').scrollTop = 0;
  }

  function water() {
    const n = state.water?.[today] || 0;
    return `<div class="split"><h2>Вода</h2><strong aria-live="polite">${fmt(n * 250)} мл</strong></div>
 <div class="sips" aria-hidden="true">${Array.from({ length: Math.min(12, Math.max(1, n)) }, (_, i) => `<i class="${i < n ? 'full' : ''}"></i>`).join('')}</div>
 <div class="split"><button type="button" class="primary" data-action="drink">+ Стакан · 250 мл</button><button type="button" class="text-btn" data-action="undo-water" ${n ? '' : 'disabled'}>Отменить</button></div>`;
  }
  function planForm(plan, home = false) {
    const labels = sports;
    return `<form data-form="${home ? 'home-plan' : 'plan'}" class="form-grid">
 <label>Занятие<select name="sport"><option value="">По расписанию</option><option value="rest" ${plan?.id === 'rest' ? 'selected' : ''}>Отдых</option>${Object.entries(
   labels,
 )
   .map(([id, name]) => `<option value="${id}" ${plan?.id === id ? 'selected' : ''}>${name}</option>`)
   .join('')}</select></label>
 <label>Время<input type="time" required name="startTime" value="${plan?.time || state.profile.time || '18:00'}"></label>
 <label>Минуты<input type="number" required name="duration" min="1" max="300" value="${esc(plan?.minutes ?? 30)}"></label>
 <label>Интенсивность<select name="effort">${[
   ['light', 'Лёгкая'],
   ['moderate', 'Умеренная'],
   ['vigorous', 'Высокая'],
 ]
   .map(
     ([v, l]) =>
       `<option value="${v}" ${(plan?.intensity || 'moderate') === v ? 'selected' : ''}>${l}</option>`,
   )
   .join('')}</select></label>
 <button class="secondary">Применить</button></form>`;
  }
  let tab = 'day',
    weekStart =
      validDay(state.weekStart, '2099-12-24') && offsetDay(state.weekStart, 6) >= today
        ? state.weekStart
        : today,
    openDay = weekStart;
  const edits = new Map();
  function menuFor(date, info) {
    const saved = state.menus?.[date] || {};
    return dailyMenu(
      state.prefs,
      date,
      info.check.mode,
      info.target,
      recipeNutrition,
      saved.shift || 0,
      saved.sizes,
      saved.selected,
    );
  }
  function updateMenu(changes) {
    save({ ...state, menus: { ...state.menus, [mealDay]: { ...state.menus?.[mealDay], ...changes } } });
  }
  function weekData() {
    const span = dates(weekStart);
    const days = span.map((d) => edits.get(d) || menuFor(d, dayInfo(d)));
    const ready = span.every(
      (d, i) =>
        !edits.has(d) &&
        state.menus?.[d]?.approved &&
        days[i].every((x) => x.recipe && x.recipe.id === state.menus[d].selected?.[x.slot]),
    );
    return {
      start: weekStart,
      days,
      prefs: state.prefs,
      tab,
      ready,
      open: openDay,
      checked: state.shop?.[weekStart] || {},
      plans: span.map((d) => planned(state, d)),
    };
  }
  function showFood() {
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function dashboard(hasDraft) {
    const info = dayInfo(today),
      p = state.profile,
      plan = schedule(state, history(), today);
    const ideas = state.prefs ? menuFor(today, info) : [];
    return `<div class="daily"><section class="panel"><div class="split"><h2>Меню на день</h2><button class="text-btn" data-action="today-food">Питание ›</button></div>
 ${
   ideas.length
     ? ideas
         .map((i) => {
           const eaten = state.meals.filter((m) => m.date === today && m.slot === i.slot);
           return `<div class="log-row"><div><small>${slots[i.slot]}${eaten.length ? ' · записано' : ''}</small><strong>${eaten.length ? eaten.map((m) => esc(m.name)).join(', ') : esc(i.recipe?.name || 'Добавь своё блюдо')}</strong></div><b>${eaten.length ? Math.round(mealTotals(eaten).kcal) : i.recipe ? Math.round(i.macros.kcal) : ''}</b></div>`;
         })
         .join('') + '<p class="sub">Энергия в ккал · без отметки показан план</p>'
     : '<svg class="meal-sketch" viewBox="0 0 310 134" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="155" cy="67" r="60" fill="var(--rose)" stroke="none"/><circle cx="155" cy="67" r="48"/><circle cx="155" cy="67" r="36" opacity=".3"/><path d="M66 21v24q0 12 10 12t10-12V21M76 21v24M76 57v55M235 111V23q-15 12-15 43h15M137 88q0-26 35-41-1 35-35 41zm1-1 21-23M139 72q-10-12-5-26 10 3 15 13"/><path d="M98 22h12M104 16v12M202 111h12M208 105v12"/></g></svg><p class="sub">Отметь любимые продукты и исключения, чтобы увидеть завтрак, обед, ужин и перекус.</p><button class="secondary wide" data-action="today-food">Подобрать меню</button>'
 }
 <button class="text-btn" data-action="food-week">Меню на неделю ›</button></section><div><section id="water" class="panel">${water()}</section>
 <section class="panel"><p class="eyebrow">РАСПИСАНИЕ НА СЕГОДНЯ</p><h2>${plan.done || !plan.sport ? '' : esc(plan.time || p.time || '18:00') + ' · '}${esc(plan.title)}</h2>
 <p class="sub">${plan.note || ''} ${plan.sport && !plan.time ? 'Время можно изменить в профиле.' : ''}</p>
 ${plan.done || hasDraft ? '<button class="secondary wide" data-action="another">' + (hasDraft ? 'Продолжить тренировку' : 'Записать ещё тренировку') + '</button>' : ''}
  ${plan.done || !hasDraft ? '<button class="primary wide" data-action="begin">' + (plan.done ? 'Последняя тренировка' : 'Записать тренировку сейчас') + '</button>' : ''}
 ${plan.done ? '' : `<details><summary>Изменить занятие</summary>${planForm(info.plan, true)}</details>`}<button class="text-btn" data-action="routine">Расписание на неделю ›</button></section></div></div>`;
  }
  function dayInfo(date = mealDay) {
    const check = assessment(state, date);
    const sessions = history().filter((w) => w.day === date && !w.sample);
    const w = sessions.length > 0;
    const plan = planned(state, date);
    const parts = sessions.map((x) => workoutEnergy(x, check.kg)).filter(Boolean);
    const active = w
      ? parts.length
        ? { net: parts.reduce((s, x) => s + x.net, 0) }
        : null
      : plan
        ? energy(plan.id, plan, check.kg)
        : null;
    const extra = Math.round(active?.net || 0);
    const manual =
      check.allow &&
      (check.numeric || state.profile.agreed) &&
      state.profile.kcal >= 1500 &&
      state.profile.kcal <= 4500
        ? state.profile.kcal
        : null;
    const estimate = check.base ? check.base + extra : null;
    const target = manual || (estimate <= 4500 ? estimate : null);
    if (!manual && estimate > 4500)
      check.flags.push(
        'Суммарная оценка выходит за диапазон модели. Проверь длительность и интенсивность занятия.',
      );
    return {
      check,
      w,
      plan,
      extra,
      target,
      manual,
      active,
      sessions: sessions.length,
      counted: parts.length,
    };
  }
  function suggestions(info, rows) {
    const { check, w, plan, extra, target, manual, active } = info;
    const ideas = menuFor(mealDay, info);
    const total = mealTotals(ideas.filter((i) => i.recipe).map((i) => i.macros));
    const incomplete =
      ideas.some((i) => !i.recipe) || (target && Math.abs(total.kcal - target) > target * 0.1);
    return `<section class="panel"><div class="panel-title"><h2>${w ? 'День тренировки' : plan ? 'Тренировка в плане' : 'Нагрузка за день'}</h2></div>
 ${
   w
     ? `<p class="sub">Занятий за день · ${info.sessions}. ${info.counted < info.sessions ? 'С оценкой расхода · ' + info.counted + '. Для расчёта нужны вес на эту дату и длительность нагрузки.' : ''}</p>`
     : `<details ${plan ? 'open' : ''}><summary>Запланировать тренировку</summary>
 ${planForm(plan)}<p class="sub">После завершения занятия запись из журнала заменит план в расчёте.</p></details>`
 }
 ${check.mode === 'restore' ? '<p class="callout">Регулярное питание · в приоритете более питательные блюда с белком и перекус. Порции согласуй с врачом.</p>' : check.mode === 'balanced' ? '<p class="callout">Сбалансированное меню · в приоритете блюда с овощами и источниками белка. Автоматический дефицит отключён.</p>' : ''}
 <p class="callout">${manual ? 'Задан свой ориентир на весь день. Нагрузка повторно не прибавляется.' : target ? `${extra ? 'Базовый день · ' + fmt(check.base) + ' ккал. Нагрузка сверх покоя · +' + fmt(extra) + ' ккал. Итого ≈ ' + fmt(target) + ' ккал.' : 'День без учтённой нагрузки · ≈ ' + fmt(target) + ' ккал.'}` : check.flags.length ? check.flags.join(' ') + ' Начальные порции стандартные. Их можно изменить в карточках блюд. Изменение веса и нагрузку обсуди с врачом.' : 'Для расчёта укажи параметры в профиле, включая пол и вес на выбранную дату. Пока показаны обычные порции.'}</p>
 ${!target ? '<button class="text-btn" data-nav="profile">Перейти в профиль<i class="forward" aria-hidden="true"></i></button>' : ''}</section>
 <section class="panel"><div class="panel-title"><div><h2>Меню на день</h2><p class="sub">${incomplete ? 'Частичный подбор' : 'Весь вариант'} · ${macroText(total)}. ${incomplete ? 'Набор блюд не покрывает ориентир точно. Скорректируй порции в каталоге.' : 'Блюда не записываются автоматически.'}</p></div><button class="secondary" data-action="shuffle">Заменить всё</button></div>
 <div class="ideas">${ideas
   .map(({ slot, recipe: r, count, macros }) =>
     r
       ? `<article class="idea"><small>${slots[slot]} ${rows.some((x) => x.slot === slot) ? ' · есть запись' : ''}</small><h3>${esc(r.name)}</h3><p class="sub">${macroText(macros)}</p>
 <details><summary>Состав · ${fmt(count)} порц.</summary>${Object.entries(r.items)
   .map(
     ([id, g]) => `<p>${esc(foodMap.get(id).name)} · ${fmt(g * count)} г (${esc(foodMap.get(id).state)})</p>`,
   )
   .join('')}<p>${esc(r.how)}</p></details>
 ${swapControl({ slot, recipe: r }, state.prefs)}<label>Порция<select data-size="${slot}" data-recipe="${r.id}">${Array.from(
   { length: 20 },
   (_, i) => (i + 1) / 10,
 )
   .map((n) => `<option value="${n}" ${n === count ? 'selected' : ''}>${fmt(n)} порц.</option>`)
   .join('')}</select></label>
 <form data-form="meal-recipe" data-id="${r.id}"><input type="hidden" name="portions" value="${count}"><button class="secondary wide" ${rows.some((x) => x.slot === slot && x.name === r.name) ? 'disabled>Добавлено' : '>+ В дневник'}</button></form></article>`
       : `<article class="idea"><b>${slots[slot]}</b><p class="sub">Нет подходящих блюд. Добавь своё в дневнике ниже.</p></article>`,
   )
   .join('')}</div></section>`;
  }

  function food() {
    if (!state.prefs || editing) return survey();
    if (tab !== 'day')
      return (
        heading(
          '04 / ПИТАНИЕ',
          tab === 'week' ? 'Меню на неделю' : 'Покупки',
          'Семь дней с выбранной даты.',
        ) +
        tastesButton +
        foodTabs(tab) +
        weekView(weekData())
      );
    const info = dayInfo();
    const rows = state.meals.filter((r) => r.date === mealDay),
      t = mealTotals(rows);
    return (
      heading(
        '04 / ПИТАНИЕ',
        'Твой рацион',
        'Рацион на выбранную дату. Добавляй в дневник только то, что съешь.',
      ) +
      tastesButton +
      foodTabs(tab) +
      `<div class="panel wellness-top"><div><label>День<input type="date" id="meal-day" max="${today}" value="${mealDay}"></label><p class="sub">КБЖУ ориентировочные. Порция соответствует указанному составу, проверяй аллергены и упаковку.</p></div><div class="nutrition-total"><small>Энергия за день</small><strong>${fmt(t.kcal)} <span>ккал</span></strong>${info.target ? `<small>Ориентир · ${fmt(info.target)} ккал</small>` : ''}</div></div><div class="metrics macro-metrics">${[
        ['Белки', 'p'],
        ['Жиры', 'f'],
        ['Углеводы', 'c'],
      ]
        .map(
          ([l, k]) =>
            `<div class="metric"><small>${l}</small><strong>${fmt(t[k])} <span>г</span></strong></div>`,
        )
        .join(
          '',
        )}</div>${suggestions(info, rows)}<div class="panel" id="meals"><h2>Дневник питания</h2>${Object.entries(
        slots,
      )
        .map(
          ([k, l]) =>
            `<div class="meal-slot"><h3>${l}</h3>${
              rows
                .filter((r) => r.slot === k)
                .map(
                  (r) =>
                    `<div class="log-row"><div><strong>${esc(r.name)}</strong><small>${macroText(r)}</small></div><button class="icon-btn" data-action="delete-meal" data-id="${esc(r.id)}" aria-label="Удалить блюдо">×</button></div>`,
                )
                .join('') || '<p class="sub">Пока пусто</p>'
            }</div>`,
        )
        .join(
          '',
        )}<details class="manual"><summary>Добавить своё блюдо</summary><form data-form="meal-custom" class="form-grid"><label>Название<input name="name" maxlength="100" required></label><label>Приём пищи<select name="slot">${slotOptions('lunch')}</select></label>${[
        ['kcal', 'Ккал'],
        ['p', 'Белки, г'],
        ['f', 'Жиры, г'],
        ['c', 'Углеводы, г'],
      ]
        .map(
          ([k, l]) =>
            `<label>${l}<input name="${k}" type="number" min="0" max="${k === 'kcal' ? 15000 : 1000}" step="0.1" required></label>`,
        )
        .join(
          '',
        )}<button class="primary wide" type="submit">Сохранить блюдо</button></form></details></div><div class="panel"><div class="panel-title"><div><h2>Каталог блюд</h2><p class="sub">С учётом предпочтений · ${eligible(state.prefs).length}</p></div></div><div class="catalog-tools"><label>Поиск<input id="food-search" type="search" value="${esc(query)}" placeholder="Например, овсянка"></label><label>Приём пищи<select id="food-filter"><option value="">Все блюда</option>${slotOptions(filter)}</select></label></div><div id="food-list">${list()}</div></div>`
    );
  }
  function weight() {
    const rows = state.weights.slice().sort((a, b) => a.date.localeCompare(b.date)),
      last = rows.at(-1),
      first = rows[0],
      change = last && first ? last.kg - first.kg : 0;
    const graph = rows.slice(-30),
      min = Math.min(...graph.map((r) => r.kg)),
      max = Math.max(...graph.map((r) => r.kg)),
      span = Math.max(1, max - min),
      points = graph.map((r, i) => [
        graph.length === 1 ? 300 : 24 + (i * 552) / (graph.length - 1),
        150 - ((r.kg - min) / span) * 120,
      ]);
    return (
      heading('05 / ПРОГРЕСС', 'Динамика веса', 'Одна запись за день. Повторный ввод обновляет её.') +
      `<div class="metrics"><div class="metric"><small>Последний вес</small><strong>${last ? fmt(last.kg) + ' <span>кг</span>' : '—'}</strong></div><div class="metric"><small>Изменение</small><strong>${last ? (change > 0 ? '+' : '') + fmt(change) + ' <span>кг</span>' : '—'}</strong></div><div class="metric"><small>Измерений</small><strong>${rows.length}</strong></div></div><div class="panel"><h2>График веса</h2>${graph.length ? `<svg class="weight-chart" viewBox="0 0 600 180" role="img" aria-label="График последних ${graph.length} измерений"><path class="gridline" d="M24 30H576 M24 90H576 M24 150H576"/><polyline class="weight-line" pathLength="1" points="${points.map((p) => p.join(',')).join(' ')}"/>${points.map(([x, y]) => `<circle class="weight-point" cx="${x}" cy="${y}" r="5"/>`).join('')}</svg><div class="axis-labels"><span>${graph[0].date}</span><span>${graph.at(-1).date}</span></div>` : '<div class="empty">Добавь первое измерение, чтобы построить график.</div>'}</div><div class="workspace wellness-workspace"><div class="panel"><h2>Записать вес</h2><form data-form="weight" class="stack-form"><label>Дата<input type="date" name="date" value="${today}" max="${today}" required></label><label>Вес, кг<input type="number" name="kg" min="25" max="350" step="0.1" required></label><button class="primary" type="submit">Сохранить</button></form></div><div class="panel"><h2>История измерений</h2>${
        rows
          .slice()
          .reverse()
          .map(
            (r) =>
              `<div class="log-row"><div><strong>${fmt(r.kg)} кг</strong><small>${r.date}</small></div><button class="icon-btn" data-action="delete-weight" data-id="${r.date}" aria-label="Удалить измерение">×</button></div>`,
          )
          .join('') || '<p class="sub">Нет записей</p>'
      }</div></div>`
    );
  }
  function coach() {
    const a = assessment(state, today),
      plan = sessionPlan(state, today, history());
    if (!plan)
      return `<div class="callout">${a.flags.length ? 'Обсуди с врачом подходящую нагрузку и изменение веса. Индивидуальный план приостановлен.' : 'Заполни профиль для подбора упражнений.'} <button class="text-btn" data-nav="profile">Профиль<i class="forward" aria-hidden="true"></i></button></div>`;
    return `<details class="callout"><summary>Тренировка по профилю</summary>
 <p>${a.outside ? 'Пример для обсуждения с врачом. Начинай только после согласования.' : 'Пример одного занятия.'} Сначала разомнись в лёгком темпе. Выбирай нагрузку, при которой сохраняешь технику и можешь сделать ещё пару повторений. При боли остановись.</p>
 ${plan.map((item) => `<div class="log-row"><button class="text-btn" data-action="guide" data-id="${item.id}">${BY_ID[item.id].name}</button><span>${item.dose}</span></div>`).join('')}
 <button class="secondary wide" data-action="use-plan">Добавить в тренировку</button></details>`;
  }
  function profile() {
    const p = state.profile,
      a = assessment(state, today);
    const complete = !!(p.age && p.height && a.kg);
    const select = (key, label, values) =>
      `<label>${label}<select name="${key}">${Object.entries(values)
        .map(([v, l]) => `<option value="${v}" ${p[key] === v ? 'selected' : ''}>${l}</option>`)
        .join('')}</select></label>`;
    return (
      heading('06 / ПРОФИЛЬ', 'Твои параметры', 'Управляй данными и целью.') +
      (account?.html() || '') +
      `
 <div class="workspace wellness-workspace"><section class="panel"><h2>1. Твои данные</h2>
 <form data-form="basics" class="stack-form">
 <label>Имя (необязательно)<input name="name" value="${esc(p.name)}" maxlength="60" autocomplete="off"></label>
 <div class="form-grid"><label>Рост, см<input type="number" name="height" value="${p.height}" min="100" max="250" step="0.1" required></label>
 <label>Вес, кг<input type="number" name="kg" value="${a.kg ?? ''}" min="25" max="350" step="0.1" required></label>
 <label>Возраст, лет<input type="number" name="age" value="${p.age}" min="18" max="100" required></label>
 ${select('sex', 'Пол для расчёта', { '': 'Не указывать', f: 'Женский', m: 'Мужской' })}</div>
 <p class="sub">Изменённый вес обновляет запись за сегодня. Для повторного замера без изменений перейди в раздел «Вес».</p>
 <label class="choice"><input type="checkbox" name="caution" ${p.caution ? 'checked' : ''}>Есть ограничения по здоровью, беременность, грудное вскармливание, расстройство пищевого поведения или непреднамеренное изменение веса</label>
 <button class="primary">Сохранить данные</button></form>
 <div id="goal-step"><h2>2. Твоя цель</h2>
 ${
   !complete
     ? '<p class="sub">Сначала сохрани рост, вес и возраст.</p>'
     : `
 <p class="callout" role="status">${a.bmi ? 'ИМТ · ' + fmt(a.bmi) + '. ' : ''}${a.flags.join(' ') || 'ИМТ в обычном диапазоне. Для набора и снижения укажи желаемый вес и срок.'}</p>
 <form data-form="profile" class="stack-form">
 ${select('goal', 'Цель', a.choices)}
 ${
   a.numeric
     ? `
 <fieldset id="deadline" ${['loss', 'gain'].includes(p.goal) ? '' : 'hidden disabled'}><legend>Цель по весу</legend>
 <div class="form-grid"><label>Целевой вес, кг<input required name="target" type="number" step="0.1" min="25" max="350" value="${p.target || ''}"></label>
 <label>Срок, недель<input name="weeks" required type="number" min="1" max="520" value="${p.weeks || ''}"></label></div>
 <p class="sub">Срок относится к весу тела. Прирост чистой мышечной массы предсказать нельзя. Проверка срока не гарантирует результат.</p>
 <p class="sub">${progress(state, today)}</p><input type="hidden" name="restart" value=""></fieldset>`
     : ''
 }
 <label>Удобное время тренировки<input type="time" required name="time" value="${p.time || '18:00'}"></label>
 ${select('activity', 'Обычный день без тренировок', { low: 'В основном сижу', medium: 'Часто хожу', high: 'Физическая работа' })}
 <div class="form-grid">${select('level', 'Опыт', { new: 'Начинаю', trained: 'Тренируюсь регулярно' })}${select('place', 'Где занимаешься', { gym: 'В зале', home: 'Дома' })}</div>

 ${a.numeric ? `<details ${p.kcal ? 'open' : ''}><summary>Свой ориентир на весь день</summary><label>Ккал с учётом тренировок<input type="number" name="kcal" value="${p.kcal}" min="500" max="10000" placeholder="Автоматически"></label><p class="sub">Заменяет авторасчёт. Вне диапазона 1500–4500 или при ограничениях для подбора порций не применяется.</p></details>` : ''}
  ${
    a.outside && !a.limited
      ? `<details ${p.agreed ? 'open' : ''}><summary>Порции по рекомендации врача</summary>
 <p class="sub">Без согласованного ориентира доступны стандартные порции с ручной корректировкой. Расход тренировок не прибавляется повторно.</p>
 <label>Ориентир на весь день, ккал<input type="number" min="1500" max="4500" name="kcal" value="${p.agreed ? p.kcal : ''}"></label>
 <label class="choice"><input type="checkbox" name="agreed" ${p.agreed ? 'checked' : ''}>Ориентир согласован с врачом</label></details>`
      : ''
  }
 <div role="alert" id="goal-error"></div><button class="primary">Сохранить цель</button></form>`
 }</div></section>
 <div class="rail"><section class="panel"><p class="eyebrow">ИНДЕКС МАССЫ ТЕЛА</p><div class="bmi">${a.bmi ? fmt(a.bmi) : 'Нет данных'}</div>
 <p class="sub">${a.bmi ? 'Вес, кг / рост², м². ИМТ не различает мышцы и жировую ткань.' : 'Заполни рост и вес. Интерпретация ИМТ доступна с 20 лет.'}</p>
 ${a.flags.length ? `<p class="callout">${a.flags.join(' ')} Это ограничение автоматического подбора в FORMA. ИМТ сам по себе не устанавливает диагноз и не запрещает менять вес. Согласуй цель с врачом.</p>` : ''}
 ${a.base && !p.kcal ? `<h3>≈ ${fmt(a.base)} ккал</h3><p class="sub">Оценка на день без тренировки. Фактическая потребность может отличаться.</p>` : ''}
 <details><summary>Как считаем</summary><p>Для взрослых от 20 до 64 лет оцениваем обмен в покое по Миффлину и Сан Жеору. Умножаем на условный коэффициент повседневной активности 1,25 / 1,45 / 1,65. В модели меню для набора добавляем 5%, для снижения вычитаем 7%. Поправки применяются только при сохранённой числовой цели и ИМТ от 18,5 до менее 25. Это настройки приложения, точность индивидуально не проверена.</p><p>Расход за занятие ≈ MET × вес в кг × часы. Для меню вычитаем 1 MET покоя. Интенсивность выбираешь сам. Рост входит в расчёт суточной потребности. Для MET используем массу тела и длительность нагрузки.</p><a href="https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html" target="_blank" rel="noreferrer">CDC</a> · <a href="https://pubmed.ncbi.nlm.nih.gov/2305711/" target="_blank" rel="noreferrer">Mifflin et al.</a> · <a href="https://pacompendium.com/" target="_blank" rel="noreferrer">Compendium 2024</a></details></section>
 <button type="button" class="secondary wide" data-nav="weight">Динамика веса</button>
 <section class="panel"><h2>С чего начать</h2>
 <p class="sub">${a.flags.length ? 'Обсуди с врачом короткие прогулки по ровной поверхности и вставания с устойчивого стула без отягощений. Если лёгкая нагрузка разрешена, сохраняй темп, при котором легко говорить. Вес отягощений и длительность подбирают индивидуально.' : 'В журнале доступен пример занятия по цели, опыту и месту тренировки. Начни с лёгкой разминки и избегай движений через боль.'}</p>
 <p class="sub">Для обычного рациона сочетай овощи, крупы и доступный источник белка, например бобовые, рыбу или яйца с учётом переносимости. При назначенной диете следуй указаниям врача.</p><button class="text-btn" data-nav="journal">Открыть журнал<i class="forward" aria-hidden="true"></i></button></section>
 <section class="panel"><h2>Экран</h2>
 <label class="choice"><input type="checkbox" id="allow-zoom">Разрешить масштабирование двумя пальцами</label>
 <p class="sub">Настройка сохраняется сразу в этом браузере.</p></section>
 <section class="panel"><h2>Разработчик</h2><div class="contact-links"><a href="https://t.me/mihalev_sa" target="_blank" rel="noopener noreferrer">Telegram · @mihalev_sa<i class="forward" aria-hidden="true"></i></a><a href="mailto:sm.mailbox@yandex.ru">sm.mailbox@yandex.ru<i class="forward" aria-hidden="true"></i></a></div></section></div></div>`
    );
  }
  return {
    get data() {
      return state;
    },
    coach,
    dashboard,
    resetMealDay(week = false) {
      tab = week ? 'week' : 'day';
      mealDay = today;
      editing = false;
    },
    drink(delta) {
      const n = Math.max(0, (Number(state.water?.[today]) || 0) + delta);
      save({ ...state, water: { ...state.water, [today]: n } });
      const panel = document.querySelector('#water');
      panel.innerHTML = water();
      panel
        .querySelector(delta < 0 && n ? '[data-action=undo-water]' : '[data-action=drink]')
        .focus({ preventScroll: true });
    },
    rollover(d, busy = false) {
      today = d;
      if (!busy) mealDay = d;
      if (!busy && !edits.size && offsetDay(weekStart, 6) < today) weekStart = openDay = d;
    },
    render: (p) => (p === 'food' ? food() : p === 'weight' ? weight() : profile()),
    submit(form, v) {
      if (form.dataset.form === 'routine') {
        const routine = parseRoutine(v);
        save({ ...state, routine, routineFrom: today });
        render();
        notice('Расписание сохранено. Утверждённые порции остались прежними.');
        return true;
      }
      if (form.dataset.form === 'basics') {
        const next = putProfile(state, { ...state.profile, ...v, caution: !!v.caution });
        if (!next.profile.height || !Number.isInteger(next.profile.age))
          throw Error('Проверь рост и возраст.');
        save(+v.kg === weightAt(state, today) ? next : putWeight(next, { date: today, kg: v.kg }, today));
        render();
        document.querySelector('#goal-step').scrollIntoView({ block: 'center' });
        notice('Данные сохранены. Выбери цель.');
        return true;
      }
      if (form.dataset.form === 'survey') {
        const data = new FormData(form);
        const ids = (kind, status) =>
          [...data]
            .filter(([key, v]) => key.startsWith(kind + ':') && v === status)
            .map(([key]) => key.split(':')[1]);
        const prefs = preferences(
          data.getAll('groups'),
          ids('food', 'no'),
          ids('food', 'yes'),
          ids('dish', 'yes'),
          ids('dish', 'no'),
        );
        save({ ...state, prefs });
        for (const [d, items] of edits) {
          const info = dayInfo(d),
            draft = snapshot(items);
          edits.set(
            d,
            dailyMenu(
              prefs,
              d,
              info.check.mode,
              info.target,
              recipeNutrition,
              0,
              draft.sizes,
              draft.selected,
            ),
          );
        }
        if (tab === 'shop' && !weekData().ready) tab = 'week';
        editing = false;

        render();
        window.scrollTo(0, 0);
        notice('Предпочтения сохранены');
        return true;
      }
      if (['plan', 'home-plan'].includes(form.dataset.form)) {
        const onDay = form.dataset.form === 'plan' ? mealDay : today;
        const plans = { ...state.plans };
        if (!v.sport) delete plans[onDay];
        else
          plans[onDay] = {
            id: v.sport,
            minutes: num(v.duration, 1, 300),
            intensity: v.effort,
            time: v.startTime,
          };
        save({ ...state, plans });
        render();
        notice('План обновлён');
        return true;
      }
      if (!['weight', 'profile', 'meal-custom', 'meal-recipe'].includes(form.dataset.form)) return false;
      let next;
      switch (form.dataset.form) {
        case 'weight':
          next = putWeight(state, v, today);
          break;
        case 'profile':
          const { height, age, name, sex, caution } = state.profile;
          v = { ...v, height, age, name, sex, caution, kg: weightAt(state, today) };
          if (v.agreed && !v.kcal) throw Error('Укажи согласованный ориентир или сними отметку');
          if (!v.agreed && assessment(state, today).outside) v.kcal = '';
          const result = validateGoal(v, today, v.restart ? {} : state.profile);
          if (result.error) {
            const box = form.querySelector('#goal-error');
            box.innerHTML =
              '<div class="callout">Цель не сохранена. ' +
              result.error +
              (result.minimum
                ? '<button class="secondary wide" type="button" data-action="adjust" data-id="' +
                  result.minimum +
                  '">Подставить срок · ' +
                  result.minimum +
                  ' нед.</button>'
                : '') +
              '</div>';
            box.scrollIntoView({ block: 'center' });
            return true;
          }
          next = putProfile(state, { ...v, ...result.goalData });
          if (v.kg && +v.kg !== weightAt(state, today))
            next = putWeight(next, { date: today, kg: v.kg }, today);
          break;
        case 'meal-custom':
          next = putMeal(state, { ...v, date: mealDay }, today);
          break;
        case 'meal-recipe':
          if (!eligible(state.prefs).some((r) => r.id === form.dataset.id))
            throw Error('Проверь состав блюда');
          next = putMeal(
            state,
            { ...v, recipe: form.dataset.id, date: mealDay, slot: recipes.get(form.dataset.id)?.slot },
            today,
          );
          break;
      }
      save(next);
      render();
      notice('Сохранено');
      return true;
    },
    action(a, id) {
      if (a === 'taste-tab') {
        const form = document.querySelector('[data-form="survey"]');
        form
          .querySelectorAll('[data-action="taste-tab"]')
          .forEach((btn) => btn.setAttribute('aria-pressed', btn.dataset.id === id));
        filterTastes(form);
        return true;
      }
      if (a === 'food-tab') {
        tab = id;
        showFood();
        return true;
      }
      if (a === 'shift-week') {
        const next = offsetDay(weekStart, Number(id));
        if (next >= '2000-01-01' && next <= '2099-12-24') weekStart = openDay = next;
        showFood();
        return true;
      }
      if (a === 'save-week') {
        const { days, ready } = weekData();
        if (days.some((items) => items.some((x) => !x.recipe))) throw Error('Заполни все приёмы пищи');
        if (!ready) {
          const menus = { ...state.menus };
          dates(weekStart).forEach((d, i) => {
            menus[d] = { ...menus[d], ...snapshot(days[i]), approved: true };
          });
          save({ ...state, menus, weekStart });
          dates(weekStart).forEach((d) => edits.delete(d));
        }
        if (ready && state.weekStart !== weekStart) save({ ...state, weekStart });
        tab = 'shop';
        showFood();
        return true;
      }
      if (a === 'copy-list') {
        const { days, ready } = weekData();
        if (!ready) return true;
        const text = [
          'FORMA · ' + weekStart + ' — ' + offsetDay(weekStart, 6),
          ...groceries(days).map((f) => f.name + ' (' + f.state + ') · ' + fmt(f.grams) + ' г'),
        ].join('\n');
        const manual = () => {
          const area = document.createElement('textarea');
          area.value = text;
          area.readOnly = true;
          document.querySelector('.purchases').prepend(area);
          area.select();
          notice('Выделенный список можно скопировать');
        };
        if (navigator.clipboard)
          navigator.clipboard.writeText(text).then(() => notice('Список скопирован'), manual);
        else manual();
        return true;
      }

      if (a === 'prefs' || a === 'cancel-prefs') {
        editing = a === 'prefs';
        render();
        window.scrollTo(0, 0);
        return true;
      }
      if (a === 'adjust') {
        document.querySelector('[name=weeks]').value = id;
        document.querySelector('[name=restart]').value = 'yes';
        document.querySelector('#goal-error').textContent =
          'Срок обновлён. Сохрани профиль для повторной проверки.';
        return true;
      }
      if (a === 'shuffle') {
        const old = state.menus?.[mealDay]?.shift || 0;
        const { check, target } = dayInfo();
        const ideas = dailyMenu(state.prefs, mealDay, check.mode, target, recipeNutrition, old + 1);
        const selected = Object.fromEntries(ideas.filter((i) => i.recipe).map((i) => [i.slot, i.recipe.id]));
        edits.delete(mealDay);
        updateMenu({ shift: old + 1, sizes: {}, selected, approved: false });
        render();
        return true;
      }
      if (a === 'delete-meal') save({ ...state, meals: state.meals.filter((r) => r.id !== id) });
      else if (a === 'delete-weight') save({ ...state, weights: state.weights.filter((r) => r.date !== id) });
      else if (a === 'more-food') {
        limit += 18;
        document.querySelector('#food-list').innerHTML = list();
        return true;
      } else return false;
      render();
      notice('Запись удалена');
      return true;
    },
    filterTastes,
    change(el) {
      if (el.form?.dataset.form === 'survey') {
        filterTastes(el.form, el.id === 'taste-filter');
        return true;
      }
      if (el.dataset?.weekday !== undefined) {
        const field = el.closest('.routine-day').querySelector('fieldset');
        field.hidden = field.disabled = !el.value || el.value === 'rest';
        return true;
      }
      if (el.id === 'week-start') {
        if (!validDay(el.value, '2099-12-24') || el.value < '2000-01-01') {
          el.value = weekStart;
          return true;
        }
        weekStart = openDay = el.value;
        showFood();
        return true;
      }
      if (el.dataset?.product) {
        const checked = { ...state.shop?.[weekStart] };
        if (el.checked) checked[el.dataset.product] = +el.value;
        else delete checked[el.dataset.product];
        save({ ...state, weekStart, shop: { ...state.shop, [weekStart]: checked } });
        const boxes = document.querySelectorAll('[data-product]');
        document.querySelector('#bought').textContent =
          Array.from(boxes).filter((b) => b.checked).length + ' / ' + boxes.length;
        return true;
      }
      const slot = el.dataset?.swap || el.dataset?.portion || el.dataset?.size;
      if (slot) {
        const d = el.dataset.date || mealDay;
        const items = (el.dataset.date && edits.get(d)) || menuFor(d, dayInfo(d));
        const old = items.find((i) => i.slot === slot);
        const next = changeDish(
          items,
          slot,
          el.dataset.swap ? el.value : old.recipe.id,
          el.dataset.swap ? null : Number(el.value),
          state.prefs,
          recipeNutrition,
        );
        const top = el.getBoundingClientRect().top;
        const opened = Array.from(document.querySelectorAll('.menu-day[open]'), (e) => e.dataset.d);
        const selector = el.dataset.date ? '[data-d="' + d + '"] ' : '';
        if (el.dataset.date) {
          edits.set(d, next);
          openDay = d;
        } else {
          edits.delete(d);
          updateMenu(snapshot(next));
        }
        render();
        for (const day of opened) {
          const block = document.querySelector('[data-d="' + day + '"]');
          if (block) block.open = true;
        }
        const control = document.querySelector(
          selector +
            '[data-' +
            (el.dataset.swap ? 'swap' : el.dataset.size ? 'size' : 'portion') +
            '="' +
            slot +
            '"]',
        );
        if (control) window.scrollBy({ top: control.getBoundingClientRect().top - top, behavior: 'instant' });
        return true;
      }
      if (el.form?.dataset.form === 'basics') return true;
      if (el.name === 'goal') {
        const box = document.querySelector('#deadline');
        if (box) box.hidden = box.disabled = !['loss', 'gain'].includes(el.value);
        document.querySelector('#goal-error').textContent = '';
        return true;
      }
      if (el.id === 'meal-day') {
        mealDay = day(el.value, today);

        render();
        return true;
      }
      if (el.id === 'food-filter') {
        filter = el.value;
        limit = 18;
        document.querySelector('#food-list').innerHTML = list();
        return true;
      }
      return false;
    },
    input(el) {
      if (el.id === 'taste-search') {
        filterTastes(el.form);
        return true;
      }
      if (el.form?.dataset.form === 'basics') {
        const step = document.querySelector('#goal-step');
        step.innerHTML = '<p class="callout">Сохрани данные, чтобы обновить список целей.</p>';
        return true;
      }
      if (el.id !== 'food-search') return false;
      query = el.value;
      limit = 18;
      document.querySelector('#food-list').innerHTML = list();
      return true;
    },
  };
}
