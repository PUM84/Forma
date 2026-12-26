import test from 'node:test';
import assert from 'node:assert/strict';
import { readCache, sameDiary, validateData, exchange } from '../cloud.js';
import { KEY, isoDay, offsetDay } from '../journal.js';
import { WELLNESS_KEY, putWeight, recipeNutrition } from '../wellness.js';
import { RECIPES } from '../food-data.js';

const empty = { version: 1, [KEY]: null, [WELLNESS_KEY]: null };
const payload = (water) => ({ ...empty, [WELLNESS_KEY]: JSON.stringify({
  version: 1, profile: {}, weights: [], meals: [], water,
}) });

test('Порядок ключей JSONB не влияет на сравнение дневников', () => {
  assert.ok(sameDiary(empty, Object.fromEntries(Object.entries(empty).reverse())));
  assert.ok(!sameDiary(empty, payload({})));
  assert.ok(!sameDiary(empty, {version: 1}));
});

test('Некорректная версия кэша не используется для перезаписи', () => {
  const raw = revision => JSON.stringify({ revision, dirty: true, payload: empty });
  for (const n of [-1, 0.1, null, '1', 2 ** 54]) assert.throws(() => readCache(raw(n)));
  assert.equal(readCache(raw(0)).revision, 0);
});

test('Перелёт допускает чтение соседней даты, но не запись в будущем', () => {
  const date = offsetDay(isoDay(), 1);
  assert.doesNotThrow(() => validateData(payload({[date]: 2})));
  assert.throws(() => putWeight({weights: []}, {date, kg: 73}));
  assert.throws(() => validateData(payload({[offsetDay(isoDay(), 4)]: 2})));
});

test('Проверка количества стаканов и даты', () => {
  for (const value of [-1, 0.5, '2', null, 2 ** 54])
    assert.throws(() => validateData(payload({[isoDay()]: value})));
  assert.throws(() => validateData(payload({'2026-02-29': 1})));
});

test('Конфликт версий отличается от ошибки доступа', async () => {
  const db = (code) => {
    const q = { from: () => q, insert: () => q, select: () => q, maybeSingle: () => ({error:{code}}) };
    return q;
  };
  assert.equal(await exchange(db('23505'), 'a', 0, empty), null);
  await assert.rejects(exchange(db('42501'), 'a', 0, empty), {code:'42501'});
});

test('Для каждого блюда половина порции даёт половину калорий и БЖУ', () => {
  assert.ok(RECIPES.length);
  for (const {id} of RECIPES) {
    const full = recipeNutrition(id), half = recipeNutrition(id, 0.5);
    assert.ok(full.kcal > 0);
    for (const k of ['kcal','p','f','c']) {
      assert.ok(Number.isFinite(full[k]) && full[k] >= 0);
      assert.equal(half[k] * 2, full[k]);
    }
  }
});
