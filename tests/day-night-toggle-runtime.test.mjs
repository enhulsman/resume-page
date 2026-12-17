import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inkVars, mount } from '../src/scripts/day-night/toggle/toggle.js';

const noop = () => {};

function element() {
  const style = new Map();
  return Object.assign(new EventTarget(), {
    style: {
      setProperty: (key, value) => style.set(key, value),
      getPropertyValue: (key) => style.get(key),
      removeProperty: (key) => style.delete(key),
      [Symbol.iterator]: () => style.keys(),
    },
    getBoundingClientRect: () => ({ x: 0, y: 0, width: 400, bottom: 0 }),
    clientWidth: 400, clientHeight: 150, offsetWidth: 400,
    setPointerCapture: noop, setAttribute: noop, insertBefore: noop, append: noop, remove: noop,
  });
}

function fakeGL(canvas) {
  let lost = false, restorable = false;
  const lose = () => {
    if (lost) return;
    lost = true;
    restorable = !canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  };
  const methods = ['shaderSource', 'compileShader', 'attachShader', 'bindAttribLocation', 'linkProgram',
    'bindBuffer', 'bufferData', 'enableVertexAttribArray', 'vertexAttribPointer', 'viewport', 'disable',
    'clearColor', 'clear', 'enable', 'scissor', 'useProgram'];
  return {
    ...Object.fromEntries(methods.map((name) => [name, noop])),
    createShader: () => ({}), createProgram: () => ({}), createBuffer: () => ({}),
    getShaderParameter: () => true, getProgramParameter: () => true, getUniformLocation: () => null,
    draws: 0,
    drawArrays() { this.draws++; },
    isContextLost: () => lost,
    getExtension: () => ({ loseContext: lose }),
    lose,
    tryRestore() { if (restorable) lost = false; },
  };
}

function mountToggle(t, options) {
  const contexts = [], canvases = [];
  const gl = { attempts: 0, available: true };
  const win = Object.assign(new EventTarget(), { devicePixelRatio: 1 });
  const parts = { '.dn-stage': element(), '.dn-track': element(), '.dn-knob': element() };
  const doc = Object.assign(new EventTarget(), {
    documentElement: element(),
    createElement() {
      const canvas = element();
      const ctx = {
        clearRect: noop, setTransform: noop, drawImage: noop, fillRect: noop,
        images: [],
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData(img) { this.images.push(img.data); },
      };
      canvas.getContext = (type) => {
        if (type === '2d') return ctx;
        assert.equal(type, 'webgl');
        gl.attempts++;
        if (!gl.available) return null;
        const context = fakeGL(canvas);
        contexts.push(context);
        return context;
      };
      canvases.push(canvas);
      return canvas;
    },
  });
  const pending = new Map();
  let next = 0, now = 0;
  let handle;
  t.after(() => handle?.dispose());
  for (const [key, value] of Object.entries({
    window: win, document: doc, scrollX: 0, scrollY: 0,
    matchMedia: () => Object.assign(new EventTarget(), { matches: false }),
    requestAnimationFrame(fn) { pending.set(++next, fn); return next; },
    cancelAnimationFrame(id) { pending.delete(id); },
  })) {
    const saved = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => {
      if (saved) Object.defineProperty(globalThis, key, saved);
      else delete globalThis[key];
    });
  }
  handle = mount({ dataset: {}, querySelector: (selector) => parts[selector] }, options);
  return {
    api: win.__toggle, handle, contexts, gl, win, canvases, knob: parts['.dn-knob'], stage: parts['.dn-stage'],
    frame() {
      now += 16;
      for (const [id, fn] of [...pending]) if (pending.delete(id)) fn(now);
    },
  };
}

test('A lost WebGL context cannot return alongside its replacement', (t) => {
  const { api, handle, contexts, win } = mountToggle(t);
  assert.equal(api.gl, true);
  const [old] = contexts;
  const oldDraws = old.draws;

  old.lose();
  assert.equal(api.gl, false, 'the toggle drops the lost renderer');
  win.dispatchEvent(new Event('resize'));
  assert.equal(api.gl, true);
  assert.equal(contexts.length, 2);
  assert.ok(contexts[1].draws > 0, 'the replacement paints the light');

  old.tryRestore();
  assert.equal(old.draws, oldDraws);
  assert.equal(contexts.filter((context) => !context.isContextLost()).length, 1);
  handle.release();
  assert.equal(api.gl, false);
  assert.ok(contexts.every((context) => context.isContextLost()));
});

for (const trigger of ['on return', 'after context loss']) {
  test(`Failed WebGL reacquisition ${trigger} draws the committed still once`, (t) => {
    const slides = [];
    const { api, handle, gl, contexts, knob, frame, canvases, stage } = mountToggle(t, {
      onSlide: (share, state) => slides.push({ share, ...state }),
    });
    assert.equal(api.renderer, 'gl');
    assert.equal(api.gl, true);
    knob.dispatchEvent(Object.assign(new Event('click'), { detail: 0 }));
    frame();
    assert.equal(api.state().theme, 'night');
    assert.equal(api.state().mode, 'switch');

    const draws = api.draws;
    const attempts = gl.attempts;
    gl.available = false;
    if (trigger === 'on return') {
      handle.release();
      handle.restore();
    } else {
      contexts[0].lose();
      frame();
    }

    for (let i = 0; i < 4; i++) frame();
    handle.restore();
    assert.equal(gl.attempts - attempts, 1, 'a failed acquisition is tried only once');
    assert.equal(api.gl, false);
    assert.equal(api.renderer, 'cpu');
    const { mode, theme, shown, still } = api.state();
    assert.deepEqual({ mode, theme, shown, still }, { mode: 'rest', theme: 'night', shown: 'night', still: true });
    assert.deepEqual(slides.at(-1), { share: 1, held: false, moving: false });
    assert.equal(api.draws - draws, 1);
    for (const [name, value] of inkVars('night', 'night', 0, 0)) {
      assert.equal(stage.style.getPropertyValue(name), value);
    }
    for (const canvas of canvases.filter(({ className }) => className === 'dn-light' || className?.startsWith('dn-rim'))) {
      const { images } = canvas.getContext('2d');
      assert.equal(images.length, 1, canvas.className);
      assert.ok(images[0].some((value) => value > 0), canvas.className);
    }
  });
}

function pointer(knob, type, clientX = 0) {
  knob.dispatchEvent(Object.assign(new Event(type), { clientX, pointerId: 1 }));
}

function assertRest(api, slides, look) {
  api.step(1600, 40);
  const { mode, theme, shown } = api.state();
  assert.deepEqual({ mode, theme, shown }, { mode: 'rest', theme: look, shown: look });
  assert.deepEqual(slides.at(-1), { share: Number(look === 'night'), held: false, moving: false });
}

function gesture(t) {
  const choices = [], slides = [];
  const mounted = mountToggle(t, {
    onChoose: (look) => choices.push(look),
    onSlide: (share, state) => slides.push({ share, ...state }),
  });
  return { ...mounted, choices, slides };
}

test('A cancelled press at rest leaves the committed look in place', (t) => {
  const { api, knob, choices, slides } = gesture(t);
  pointer(knob, 'pointerdown');
  api.step(64, 16);
  pointer(knob, 'pointercancel');
  assert.deepEqual(choices, []);
  assert.equal(api.state().mode, 'rest');
  assertRest(api, slides, 'day');
});

test('A cancelled press mid-flight lets the original switch finish', (t) => {
  const { api, knob, choices, slides } = gesture(t);
  knob.dispatchEvent(Object.assign(new Event('click'), { detail: 0 }));
  assert.deepEqual(choices.splice(0), ['night']);
  api.step(180, 20);
  pointer(knob, 'pointerdown');
  api.step(64, 16);
  const before = api.state();
  assert.equal(before.mode, 'switch');

  pointer(knob, 'pointercancel');
  assert.deepEqual(api.state(), before);
  assertRest(api, slides, 'night');
  assert.deepEqual(choices, []);
});

for (const [side, dx] of [['past', -105], ['before', -45]]) {
  test(`A cancelled drag ${side} the midpoint releases back to the committed look`, (t) => {
    const { api, knob, choices, slides } = gesture(t);
    pointer(knob, 'pointerdown');
    pointer(knob, 'pointermove', dx);
    api.step(180, 20);
    const held = slides.at(-1);
    assert.equal(held.held, true);
    assert.equal(held.share > 0.5, side === 'past');

    pointer(knob, 'pointercancel');
    assert.deepEqual(choices, []);
    assert.equal(api.state().mode, 'release');
    assert.deepEqual(slides.at(-1), { share: held.share, held: false, moving: true });
    assertRest(api, slides, 'day');
    assert.deepEqual(choices, []);
  });
}

test('A cancelled drag grabbed mid-flight returns to the committed destination', (t) => {
  const { api, knob, choices, slides } = gesture(t);
  knob.dispatchEvent(Object.assign(new Event('click'), { detail: 0 }));
  assert.deepEqual(choices.splice(0), ['night']);
  api.step(180, 20);
  pointer(knob, 'pointerdown');
  pointer(knob, 'pointermove', 100);
  api.step(180, 20);
  assert.ok(slides.at(-1).share < 0.5);

  pointer(knob, 'pointercancel');
  assert.deepEqual(choices, []);
  assert.equal(api.state().mode, 'release');
  assertRest(api, slides, 'night');
  assert.deepEqual(choices, []);
});
