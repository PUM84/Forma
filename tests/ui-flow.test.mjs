import test from 'node:test';
import assert from 'node:assert/strict';
import { KEY } from '../journal.js';
test('UI event handlers save, edit, complete and reload a workout using fake DOM and storage', async () => {
  const nodes = new Map(),
    storage = new Map(),
    handlers = {};
  const el = () => ({
    dataset: {},
    innerHTML: '',
    textContent: '',
    open: false,
    value: '',
    setAttribute() {},
    removeAttribute() {},
    showModal() {
      this.open = true;
    },
    close() {
      this.open = false;
    },
    querySelector() {
      return null;
    },
  });
  const node = (q) => {
    if (!nodes.has(q)) nodes.set(q, el());
    return nodes.get(q);
  };
  globalThis.document = {
    documentElement: { dataset: {} },
    querySelector: node,
    querySelectorAll: () => [],
    addEventListener: (k, fn) => (handlers[k] = fn),
  };
  globalThis.window = { scrollTo() {} };
  globalThis.localStorage = { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) };
  globalThis.confirm = () => true;
  const Native = globalThis.FormData;
  globalThis.FormData = class {
    constructor(form) {
      this.values = form.values;
    }
    *[Symbol.iterator]() {
      yield* Object.entries(this.values);
    }
  };
  const click = (dataset = {}, id = '') => handlers.click({ target: { closest: () => ({ dataset, id }) } });
  const submit = (values, index = '') =>
    handlers.submit({
      target: { dataset: { form: 'set', id: 'press', index }, values },
      preventDefault() {},
    });
  const view = () => node('#view').innerHTML;
  try {
    (await import('../app.js?mock=1')).start({ storage: localStorage, signedIn: true, html: () => '' });
    assert.match(view(), /Твоя форма/);
    click({ nav: 'workout' });
    node('#exercise-select').value = 'press';
    click({ action: 'add-ex' });
    assert.match(view(), /Жим штанги лёжа/);
    submit({ reps: '10', kg: '42', intensity: 'moderate' });
    assert.match(view(), /42 кг/);
    (await import('../app.js?mock=2')).start({ storage: localStorage, signedIn: true, html: () => '' });
    click({ nav: 'workout' });
    assert.match(view(), /42 кг/);
    click({ action: 'edit-set', id: 'press', index: '0' });
    submit({ reps: '10', kg: '45', intensity: 'moderate' }, '0');
    assert.match(view(), /45 кг/);
    click({ action: 'finish' });
    let state = JSON.parse(storage.get(KEY));
    assert.equal(state.history.length, 1);
    assert.equal(state.history.at(-1).exercises[0].sets[0].kg, 45);
    assert.ok(node('#detail').open);
    click({}, 'close-detail');
    (await import('../app.js?mock=3')).start({ storage: localStorage, signedIn: true, html: () => '' });
    click({ nav: 'workout' });
    assert.match(view(), /Сохранено/);
    click({ nav: 'history' });
    assert.match(view(), /Смешанная/);
    click({ action: 'detail', id: state.history.at(-1).id });
    assert.match(node('#detail-content').innerHTML, /45 кг/);
    click({}, 'close-detail');
    click({ nav: 'catalog' });
    assert.match(view(), /68 упражнений/);
    node('#search').value = 'плавание';
    handlers.input({ target: { id: 'search', value: 'плавание' } });
    assert.match(node('#catalog-list').innerHTML, /Плавание/);
    assert.doesNotMatch(node('#catalog-list').innerHTML, /Жим штанги/);
    click({ nav: 'history' });
    click({ action: 'reset' });
    state = JSON.parse(storage.get(KEY));
    assert.equal(state.history.length, 0);
    click({}, 'theme');
    assert.equal(document.documentElement.dataset.theme, 'dark');
  } finally {
    globalThis.FormData = Native;
  }
});
