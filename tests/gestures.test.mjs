import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setupGestures } from '../gestures.js';

function device(maxTouchPoints = 5, values = new Map(), coarse = false) {
  const handlers = {};
  const root = { dataset: {} };
  const doc = {
    documentElement: root,
    defaultView: { navigator: { maxTouchPoints }, matchMedia: () => ({ matches: coarse }) },
    addEventListener(type, handler, options) {
      assert.equal(options.passive, false);
      handlers[type] = handler;
    },
  };
  const controls = setupGestures(doc, {
    getItem: (key) => values.get(key),
    setItem: (key, value) => values.set(key, value),
  });
  const blocked = (type, count, cancelable = true) => {
    let prevented = false;
    handlers[type]({
      touches: count == null ? undefined : Array(count),
      cancelable,
      preventDefault() {
        prevented = true;
      },
    });
    return prevented;
  };
  return { controls, blocked, root };
}

test('двумя пальцами масштаб заблокирован, одним можно прокручивать', () => {
  const { root, blocked } = device();
  assert.equal(root.dataset.pinch, 'lock');
  assert.equal(blocked('touchstart', 1), false);
  assert.equal(blocked('touchstart', 2), true);
  assert.equal(blocked('gesturestart'), true);
  assert.equal(blocked('gesturechange'), true);
  assert.equal(blocked('gesturechange', null, false), false);
  assert.equal(device(0).blocked('gesturestart'), false);
});

test('выбор масштаба действует сразу и сохраняется в этом браузере', () => {
  const values = new Map();
  const phone = device(5, values);
  phone.controls.setAllowed(true);
  assert.equal(phone.root.dataset.pinch, 'allow');
  assert.equal(phone.blocked('touchstart', 2), false);
  const reopened = device(5, values);
  assert.equal(reopened.blocked('gesturestart'), false);
  assert.equal(device().blocked('gesturestart'), true);
  reopened.controls.setAllowed(false);
  assert.equal(device(5, values).blocked('touchstart', 2), true);
});

test('WebKit с сенсорным указателем и нулём точек касания', () => {
  const { blocked } = device(0, new Map(), true);
  assert.equal(blocked('gesturestart'), true);
  assert.equal(blocked('gesturechange'), true);
  assert.equal(blocked('touchstart', 1), false);
});
