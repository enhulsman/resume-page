// A project card opens into its page (trial, 2026-12-22). Moving between /projects and a project
// page, the title travels word by word (the two sizes wrap differently, so one stretched block would
// warp) and the card's light travels to the page's window. The browser does the moving (cross-document
// view transitions, carry.css); this only names the matching parts, just before the old page is
// pictured and just before the new one is first drawn, and takes the names off again afterwards.
//
// OverzichtLayout inlines this one function in the <head> of those pages from carry.toString():
// `pagereveal` fires before any module runs. It therefore names nothing outside itself. A browser
// without these events opens the page as before; reduced motion never starts a transition (carry.css).

export function carry(w = window, d = document) {
  var undo = [];
  function clear() { while (undo.length) undo.pop()(); }
  function path(url) { try { return new URL(url, w.location.href).pathname.replace(/\/$/, ''); } catch (e) { return ''; } }
  function isPage(p) { return /^\/projects\/[^/]+$/.test(p); }
  function seen(el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < w.innerHeight; }
  function name(el, n) { el.style.setProperty('view-transition-name', n); undo.push(function () { el.style.removeProperty('view-transition-name'); if (!el.getAttribute('style')) el.removeAttribute('style'); }); }

  /** The title and the light on this page that belong with the page at the other end. */
  function parts(here, there) {
    if (isPage(here) && there === '/projects') return { title: d.querySelector('.art-title'), lights: ['.art-window .glass-stage', '.art-window'], root: d };
    if (here !== '/projects' || !isPage(there)) return null;
    var links = d.querySelectorAll('.pc, .pi-lead-title a');
    for (var i = 0; i < links.length; i++) {
      if (path(links[i].href) !== there) continue;
      return links[i].classList.contains('pc')
        ? { title: links[i].querySelector('.pc-title'), lights: ['.pc-light', '.pc-band'], root: links[i] }
        : { title: links[i], lights: ['.pi-anna'], root: d };
    }
    return null;
  }

  function mark(there, vt) {
    clear();
    var p = parts(path(w.location.href), path(there));
    if (!p || !p.title || !seen(p.title)) { vt.skipTransition(); return false; }
    // a card and its page may write the title differently ("Henk, homelab agent", "Henk — Homelab
    // Agent"), so a word is known by its letters, not its place; the ones without a partner fade
    var text = p.title.textContent, used = {};
    p.title.textContent = '';
    text.trim().split(/\s+/).forEach(function (word, i) {
      var s = d.createElement('span'), key = word.toLowerCase().replace(/[^a-z0-9]/g, '');
      s.textContent = word; s.style.display = 'inline-block'; s.setAttribute('data-carry-word', '');
      if (key) {
        used[key] = (used[key] || 0) + 1;
        s.style.setProperty('view-transition-name', 'carry-' + key + '-' + used[key]);
        s.style.setProperty('view-transition-class', 'carry');
      }
      if (i) p.title.append(' ');
      p.title.append(s);
    });
    undo.push(function () { p.title.textContent = text; });
    for (var i = 0; i < p.lights.length; i++) {
      var light = p.root.querySelector(p.lights[i]);
      if (light && seen(light)) { name(light, 'light'); break; }
    }
    var bar = d.querySelector('.bar');
    if (bar) name(bar, 'top-bar');
    return true;
  }

  /** The line at the front of the move leaves first (the first line going up, the last going down), so
      a title that breaks onto two lines opens up on its way and its words do not run into each other.
      Words that share their line at both ends keep together. */
  function leadOn() {
    var moves = d.getAnimations().filter(function (a) { return /group\(carry-/.test((a.effect && a.effect.pseudoElement) || ''); });
    var lines = [], rise = 0;
    d.querySelectorAll('[data-carry-word]').forEach(function (el) {
      var n = el.style.getPropertyValue('view-transition-name');
      var move = n && moves.filter(function (a) { return a.effect.pseudoElement.indexOf('(' + n + ')') > 0; })[0];
      if (!move) return;
      var from = new DOMMatrixReadOnly(move.effect.getKeyframes()[0].transform).m42, to = el.getBoundingClientRect().top;
      var last = lines[lines.length - 1];
      if (last && Math.abs(last.from - from) < 4 && Math.abs(last.to - to) < 4) last.moves.push(move);
      else lines.push({ from: from, to: to, moves: [move] });
      rise += from - to;
    });
    if (lines.length < 2) return;
    var step = Math.min(110, 200 / (lines.length - 1)), n = lines.length - 1;
    lines.forEach(function (line, i) {
      line.moves.forEach(function (m) { m.effect.updateTiming({ delay: step * (rise > 0 ? i : n - i), duration: 720 - step * n }); });
    });
  }

  w.addEventListener('pageswap', function (e) {
    if (e.viewTransition) mark(e.activation && e.activation.entry && e.activation.entry.url, e.viewTransition);
  });
  w.addEventListener('pagereveal', function (e) {
    clear(); // a page kept by the browser for Back still wears its names
    if (!e.viewTransition) return;
    var a = w.navigation && w.navigation.activation, from = a && a.from && a.from.url;
    if (!mark(from, e.viewTransition)) return;
    if (e.viewTransition.types) e.viewTransition.types.add(isPage(path(w.location.href)) ? 'carry-out' : 'carry-home');
    e.viewTransition.ready.then(leadOn, function () {});
    e.viewTransition.finished.then(clear, clear);
  });
}
