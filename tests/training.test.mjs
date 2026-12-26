import test from 'node:test';
import assert from 'node:assert/strict';
import { assessment, report, sessionPlan, weightAt, energy, workoutEnergy, weekEnd } from '../training.js';
import { preferences, eligible, dailyMenu } from '../menu.js';
import { guide } from '../technique.js';
import { EXERCISES } from '../exercises.js';
import { recipeNutrition, readWellness, putProfile, putWeight } from '../wellness.js';
import { FOODS } from '../food-data.js';
const d = '2026-12-25',
  s = {
    profile: { age: 30, height: 180, activity: 'low', place: 'gym', level: 'new', goal: 'gain', sex: 'm' },
    weights: [
      { date: '2026-12-19', kg: 74 },
      { date: d, kg: 77 },
    ],
  };
const set = { intensity: 'moderate', minutes: 30, distance_km: 2 };
const w = {
  day: d,
  exercises: [
    { id: 'press', sets: [{ kg: 15, reps: 12, seconds: 55 }] },
    ...['swim', 'hike', 'walk'].map((id) => ({ id, sets: [set] })),
  ],
};
test('у всех упражнений три этапа', () => {
  for (const e of EXERCISES) assert.equal(guide[e.id].split('|').filter(Boolean).length, 3);
});
test('измерение на дату и оценка сверх покоя', () => {
  assert.equal(weightAt(s, '2026-12-20'), 74);
  assert.equal(weightAt(s, '2026-12-01'), undefined);
  assert.equal(energy('press', set, 77), null);
  assert.equal(energy('swim', set, 80).gross, 232);
  assert.equal(energy('swim', set, 80).net, 192);
  assert.ok(energy('swim', { ...set, intensity: 'vigorous' }, 80).gross > 232);
  assert.equal(energy('plank', { seconds: 60, intensity: 'light' }, 60).gross, 2.8);
  assert.equal(
    workoutEnergy({ ...w, strengthMinutes: 60, effort: 'moderate' }, 80).gross - workoutEnergy(w, 80).gross,
    280,
  );
});
test('смешанные занятия разделены, примеры и пустые серии исключены', () => {
  const r = report([w, { ...w, sample: true }], d);
  assert.equal(r.series.length, 4);
  assert.equal(r.count, 1);
  assert.equal(r.sets, 1);
  assert.equal(r.minutes, 90);
  assert.equal(r.volume, 180);
  assert.equal(report([w], '2027-01-01').series.length, 0);
  assert.equal(weekEnd('2026-12-31'), '2027-01-03');
  assert.equal(weekEnd('2027-01-03'), '2027-01-03');
});
test('ограничения при расчёте целей', () => {
  assert.ok(assessment(s, d).base > 2000);
  assert.equal(sessionPlan(s, d)[0].id, 'legpress');
  for (const patch of [{ age: 19 }, { age: 65 }, { caution: true }, { height: 150 }]) {
    const alt = { ...s, profile: { ...s.profile, ...patch } };
    assert.equal(assessment(alt, d).base, null);
    assert.equal(sessionPlan(alt, d), null);
  }
  assert.equal(assessment({ ...s, weights: [] }, d).base, null);
  assert.ok(assessment({ ...s, profile: { ...s.profile, goal: 'loss', height: 180 } }, d).base);
});
test('учёт исключений, порций, даты и пустого каталога', () => {
  const prefs = preferences(['Орехи', 'Арахис', 'Рыба', 'Морепродукты'], ['egg'], ['nuts', 'egg', 'rice']);
  const pool = eligible(prefs);
  assert.ok(pool.length > 0 && pool.length < 280);
  assert.ok(
    pool.every(
      (r) => !['nuts', 'peanut_butter', 'cod', 'egg', 'shrimp', 'salmon'].some((id) => id in r.items),
    ),
  );
  const menu = (day, budget) => dailyMenu(prefs, day, 'gain', budget, recipeNutrition);
  assert.notDeepEqual(menu(d, 2200), menu('2026-12-26', 2200));
  assert.deepEqual(menu(d, 2200), menu(d, 2200));
  assert.ok(menu(d, 2800).every((x, i) => x.macros.kcal >= menu(d, 2200)[i].macros.kcal - 80));
  assert.equal(
    eligible(
      preferences(
        [],
        FOODS.map((f) => f.id),
        [],
      ),
    ).length,
    0,
  );
});
test('перенос профиля, исключений и плана после перезагрузки', () => {
  let state = putProfile(readWellness({ getItem: () => null }), s.profile);
  state = putWeight(state, { kg: 77, date: '2026-03-10' }, d);
  state.prefs = preferences(['Арахис'], ['egg'], ['tofu']);
  state.plans = { [d]: { id: 'swim', ...set } };
  assert.deepEqual(readWellness({ getItem: () => JSON.stringify(state) }), state);
});

import { createWellness } from '../wellness.js';
test('план заменяется журналом без двойного учёта, фиксированная цель не меняется', () => {
  const day = '2026-03-10';
  const base = {
    version: 1,
    meals: [],
    weights: [{ date: day, kg: 80 }],
    profile: s.profile,
    prefs: preferences([], [], []),
    plans: { [day]: { id: 'swim', minutes: 30, intensity: 'moderate' } },
  };
  let history = [];
  function render(st) {
    const wellness = createWellness({
      storage: { getItem: () => JSON.stringify(st) },
      today: day,
      history: () => history,
    });
    return wellness.render('food');
  }
  assert.match(render(base), /\+192 ккал/);
  history = [{ day, exercises: [{ id: 'walk', sets: [set] }] }];
  assert.match(render(base), /\+112 ккал/);
  assert.doesNotMatch(render(base), /\+192 ккал/);
  assert.match(
    render({ ...base, profile: { ...base.profile, kcal: 2200 } }),
    /Нагрузка повторно не прибавляется/,
  );
  assert.doesNotMatch(render({ ...base, profile: { ...base.profile, caution: true } }), /Итого ≈/);
  history = [{ day, exercises: [{ id: 'run', sets: [{ ...set, minutes: 600 }] }] }];
  assert.match(render(base), /за диапазон модели/);
});
test('новый день открывает пустой дневник и сохраняет предпочтения', () => {
  const day = '2026-03-10';
  const data = {
    version: 1,
    profile: s.profile,
    weights: [],
    prefs: preferences(['Орехи'], [], []),
    meals: [{ date: day, id: 'one', slot: 'breakfast', name: 'Тестовая запись', p: 0, kcal: 0, f: 0, c: 0 }],
  };
  const wellness = createWellness({
    storage: { getItem: () => JSON.stringify(data) },
    today: day,
    history: () => [],
  });
  assert.match(wellness.render('food'), /Тестовая запись/);
  wellness.rollover('2026-03-11');
  assert.doesNotMatch(wellness.render('food'), /Тестовая запись|Что ты ешь/);
  assert.equal(wellness.data.meals.length, 1);
});
import { anatomy, muscles } from '../anatomy.js';
test('каждому упражнению соответствует карта мышц', () => {
  assert.deepEqual(Object.keys(muscles).sort(), EXERCISES.map((e) => e.id).sort());
  for (const e of EXERCISES) {
    const html = anatomy(e.id, [], d);
    assert.match(html, /class="prime"/, e.id);
    assert.doesNotMatch(html, /undefined/);
  }
  assert.doesNotMatch(anatomy(null, [{ ...w, day: '2026-12-18' }], d), /class="prime"/);
});
test('смена блюд, пересчёт порции и отсутствие цикла в десять дней', () => {
  const get = (date, shift = 0, sizes = {}) =>
    dailyMenu(preferences([], [], []), date, 'balanced', null, recipeNutrition, shift, sizes);
  const id = get(d, 1)[0].recipe.id;
  assert.notEqual(id, get(d)[0].recipe.id);
  const dish = get(d, 1, { breakfast: { id, value: 1.3 } })[0];
  assert.deepEqual(dish.macros, recipeNutrition(id, 1.3));
  assert.notDeepEqual(get(d), get('2027-01-04'));
});
test('выбор упражнения учитывает последние семь дней', () => {
  const recent = { day: '2026-12-24', exercises: [{ id: 'row', sets: [set] }] };
  assert.ok(sessionPlan(s, d, [recent]).some((x) => x.id === 'pulldown'));
  assert.ok(sessionPlan(s, d, [{ ...recent, day: '2026-12-15' }]).some((x) => x.id === 'row'));
});
test('ручной размер порции не сбрасывается при изменении нагрузки', () => {
  const prefs = preferences([], [], []);
  const meal = (kcal, sizes = {}, selected = {}, p = prefs) =>
    dailyMenu(p, '2026-12-26', 'keep', kcal, recipeNutrition, 1, sizes, selected);
  const before = meal(2200);
  const selected = Object.fromEntries(before.map((i) => [i.slot, i.recipe.id]));
  const sizes = { breakfast: { id: selected.breakfast, value: 1.3 } };
  const after = meal(2500, sizes, selected);
  assert.equal(after[0].count, 1.3);
  assert.deepEqual(
    after.map((i) => i.recipe.id),
    before.map((i) => i.recipe.id),
  );
  const blocked = Object.keys(before[0].recipe.items)[0];
  const filtered = meal(2500, sizes, selected, preferences([], [blocked], []));
  assert.ok(filtered.every((i) => !i.recipe || !(blocked in i.recipe.items)));
});
test('карта черновика отделена от недельной сводки', () => {
  const history = [{ day: d, exercises: [{ id: 'press' }] }];
  const daily = anatomy(null, history, d, ['calf']);
  assert.match(daily, /class="prime" data-muscle="calf"/);
  assert.doesNotMatch(daily, /class="prime" data-muscle="chest"/);
  assert.match(anatomy(null, history, d), /class="prime" data-muscle="chest"/);
});
