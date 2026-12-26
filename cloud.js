import config from './cloud-settings.js?v=172';
import { KEY, load } from './journal.js?v=181';
import { WELLNESS_KEY, readWellness } from './wellness.js?v=183';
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
// Compare by storage key. JSONB can change the order of object fields.
export function sameDiary(a, b) {
  return a?.version === 1 && b?.version === 1 && keys.every((k) => Object.hasOwn(a, k) && a[k] === b[k]);
}
export function readCache(raw) {
  const value = JSON.parse(raw);
  if (!Number.isSafeInteger(value?.revision) || value.revision < 0 || typeof value.dirty !== 'boolean')
    throw Error('Неверная версия');
  validateData(value.payload);
  return value;
}
export async function connect(store, env = config) {
  if (!env) throw Error('Нет подключения');
  const { createClient } = await import('./vendor/supabase.js');
  const client = createClient(env.url, env.key, {
    global: {
      fetch: (input, options = {}) => {
        const controller = new AbortController();
        const cancel = () => controller.abort();
        const timeout = setTimeout(cancel, 16000);
        if (options.signal?.aborted) cancel();
        options.signal?.addEventListener('abort', cancel, { once: true });
        return fetch(input, { ...options, signal: controller.signal }).finally(() => {
          clearTimeout(timeout);
          options.signal?.removeEventListener('abort', cancel);
        });
      },
    },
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
    offeredRevision,
    retry = 0,
    closing = false,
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
  async function guard(fn, auto = false) {
    if (busy) return;
    busy = true;
    try {
      return await fn();
    } catch {
      if (auto && cache?.dirty && !conflict && !closing && retry < 3) {
        queue([2500, 7500, 20000][retry++]);
        message('Нет связи. Повторим отправку автоматически. Не закрывай вкладку.', retry === 1);
        return;
      }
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
  async function login(form, signup = false) {
    return guard(async () => {
      message(signup ? 'Создаём аккаунт…' : 'Проверяем доступ…');
      const credentials = {
        email: String(form.email).trim(),
        password: form.password,
      };
      const { data, error } = signup
        ? await client.auth.signUp({
            ...credentials,
            options: { emailRedirectTo: new URL('./', location.href).href },
          })
        : await client.auth.signInWithPassword(credentials);
      if (error) {
        const explanations = {
          signup_disabled: 'Регистрация пока закрыта.',
          email_not_confirmed: 'Подтверди почту по ссылке из письма.',
          email_address_not_authorized: 'Отправка писем на этот адрес пока недоступна.',
          user_already_exists: 'Если у тебя уже есть аккаунт, выбери «Войти».',
          weak_password: 'Выбери более сложный пароль.',
          email_address_invalid: 'Проверь адрес почты.',
        };
        if (Object.hasOwn(explanations, error.code)) return message(explanations[error.code]);
        if (signup && error.status !== 429)
          return message('Не удалось создать аккаунт. Проверь почту и повтори позже.');
        message(
          error.status === 429
            ? 'Слишком много попыток. Попробуй позже.'
            : error.status >= 500 || !error.status
              ? 'Нет связи с сервером. Попробуй ещё раз.'
              : 'Не удалось войти. Проверь адрес и пароль.',
        );
        return;
      }
      if (signup && !data.session) {
        return 'check-email';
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
          message('Вход подтверждён, но дневник пока недоступен. Попробуй позже.');
          return;
        }
        const row = await remote(id);
        const k = 'forma-session-' + id;
        const previous = sessionStorage.getItem(k);
        let pending;
        if (previous) {
          try {
            pending = readCache(previous).dirty;
          } catch {
            message('Повреждена копия во вкладке. Попробуй войти в новой вкладке.');
            await client.auth.signOut({ scope: 'local' });
            return;
          }
        }
        if (!pending) {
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
  if (!uid) return { login };
  const persist = (next) => {
    sessionStorage.setItem(cacheKey, JSON.stringify(next));
    cache = next;
  };
  const cached = sessionStorage.getItem(cacheKey);
  try {
    cache = readCache(cached);
  } catch {
    // An interrupted login may leave a session without a usable cache.
    // Recover only from the owner's row, never from a guest or empty diary.
    const {
      data: { user },
      error,
    } = await client.auth.getUser();
    if (error || user?.id !== uid) throw Error();
    const row = await remote(uid);
    if (!row && cached) throw Error();
    if (cached) sessionStorage.setItem(cacheKey + '-damaged', cached);
    persist({
      payload: row ? validateData(row.payload) : { version: 1, [KEY]: null, [WELLNESS_KEY]: null },
      revision: row?.revision || 0,
      dirty: false,
    });
  }
  function queue(delay = 550) {
    clearTimeout(timer);
    if (!closing && !conflict) timer = setTimeout(sync, delay);
  }
  function collision(row, changed = false) {
    conflict = true;
    offeredRevision = row?.revision;
    message(
      changed
        ? 'Облако снова изменилось. Ничего не перезаписано. Выбери версию ещё раз.'
        : cache.dirty
          ? 'Есть изменения на другом устройстве. Выбери версию в профиле.'
          : 'Есть новые записи. Загрузи их в профиле.',
      true,
    );
    document.querySelector('#resolve')?.removeAttribute('hidden');
    const push = document.querySelector('[data-account="push"]');
    if (push) push.hidden = !cache.dirty;
  }
  async function sync() {
    if (closing) return;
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
      if (error?.status === 401 || error?.name === 'AuthSessionMissingError') {
        message('Сессия истекла. Обнови страницу и войди снова в этой вкладке.', true);
        sessionStorage.removeItem('forma-auth');
        clearTimeout(timer);
        return;
      }
      if (error || user?.id !== uid) throw Error();
      if (cache.dirty) {
        const prev = cache;
        let revision = await exchange(client, uid, prev.revision, prev.payload);
        if (!revision) {
          const row = await remote(uid);
          if (!row) throw Error();
          if (!sameDiary(row.payload, prev.payload)) {
            collision(row);
            return;
          }
          revision = row.revision;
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
          if (!sameDiary(row.payload, cache.payload)) {
            collision(row);
            return;
          }
          persist({ ...cache, revision: row.revision });
        }
      }
      retry = 0;
      message(
        'Синхронизировано · ' +
          new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
      );
    }, true);
  }
  async function action(a) {
    if (busy) {
      message('Идёт синхронизация. Попробуй ещё раз через несколько секунд.');
      return;
    }
    if (a === 'sync') {
      if (conflict) {
        message('Сначала выбери версию дневника.');
        return;
      }
      retry = 0;
      await sync();
      return;
    }
    if (a === 'logout') {
      if (busy) return;
      if (cache.dirty && !confirm('Несохранённые в облаке изменения будут потеряны. Выйти?')) return;
      closing = true;
      clearTimeout(timer);
      await guard(async () => {
        try {
          await client.auth.signOut({ scope: 'local' });
        } finally {
          sessionStorage.removeItem(cacheKey);
          sessionStorage.removeItem(cacheKey + '-damaged');
          sessionStorage.removeItem('forma-auth');
          cache.dirty = false;
          reload();
        }
      });
      return;
    }
    if (
      !conflict ||
      (a === 'push' && !cache.dirty) ||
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
      if (before !== cache || row?.revision !== offeredRevision) {
        collision(row, true);
        return;
      }
      if (!row) throw Error();
      validateData(row.payload);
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
  window.addEventListener('online', () => {
    retry = 0;
    queue(0);
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) queue(100);
  });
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
        if (closing) throw Error('Выход из аккаунта');
        const payload = { ...cache.payload, [k]: value };
        if (new TextEncoder().encode(JSON.stringify(payload)).length > 2999900)
          throw Error('Дневник достиг лимита облачного хранилища.');
        persist({ ...cache, payload, dirty: true });
        retry = 0;
        if (conflict) document.querySelector('[data-account="push"]')?.removeAttribute('hidden');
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
 <button class="secondary wide" data-account="push" ${cache.dirty ? '' : 'hidden'}>Оставить эту версию</button></div>
 <button class="secondary wide" data-account="sync">Синхронизировать</button>
 <button class="text-btn" data-account="logout">Выйти</button></section>`,
  };
}
