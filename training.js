import { policy } from './bmi.js';
import { BY_ID } from './exercises.js';
import { offsetDay } from './journal.js?v=181';

// Приближения по видам активности из Adult Compendium 2024.
// Три уровня нагрузки условны. Для статики используем аналогичные движения.
const MET = {
  walk: [2.8, 3.8, 4.8],
  run: [6.5, 8.5, 11],
  hike: [3.8, 5.3, 7.8],
  swim: [4.8, 5.8, 9.8],
  bike: [4, 7, 10],
  spin: [3.5, 6, 9],
  elliptical: [4, 5, 9],
  rowing: [3.5, 5, 7.3],
  rope: [8.3, 11.8, 12.3],
  stretch: [2.3, 2.3, 2.3],
  static: [2.8, 3.8, 5],
  strength: [3, 3.5, 6],
};
const alias = { treadwalk: 'walk', treadrun: 'run', recumbent: 'spin' };
export function energy(id, set, kg) {
  const table = MET[alias[id] || id] || (BY_ID[id]?.type === 'time' ? MET.static : null);
  const minutes = set.minutes ?? set.seconds / 60;
  if (!table || !(kg > 0) || !(minutes > 0)) return null;
  let met = table[['light', 'moderate', 'vigorous'].indexOf(set.intensity)];
  if (id === 'rowing' && set.watts)
    met = set.watts < 100 ? 5 : set.watts < 150 ? 7.5 : set.watts < 200 ? 11 : 14;
  if (!met) return null;
  const unit = (kg * minutes) / 60;
  return { gross: met * unit, net: (met - 1) * unit, met };
}
export function workoutEnergy(workout, kg) {
  if (!workout || workout.sample || !kg) return null;
  const values = workout.exercises.flatMap((e) => e.sets.map((s) => energy(e.id, s, kg)));
  if (workout.strengthMinutes && workout.exercises.some((e) => isStrength(e.id) && e.sets.length))
    values.push(energy('strength', { minutes: workout.strengthMinutes, intensity: workout.effort }, kg));
  const valid = values.filter(Boolean);
  return valid.length
    ? valid.reduce((a, x) => ({ gross: a.gross + x.gross, net: a.net + x.net }), { gross: 0, net: 0 })
    : null;
}
export function weightAt(state, day) {
  return state.weights
    .filter((w) => w.date <= day)
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1)?.kg;
}
export const isStrength = (id) => ['weight', 'reps'].includes(BY_ID[id].type);
function sport(id) {
  if (isStrength(id)) return 'Силовые';
  if (id === 'swim') return 'Плавание';
  if (id === 'hike') return 'Хайкинг';
  if (id === 'stretch') return 'Растяжка';
  return BY_ID[id].type === 'distance' || id === 'rope' ? 'Кардио' : 'Статика';
}
export function report(history, end) {
  const days = Array.from({ length: 7 }, (_, i) => offsetDay(end, i - 6));
  const rows = history.filter((w) => !w.sample && days.includes(w.day));
  const series = new Map();
  let volume = 0,
    sets = 0,
    minutes = 0,
    km = 0;
  for (const w of rows)
    for (const e of w.exercises)
      for (const s of e.sets) {
        const key = sport(e.id),
          strength = isStrength(e.id);
        if (!series.has(key))
          series.set(key, { name: key, unit: strength ? 'подх.' : 'мин', data: Array(7).fill(0) });
        const val = strength ? 1 : (s.minutes ?? s.seconds / 60);
        series.get(key).data[days.indexOf(w.day)] += val;
        if (strength) {
          sets++;
          volume += s.reps * s.kg;
        } else minutes += val;
        km += s.distance_km || 0;
      }
  return { days, series: [...series.values()], volume, sets, minutes, km, count: rows.length };
}
export function weekEnd(day) {
  const dow = new Date(day + 'T12:00:00').getDay();
  return offsetDay(day, (7 - dow) % 7);
}
export function assessment(state, day) {
  const p = state.profile,
    kg = weightAt(state, day);
  const b = policy(p, kg),
    { bmi } = b;
  const flags = [];
  if (p.caution) flags.push('Отмечены ограничения по здоровью.');
  if (p.age && (p.age < 20 || p.age >= 65)) flags.push('Автоплан рассчитан на возраст от 20 до 64 лет.');
  if (b.notice) flags.push(b.notice);
  const ready = !!(bmi && p.goal && p.activity && p.level);
  const allow = ready && !b.limited && b.valid;
  let base = null;
  if (allow && p.sex && b.numeric) {
    const rest = 10 * kg + 6.25 * p.height - 5 * p.age + (p.sex === 'm' ? 5 : -161);
    const factor = { low: 1.25, medium: 1.45, high: 1.65 }[p.activity];
    const finished = p.until && (day >= p.until || (p.goal === 'loss' ? kg <= p.target : kg >= p.target));
    const adjust =
      finished || !p.until || policy(p, p.target).band !== 'normal'
        ? 1
        : p.goal === 'loss'
          ? 0.93
          : p.goal === 'gain'
            ? 1.05
            : 1;
    const estimate = rest * factor * adjust;
    if (estimate >= 1500 && estimate <= 4500) base = Math.round(estimate);
    else flags.push('Расчёт выходит за рабочий диапазон приложения.');
  }
  const mode = !allow ? 'keep' : b.band === 'low' ? 'restore' : b.band === 'high' ? 'balanced' : p.goal;
  return { ...b, kg, flags, base, ready, allow, mode };
}
export function sessionPlan(state, day, history = []) {
  const p = state.profile,
    check = assessment(state, day);
  if (!check.allow) return null;
  const start = p.level === 'new',
    home = p.place === 'home';
  const recent = history.filter((w) => w.day < day && w.day >= offsetDay(day, -7));
  const frequent = (id) => recent.filter((w) => w.exercises.some((e) => e.id === id)).length;
  const choose = (...options) => options.sort((a, b) => frequent(a) - frequent(b))[0];
  const adapt = (items) =>
    items.map((x) => {
      const last = recent
        .filter((w) => w.exercises.some((e) => e.id === x.id))
        .sort((a, b) => b.day.localeCompare(a.day))[0];
      if (last?.exercises.find((e) => e.id === x.id).sets.some((s) => s.intensity === 'vigorous'))
        return { ...x, dose: 'После интенсивного занятия · лёгкий вариант или отдых' };
      return x;
    });
  if (check.outside) {
    const low = check.band === 'low';
    const ids = low
      ? home
        ? ['squat', 'pushup']
        : [choose('machinepress', 'pecdeck'), choose('row', 'pulldown')]
      : home
        ? ['pushup', 'squat']
        : [choose('row', 'pulldown'), choose('machinepress', 'pecdeck')];
    const walk = {
      id: 'walk',
      dose: low
        ? 'Короткая разминка без утомления'
        : start
          ? '5 мин в лёгком темпе'
          : '10 мин в лёгком темпе',
    };
    const easy = ids.map((id) => ({
      id,
      dose: low ? 'Пробный подход без утомления' : 'Лёгкий подход с опорой',
    }));
    return adapt(low ? [...easy, walk] : [walk, ...easy]);
  }
  const cardio = p.goal === 'stamina' || p.goal === 'loss';
  const strength = home
    ? ['squat', 'pushup', 'bridge']
    : ['legpress', choose('machinepress', 'pecdeck'), choose('row', 'pulldown')];
  const ids = cardio ? ['walk', ...strength] : [...strength, 'walk'];
  const rounds = start ? 1 : p.goal === 'gain' ? 3 : 2;
  return adapt(
    ids.map((id) => ({
      id,
      dose:
        id === 'walk'
          ? (start ? (cardio ? 12 : 5) : cardio ? 25 : 10) + ' мин в разговорном темпе'
          : rounds + ' × ' + (id === 'bridge' ? '10 сек' : '8–12 повт.'),
    })),
  );
}
