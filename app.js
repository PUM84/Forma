import { connect } from './cloud.js?v=172';
import { routineForm } from './planner.js?v=17';
import { setupGestures } from './gestures.js?v=161';
import { anatomy, focusMuscle, turnAtlas } from './anatomy.js?v=16';
import { progress, nextStep, schedule } from './goals.js?v=17';
import { guide } from './technique.js';
import {
  report,
  weekEnd,
  energy,
  weightAt,
  workoutEnergy,
  isStrength,
  sessionPlan,
} from './training.js?v=16';
import { offsetDay } from './journal.js?v=16';
import { EXERCISES, BY_ID, TYPES, INTENSITIES } from './exercises.js';
import {
  KEY,
  isoDay,
  load,
  persist,
  draftFor,
  saveDraft,
  normalizeSet,
  complete,
  removeWorkout,
  summarize,
  validDay,
} from './journal.js?v=16';
import { createWellness } from './wellness.js?v=17';
const $ = (q) => document.querySelector(q);
const escape = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
let today = isoDay();
const dateText = (day) =>
  new Date(day + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
const fmt = (n) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(n);
const gestures = setupGestures(document, localStorage);
const view = $('#view');
const account = await connect(localStorage).catch(() => ({
  storage: localStorage,
  html: () =>
    '<section class="panel"><h2>Локальный профиль</h2><p>Облачный вход недоступен. Открыта локальная версия.</p></section>',
}));
let { state, warning } = load(account.storage, today);
state = { ...state, history: state.history.filter((w) => !w.sample) };
let date = today,
  page = 'journal',
  edit = null,
  search = '',
  group = '',
  toastTimer;
let draft = draftFor(state, date);
$('#today').textContent = new Date(today + 'T12:00:00').toLocaleDateString('ru-RU', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
function notice(text) {
  const feedback = $('#status');
  feedback.classList?.remove('visible-note');
  const local = document.activeElement?.closest?.('form,.panel,.exercise');
  if (local && local.isConnected) local.append(feedback);
  else view.before?.(feedback);
  feedback.textContent = text;
  if (feedback.getBoundingClientRect) {
    const rect = feedback.getBoundingClientRect();
    if (rect.top < 106 || rect.bottom > window.innerHeight) {
      view.before(feedback);
      feedback.classList.add('visible-note');
    }
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('#status').textContent = ''), 2500);
}
document.addEventListener('forma-sync-alert', (event) => notice(event.detail));
function commit(next) {
  if (warning) throw Error(warning);
  try {
    persist(account.storage, next);
  } catch {
    throw Error('Не удалось сохранить данные в браузере. Проверь доступ к локальному хранилищу.');
  }
  state = next;
}
function applyDraft(next) {
  commit(saveDraft(state, next, today));
  draft = draftFor(state, date);
}
function selectDay(day) {
  if (!validDay(day, today)) throw Error('Выбери корректную дату не позднее сегодняшней');
  date = day;
  draft = draftFor(state, date);
  edit = null;
}
function theme(value) {
  document.documentElement.dataset.theme = value;
  $('#theme').setAttribute('aria-label', value === 'dark' ? 'Светлая тема' : 'Тёмная тема');
  $('#theme').setAttribute('aria-pressed', String(value === 'dark'));
  try {
    localStorage.setItem(KEY + '-theme', value);
  } catch {}
}
let preferred = 'light';
try {
  preferred = localStorage.getItem(KEY + '-theme') === 'dark' ? 'dark' : 'light';
} catch {}
theme(preferred);
function navigate(next) {
  if ($('#drawer').open) $('#drawer').close();
  newDay();
  $('#status').textContent = '';
  page = next;
  edit = null;
  document.querySelectorAll('[data-nav]').forEach((b) => {
    if (b.dataset.nav === next) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
  view.focus?.({ preventScroll: true });
}
const option = (value, label, selected = false) =>
  `<option value="${escape(value)}"${selected ? ' selected' : ''}>${escape(label)}</option>`;
const kinds = ['Смешанная', 'Силовая', 'Кардио'];
const sorted = () =>
  state.history
    .filter((w) => !w.sample)
    .reverse()
    .sort((a, b) => b.day.localeCompare(a.day));
function summaryText(w) {
  const s = summarize(w);
  return `${s.exercises} упр. · записей · ${s.sets}${s.seconds ? ` · ${fmt(s.seconds / 60)} мин (кардио/статика)` : ''}`;
}
function setText(ex, s) {
  if (ex.type === 'distance')
    return `${fmt(s.distance_km)} км · ${fmt(s.minutes)} мин · ${fmt(s.minutes / s.distance_km)} мин/км${s.watts ? ' · ' + fmt(s.watts) + ' Вт' : ''}`;
  if (ex.type === 'time') return `${fmt(s.seconds)} сек`;
  return `${fmt(s.reps)} повт. · ${fmt(s.kg)} кг`;
}
function historyRow(w) {
  return `<button class="history-row" data-action="detail" data-id="${escape(w.id)}"><span><strong>${escape(dateText(w.day))} · ${escape(w.kind)}</strong><small>${escape(summaryText(w))}${w.sample ? ' · пример' : ''}</small></span><span class="arrow">›</span></button>`;
}
function kcal(id, s, day) {
  const val = energy(id, s, weightAt(wellness.data, day));
  return val ? ' · ≈ ' + fmt(val.gross) + ' ккал' : '';
}
function energyNote(w) {
  const kg = weightAt(wellness.data, w.day),
    val = workoutEnergy(w, kg);
  if (w.sample || !w.exercises.length) return '';
  const noBlock = w.exercises.some((e) => isStrength(e.id)) && !w.strengthMinutes;
  return `<p class="callout">${!kg ? 'Укажи вес на дату занятия в разделе «Вес» для оценки расхода.' : val ? `≈ <strong>${fmt(val.gross)} ккал</strong> за время нагрузки, из них ${fmt(val.net)} ккал сверх покоя. Расчёт по MET при весе ${fmt(kg)} кг.${noBlock ? ' Силовая часть без времени не учтена.' : ''}` : 'Для оценки расхода нужна длительность нагрузки.'}</p>`;
}
function strengthBlock() {
  if (!draft.exercises.some((e) => isStrength(e.id))) return '';
  return `<details class="callout" ${draft.strengthMinutes ? 'open' : ''}><summary>Расход за силовую часть</summary><p>Необязательно. Укажи общее время силовой части без кардио и статики. Не нужно засекать каждый подход.</p><div class="form-grid">
 <label>Минуты<input type="number" id="block-min" min="1" max="300" step="1" value="${draft.strengthMinutes || ''}"></label>
 <label>Нагрузка<select id="block-effort">${Object.entries(INTENSITIES)
   .map(([v, l]) => option(v, l, v === (draft.effort || 'moderate')))
   .join('')}</select></label></div><div id="block-kcal">${blockText()}</div></details>`;
}
function blockText() {
  const val = energy(
    'strength',
    { minutes: draft.strengthMinutes, intensity: draft.effort },
    weightAt(wellness.data, date),
  );
  return val ? 'Силовая часть · ≈ ' + fmt(val.gross) + ' ккал' : '';
}
function charts(data) {
  return (
    data.series
      .map(({ name, data: values, unit }) => {
        const max = Math.max(...values);
        return `<article class="sport"><div class="split"><strong>${name}</strong><b>${fmt(values.reduce((a, b) => a + b))} ${unit}</b></div>
 <div class="chart">${values.map((n, i) => `<div class="barcol" title="${dateText(data.days[i])} · ${fmt(n)} ${unit}"><div class="barspace"><div class="bar ${n ? '' : 'no'} h${n ? Math.max(3, Math.round((n / max) * 100)) : 3}"></div></div><b>${n ? fmt(n) : '·'}</b><small>${+data.days[i].slice(-2)}</small></div>`).join('')}</div></article>`;
      })
      .join('') || '<p class="empty">Графики появятся после первой завершённой тренировки за этот период.</p>'
  );
}
function initialWeek() {
  const prev = offsetDay(weekEnd(today), -7);
  return weekEnd(today) !== today &&
    (report(state.history, prev).count ||
      wellness.data.meals.some((m) => m.date >= offsetDay(prev, -6) && m.date <= prev) ||
      wellness.data.weights.some((w) => w.date >= offsetDay(prev, -6) && w.date <= prev))
    ? -1
    : 0;
}
let weekOffset = 0;
function recap() {
  const end = offsetDay(weekEnd(today), weekOffset * 7),
    r = report(state.history, end),
    prev = report(state.history, offsetDay(end, -7));
  const ws = wellness.data.weights.filter((x) => r.days.includes(x.date));
  const meals = wellness.data.meals.filter((x) => r.days.includes(x.date));
  const delta = r.count - prev.count;
  return `<section class="panel recap"><div class="panel-title"><div><p class="eyebrow">${end > today ? 'ТЕКУЩАЯ НЕДЕЛЯ' : 'ИТОГИ НЕДЕЛИ'}</p><h2>${dateText(r.days[0])} – ${dateText(end)} ${end.slice(0, 4)}</h2></div>
 <div class="arrows"><button class="secondary" data-action="prev" aria-label="Неделей раньше">‹</button><button class="secondary" data-action="next" aria-label="Неделей позже" ${weekOffset === 0 ? 'disabled' : ''}>›</button></div></div>
 <div class="metrics"><div class="metric"><small>Занятий</small><strong>${r.count}</strong></div><div class="metric"><small>Подходов</small><strong>${r.sets}</strong></div><div class="metric"><small>На время</small><strong>${fmt(r.minutes)} <span>мин</span></strong></div></div>
 <p class="sub">${prev.count ? 'Занятий относительно прошлой недели · ' + (delta > 0 ? '+' : '') + delta + '. ' : ''}Объём с отягощениями · ${fmt(r.volume)} кг. Дистанция · ${fmt(r.km)} км. Дней с записями питания · ${new Set(meals.map((m) => m.date)).size}.${ws.length > 1 ? ' Изменение веса за неделю · ' + fmt(ws.at(-1).kg - ws[0].kg) + ' кг.' : ''}</p>
 <div class="callout"><strong>Следующий шаг</strong><p>${nextStep(wellness.data, r, prev)}</p>${progress(wellness.data, today)}</div><div class="week-grid">${charts(r)}</div></section>`;
}
function ribbon() {
  return `<svg class="ribbon" viewBox="0 0 760 300" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="silk"><stop stop-color="#ffabb1" stop-opacity="0"/><stop offset=".45" stop-color="#ffad98"/><stop offset="1" stop-color="#f4384f"/></linearGradient></defs>
 <g fill="none" stroke="url(#silk)">${Array.from({ length: 34 }, (_, i) => `<path pathLength="1" d="M-20 ${260 - i * 1.6} C230 ${390 - i * 6} 260 ${-95 + i * 11} 455 ${125 + i * 3} S680 ${285 - i * 10} 820 ${-110 + i * 6}"/>`).join('')}</g></svg>`;
}
const field = (key, label, value, min, max, step = '1', required = true) =>
  `<label>${label}<input type="number" name="${key}" min="${min}" max="${max}" step="${step}" value="${escape(value)}" ${required ? 'required' : ''}></label>`;
function setForm(exercise) {
  const ex = BY_ID[exercise.id],
    idx = edit?.id === ex.id ? edit.index : null,
    s = idx != null ? exercise.sets[idx] : {};
  return `<form class="setform" data-form="set" data-id="${ex.id}" data-index="${idx ?? ''}">
${ex.type === 'distance' ? field('distance_km', 'Дистанция, км', s.distance_km ?? '', 0.001, 300, 0.001) + field('minutes', 'Время, мин', s.minutes ?? '', 0.1, 1440, 0.1) + (['spin', 'recumbent', 'rowing'].includes(ex.id) ? field('watts', 'Мощность, Вт (необязательно)', s.watts ?? '', 1, 1000, 1, false) : '') : ex.type === 'time' ? field('seconds', 'Время нагрузки, сек', s.seconds ?? '', 1, 3600) : field('reps', 'Повторения', s.reps ?? '', 1, 1000) + field('kg', ex.type === 'reps' ? 'Доп. вес, кг' : 'Вес, кг', s.kg ?? 0, 0, 1000, 0.01)}
<label>Интенсивность<select name="intensity">${Object.entries(INTENSITIES)
    .map(([v, l]) => option(v, l, v === (s.intensity ?? 'moderate')))
    .join('')}</select></label>
<button class="primary" type="submit">${idx != null ? 'Сохранить изменения' : '+ Записать подход'}</button>
${idx != null ? '<button class="secondary wide" type="button" data-action="cancel-edit">Отмена</button>' : ''}</form>`;
}
const help = (id) =>
  `<button type="button" class="text-btn" data-action="guide" data-id="${id}">Техника выполнения<i class="forward" aria-hidden="true"></i></button>`;
function exerciseCard(ex) {
  const x = BY_ID[ex.id];
  return `<article class="exercise"><div class="exercise-head"><div><h3>${escape(x.name)}</h3><small>${escape(x.group)}</small></div><button class="icon-btn" data-action="remove-ex" data-id="${x.id}" aria-label="Удалить упражнение ${escape(x.name)}">×</button></div>
${help(x.id)}${ex.sets.map((s, i) => `<div class="setrow"><div><b>${i + 1}.</b> ${escape(setText(x, s)) + kcal(x.id, s, date)}<br><span>${escape(INTENSITIES[s.intensity])}</span></div><div><button class="icon-btn" data-action="edit-set" data-id="${x.id}" data-index="${i}" aria-label="Изменить подход ${i + 1}">Изм.</button><button class="icon-btn" data-action="remove-set" data-id="${x.id}" data-index="${i}" aria-label="Удалить подход ${i + 1}">×</button></div></div>`).join('')}
${setForm(ex)}</article>`;
}
function highlight() {
  const dow = new Date(today + 'T12:00:00').getDay();
  if (dow > 1) return '';
  const last = report(state.history, offsetDay(today, -dow));
  if (!last.count) return '';
  return `<button class="history-row callout" data-action="weekly"><span><strong>Итоги недели готовы</strong><small>Занятий · ${last.count} &nbsp; Подходов · ${last.sets} &nbsp; На время · ${fmt(last.minutes)} мин</small></span><i class="forward" aria-hidden="true"></i></button>`;
}
function greetingMarkup(p) {
  const hour = new Date().getHours();
  const hello =
    hour < 5 ? 'Доброй ночи' : hour < 12 ? 'Доброе утро' : hour < 18 ? 'Добрый день' : 'Добрый вечер';
  return p.height ? hello + (p.name ? ',<br>' + escape(p.name) : '') + '!' : 'Твоя форма.<br>Твой ритм.';
}
function hero(week) {
  const p = wellness.data.profile;
  const meals = wellness.data.meals.filter((x) => x.date === today);
  const consumed = meals.reduce((n, x) => n + x.kcal, 0);
  const goals = {
    gain: 'Набор массы',
    loss: 'Снижение веса',
    keep: 'Поддержание веса',
    stamina: 'Выносливость',
  };
  const workoutWord = { one: 'тренировка', few: 'тренировки', many: 'тренировок' }[
    new Intl.PluralRules('ru').select(week)
  ];
  const title = greetingMarkup(p);
  const plan = schedule(wellness.data, state.history, today);
  const started = state.drafts[today]?.exercises.length;
  const hasProfile = Boolean(p.height && p.goal);
  const [action, caption] = started
    ? ['resume', 'Продолжить занятие']
    : !hasProfile
      ? ['profile', p.height ? 'Выбрать цель' : 'Заполнить профиль']
      : plan.done
        ? ['begin', 'Итоги занятия']
        : !wellness.data.prefs
          ? ['today-food', 'Подобрать меню']
          : plan.sport
            ? ['begin', 'Начать тренировку']
            : ['weekly', 'Итоги недели'];
  const status = started
    ? 'Тренировка в процессе'
    : plan.done
      ? 'Тренировок сегодня · ' + state.history.filter((w) => w.day === today).length
      : !hasProfile
        ? 'Настрой меню и тренировки под себя'
        : (plan.sport ? (plan.time || p.time || '18:00') + ' · ' : '') + plan.title;
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = offsetDay(today, i - 6),
      count = state.history.filter((w) => w.day === day).length;
    const label = new Date(day + 'T12:00:00').toLocaleDateString('ru-RU', { weekday: 'short' });
    return `<span class="day-mark ${count ? 'trained' : ''} ${day === today ? 'current' : ''}" title="${dateText(day)} · занятий ${count}">${label}<i></i></span>`;
  }).join('');
  return `<div class="hero">${ribbon()}<div class="welcome"><p class="eyebrow">${goals[p.goal] || 'Сегодня'}</p><h1>${title}</h1>
   <div class="today-line">${escape(status)}</div>
   <button class="hero-btn" ${action === 'profile' ? 'data-nav="profile"' : 'data-action="' + action + '"'}>${caption}<i class="forward" aria-hidden="true"></i></button></div>
   <button class="hero-figure" data-action="recent" aria-label="Показать графики. Тренировок за 7 дней · ${week}"><strong>${week}</strong><small>${workoutWord}<br>за 7 дней</small></button>
   <button class="week-track" data-action="weekly" aria-label="Открыть итоги недели">${days}<span class="week-link">Итоги<i class="forward" aria-hidden="true"></i></span></button></div>
   <div class="day-stats">
    <button data-nav="weight"><small>Вес</small><strong>${weightAt(wellness.data, today) ? fmt(weightAt(wellness.data, today)) + ' кг' : 'Записать'}</strong></button>
    <button data-action="today-food"><small>Съедено</small><strong>${fmt(Math.round(consumed))} ккал</strong></button>
    <button data-nav="history"><small>История</small><strong>${state.history.length} <i class="forward" aria-hidden="true"></i></strong></button>
   </div>`;
}
function journal() {
  const activity = report(state.history, today),
    week = activity.count,
    existing = state.history.find((w) => w.day === date);
  const ds = summarize(draft);
  const home = page === 'journal';
  const intro = home
    ? hero(week) + highlight() + wellness.dashboard(Boolean(state.drafts[today]?.exercises.length))
    : `<div class="heading"><h1>Тренировка</h1></div>${routineForm(wellness.data)}`;
  const form = ` <div class="workspace"><section class="panel" id="record"><div class="panel-title"><div><h2>Запись занятия</h2><p class="sub">Черновик сохраняется автоматически</p></div><span class="chip">${existing ? 'Сохранено · ' + state.history.filter((w) => w.day === date).length : 'Черновик'}</span></div>
 <div class="form-grid"><label>Дата<input id="date" type="date" value="${date}" max="${today}" required></label><label>Тип занятия<select id="kind">${kinds.map((k) => option(k, k, k === draft.kind)).join('')}</select></label></div>
 ${
   existing
     ? state.history
         .filter((w) => w.day === date)
         .map(historyRow)
         .join('')
     : ''
 }
 ${date === today ? wellness.coach() : ''}<div class="add"><label>Добавить упражнение<select id="exercise-select">${EXERCISES.filter(
   (e) => !draft.exercises.some((x) => x.id === e.id),
 )
   .map((e) => option(e.id, e.name))
   .join(
     '',
   )}</select></label><button class="secondary" data-action="add-ex" ${draft.exercises.length === EXERCISES.length ? 'disabled' : ''}>Добавить</button></div>
 ${draft.exercises.length === EXERCISES.length ? '' : '<button class="text-btn" data-action="guide-select">Как выполнять упражнение?</button>'}
 ${draft.exercises.length ? draft.exercises.map(exerciseCard).join('') : '<div class="empty">Выбери упражнение, чтобы начать запись.</div>'}
 ${strengthBlock()}<div id="draft-kcal">${energyNote(draft)}</div><div class="save-row"><p class="sub">${ds.exercises} упр. · записей · ${ds.sets}${ds.seconds ? ` · ${fmt(ds.seconds / 60)} мин` : ''}</p><button class="primary" data-action="finish" ${!draft.exercises.length || draft.exercises.some((e) => !e.sets.length) ? 'disabled' : ''}>Завершить тренировку</button></div></section>`;
  const chartsPanel = `<div><section class="panel" id="recent" tabindex="-1"><div class="panel-title"><div><h2>Последние 7 дней</h2><p class="sub">По видам нагрузки</p></div></div>${charts(activity)}</section>
 <section class="panel"><div class="panel-title"><div><h2>Последние записи</h2><p class="sub">История тренировок</p></div></div>${sorted().slice(0, 3).map(historyRow).join('') || '<p class="sub">История пока пуста.</p>'}<button class="secondary wide" data-nav="history">Вся история</button></section></div>`;
  const preview = !home && draft.exercises.length ? draft.exercises.map((e) => e.id) : null;
  const map = `<section class="panel"><div class="panel-title"><div><h2>Карта мышц</h2><p class="sub">${preview ? 'Текущее занятие' : 'Последние 7 дней'}</p></div></div>${anatomy(null, state.history, today, preview)}</section>`;
  return home ? intro + `<div class="workspace">${chartsPanel}${map}</div>` : intro + form + map + '</div>';
}
function history() {
  return `<div class="heading"><p class="eyebrow">02 / ИСТОРИЯ</p><h1>История тренировок</h1><p class="sub">Сохранённые занятия и их подробности.</p></div>${recap()}<div class="panel">${sorted().map(historyRow).join('') || '<p class="sub">Пока нет тренировок.</p>'}</div><section class="panel"><h2>${account.signedIn ? 'Облачный журнал' : 'Локальные данные журнала'}</h2><p class="sub">${account.signedIn ? 'После синхронизации тренировки и черновики удалятся на всех устройствах этого аккаунта.' : 'Сброс удаляет тренировки и черновики только в этом браузере.'} Вес, питание и профиль сохранятся.</p><button class="danger" data-action="reset">Сбросить журнал</button></section>`;
}
const groups = [...new Set(EXERCISES.map((e) => e.group))];
function catalogItems() {
  const rows = EXERCISES.filter(
    (e) => (!group || e.group === group) && e.name.toLowerCase().includes(search.toLowerCase().trim()),
  );
  return rows.length
    ? rows
        .map(
          (e) =>
            `<article class="catalog-item"><small>${escape(e.group)}</small><h3>${escape(e.name)}</h3><p>${escape(TYPES[e.type])}</p>${help(e.id)}<button class="secondary wide" data-action="catalog-add" data-id="${e.id}">В тренировку</button></article>`,
        )
        .join('')
    : '<p class="sub">Ничего не найдено.</p>';
}
function catalog() {
  return `<div class="heading"><p class="eyebrow">03 / КАТАЛОГ</p><h1>Упражнения</h1><p class="sub">${EXERCISES.length} упражнений, четыре формата записи.</p></div><div class="catalog-tools"><label>Поиск<input id="search" type="search" placeholder="Например, жим" value="${escape(search)}"></label><label>Категория<select id="group">${option('', 'Все категории', !group)}${groups.map((g) => option(g, g, group === g)).join('')}</select></label></div><div class="catalog-list" id="catalog-list">${catalogItems()}</div>`;
}
const wellness = createWellness({
  storage: account.storage,
  account,
  today,
  render,
  notice,
  history: () => state.history,
});
weekOffset = initialWeek();
const observeAtlas =
  typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(
        (entries, observer) => {
          for (const { target, isIntersecting } of entries) {
            if (!isIntersecting) continue;
            target.classList.remove('waiting');
            observer.unobserve(target);
          }
        },
        { threshold: 0.15 },
      )
    : null;
function render() {
  observeAtlas?.disconnect();
  view.before?.($('#status'));
  const avatar = $('.actions [data-nav=profile]');
  const name = wellness.data.profile.name?.trim();
  if (avatar && avatar.querySelector('svg')) {
    const initials = name
      ? name
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => Array.from(part)[0])
          .join('')
          .toLocaleUpperCase('ru')
      : '';
    avatar.dataset.initials = initials;
    avatar.title = name ? 'Профиль · ' + name : 'Профиль';
  }
  view.innerHTML = ['journal', 'workout'].includes(page)
    ? journal()
    : page === 'history'
      ? history()
      : page === 'catalog'
        ? catalog()
        : wellness.render(page);
  if (page === 'profile') $('#allow-zoom').checked = gestures.allowed;
  if (observeAtlas) {
    const atlas = view.querySelector('.atlas');
    if (atlas) {
      atlas.classList.add('waiting');
      observeAtlas.observe(atlas);
    }
  }
}
function openDetail(id) {
  const w = state.history.find((x) => x.id === id);
  if (!w) return;
  const s = summarize(w);
  $('#detail-content').innerHTML =
    `<h2 id="detail-content-title">${escape(w.kind)}</h2><p class="sub">${escape(dateText(w.day))}${w.sample ? ' · вымышленный пример' : ''}</p><div class="detail-metrics"><span>записей · ${s.sets}</span>${s.seconds ? `<span>${fmt(s.seconds / 60)} мин (кардио/статика)</span>` : ''}<span>${fmt(s.volume)} кг объёма</span>${s.distance ? '<span>' + fmt(s.distance) + ' км</span>' : ''}</div>${w.exercises.map((e) => `<div class="detail-ex"><h3>${escape(BY_ID[e.id].name)}</h3>${e.sets.map((s, i) => `<p>${i + 1}. ${escape(setText(BY_ID[e.id], s)) + kcal(e.id, s, w.day)} · ${escape(INTENSITIES[s.intensity])}</p>`).join('')}</div>`).join('')}${w.strengthMinutes ? `<p>Силовой блок · ${w.strengthMinutes} мин · ${INTENSITIES[w.effort]}${kcal('strength', { minutes: w.strengthMinutes, intensity: w.effort }, w.day)}</p>` : ''}${energyNote(w)}<button class="danger wide" data-action="delete-workout" data-id="${escape(w.id)}">Удалить запись</button>`;
  if (!$('#detail').open) $('#detail').showModal();
  $('#detail').scrollTop = 0;
}
function addExercise(id) {
  if (!BY_ID[id]) throw Error('Выбери упражнение');
  if (draft.exercises.some((e) => e.id === id)) throw Error('Упражнение уже добавлено');
  applyDraft({ ...draft, exercises: [...draft.exercises, { id, sets: [] }] });
  edit = null;
}
const drawer = $('#drawer');
window.matchMedia?.('(min-width: 851px)').addEventListener?.('change', (e) => {
  if (e.matches && drawer.open) drawer.close();
});
let swipe;
drawer.addEventListener?.(
  'touchstart',
  (e) => {
    swipe = e.touches.length === 1 ? e.touches[0] : null;
  },
  { passive: true },
);
drawer.addEventListener?.(
  'touchend',
  (e) => {
    const end = e.changedTouches[0];
    if (swipe && swipe.clientX - end.clientX > 68 && Math.abs(swipe.clientY - end.clientY) < 38)
      drawer.close();
    swipe = null;
  },
  { passive: true },
);
drawer.addEventListener?.('close', () => $('#burger').setAttribute('aria-expanded', 'false'));
drawer.addEventListener?.('click', (e) => {
  if (e.clientX > drawer.getBoundingClientRect().right) drawer.close();
});
document.addEventListener('click', (e) => {
  const muscle = e.target.closest('[data-muscle]');
  if (muscle?.dataset?.muscle) {
    focusMuscle(muscle.closest('.atlas'), muscle.dataset.muscle);
    return;
  }
  const b = e.target.closest('button');
  if (!b) return;
  try {
    if (b.dataset.account) {
      account.action?.(b.dataset.account);
      return;
    }
    if (b.dataset.angle !== undefined) {
      turnAtlas(b.closest('.atlas'), b.dataset.angle);
      return;
    }
    if (b.dataset.action === 'atlas-reset') {
      focusMuscle(b.closest('.atlas'), '');
      return;
    }
    if (b.id === 'burger') {
      $('#drawer').showModal();
      b.setAttribute('aria-expanded', 'true');
      return;
    }
    if (b.id === 'dismiss') {
      $('#drawer').close();
      return;
    }
    if (b.dataset.nav === 'workout' && page !== 'workout') selectDay(today);
    if (b.dataset.nav) {
      if (b.dataset.nav === 'food' && page !== 'food') wellness.resetMealDay();
      navigate(b.dataset.nav);
      return;
    }
    if (b.id === 'theme') {
      theme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
      return;
    }
    if (b.id === 'close-detail' || b.id === 'detail-x') {
      $('#detail').close();
      return;
    }
    const a = b.dataset.action;
    if (!a) return;
    const id = a === 'guide-select' ? $('#exercise-select').value : b.dataset.id,
      index = Number(b.dataset.index);
    if (a === 'drink' || a === 'undo-water') {
      wellness.drink(a === 'drink' ? 1 : -1);
      return;
    }
    if (a === 'routine') {
      selectDay(today);
      navigate('workout');
      $('#routine').open = true;
      $('#routine').scrollIntoView({ block: 'start' });
      return;
    }
    if (a === 'today-food' || a === 'food-week') {
      wellness.resetMealDay(a === 'food-week');
      navigate('food');
      return;
    }
    if (a === 'resume') {
      selectDay(today);
      navigate('workout');
      document.querySelector('.exercise')?.scrollIntoView({ block: 'start' });
      return;
    }
    if (a === 'another') {
      selectDay(today);
      navigate('workout');
      return;
    }
    if (a === 'begin') {
      const plan = schedule(wellness.data, state.history, today);
      if (plan.done) {
        openDetail(plan.done.id);
        return;
      }
      selectDay(today);
      if (!draft.exercises.length && plan.sport) {
        const ids =
          plan.sport === 'strength'
            ? (sessionPlan(wellness.data, today, state.history) || [])
                .filter((x) => isStrength(x.id))
                .map((x) => x.id)
            : [plan.sport];
        if (ids.length)
          applyDraft({
            ...draft,
            kind: plan.sport === 'strength' ? 'Силовая' : 'Кардио',
            exercises: ids.map((id) => ({ id, sets: [] })),
          });
      }
      navigate('workout');
      $('#record').scrollIntoView({ block: 'start' });
      return;
    }
    if (wellness.action(a, id)) return;
    if (a === 'recent') {
      $('#recent').focus({ preventScroll: true });
      $('#recent').scrollIntoView({
        block: 'start',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
      return;
    }
    if (a === 'weekly') {
      weekOffset = initialWeek();
      navigate('history');
      return;
    }
    if (a === 'prev' || a === 'next') {
      weekOffset = Math.min(0, weekOffset + (a === 'prev' ? -1 : 1));
      render();
      return;
    }
    if (a === 'guide' || a === 'guide-select') {
      $('#detail-content').innerHTML =
        `<p class="eyebrow">ТЕХНИКА</p><h2 id="detail-content-title">${BY_ID[id].name}</h2>${anatomy(id, state.history, today)}<ol class="steps">${guide[
          id
        ]
          .split('|')
          .map(
            (line, i) =>
              `<li><strong>${['Исходное положение', 'Движение', 'Контроль'][i]}</strong><p>${line}</p></li>`,
          )
          .join(
            '',
          )}</ol><p class="sub">Дыши свободно. При боли, головокружении или необычной одышке прекрати упражнение. Незнакомое движение сначала разбери с тренером.</p>`;
      $('#detail').showModal();
      $('#detail').scrollTop = 0;
      return;
    }
    if (a === 'use-plan') {
      const plan = sessionPlan(wellness.data, today, state.history);
      if (!plan) return;
      const extra = plan
        .filter((x) => !draft.exercises.some((e) => x.id === e.id))
        .map((x) => ({ id: x.id, sets: [] }));
      applyDraft({ ...draft, exercises: [...draft.exercises, ...extra] });
      render();
      notice('План добавлен в журнал');
      return;
    }
    if (a === 'detail') {
      openDetail(id);
      return;
    }
    if (a === 'add-ex') {
      addExercise($('#exercise-select').value);
    }
    if (a === 'catalog-add') {
      addExercise(id);
      navigate('workout');
      notice('Упражнение добавлено');
      return;
    }
    if (a === 'remove-ex') {
      const next = { ...draft, exercises: draft.exercises.filter((x) => x.id !== id) };
      if (!next.exercises.some((e) => isStrength(e.id))) {
        delete next.strengthMinutes;
        delete next.effort;
      }
      applyDraft(next);
      edit = null;
    }
    if (a === 'edit-set') {
      edit = { id, index };
      render();
      view.querySelector(`form[data-id="${id}"] input`)?.focus();
      return;
    }
    if (a === 'cancel-edit') edit = null;
    if (a === 'remove-set') {
      applyDraft({
        ...draft,
        exercises: draft.exercises.map((x) =>
          x.id === id ? { ...x, sets: x.sets.filter((_, i) => i !== index) } : x,
        ),
      });
      edit = null;
    }
    if (a === 'finish') {
      const next = complete(state, draft, today);
      commit(next);
      draft = draftFor(state, date);
      render();
      openDetail(state.history.at(-1).id);
      notice('Тренировка сохранена');
      return;
    }
    if (a === 'delete-workout') {
      if (
        !confirm(
          account.signedIn
            ? 'Удалить эту тренировку из облачного дневника на всех устройствах?'
            : 'Удалить эту локальную запись?',
        )
      )
        return;
      commit(removeWorkout(state, id));
      $('#detail').close();
      draft = draftFor(state, date);
      notice('Запись удалена');
    }
    if (a === 'reset') {
      if (
        !confirm(
          account.signedIn
            ? 'Удалить все тренировки и черновики из облачного дневника на всех устройствах?'
            : 'Удалить все тренировки и черновики из этого браузера?',
        )
      )
        return;
      commit({ version: 1, drafts: {}, history: [] });
      selectDay(today);
      notice('Журнал очищен');
    }
    render();
  } catch (err) {
    notice(err.message);
  }
});
document.addEventListener('submit', (e) => {
  const form = e.target;
  if (!form.dataset.form) return;
  e.preventDefault();
  try {
    if (form.dataset.form === 'login') {
      const values = Object.fromEntries(new FormData(form));
      form.elements.password.value = '';
      account.login?.(values);
      return;
    }
    if (form.dataset.form !== 'set') {
      wellness.submit(form, Object.fromEntries(new FormData(form)));
      return;
    }
    const id = form.dataset.id,
      idx = form.dataset.index,
      values = Object.fromEntries(new FormData(form)),
      set = normalizeSet(id, values);
    applyDraft({
      ...draft,
      exercises: draft.exercises.map((x) =>
        x.id === id
          ? {
              ...x,
              sets: idx === '' ? [...x.sets, set] : x.sets.map((s, i) => (i === Number(idx) ? set : s)),
            }
          : x,
      ),
    });
    edit = null;
    render();
    notice('Подход сохранён в черновике');
  } catch (err) {
    notice(err.message);
  }
});
document.addEventListener('change', (e) => {
  try {
    if (e.target.id === 'allow-zoom') {
      try {
        gestures.setAllowed(e.target.checked);
      } catch {
        notice('Выбор действует до закрытия страницы. Браузер не разрешил его сохранить.');
      }
      return;
    }
    if (wellness.change(e.target)) return;
    if (['block-min', 'block-effort'].includes(e.target.id)) {
      const next = { ...draft },
        input = $('#block-min');
      if (!input.checkValidity()) {
        input.reportValidity();
        throw Error('Введи от 1 до 300 минут');
      }
      if (input.value) {
        next.strengthMinutes = Number(input.value);
        next.effort = $('#block-effort').value;
      } else {
        delete next.strengthMinutes;
        delete next.effort;
      }
      applyDraft(next);
      $('#draft-kcal').innerHTML = energyNote(draft);
      $('#block-kcal').textContent = blockText();
      return;
    }
    if (e.target.id === 'date') {
      selectDay(e.target.value);
      render();
    }
    if (e.target.id === 'kind') {
      applyDraft({ ...draft, kind: e.target.value });
    }
    if (e.target.id === 'group') {
      group = e.target.value;
      $('#catalog-list').innerHTML = catalogItems();
    }
  } catch (err) {
    notice(err.message);
    render();
  }
});
document.addEventListener('input', (e) => {
  if (wellness.input(e.target)) return;
  if (e.target.id === 'search') {
    search = e.target.value;
    $('#catalog-list').innerHTML = catalogItems();
  }
});
function newDay() {
  const now = isoDay();
  if (now === today) {
    const greeting = document.querySelector('.welcome h1');
    if (page === 'journal' && wellness.data.profile.height && greeting) {
      const current = greetingMarkup(wellness.data.profile);
      if (greeting.innerHTML !== current) greeting.innerHTML = current;
    }
    return;
  }
  const previous = today;
  today = now;
  const busy = !!document.activeElement?.closest?.('form');
  wellness.rollover(today, busy && page === 'food');
  if (date === previous && !draft.exercises.length) selectDay(today);
  weekOffset = initialWeek();
  $('#today').textContent = new Date().toLocaleDateString('ru-RU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  if (!busy || (page === 'journal' && date === today)) render();
  if (busy || (page === 'journal' && date !== today))
    notice('Наступил новый день. Проверь дату перед сохранением.');
}
document.addEventListener('visibilitychange', newDay);
window.setInterval?.(newDay, 30000);
render();
if (warning) notice(warning);
