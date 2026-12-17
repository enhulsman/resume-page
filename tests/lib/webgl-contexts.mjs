/** Install before page scripts to track WebGL contexts, including their source canvases. */
export function countContexts() {
  const contexts = window.__glContexts = new Map();
  window.__glLive = () => [...contexts.values()].filter((ctx) => !ctx.isContextLost()).length;
  for (const C of [HTMLCanvasElement, typeof OffscreenCanvas === 'undefined' ? null : OffscreenCanvas].filter(Boolean)) {
    const get = C.prototype.getContext;
    C.prototype.getContext = function (type, ...rest) {
      const ctx = get.call(this, type, ...rest);
      if (ctx && /webgl/i.test(type)) contexts.set(this, ctx);
      return ctx;
    };
  }
}
