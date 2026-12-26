import config from './cloud-settings.js?v=172';
import { KEY, load } from './journal.js?v=16';
import { WELLNESS_KEY, readWellness } from './wellness.js?v=17';
const keys = [KEY, WELLNESS_KEY];

export function validateData(payload) {
  if (payload?.version !== 1 || !keys.every((k) => payload[k] === null || typeof payload[k] === 'string'))
    throw Error('Неизвестный формат дневника');
  const storage = { getItem: (k) => payload[k] };
  if (load(storage).warning || readWellness(storage).readError) throw Error('Повреждённые данные дневника');
  return payload;
}
function snapshot(storage) {
  return validateData({ version: 1, ...Object.fromEntries(keys.map((k) => [k, storage.getItem(k)])) });
}
export async function exchange(client, uid, version, payload) {
  const db = client.from('forma_diaries');
  const query =
    version === 0
      ? db.insert({ user_id: uid, revision: 1, payload })
      : db
          .update({ payload, revision: version + 1 })
          .eq('user_id', uid)
          .eq('revision', version);
  const { data, error } = await query.select('revision').maybeSingle();
  if (error && error.code !== '23505') throw error;
  return data?.revision ?? null;
}
export async function connect(store, env = config) {
  const guest = {
    storage: store,
    html: () =>
      '<section id="account" class="panel"><h2>Профиль на устройстве</h2><p class="sub">Данные хранятся в этом браузере. Облачный вход пока не подключён.</p></section>',
  };
  if (!env) return guest;
  const { createClient } = await import('./vendor/supabase.js');
  const client = createClient(env.url, env.key, {
    auth: {
      storage: sessionStorage,
      storageKey: 'forma-auth',
      detectSessionInUrl: false,
      autoRefreshToken: true,
      persistSession: true,
    },
  });
  const {
    data: { session },
  } = await client.auth.getSession();
  const uid = session?.user.id;
  let busy = false,
    timer,
    conflict = false,
    cache,
    status = '';
  const cacheKey = 'forma-session-' + uid;
  const message = (text, alert = false) => {
    status = text;
    const el = document.querySelector('#cloud-message');
    if (el) el.textContent = text;
    else if (alert) document.dispatchEvent(new CustomEvent('forma-sync-alert', { detail: text }));
  };
  const notice = () => '<p role="status" id="cloud-message" class="sub">' + status + '</p>';
  async function guard(fn) {
    if (busy) return;
    busy = true;
    try {
      await fn();
    } catch {
      message(
        cache?.dirty
          ? 'Не отправлено в облако. Не закрывай вкладку. Повтори синхронизацию в профиле.'
          : 'Не удалось подключиться. Проверь интернет и доступ.',
        true,
      );
    } finally {
      busy = false;
    }
  }
  const reload = () => location.reload();
  async function login(form) {
    await guard(async () => {
      message('Проверяем доступ…');
      const { data, error } = await client.auth.signInWithPassword({
        email: String(form.email).trim(),
        password: form.password,
      });
      if (error) {
        message(
          error.status === 429
            ? 'Слишком много попыток. Попробуй позже.'
            : error.status >= 500 || !error.status
              ? 'Нет связи с сервером. Попробуй ещё раз.'
              : 'Не удалось войти. Проверь адрес и пароль.',
        );
        return;
      }
      try {
        const id = data.user.id;
        const { data: member, error: err } = await client
          .from('forma_members')
          .select('user_id')
          .eq('user_id', id)
          .maybeSingle();
        if (err) throw err;
        if (!member) {
          await client.auth.signOut({ scope: 'local' });
          message('Доступ пока не открыт. Обратись к разработчику.');
          return;
        }
        const row = await remote(id);
        const k = 'forma-session-' + id;
        if (!sessionStorage.getItem(k)) {
          const copy = !row && form.copy === 'on';
          const payload = row
            ? validateData(row.payload)
            : copy
              ? snapshot(store)
              : { version: 1, [KEY]: null, [WELLNESS_KEY]: null };
          sessionStorage.setItem(k, JSON.stringify({ payload, revision: row?.revision || 0, dirty: copy }));
        }
        reload();
      } catch (err) {
        await client.auth.signOut({ scope: 'local' });
        throw err;
      }
    });
  }
  async function remote(id) {
    const { data, error } = await client
      .from('forma_diaries')
      .select('revision,payload')
      .eq('user_id', id)
      .maybeSingle();
    if (error) throw error;
    return data;
  }
  if (!uid)
    return {
      storage: store,
      login,
      html: () => `<section class="panel" id="account"><h2>Вход по приглашению</h2>
 <p class="sub">Гостевые записи остаются в браузере. После входа профиль, вес, питание и тренировки синхронизируются через Supabase.</p>
 <form data-form="login" method="post"><label>Электронная почта<input type="email" name="email" autocomplete="username" required></label>
 <label>Пароль<input type="password" name="password" autocomplete="current-password" required></label>
 <label class="choice"><input type="checkbox" name="copy">Скопировать гостевой дневник, если облако пустое</label>
 <button class="primary">Войти</button></form>${notice()}</section>`,
    };
  const persist = (next) => {
    sessionStorage.setItem(cacheKey, JSON.stringify(next));
    cache = next;
  };
  const cached = sessionStorage.getItem(cacheKey);
  if (!cached) {
    await client.auth.signOut({ scope: 'local' });
    return connect(store, env);
  }
  cache = JSON.parse(cached);
  validateData(cache.payload);
  function queue() {
    clearTimeout(timer);
    timer = setTimeout(sync, 550);
  }
  function collision() {
    conflict = true;
    message('Есть изменения на другом устройстве. Выбери версию в профиле.', true);
    document.querySelector('#resolve')?.removeAttribute('hidden');
  }
  async function sync() {
    if (busy) {
      queue();
      return;
    }
    if (conflict) return;
    await guard(async () => {
      message('Синхронизация…');
      const {
        data: { user },
        error,
      } = await client.auth.getUser();
      if (error || user?.id !== uid) throw Error();
      if (cache.dirty) {
        const prev = cache;
        const revision = await exchange(client, uid, prev.revision, prev.payload);
        if (!revision) {
          collision();
          return;
        }
        persist({ ...cache, revision, dirty: prev !== cache });
        if (cache.dirty) {
          queue();
          return;
        }
      } else {
        const row = await remote(uid);
        if (!row && cache.revision > 0) throw Error();
        if (cache.dirty) {
          queue();
          return;
        }
        if (row && row.revision !== cache.revision) {
          message('На другом устройстве есть обновления. Открой профиль, чтобы загрузить их.', true);
          document.querySelector('#resolve')?.removeAttribute('hidden');
          conflict = true;
          return;
        }
      }
      message(
        'Синхронизировано · ' +
          new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
      );
    });
  }
  async function action(a) {
    if (a === 'sync') {
      await sync();
      return;
    }
    if (a === 'logout') {
      if (busy) return;
      if (cache.dirty && !confirm('Несохранённые в облаке изменения будут потеряны. Выйти?')) return;
      clearTimeout(timer);
      await guard(async () => {
        await client.auth.signOut({ scope: 'local' });
        sessionStorage.removeItem(cacheKey);
        sessionStorage.removeItem('forma-auth');
        reload();
      });
      return;
    }
    if (
      !['pull', 'push'].includes(a) ||
      !confirm(
        a === 'pull'
          ? 'Заменить дневник в этой вкладке версией из облака?'
          : 'Перезаписать облачный дневник версией этой вкладки?',
      )
    )
      return;
    await guard(async () => {
      const before = cache,
        row = await remote(uid);
      if (before !== cache) {
        collision();
        return;
      }
      if (!row) throw Error();
      if (a === 'pull') {
        persist({ payload: validateData(row.payload), revision: row.revision, dirty: false });
        reload();
      } else {
        persist({ ...cache, revision: row.revision, dirty: true });
        conflict = false;
        document.querySelector('#resolve')?.setAttribute('hidden', '');
        queue();
      }
    });
  }
  window.addEventListener('online', sync);
  window.addEventListener('focus', () => {
    if (!busy) queue();
  });
  window.addEventListener('beforeunload', (event) => {
    if (cache.dirty) {
      event.preventDefault();
      event.returnValue = true;
    }
  });
  queue();
  return {
    signedIn: true,
    storage: {
      getItem: (k) => cache.payload[k] ?? null,
      setItem: (k, value) => {
        persist({ ...cache, payload: { ...cache.payload, [k]: value }, dirty: true });
        if (!conflict) {
          message('Ожидает отправки');
          queue();
        }
      },
    },
    action,
    html: () => `<section class="panel" id="account"><h2>Облачный дневник</h2>${notice()}
 <p class="sub">До отправки изменения хранятся в этой вкладке. Проверь статус перед её закрытием.</p>
 <div id="resolve" ${conflict ? '' : 'hidden'}><button class="secondary wide" data-account="pull">Загрузить из облака</button>
 <button class="secondary wide" data-account="push">Оставить эту версию</button></div>
 <button class="secondary wide" data-account="sync">Синхронизировать</button>
 <button class="text-btn" data-account="logout">Выйти</button></section>`,
  };
}
