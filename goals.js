import { policy } from './bmi.js';
import { offsetDay } from './journal.js?v=15';
import { assessment, weightAt, isStrength } from './training.js?v=15';
export function validateGoal(v, day, old = {}) {
  const b = policy(v, +v.kg);
  if (!b.valid) return { error: 'Эта цель недоступна при текущих параметрах.' };
  if (!b.numeric)
    return v.target || v.weeks
      ? { error: 'Для этого профиля доступна только цель без веса и срока.' }
      : { goalData: null };
  const loss = v.goal === 'loss';
  if (!loss && v.goal !== 'gain') return { goalData: null };
  const kg = Number(v.kg),
    target = Number(v.target),
    weeks = Number(v.weeks),
    height = (Number(v.height) / 100) ** 2;
  const delta = (target - kg) * (loss ? -1 : 1);
  if (!(kg > 0 && height > 0 && target > 0 && Number.isInteger(weeks) && weeks > 0 && weeks <= 520))
    return { error: 'Укажи целевой вес и целое число недель от 1 до 520.' };
  if (delta <= 0)
    return {
      error: loss ? 'Целевой вес должен быть меньше текущего.' : 'Целевой вес должен быть больше текущего.',
    };
  if (policy(v, target).band !== 'normal')
    return {
      error: 'Выбери вес, при котором ИМТ останется в диапазоне от 18,5 включительно до 25 исключительно.',
    };
  if (delta > kg * 0.1 + 1e-8)
    return {
      error:
        'Разбей цель на этапы. Для первого этапа выбери изменение не более 10% текущего веса и затем оцени результат.',
    };
  const rate = loss ? Math.min(0.5, kg * 0.005) : kg * 0.0025;
  const minimum = Math.ceil(delta / rate - 1e-8);
  const same = old.goal === v.goal && old.target === target && old.weeks === weeks && old.until;
  const until = same ? old.until : offsetDay(day, weeks * 7);
  if (until < offsetDay(day, minimum * 7))
    return {
      error:
        'Срок слишком короткий. Минимум по модели FORMA от сегодняшней даты · ' +
        minimum +
        ' нед. Темп до ' +
        Number(rate.toFixed(3)).toLocaleString('ru') +
        ' кг/нед. Это ориентир, индивидуальная безопасность не гарантируется.',
      minimum,
    };
  return { goalData: { target, weeks, until, start: same ? old.start : kg } };
}
export function schedule(data, history, day) {
  const p = data.profile,
    custom = data.plans?.[day],
    done = history.findLast((w) => w.day === day);
  if (done) return { title: 'Тренировка завершена', done };
  if (custom)
    return {
      title:
        {
          strength: 'Силовая',
          walk: 'Ходьба',
          run: 'Бег',
          swim: 'Плавание',
          bike: 'Велосипед',
          elliptical: 'Эллипс',
          hike: 'Хайкинг',
          rowing: 'Гребля',
        }[custom.id] +
        ' · ' +
        custom.minutes +
        ' мин',
      sport: custom.id,
    };
  if (!assessment(data, day).allow)
    return { title: 'Свободный день', note: 'Проверь параметры в профиле для подбора нагрузки.' };
  const dow = new Date(day + 'T12:00:00').getDay();
  const yesterday = {
    exercises: history.filter((w) => w.day === offsetDay(day, -1)).flatMap((w) => w.exercises),
  };
  const check = assessment(data, day);
  if (check.outside) {
    const low = check.band === 'low';
    const note = 'Пример после согласования с врачом. Остановись при недомогании.';
    if ([1, 4].includes(dow) && !yesterday?.exercises.some((e) => isStrength(e.id)))
      return { title: low ? 'Лёгкая силовая без утомления' : 'Упражнения с опорой', sport: 'strength', note };
    if (!low && [2, 5, 6].includes(dow)) return { title: 'Спокойная ходьба', sport: 'walk', note };
    return {
      title: 'Восстановление',
      note: low
        ? 'Сохраняй регулярные приёмы пищи. Не увеличивай нагрузку без согласования.'
        : 'Оставь время на отдых.',
    };
  }
  const strength = [1, 4, ...(p.goal === 'gain' && p.level === 'trained' ? [6] : [])].includes(dow);
  if (strength && !yesterday?.exercises.some((e) => isStrength(e.id)))
    return { title: p.place === 'home' ? 'Силовая дома' : 'Силовая в зале', sport: 'strength' };
  if (dow === 0 || (dow === 3 && p.goal !== 'stamina'))
    return {
      title: 'День восстановления',
      note: 'Оставь время на отдых. Если усталость сохраняется, перенеси нагрузку.',
    };
  return {
    title: 'Ходьба · ' + (p.level === 'new' ? 10 : p.goal === 'stamina' ? 30 : 20) + ' мин',
    sport: 'walk',
    note: 'В комфортном разговорном темпе.',
  };
}
export function progress(data, day) {
  const p = data.profile,
    kg = weightAt(data, day);
  if (!p.until || !kg || !policy(p, kg).numeric) return '';
  const remaining = (p.target - kg) * (p.goal === 'loss' ? -1 : 1);
  return (
    'Цель · ' +
    p.target +
    ' кг к ' +
    p.until.split('-').reverse().join('.') +
    '. ' +
    (remaining <= 0
      ? 'Цель по весу достигнута. Пересмотри план.'
      : day >= p.until
        ? 'Срок прошёл. Обнови цель без ускорения темпа.'
        : 'Осталось ' + Number(remaining.toFixed(1)).toLocaleString('ru') + ' кг.')
  );
}
export function nextStep(data, r, prev) {
  const day = r.days.at(-1),
    p = data.profile,
    check = assessment(data, day);
  const cardio = r.series
    .filter((x) => ['Кардио', 'Хайкинг', 'Плавание'].includes(x.name))
    .reduce((n, x) => n + x.data.reduce((a, b) => a + b), 0);
  if (!check.allow)
    return 'Проверь профиль и актуальный вес. При ограничениях обсуди нагрузку со специалистом.';
  if (check.outside)
    return check.band === 'low'
      ? 'Отмечай регулярность питания и самочувствие. Обсуди с врачом восстановление веса и переносимость силовых упражнений.'
      : 'Сравни самочувствие после прогулок. Если врач разрешил нагрузку, повтори комфортный объём без ускорения.';
  if (!r.count)
    return 'Начни с одного посильного занятия из расписания. Запиши результат, чтобы сравнить недели.';
  if (p.goal === 'gain')
    return !r.sets
      ? 'Добавь силовое занятие по профилю и зафиксируй вес и повторения.'
      : r.sets > prev.sets
        ? 'Подходов стало больше. Повтори этот объём без увеличения веса и оцени восстановление.'
        : 'Если техника стабильна и остаётся запас сил, попробуй добавить одно повторение в одном подходе.';
  if (p.goal === 'loss' && !data.meals.some((m) => r.days.includes(m.date)))
    return 'Начни записывать приёмы пищи. Сравнивай вес в одинаковых условиях, не ускоряй снижение по одному замеру.';
  if (!cardio) return 'Если самочувствие позволяет, добавь короткую прогулку в удобный день.';
  return (
    'За неделю аэробной нагрузки · ' +
    Math.round(cardio) +
    ' мин. Если восстановился, попробуй продлить одну лёгкую прогулку на 5 минут. При усталости сохрани прежний объём.'
  );
}
