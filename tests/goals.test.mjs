import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateGoal, schedule } from '../goals.js';
import { assessment } from '../training.js?v=14';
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
    { goal: 'loss', target: 59 },
  ])
    assert.ok(make(patch).error);
});
test('снижение веса и срок без переноса после правки имени', () => {
  const v = { goal: 'loss', kg: 80, target: 76, weeks: 10 };
  assert.equal(make({ ...v, weeks: 8 }).minimum, 10);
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
import { policy, normalizeProfile } from '../bmi.js';
import { sessionPlan } from '../training.js?v=14';
test('границы ИМТ и запрет противоположных целей', () => {
  for (const [kg, band] of [
    [73.9, 'low'],
    [74, 'normal'],
    [99.9, 'normal'],
    [100, 'high'],
  ]) {
    const b = policy({ ...profile, height: 200 }, kg);
    assert.equal(b.band, band);
    assert.equal(b.numeric, band === 'normal');
    assert.equal(!!b.choices.loss, band !== 'low');
    assert.equal(!!b.choices.gain, band !== 'high');
  }
  assert.ok(make({ goal: 'loss', target: 75 }).goalData);
  for (const [kg, goal] of [
    [55, 'gain'],
    [100, 'loss'],
  ]) {
    assert.equal(make({ kg, goal, target: '', weeks: '' }).goalData, null);
    assert.ok(make({ kg, goal }).error);
    assert.ok(make({ kg, goal: goal === 'gain' ? 'loss' : 'gain', target: '', weeks: '' }).error);
  }
});
test('новый замер отменяет несовместимую цель, сохраняет остальные настройки', () => {
  const n = normalizeProfile({ ...profile, ...make({}).goalData }, 100);
  assert.equal(n.goal, 'keep');
  assert.equal(n.target, undefined);
  assert.equal(n.until, undefined);
  assert.equal(n.height, 180);
});
test('меню и тренировки зависят от диапазона ИМТ', () => {
  const state = (kg, goal) => ({ profile: { ...profile, goal }, weights: [{ kg, date: day }] });
  const low = state(55, 'gain'),
    high = state(100, 'loss');
  assert.equal(assessment(low, day).mode, 'restore');
  assert.equal(assessment(high, day).mode, 'balanced');
  assert.equal(assessment(low, day).base, null);
  assert.equal(assessment(high, day).base, null);
  assert.notDeepEqual(sessionPlan(low, day), sessionPlan(high, day));
  high.profile.caution = true;
  assert.equal(sessionPlan(high, day), null);
});
