import config from './cloud-settings.js?v=172';

const root = document.querySelector('#entry');
const slides = [
  [
    'Тренировки',
    'Ещё один подход',
    'Записывай вес и повторы прямо в зале. Перед следующим подходом сверяйся с предыдущим результатом.',
    `<div class="ex-head"><svg width="48" height="48" viewBox="0 0 48 48" stroke="currentColor" fill="none" stroke-width="4" stroke-linecap="round"><g transform="rotate(-35 24 24)"><path d="M4 19v10M11 12v24M11 24h26M37 12v24M44 19v10"/></g></svg><b>Жим лёжа</b></div>
    ${['40 кг × 12', '45 кг × 10', '50 кг × 8'].map((v, i) => `<div class="ex-line"><span>Подход ${i + 1}</span><b>${v}</b><i>✓</i></div>`).join('')}`,
  ],
  [
    'Питание',
    'Меню на неделю',
    'Замени один обед или измени порцию. Остальные блюда останутся на месте, а список покупок пересчитается.',
    `<div class="dish"><div class="plate"><div></div></div><div><small>Обед · среда</small><b>Лосось с рисом</b></div></div>
   <div class="ex-line">Лосось <b>150 г</b></div><div class="ex-line">Рис <b>70 г</b></div><div class="ex-line">Овощи <b>180 г</b></div>`,
  ],
  [
    'Прогресс',
    'Неделя в цифрах',
    'Сравнивай нагрузку по видам активности. В итогах недели видно, что уже получилось и на чём сосредоточиться дальше.',
    `<small>Кардио за неделю</small><strong>120 мин</strong><div class="ex-bars">${['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((v, i) => `<div><b>${[20, 0, 30, 15, 0, 45, 10][i] || ''}</b><i></i>${v}</div>`).join('')}</div>`,
  ],
  [
    'Синхронизация',
    'Один дневник',
    'Отметь воду на телефоне. Войди с компьютера под тем же аккаунтом, чтобы увидеть запись и продолжить день.',
    `<div class="screens"><div><small>Сегодня · Вода</small><strong>750 мл</strong><span><svg width="70" height="18" viewBox="0 0 70 18" fill="currentColor"><path d="M2 2h16l-2 14H4z M27 2h16l-2 14H29z M52 2h16l-2 14H54z"/></svg></span></div><div><svg width="20" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M12 1C9 6 4 11 4 15a8 8 0 0 0 16 0c0-4-5-9-8-14Z"/><path d="M8 15q0 3 3 4" stroke="#fff" fill="none" stroke-width="1.5"/></svg><b>750 мл</b></div></div><div class="synced">✓ Синхронизировано</div>`,
  ],
];
const waves = `<svg viewBox="0 0 560 370" preserveAspectRatio="none" class="silk" aria-hidden="true"><defs><linearGradient id="stroke"><stop stop-color="#ff7966"/><stop offset=".48" stop-color="#ffdfad"/><stop offset="1" stop-color="#ff9a94"/></linearGradient></defs><g stroke="url(#stroke)" fill="none">${Array.from({ length: 42 }, (_, i) => `<path d="M-50 ${100 + i * 5} C 120 ${-160 + i * 13}, 290 ${570 - i * 11}, 605 ${40 + i * 6}"/>`).join('')}</g></svg>`;
const logo =
  '<div class="wordmark"><img src="./apple-touch-icon.png" width="38" height="38" alt="">FORMA</div>';
const actions =
  '<button class="hot" data-go="login">Войти</button><button class="soft" data-go="signup">Зарегистрироваться</button>';
let page,
  slide = 0,
  client,
  busy = false,
  touch;
const cloud = () =>
  (client ??= import('./cloud.js?v=181')
    .then((m) => m.connect(localStorage))
    .catch((e) => {
      client = null;
      throw e;
    }));
function paint(body, visual = '', back = 'home') {
  root.innerHTML = `<div class="entry-shell"><div class="entry-head">${logo}${page === 'home' ? '' : `<button data-go="${back}" aria-label="На главную" class="x">×</button>`}</div>
 <div class="entry-space"><div class="cover">${waves}${visual || '<div class="signature" aria-hidden="true">F.</div>'}</div><div class="intro">${body}</div></div></div>`;
  window.scrollTo(0, 0);
  root.querySelector('h1')?.focus({ preventScroll: true });
}
const title = (t) => `<h1 tabindex="-1">${t}</h1>`;
function show(where) {
  page = where;
  if (page === 'home') {
    paint(`${title('Твоя форма.<br>Твой ритм.')}<p>Планируй тренировки, собирай меню на неделю и следи за прогрессом.</p>
 <div class="entry-choices">${actions}<button data-go="tour" class="plain"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path fill="currentColor" stroke="none" d="M10 7v10l7-5z"/></svg>Предпросмотр</button></div>`);
  } else if (page === 'tour') {
    const [label, heading, description, card] = slides[slide];
    paint(
      `<div class="step"><b>0${slide + 1} / 04</b> · ${label}</div>${title(heading)}<p>${description}</p>
   <div class="tour-nav"><button data-go="prev" class="soft" aria-label="Назад">←</button>
   ${slide === slides.length - 1 ? '<button data-go="signup" class="hot">Зарегистрироваться</button>' : '<button data-go="next" class="hot">Дальше <span aria-hidden="true">→</span></button>'}</div>
   <button class="plain" data-go="login">Уже есть аккаунт? Войти</button>`,
      `<div class="example" aria-hidden="true">${card}</div><small class="eg">Пример дневника</small>`,
    );
  } else if (page === 'login' || page === 'signup') {
    const signup = page === 'signup';
    paint(`${title(signup ? 'Регистрация' : 'Вход')}<p>${signup ? 'С аккаунтом твои записи доступны на телефоне и компьютере.' : 'Введи почту и пароль от FORMA.'}</p>
  <div id="auth-slot" role="status">${signup ? 'Проверяем доступность регистрации…' : ''}</div>
  <button class="plain" data-go="${signup ? 'login' : 'signup'}">${signup ? 'Уже есть аккаунт? Войти' : 'Зарегистрироваться'}</button>
  <button class="plain" data-go="tour">Предпросмотр</button>`);
    const slot = root.querySelector('#auth-slot');
    if (signup) checkRegistration(slot);
    else fields(slot, false);
  } else if (page === 'mail') {
    paint(
      `${title('Проверь почту')}<p>Для нового адреса придёт письмо со ссылкой. Подтверди почту, затем войди в FORMA. Если аккаунт уже есть, сразу переходи ко входу.</p><button class="hot" data-go="login">Войти</button>`,
    );
  }
  root.dataset.page = page;
}
function fields(slot, signup, immediate = false) {
  const pw = signup ? 'new-password' : 'current-password';
  const pass = (name, label) =>
    `<label>${label}<input type="password" name="${name}" autocomplete="${pw}" required ${signup ? 'minlength="10"' : ''}></label>`;
  slot.innerHTML = `<form method="post" id="entry-form">
 ${signup && immediate ? '<small>Вход сразу после регистрации. Проверь адрес и сохрани пароль. Восстановление по почте пока недоступно.</small>' : ''}
 <label>Электронная почта<input type="email" name="email" autocomplete="username" autocapitalize="off" spellcheck="false" required></label>
 ${pass('password', signup ? 'Пароль · от 10 символов' : 'Пароль')}
 ${signup ? pass('repeat', 'Повтори пароль') : ''}
 <label class="tick"><input type="checkbox" name="visible">Показать пароль</label>
 ${signup ? '<small>После входа профиль, тренировки, вес и питание будут храниться в Supabase.</small>' : '<label class="tick" hidden><input type="checkbox" name="copy">Скопировать прежний дневник из этого браузера, если облако пустое</label>'}
 <button type="submit" class="hot">${signup ? 'Создать аккаунт' : 'Войти'}</button>
 <div id="cloud-message" role="status"></div></form>`;
  const form = slot.querySelector('form');
  const f = form.elements;
  if (!signup) {
    try {
      f.copy.parentElement.hidden = !(
        localStorage.getItem('forma-local-wellness-v1') || localStorage.getItem('forma-portfolio-demo-v1')
      );
    } catch {}
  }
  f.visible.onchange = () => {
    for (const input of [f.password, f.repeat])
      if (input) input.type = f.visible.checked ? 'text' : 'password';
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const note = form.querySelector('#cloud-message');
    if (signup && f.password.value !== f.repeat.value) {
      note.textContent = 'Пароли не совпадают.';
      f.repeat.focus();
      return;
    }
    const values = { email: f.email.value, password: f.password.value, copy: f.copy?.checked ? 'on' : '' };
    busy = true;
    f.visible.checked = false;
    f.visible.onchange();
    const submit = form.querySelector('button[type=submit]');
    const label = submit.textContent;
    submit.textContent = signup ? 'Создаём аккаунт…' : 'Входим…';
    root.querySelectorAll('button').forEach((b) => (b.disabled = true));
    try {
      const account = await cloud();
      if (account.signedIn) {
        location.reload();
        return;
      }
      const result = await account.login(values, signup);
      if (result === 'check-email') show('mail');
    } catch {
      note.textContent = 'Не удалось войти. Проверь интернет и доступ браузера к хранилищу.';
    } finally {
      busy = false;
      submit.textContent = label;
      root.querySelectorAll('button').forEach((b) => (b.disabled = false));
    }
  };
}
async function checkRegistration(slot) {
  try {
    const r = await fetch(config.url + '/auth/v1/settings', {
      headers: { apikey: config.key },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) throw Error();
    const cfg = await r.json();
    if (!slot.isConnected) return;
    if (cfg.disable_signup !== false || !cfg.external?.email) {
      slot.innerHTML =
        '<div class="closed"><b>Регистрация пока закрыта</b><p>Посмотри, как устроен дневник. Если у тебя уже есть аккаунт, войди по почте.</p></div>';
      return;
    }
    fields(slot, true, cfg.mailer_autoconfirm === true);
  } catch {
    slot.innerHTML =
      'Не удалось проверить доступность регистрации.<button class="soft" data-go="signup">Повторить</button>';
  }
}
function move(step) {
  if (page !== 'tour') return;
  if (slide + step < 0) return show('home');
  if (slide + step >= slides.length) return;
  slide += step;
  show('tour');
}
root.onclick = (e) => {
  const go = e.target.closest('[data-go]')?.dataset.go;
  if (!go || busy) return;
  if (go === 'prev' || go === 'next') return move(go === 'next' ? 1 : -1);
  slide = 0;
  show(go);
};
root.addEventListener('keydown', (e) => {
  if (busy) return;
  if (e.key === 'Escape') show('home');
  if (e.key === 'ArrowRight') move(1);
  if (e.key === 'ArrowLeft') move(-1);
});
root.addEventListener(
  'touchstart',
  (e) => {
    touch = e.touches.length === 1 ? e.touches[0] : null;
  },
  { passive: true },
);
root.addEventListener(
  'touchend',
  (e) => {
    if (page !== 'tour' || !touch) return;
    const x = e.changedTouches[0].clientX - touch.clientX,
      y = e.changedTouches[0].clientY - touch.clientY;
    touch = null;
    if (Math.abs(x) > 55 && Math.abs(x) > Math.abs(y) * 1.5) move(x < 0 ? 1 : -1);
  },
  { passive: true },
);
async function boot() {
  const fragment = new URLSearchParams(location.hash.slice(1));
  const confirmation = fragment.has('access_token') || fragment.has('error');
  if (confirmation) history.replaceState(null, '', location.pathname);
  try {
    if (sessionStorage.getItem('forma-auth')) {
      const account = await cloud();
      if (account.signedIn) {
        const { start } = await import('./app.js?v=181');
        document.body.classList.remove('locked');
        start(account);
        root.remove();
        return;
      }
    }
  } catch {
    document.body.classList.add('locked');
    show('home');
    root.querySelector('p').textContent = 'Не удалось открыть сессию. Обнови страницу или войди ещё раз.';
    return;
  }
  show(confirmation ? 'login' : 'home');
  if (confirmation)
    root.querySelector('#cloud-message').textContent = fragment.has('error')
      ? 'Ссылка недействительна или устарела.'
      : 'Почта подтверждена. Теперь войди в аккаунт.';
}
boot();
