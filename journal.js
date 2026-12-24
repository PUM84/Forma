import { BY_ID, parseSet } from './exercises.js';
export const KEY = 'forma-portfolio-demo-v1';
export const isoDay = (d = new Date()) =>
  [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join(
    '-',
  );
export function offsetDay(day, offset) {
  const d = new Date(day + 'T12:00:00');
  d.setDate(d.getDate() + offset);
  return isoDay(d);
}
export function validDay(day, today = isoDay()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > today) return false;
  const d = new Date(day + 'T12:00:00');
  return !Number.isNaN(d.valueOf()) && isoDay(d) === day;
}
const row = (reps, kg, seconds) => ({ reps, kg, seconds, intensity: 'moderate' });
const sampleWorkout = (day, id, kind, exercises) => ({ day, id, kind, exercises, sample: true });
export function seed(today = isoDay()) {
  return {
    version: 1,
    drafts: {},
    history: [
      sampleWorkout(offsetDay(today, -6), 'sample-1', 'Силовая', [
        { id: 'row', sets: [row(12, 30, 45), row(10, 35, 45), row(10, 35, 42)] },
        { id: 'legpress', sets: [row(12, 65, 52), row(10, 70, 43)] },
      ]),
      sampleWorkout(offsetDay(today, -4), 'sample-2', 'Кардио', [
        { id: 'walk', sets: [{ distance_km: 3.2, minutes: 38, intensity: 'moderate' }] },
      ]),
      sampleWorkout(offsetDay(today, -2), 'sample-3', 'Силовая', [
        { id: 'press', sets: [row(10, 35, 44), row(10, 40, 43), row(8, 40, 40)] },
        { id: 'pulldown', sets: [row(12, 30, 42), row(10, 35, 40)] },
        { id: 'plank', sets: [{ seconds: 45, intensity: 'moderate' }] },
      ]),
    ],
  };
}
export function normalizeSet(id, values) {
  const ex = BY_ID[id];
  if (!ex) throw Error('Неизвестное упражнение');
  return parseSet(ex, { get: (k) => values[k] ?? null });
}
function isWorkout(w, today) {
  try {
    if (
      w?.strengthMinutes != null &&
      (!Number.isInteger(w.strengthMinutes) ||
        w.strengthMinutes < 1 ||
        w.strengthMinutes > 300 ||
        !['light', 'moderate', 'vigorous'].includes(w.effort))
    )
      return false;
    if (
      !w ||
      !validDay(w.day, today) ||
      typeof w.kind !== 'string' ||
      !['Силовая', 'Кардио', 'Смешанная'].includes(w.kind) ||
      !Array.isArray(w.exercises) ||
      w.exercises.length > 68
    )
      return false;
    const ids = new Set();
    for (const e of w.exercises) {
      if (!BY_ID[e.id] || ids.has(e.id) || !Array.isArray(e.sets) || e.sets.length > 100) return false;
      ids.add(e.id);
      for (const s of e.sets) normalizeSet(e.id, s);
    }
    return true;
  } catch {
    return false;
  }
}
export function load(storage, today = isoDay()) {
  try {
    const raw = storage.getItem(KEY);
    if (raw === null) return { state: { version: 1, drafts: {}, history: [] }, warning: '' };
    const data = JSON.parse(raw);
    if (
      data?.version !== 1 ||
      !Array.isArray(data.history) ||
      !data.drafts ||
      typeof data.drafts !== 'object' ||
      Array.isArray(data.drafts)
    )
      throw Error();
    if (
      !data.history.every(
        (w) =>
          isWorkout(w, today) &&
          typeof w.id === 'string' &&
          w.exercises.length &&
          w.exercises.every((e) => e.sets.length),
      ) ||
      new Set(data.history.map((w) => w.day)).size !== data.history.length ||
      !Object.entries(data.drafts).every(([day, w]) => day === w.day && isWorkout(w, today))
    )
      throw Error();
    return { state: data, warning: '' };
  } catch {
    return {
      state: { version: 1, drafts: {}, history: [] },
      warning: 'Не удалось прочитать локальные данные. Журнал временно открыт только для чтения.',
    };
  }
}
export function persist(storage, state) {
  storage.setItem(KEY, JSON.stringify(state));
}
export function draftFor(state, day) {
  return structuredClone(state.drafts[day] ?? { day, kind: 'Смешанная', exercises: [] });
}
export function saveDraft(state, draft, today = isoDay()) {
  if (!isWorkout(draft, today)) throw Error('Проверь данные тренировки');
  if (state.history.some((w) => w.day === draft.day)) throw Error('На эту дату уже есть тренировка');
  return { ...state, drafts: { ...state.drafts, [draft.day]: structuredClone(draft) } };
}
export function complete(state, draft, today = isoDay(), makeId = () => crypto.randomUUID()) {
  if (!isWorkout(draft, today) || !draft.exercises.length || draft.exercises.some((e) => !e.sets.length))
    throw Error('Добавь хотя бы один подход к каждому упражнению');
  if (state.history.some((w) => w.day === draft.day)) throw Error('На эту дату уже есть тренировка');
  const drafts = { ...state.drafts };
  delete drafts[draft.day];
  return {
    ...state,
    drafts,
    history: [...state.history, { ...structuredClone(draft), id: makeId(), sample: false }],
  };
}
export function removeWorkout(state, id) {
  return { ...state, history: state.history.filter((w) => w.id !== id) };
}
export function summarize(workout) {
  let seconds = 0,
    sets = 0,
    volume = 0,
    distance = 0;
  for (const e of workout.exercises)
    for (const s of e.sets) {
      sets++;
      seconds +=
        BY_ID[e.id].type === 'time' ? s.seconds : BY_ID[e.id].type === 'distance' ? s.minutes * 60 : 0;
      volume += (s.reps ?? 0) * (s.kg ?? 0);
      distance += s.distance_km ?? 0;
    }
  return { exercises: workout.exercises.length, sets, seconds, volume, distance };
}
export function weekStats(history, today = isoDay()) {
  return Array.from({ length: 7 }, (_, i) => {
    const day = offsetDay(today, i - 6),
      w = history.find((w) => w.day === day);
    return { day, minutes: w ? Math.round((summarize(w).seconds / 60) * 10) / 10 : 0, done: !!w };
  });
}
