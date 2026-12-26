import test from 'node:test';
import assert from 'node:assert/strict';
import { dates, changeDish, snapshot, groceries, parseRoutine, planned } from '../planner.js';
import { dailyMenu, preferences, eligible } from '../menu.js';
import { recipeNutrition, createWellness } from '../wellness.js';
import { schedule } from '../goals.js';
import { exchange, validateData } from '../cloud.js';
import { KEY } from '../journal.js';
import { WELLNESS_KEY } from '../wellness.js';
const start = '2026-12-26',
  prefs = preferences(['Орехи', 'Арахис', 'Морепродукты'], [], []);
const week = dates(start).map((d) => dailyMenu(prefs, d, 'keep', 2200, recipeNutrition));
test('семь дней на границе года и 28 приёмов пищи', () => {
  assert.equal(dates(start).at(-1), '2027-01-01');
  assert.equal(week.flat().filter((x) => x.recipe).length, 28);
  assert.ok(
    week
      .flat()
      .every(
        (x) =>
          !Object.keys(x.recipe.items).some((id) =>
            ['shrimp', 'peanut_butter', 'nuts', 'granola'].includes(id),
          ),
      ),
  );
});
test('замена одного обеда сохраняет 27 блюд и порции, фильтры действуют', () => {
  const alt = eligible(prefs).find((x) => x.slot === 'lunch' && x.id !== week[1][1].recipe.id);
  const next = week.slice();
  next[1] = changeDish(week[1], 'lunch', alt.id, 1.3, prefs, recipeNutrition);
  assert.equal(week.flat().filter((x, i) => x === next.flat()[i]).length, 27);
  const saved = snapshot(next[1]);
  assert.deepEqual(
    dailyMenu(prefs, dates(start)[1], 'loss', 1800, recipeNutrition, 0, saved.sizes, saved.selected),
    next[1],
  );
  const excluded = preferences([], [Object.keys(alt.items)[0]], []);
  assert.throws(() => changeDish(week[1], 'lunch', alt.id, 1, excluded, recipeNutrition));
});
test('покупки складывают повторяющиеся продукты с десятыми долями порции', () => {
  const item = { recipe: { items: { oats: 65, apple: 100 } }, count: 1.3 };
  const list = groceries([[item], [{ recipe: { items: { oats: 40 } }, count: 0.7 }]]);
  assert.equal(list.length, 2);
  assert.equal(list.find((x) => x.id === 'oats').grams, 112.5);
  assert.equal(list.find((x) => x.id === 'apple').grams, 130);
});
test('еженедельное занятие, день отдыха и разовый приоритет', () => {
  const routine = parseRoutine({
    sport0: 'swim',
    time0: '07:35',
    minutes0: '50',
    effort0: 'moderate',
    sport1: 'rest',
  });
  const data = { routine, profile: {}, plans: { '2027-01-04': { id: 'walk', minutes: 15 } } };
  assert.equal(planned(data, '2026-12-28').time, '07:35');
  assert.equal(planned(data, '2027-01-04').id, 'walk');
  assert.equal(planned(data, '2027-01-11').id, 'swim');
  assert.equal(schedule(data, [], '2026-12-29').title, 'День отдыха');
  assert.throws(() => parseRoutine({ sport0: 'swim', minutes0: 0, time0: '27:00', effort0: 'moderate' }));
});
test('расписание влияет на рацион до фактической записи', () => {
  const base = {
    version: 1,
    profile: { height: 180, age: 30, goal: 'keep', activity: 'low', sex: 'm', level: 'new' },
    weights: [{ date: start, kg: 80 }],
    meals: [],
    prefs,
    routine: parseRoutine({ sport5: 'swim', time5: '07:35', minutes5: '30', effort5: 'moderate' }),
  };
  const storage = { getItem: () => JSON.stringify(base) };
  const w = createWellness({ storage, today: start, history: () => [] });
  assert.match(w.render('food'), /\+192 ккал/);
  assert.match(w.dashboard(), /07:35 · Плавание/);
});
test('синхронизация отклоняет повреждённый дневник и устаревшие изменения', async () => {
  const payload = { version: 1, [KEY]: null, [WELLNESS_KEY]: null };
  assert.throws(() => validateData({ ...payload, [KEY]: '{' }));
  const filters = {};
  const q = {
    update() {
      return this;
    },
    eq(k, v) {
      filters[k] = v;
      return this;
    },
    select() {
      return this;
    },
    maybeSingle() {
      return { data: null };
    },
  };
  assert.equal(await exchange({ from: () => q }, 'user', 3, payload), null);
  assert.deepEqual(filters, { user_id: 'user', revision: 3 });
});

test('Гречку можно вернуть в любимые, оставив отдельное блюдо исключённым', () => {
  const without = preferences([], ['buckwheat'], []);
  assert.ok(eligible(without).every((r) => !r.items.buckwheat));
  const options = eligible(prefs).filter((r) => r.items.buckwheat);
  const id = options[0].id;
  const next = preferences([], [], ['buckwheat'], [id], [id]);
  assert.ok(!next.likedDishes.includes(id));
  assert.ok(eligible(next).some((r) => r.items.buckwheat));
  assert.ok(!eligible(next).some((r) => r.id === id));
  const restored = preferences([], [], [], [id]);
  assert.ok(eligible(restored).some((r) => r.id === id));
});

test('Исключения важнее любимых блюд и прежнего выбора на неделю', () => {
  const blocked = Object.keys(week[0][0].recipe.items)[0];
  const next = preferences([], [blocked], [], [week[0][0].recipe.id]);
  const days = week.map((items, i) => {
    const saved = snapshot(items);
    const fresh = dailyMenu(
      next,
      dates(start)[i],
      'keep',
      2200,
      recipeNutrition,
      0,
      saved.sizes,
      saved.selected,
    );
    items.forEach((x, j) => {
      if (!(blocked in x.recipe.items)) assert.equal(fresh[j].recipe.id, x.recipe.id);
    });
    return fresh;
  });
  assert.ok(!groceries(days).some((x) => x.id === blocked));
  assert.ok(days[0][0].recipe.id !== week[0][0].recipe.id);
});
