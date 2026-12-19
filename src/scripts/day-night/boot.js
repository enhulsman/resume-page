// The look before the first paint (openspec day-night, "No flash of the wrong look"; design
// decision 2). OverzichtLayout inlines this one function in every <head>, right after the
// theme-color metas, from boot.toString(), so the inline copy is the code the unit tests run. It
// therefore imports nothing and names nothing outside itself: the store and the device are reached
// through `w`, the page through `d`. It repeats look.js's rule (resolveLook) in one expression and the
// two grounds of src/config/looks.ts as literals; tests hold both equal over the whole table.
// It never stores, and a throwing store or a missing matchMedia gives the device's look or day.

export function boot(w = window, d = document) {
  var s = null, k = false;
  try { s = w.localStorage.getItem('look'); } catch (e) {}
  try { k = w.matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) {}
  var l = s === 'day' || s === 'night' ? s : k ? 'night' : 'day';
  d.documentElement.setAttribute('data-look', l);
  var m = d.querySelectorAll('meta[name="theme-color"]');
  for (var i = 0; i < m.length; i++) m[i].setAttribute('content', l === 'night' ? '#1D1B19' : '#EEEAE3');
}
