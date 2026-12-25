import { BY_ID } from './exercises.js';
import { offsetDay } from './journal.js?v=15';
const names = {
  chest: 'Грудь',
  shoulder: 'Плечи',
  biceps: 'Бицепсы',
  triceps: 'Трицепсы',
  arms: 'Предплечья',
  abs: 'Пресс',
  back: 'Спина',
  traps: 'Трапеции',
  lumbar: 'Поясница',
  glute: 'Ягодицы',
  quad: 'Передняя поверхность бедра',
  ham: 'Задняя поверхность бедра',
  calf: 'Голени',
  inner: 'Внутренняя поверхность бедра',
};
const groups = [
  ['press incline dbpress machinepress pushup', 'chest', 'triceps shoulder abs'],
  ['fly pecdeck crossover', 'chest', 'shoulder'],
  ['shoulderpress', 'shoulder', 'triceps'],
  ['laterals frontraise', 'shoulder', 'traps'],
  ['rear facepull', 'shoulder traps', 'back'],
  ['pulldown pullup row dbrow barrow tbar', 'back', 'biceps shoulder traps'],
  ['chinup', 'back biceps', 'arms'],
  ['pullover', 'back', 'triceps'],
  ['shrug', 'traps', 'arms'],
  ['curl barcurl preacher cablecurl', 'biceps', 'arms'],
  ['hammer', 'biceps arms', ''],
  ['pushdown french overhead', 'triceps', 'shoulder'],
  ['dips', 'triceps chest', 'shoulder'],
  ['kettlebell', 'glute ham', 'quad arms lumbar'],
  ['legpress goblet squat lunge hack stepup', 'quad glute', 'ham abs'],
  ['legext wall', 'quad', 'glute'],
  ['legcurl', 'ham', 'calf'],
  ['calf rope', 'calf', 'quad'],
  ['abductor kickback', 'glute', 'ham'],
  ['adductor', 'inner', ''],
  ['hipthrust bridge', 'glute', 'ham abs'],
  ['crunch legraise hollow', 'abs', 'quad'],
  ['hyper', 'lumbar', 'glute ham'],
  ['burpee', 'quad chest', 'abs glute triceps calf'],
  ['plank sideplank', 'abs', 'glute shoulder'],
  ['hang', 'arms', 'back traps'],
  ['stretch', 'calf', ''],
  ['walk treadwalk run treadrun hike elliptical', 'quad calf glute', 'ham abs'],
  ['bike spin recumbent', 'quad glute', 'ham calf'],
  ['rowing', 'quad back', 'ham glute biceps abs'],
  ['swim', 'back shoulder', 'chest abs glute quad triceps'],
];
export const muscles = Object.fromEntries(
  groups.flatMap(([ids, a, b]) =>
    ids.split(' ').map((id) => [id, [a.split(' '), b.split(' ').filter(Boolean)]]),
  ),
);
// Половины фигур зеркальны. У каждой мышцы свой контур.
const outline =
  'M0 5 Q15 4 14 22 L12 33 L8 39 L9 46 L33 55 Q45 57 45 79 L50 105 L58 128 L61 151 L68 168 L66 182 L60 179 L54 164 L51 166 L52 153 L40 132 L32 106 L29 96 L23 119 L24 143 Q34 177 29 207 L24 237 Q30 255 20 287 L19 302 L25 317 Q25 321 7 320 L6 303 L8 290 L4 256 L6 235 L2 198 L0 174';
const common = [
  ['shoulder', 'M27 56 Q46 55 43 84 L35 80 Q34 66 27 56'],
  ['arms', 'M42 110 Q53 108 59 150 L53 151 Q42 133 40 122Z'],
  ['arms', 'M35 111 Q39 113 40 125 L51 149 Q37 132 35 111'],
];
const front = [
  ['chest', 'M2 62 Q23 55 32 69 L32 78 Q23 91 3 84Z'],
  ['biceps', 'M35 82 Q46 81 47 106 Q37 113 34 95Z'],
  ['inner', 'M3 165 L17 151 L10 196 Q5 191 3 165'],
  ['quad', 'M21 149 Q32 173 25 218 Q17 194 17 174Z'],
  ['quad', 'M15 176 Q23 196 21 222 L15 225 Q8 210 15 176'],
  ['quad', 'M8 192 Q10 214 14 228 Q5 232 8 192'],
  ['calf', 'M21 242 Q27 255 16 293 L14 261Z'],
  ['abs', 'M21 90 L28 84 L20 121 L21 141 L12 153 L15 108Z'],
  ...[90, 104, 118, 132].map((y, i) => [
    'abs',
    `M2 ${y}q6 -2 12 0l-2 ${i === 3 ? 17 : 10}L2 ${y + (i === 3 ? 24 : 11)}Z`,
  ]),
];
const rear = [
  ['traps', 'M2 41 L8 47 L27 56 Q13 67 2 97Z'],
  ['back', 'M30 65 L31 87 L7 101 Q16 75 30 65'],
  ['back', 'M30 90 Q23 104 20 124 L6 111 L6 103Z'],
  ['lumbar', 'M3 112 L16 126 L19 138 L3 146Z'],
  ['triceps', 'M35 80 Q48 85 47 106 L41 101 L38 111 Q31 88 35 80'],
  ['glute', 'M2 150 Q16 135 23 146 Q34 176 9 170 L2 165Z'],
  ['ham', 'M8 174 Q22 178 23 172 L14 222 Q6 204 8 174'],
  ['ham', 'M26 173 Q30 196 21 226 L16 216Z'],
  ['calf', 'M12 235 Q23 256 11 275 Q2 254 12 235'],
  ['calf', 'M19 238 Q31 250 18 278 L16 268Z'],
];
function figure(parts, active, secondary, label) {
  const paths = [...common, ...parts]
    .map(
      ([key, d]) =>
        `<path class="${active.has(key) ? 'prime' : secondary.has(key) ? 'assist' : ''}" d="${d}"/>`,
    )
    .join('');
  const half = `<path class="skin" d="${outline}Z"/>${paths}`;
  return `<g transform="translate(${label === 'Спереди' ? 78 : 237} 3)">${half}<g transform="scale(-1 1)">${half}</g><text y="343" text-anchor="middle">${label}</text></g>`;
}
export function anatomy(id, history, today) {
  const active = new Set(),
    secondary = new Set(),
    week = offsetDay(today, -6);
  const ids = id
    ? [id]
    : history.filter((w) => w.day >= week && w.day <= today).flatMap((w) => w.exercises.map((x) => x.id));
  for (const key of ids) {
    const [main, support] = muscles[key] || [[], []];
    main.forEach((x) => active.add(x));
    support.forEach((x) => secondary.add(x));
  }
  active.forEach((k) => secondary.delete(k));
  const legend = (set, title, cls) =>
    set.size ? `<p><b class="${cls}">${title}</b> ${Array.from(set, (k) => names[k]).join(', ')}</p>` : '';
  return `<section class="atlas"><svg viewBox="0 0 315 355" role="img" aria-label="Группы мышц · ${id ? BY_ID[id].name : 'последние семь дней'}">${figure(front, active, secondary, 'Спереди')}${figure(rear, active, secondary, 'Сзади')}</svg><div>
 ${legend(active, 'Основные', 'lead')}${legend(secondary, 'Вспомогательные', 'aid')}
 ${!active.size ? '<p>Заверши тренировку, чтобы увидеть задействованные группы.</p>' : ''}
 <small>Схема показывает типичное участие мышц, без оценки степени нагрузки и восстановления.</small></div></section>`;
}
