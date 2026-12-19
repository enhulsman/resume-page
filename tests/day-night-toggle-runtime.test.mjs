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
        calls: 0, // every 2D call that changes the bitmap
        clearRect() { this.calls++; }, setTransform: noop, drawImage() { this.calls++; }, fillRect() { this.calls++; },
        images: [],
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData(img) { this.calls++; this.images.push(img.data); },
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

// The hand-driven clock can step without drawing (step(ms, dt, false)): for tests that compare only the motion, which
// otherwise pay for a drawn frame per step in software GL.
const glDraws = (contexts) => contexts.reduce((n, c) => n + c.draws, 0);
const painted = (canvases, cls) => canvases
  .filter((c) => cls === undefined || c.className === cls)
  .reduce((n, c) => n + c.getContext('2d').calls, 0);

test('A dry step gives the drawn step\'s samples and draws nothing', (t) => {
  const { api, contexts, canvases } = mountToggle(t);
  const run = (draw) => {
    api.at('day', 0, 1);
    const sim0 = api.state().sim;
    const gl = glDraws(contexts), paint = painted(canvases), draws = api.draws;
    const out = (draw ? api.step(1600, 2) : api.step(1600, 2, false)).map((p) => ({ ...p, sim: p.sim - sim0 }));
    return { out, gl: glDraws(contexts) - gl, paint: painted(canvases) - paint, draws: api.draws - draws };
  };
  const drawn = run(true), dry = run(false);
  assert.ok(drawn.gl > 0 && drawn.paint > 0 && drawn.draws > 0, 'the drawn step draws');
  assert.equal(dry.out.length, 800);
  assert.ok(new Set(dry.out.map((p) => p.kl)).size > 10, 'the knob moves');
  assert.deepEqual(dry.out.at(-1).mode, 'rest');
  assert.deepEqual(dry.out, drawn.out);
  assert.deepEqual({ gl: dry.gl, paint: dry.paint, draws: dry.draws }, { gl: 0, paint: 0, draws: 0 });
});

test('The first render after dry steps draws the current state, page light included', async (t) => {
  for (const [how, next] of [
    ['rest(theme) at rest', (api) => { api.step(1600, 2, false); assert.equal(api.state().mode, 'rest'); api.rest('night'); }],
    ['a drawn step mid-flight', (api) => { api.step(200, 2, false); assert.equal(api.state().mode, 'switch'); api.step(2, 2); }],
  ]) {
    await t.test(how, (t) => {
      const { api, contexts, canvases } = mountToggle(t);
      api.at('day', 0, 1);
      const before = { gl: glDraws(contexts), draws: api.draws };
      const parts = ['dn-light', 'dn-rim', 'dn-rim dn-rim-far', 'dn-cells'];
      const was = Object.fromEntries(parts.map((p) => [p, painted(canvases, p)]));
      let dry;
      const step = api.step.bind(api);
      // the dry steps themselves draw nothing; the render after them draws all of it
      api.step = (ms, dt, draw) => {
        const out = step(ms, dt, draw);
        if (draw === false) dry = { gl: glDraws(contexts), draws: api.draws, paint: Object.fromEntries(parts.map((p) => [p, painted(canvases, p)])) };
        return out;
      };
      next(api);
      assert.deepEqual({ gl: dry.gl, draws: dry.draws, paint: dry.paint }, { ...before, paint: was });
      assert.equal(api.draws - dry.draws, 1, 'one frame drawn');
      assert.equal(glDraws(contexts) - dry.gl, 3, 'the near rim, the far rim and the page light');
      for (const p of parts) assert.ok(painted(canvases, p) > dry.paint[p], `${p} painted`);
    });
  }
});
