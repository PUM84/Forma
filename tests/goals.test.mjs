import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateGoal, schedule } from '../goals.js';
import { assessment } from '../training.js?v=13';
const day = '2026-03-10',
  profile = {
    kg: 78,
    height: 180,
    age: 30,
    sex: 'm',
    goal: 'gain',
    target: 80,
    weeks: 11,
    level: 'new',
    activity: 'low',
  };
const make = (v) => validateGoal({ ...profile, ...v }, day);
test('слишком быстрый набор, граница, направление и ограничения', () => {
  assert.equal(make({ weeks: 1 }).minimum, 11);
  assert.equal(make({}).goalData.until, '2026-05-26');
  for (const patch of [
    { age: 19 },
    { age: 65 },
    { target: 70 },
    { caution: true },
    { target: 95 },
    { weeks: 0 },
    { goal: 'loss', target: 75 },
  ])
    assert.ok(make(patch).error);
});
test('снижение веса и срок без переноса после правки имени', () => {
  const v = { goal: 'loss', kg: 90, target: 86, weeks: 9 };
  assert.equal(make({ ...v, weeks: 8 }).minimum, 9);
  const saved = make(v).goalData;
  assert.equal(validateGoal({ ...profile, ...v }, day, { ...v, ...saved }).goalData.until, saved.until);
});
test('цель по весу и конец срока выключают прибавку к калорийности', () => {
  const state = { profile: { ...profile, ...make({}).goalData }, weights: [{ kg: 78, date: day }] };
  assert.ok(assessment(state, day).base > assessment(state, state.profile.until).base);
  state.weights[0].kg = 80;
  assert.equal(assessment(state, day).base, assessment(state, state.profile.until).base);
  assert.equal(schedule({ ...state, plans: { [day]: { id: 'swim', minutes: 30 } } }, [], day).sport, 'swim');
});
