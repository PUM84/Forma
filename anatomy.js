import { BY_ID } from './exercises.js';
import { offsetDay } from './journal.js?v=181';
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
    .map(([key, d]) => {
      const role = active.has(key) ? 'prime' : secondary.has(key) ? 'assist' : 'neutral';
      return `<path class="${role}" data-muscle="${key}" d="${d}"><title>${names[key]}</title></path>`;
    })
    .join('');
  const half = `<path class="skin" d="${outline}Z"/>${paths}`;
  return `<g transform="translate(${label === 'Спереди' ? 78 : 237} 3)"><ellipse cx="0" cy="320" rx="38" ry="3" opacity=".09"/>${half}<g transform="scale(-1 1)">${half}</g><text y="343" text-anchor="middle">${label}</text></g>`;
}
function gradients(prefix) {
  return Object.entries({
    prime: ['#ff6a73', '#d82148', '#991332'],
    assist: ['#76baf8', '#3d80cc', '#204f99'],
    neutral: ['#efe9e5', '#cabfbe', '#ad9da2'],
    skin: ['#f4ebe2', '#e1d5cd', '#c9b9b6'],
  })
    .map(
      ([role, c]) =>
        `<linearGradient id="${prefix}-${role}" x1="0%" y1="0%" x2="95%" y2="35%"><stop stop-color="${c[2]}"/><stop offset=".46" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>`,
    )
    .join('');
}
// Для предпросмотра используем те же контуры и группы, что и в дневнике.
export function pressPreview() {
  const [main, support] = muscles.press.map((ids) => new Set(ids));
  const tag = (key, y, x, targetY) => {
    const start = x < 170 ? 129 : 217;
    return `<g class="map-tag ${main.has(key) ? 'major' : 'minor'}">
      <path d="M${start} ${y} H${(start+x)/2} L${x} ${targetY}" fill="none" stroke="currentColor"/>
      <circle cx="${x}" cy="${targetY}" r="2.6" fill="white" stroke="currentColor"/>
      <text x="170" y="${y+5}">${names[key]}</text></g>`;
  };
  return `<svg class="press-map" viewBox="0 0 340 256" text-anchor="middle" role="img"
    aria-label="Жим лёжа. Основная нагрузка на грудные мышцы. Также работают плечи, трицепсы и пресс.">
    <defs>${gradients('tour')}</defs>
    <g transform="translate(6 1) scale(.72)">${figure(front, main, support, 'Спереди')}</g>
    <g transform="translate(107 1) scale(.72)">${figure(rear, main, support, 'Сзади')}</g>
    <text class="map-heading" x="170" y="33">Жим лёжа</text>
    ${tag('chest', 61, 75, 56)}
    ${tag('shoulder', 88, 251, 52)}
    ${tag('triceps', 115, 248, 72)}
    ${tag('abs', 142, 68, 87)}
    <g class="map-key">
      <circle cx="170" cy="170" r="4" fill="#ff6379"/><text x="170" y="188">Основные</text>
      <circle cx="170" cy="206" r="4" fill="#81c6ff"/><text x="170" y="224">Помогают</text>
    </g></svg>`;
}
export function anatomy(id, history, today, draftIds = null) {
  const active = new Set(),
    secondary = new Set(),
    week = offsetDay(today, -6);
  const ids = new Set(
    id
      ? [id]
      : (draftIds ??
          history
            .filter((w) => !w.sample && w.day >= week && w.day <= today)
            .flatMap((w) => w.exercises.map((x) => x.id))),
  );
  for (const key of ids) {
    const [main, support] = muscles[key] || [[], []];
    main.forEach((x) => active.add(x));
    support.forEach((x) => secondary.add(x));
  }
  active.forEach((k) => secondary.delete(k));
  const prefix = id ? 'detail' : 'overview';
  const label = id ? BY_ID[id].name : draftIds ? 'текущее занятие' : 'последние семь дней';
  const legend = (set, title, cls) =>
    set.size
      ? `<div class="muscle-list"><b class="${cls}">${title}</b>${Array.from(set, (k) => `<button type="button" data-muscle="${k}" aria-pressed="false">${names[k]}</button>`).join('')}</div>`
      : '';
  return `<section class="atlas" data-chart="${prefix}">
 <div class="atlas-stage">
 <svg viewBox="0 0 315 355" role="img" aria-label="Группы мышц · ${label}"><defs>${gradients(prefix)}</defs>${figure(front, active, secondary, 'Спереди')}${figure(rear, active, secondary, 'Сзади')}</svg>
 <div class="atlas-turn" role="group" aria-label="Ракурс">${['Обзор', 'Спереди', 'Сзади'].map((x, i) => `<button type="button" data-angle="${i}" aria-pressed="${!i}">${x}</button>`).join('')}</div></div>
 <div class="atlas-key">
 ${legend(active, 'Основные', 'lead')}${legend(secondary, 'Вспомогательные', 'aid')}
 ${!active.size ? '<p>Заверши тренировку, чтобы увидеть задействованные группы.</p>' : ''}
 <div class="atlas-focus" aria-live="polite"><span>Нажми на мышцу, чтобы выделить её.</span> <button type="button" hidden data-action="atlas-reset">Показать все</button></div>
 <small>Цвет показывает роль мышц в упражнении. Степень нагрузки и восстановление здесь не оцениваются.</small></div></section>`;
}
export function turnAtlas(atlas, angle, reset = true) {
  const svg = atlas.querySelector('svg');
  atlas.classList.toggle('single', angle !== '0');
  if (reset && atlas.dataset.focus) focusMuscle(atlas, '');
  atlas
    .querySelectorAll('button[data-angle]')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.angle === angle)));
  svg.setAttribute('viewBox', ['0 0 315 355', '0 0 156 355', '159 0 156 355'][angle]);
  svg
    .querySelectorAll(':scope > g')
    .forEach((group, i) => group.classList.toggle('away', angle !== '0' && Number(angle) !== i + 1));
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    svg.animate(
      [
        { transform: 'rotateY(-70deg)', opacity: 0.35 },
        { transform: 'rotateY(0)', opacity: 1 },
      ],
      { duration: 380, easing: 'ease-out' },
    );
}
export function focusMuscle(atlas, key) {
  const focus = atlas.dataset.focus === key ? '' : key;
  atlas.dataset.focus = focus;
  const paths = Array.from(atlas.querySelectorAll('path[data-muscle]'));
  const selected = paths.find((x) => x.dataset.muscle === focus);
  if (selected) {
    const visible = paths.some((x) => x.dataset.muscle === focus && !x.closest('.away'));
    if (!visible) turnAtlas(atlas, '0', false);
  }
  for (const x of paths) {
    x.classList.toggle('selected', x.dataset.muscle === focus);
    x.classList.toggle('dim', Boolean(focus) && x.dataset.muscle !== focus);
  }
  atlas
    .querySelectorAll('button[data-muscle]')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.muscle === focus)));
  const note = selected?.classList.contains('prime')
    ? 'основная группа'
    : selected?.classList.contains('assist')
      ? 'вспомогательная группа'
      : 'без отметки';
  atlas.querySelector('.atlas-focus span').textContent = focus
    ? names[focus] + ' · ' + note
    : 'Нажми на мышцу, чтобы выделить её.';
  atlas.querySelector('[data-action=atlas-reset]').hidden = !focus;
}
