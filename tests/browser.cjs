const { chromium } = require('playwright'),
  fs = require('fs'),
  assert = require('node:assert/strict');
(async () => {
  const engine = process.argv.includes('wk') ? require('playwright').webkit : chromium;
  const browser = await engine.launch({
    executablePath: process.env.BROWSER_PATH || engine.executablePath(),
    headless: true,
  });
  try {
    const user = {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'demo@example.test',
      aud: 'authenticated',
      role: 'authenticated',
      app_metadata: {},
      user_metadata: {},
    };
    const session = {
      access_token: 'test-session',
      refresh_token: 'test-refresh',
      token_type: 'bearer',
      expires_in: 3600,
      user,
    };
    let offline = false,
      lose = false,
      expired = false,
      deny = false,
      slow = false,
      invalid = false;
    let direct = true,
      row = null,
      closed = false,
      requests = 0,
      errors = [];
    const create = async (width = 393) => {
      const p = await browser.newPage({
        viewport: { width: width, height: 852 },
        isMobile: true,
        hasTouch: true,
        timezoneId: 'Europe/Moscow',
        reducedMotion: 'reduce',
      });
      p.setDefaultTimeout(9000);
      p.on('pageerror', (e) => {
        errors.push(e.message);
        console.log('pageerror', e.message);
      });
      await p.route('**/*', async (r) => {
        const req = r.request(),
          url = new URL(req.url()),
          path = url.pathname,
          method = req.method();
        if (url.hostname === 'forma.test') {
          const file = path.slice(1) || 'index.html';
          if (!/^[a-zA-Z0-9._/-]+$/.test(file) || !fs.existsSync(file)) return r.abort();
          return r.fulfill({ path: file });
        }
        const headers = {
          'Access-Control-Allow-Origin': 'https://forma.test',
          'Access-Control-Allow-Headers': '*',
          'Access-Control-Allow-Methods': 'POST,GET,PATCH,OPTIONS',
          'Content-Type': 'application/json',
        };
        const answer = (data, status = 200) => r.fulfill({ headers, status, body: JSON.stringify(data) });
        if (method === 'OPTIONS') return answer({});
        requests++;
        if (path.endsWith('/settings'))
          return answer({ disable_signup: closed, mailer_autoconfirm: direct, external: { email: true } });
        if (path.endsWith('/signup')) return answer(direct ? session : user);
        if (path.endsWith('/token'))
          return invalid ? answer({ message: 'Invalid login credentials' }, 400) : answer(session);
        if (path.endsWith('/user')) return expired ? answer({ message: 'expired' }, 401) : answer(user);
        if (path.endsWith('/logout')) return answer({});
        if (path.endsWith('/forma_members')) return answer(deny ? [] : [{ user_id: user.id }]);
        if (path.endsWith('/forma_diaries')) {
          if (method === 'GET') return answer(row ? [row] : []);
          if (offline) return r.abort();
          if (slow) await new Promise((resolve) => setTimeout(resolve, 900));
          let data = req.postDataJSON();
          if (method === 'POST' && row) return answer({ code: '23505' }, 409);
          if (method === 'PATCH' && url.searchParams.get('revision') !== 'eq.' + row.revision)
            return answer([]);
          row = { ...row, ...data };
          if (lose) {
            lose = false;
            return r.abort();
          }
          return answer([{ revision: row.revision }]);
        }
        return answer({}, 404);
      });
      await p.goto('https://forma.test/');
      return p;
    };
    async function login(p, copy) {
      await p.click('[data-go=login]');
      await p.fill('[name=email]', user.email);
      await p.fill('[name=password]', 'not-a-real-password');
      if (copy) await p.check('[name=copy]');
      await p.click('[type=submit]');
      await p.waitForSelector('#water');
      await p.waitForTimeout(1400);
    }
    const key = 'forma-session-' + user.id;
    async function until(fn) {
      for (let i = 0; i < 110; i++) {
        if (await fn()) return;
        await new Promise((r) => setTimeout(r, 100));
      }
      throw Error('Timeout ' + fn);
    }
    const dirty = (p) => p.evaluate((k) => JSON.parse(sessionStorage.getItem(k))?.dirty, key);
    const water = () => Object.values(JSON.parse(row.payload['forma-local-wellness-v1']).water).at(-1);
    const drink = (p) => p.click('[data-action=drink]');
    const profile = (p) => p.click('.actions [data-nav=profile]');
    const msg = async (p, t) =>
      until(async () => (await p.locator('#cloud-message').innerText()).includes(t));
    const a = await create(320);
    await a.click('[data-go=tour]');
    for (let i = 0; i < 4; i++) {
      assert.equal(await a.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
      if (i < 3) await a.click('[data-go=next]');
    }
    assert.equal(requests, 0);
    assert.deepEqual(await a.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0]);
    closed = true;
    await a.click('[data-go=signup]');
    await a.waitForSelector('.closed');
    closed = false;
    await a.click('[data-go=login]');
    await a.fill('[name=email]', user.email);
    await a.fill('[name=password]', 'testing-password');
    invalid = true;
    await a.click('[type=submit]');
    await msg(a, 'Не удалось войти');
    invalid = false;
    deny = true;
    await a.click('[type=submit]');
    await msg(a, 'дневник пока недоступен');
    deny = false;
    await a.click('[data-go=signup]');
    await a.waitForSelector('[name=repeat]');
    assert.match(await a.locator('#entry-form').innerText(), /сразу после регистрации/);
    await a.fill('[name=email]', user.email);
    await a.fill('[name=password]', 'testing-password');
    await a.fill('[name=repeat]', 'incorrectvalue');
    await a.click('[type=submit]');
    await msg(a, 'не совпадают');
    await a.fill('[name=repeat]', 'testing-password');
    await a.click('[type=submit]');
    await a.waitForSelector('#water');
    console.log('preview, login errors, direct signup OK');
    lose = true;
    await drink(a);
    await until(() => row && !lose);
    await until(async () => !(await dirty(a)));
    assert.equal(row.revision, 1);
    assert.equal(water(), 1);
    console.log('lost reply OK');
    offline = true;
    await drink(a);
    await a.waitForTimeout(1100);
    assert.equal(await dirty(a), true);
    assert.equal(water(), 1);
    offline = false;
    await a.evaluate(() => window.dispatchEvent(new Event('online')));
    await until(async () => water() === 2 && !(await dirty(a)));
    console.log('offline queue OK');
    slow = true;
    await drink(a);
    await a.waitForTimeout(750);
    await drink(a);
    await until(async () => water() === 4 && !(await dirty(a)));
    slow = false;
    console.log('in-flight edits OK');
    const b = await create();
    await login(b, false);
    assert.match(await b.locator('#water').innerText(), /1.000 мл|1000 мл/);
    await drink(b);
    await until(() => water() === 5);
    await drink(a);
    await drink(a);
    await profile(a);
    await a.waitForSelector('[data-account=push]');
    assert.equal(water(), 5);
    await drink(b);
    await drink(b);
    await until(() => water() === 7);
    a.on('dialog', (d) => d.accept());
    await a.click('[data-account=push]');
    await msg(a, 'снова изменилось');
    assert.equal(water(), 7);
    await a.click('[data-account=pull]');
    await a.waitForSelector('#water');
    assert.match(await a.locator('#water').innerText(), /1.750 мл|1750 мл/);
    console.log('conflict and reload OK');
    await a.evaluate((k) => sessionStorage.setItem(k, 'bad json'), key);
    await a.reload();
    await a.waitForSelector('#water');
    assert.equal(water(), 7);
    assert.equal(await dirty(a), false);
    await profile(a);
    await msg(a, 'Синхронизировано');
    expired = true;
    await a.click('[data-account=sync]');
    await msg(a, 'Сессия истекла');
    expired = false;
    await a.reload();
    await login(a, false);
    await profile(a);
    await a.click('[data-account=logout]');
    await a.waitForSelector('[data-go=login]');
    assert.equal(await a.evaluate((k) => sessionStorage.getItem(k), key), null);
    assert.deepEqual(errors, []);
    console.log('corrupt cache, expired session, logout OK');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
