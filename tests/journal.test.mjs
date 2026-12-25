import test from 'node:test';
import assert from 'node:assert/strict';
import { EXERCISES } from '../exercises.js';
import {
  KEY,
  seed,
  validDay,
  normalizeSet,
  draftFor,
  saveDraft,
  complete,
  load,
  persist,
  summarize,
  weekStats,
  removeWorkout,
} from '../journal.js';
const day = '2026-03-10';
const store = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
};
const set = normalizeSet('press', { reps: '12', kg: '40', seconds: '45', intensity: 'moderate' });
test('catalog has 68 distinct entries and all four formats', () => {
  assert.equal(EXERCISES.length, 68);
  assert.equal(new Set(EXERCISES.map((x) => x.id)).size, 68);
  assert.equal(new Set(EXERCISES.map((x) => x.type)).size, 4);
});
test('date validation rejects future and impossible dates', () => {
  assert.ok(validDay(day, day));
  assert.ok(!validDay('2026-03-11', day));
  assert.ok(!validDay('2026-02-31', day));
});
test('all four forms normalize; invalid numbers and speeds are rejected', () => {
  assert.equal(set.reps, 12);
  assert.equal(normalizeSet('pushup', { reps: '12', kg: '0', seconds: '30', intensity: 'moderate' }).kg, 0);
  assert.equal(normalizeSet('plank', { seconds: '45', intensity: 'light' }).seconds, 45);
  assert.equal(
    normalizeSet('walk', { distance_km: '3', minutes: '40', intensity: 'moderate' }).pace_min_km,
    40 / 3,
  );
  assert.throws(() => normalizeSet('walk', { distance_km: '20', minutes: '1', intensity: 'light' }));
  assert.throws(() => normalizeSet('press', { reps: '-1', kg: 40, seconds: 45, intensity: 'light' }));
});
test('draft and completed workout persist across reload without changing the prior snapshot', () => {
  const storage = store();
  const original = seed(day),
    draft = { ...draftFor(original, day), exercises: [{ id: 'press', sets: [set] }] };
  const next = saveDraft(original, draft, day);
  persist(storage, next);
  assert.deepEqual(draftFor(load(storage, day).state, day), draft);
  const done = complete(next, draft, day, () => 'test-id');
  persist(storage, done);
  const restored = load(storage, day).state;
  assert.equal(restored.history.at(-1).id, 'test-id');
  assert.equal(restored.drafts[day], undefined);
  assert.equal(original.history.length, 3);
  assert.equal(restored.history.length, 4);
  assert.deepEqual(summarize(restored.history.at(-1)), {
    exercises: 1,
    sets: 1,
    seconds: 0,
    volume: 480,
    distance: 0,
  });
  persist(
    storage,
    complete(restored, draft, day, () => 'second'),
  );
  assert.equal(load(storage, day).state.history.length, 5);
});
test('incomplete workout rejected and local draft unchanged', () => {
  const original = seed(day),
    draft = { ...draftFor(original, day), exercises: [{ id: 'press', sets: [] }] };
  const next = saveDraft(original, draft, day);
  assert.throws(() => complete(next, draft, day));
  assert.deepEqual(next.drafts[day], draft);
});
test('invalid local storage shows warning; storage write failures propagate', () => {
  const storage = store();
  storage.setItem(KEY, 'not-json');
  assert.ok(load(storage, day).warning);
  assert.equal(load(storage, day).state.history.length, 0);
  assert.throws(() =>
    persist(
      {
        setItem() {
          throw Error('quota');
        },
      },
      seed(day),
    ),
  );
});
test('week and removal are deterministic', () => {
  const data = seed(day),
    week = weekStats(data.history, day);
  assert.equal(week.length, 7);
  assert.equal(week.filter((d) => d.done).length, 3);
  assert.equal(removeWorkout(data, 'sample-1').history.length, 2);
  assert.equal(data.history.length, 3);
});
