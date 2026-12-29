// A project card opens into its page. Moving between the homepage or /projects and a project
// page, the title travels word by word (the two sizes wrap differently, so one stretched block would
// warp) and the card's light travels to the page's window. The browser does the moving (cross-document
// view transitions, carry.css); this only names the matching parts, just before the old page is
// pictured and just before the new one is first drawn, and takes the names off again afterwards.
//
// OverzichtLayout inlines this one function in the <head> of those pages from carry.toString():
// `pagereveal` fires before any module runs. It therefore names nothing outside itself. A browser
// without these events opens the page as before; reduced motion never starts a transition (carry.css).

export function carry(w = window, d = document) {
  var undo = [], pressed = null;
  function clear() { while (undo.length) undo.pop()(); }
  function path(url) { try { return new URL(url, w.location.href).pathname.replace(/\/$/, ''); } catch (e) { return null; } }
  function isPage(p) { return /^\/projects\/[^/]+$/.test(p); }
  function seen(el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < w.innerHeight && r.right > 0 && r.left < w.innerWidth; }
  function name(el, n) { el.style.setProperty('view-transition-name', n); undo.push(function () { el.style.removeProperty('view-transition-name'); if (!el.getAttribute('style')) el.removeAttribute('style'); }); }

  /** The title and the light a link to a project page carries: a card, or a plain title and what stands with it. */
  function carried(link) {
    if (link.classList.contains('pc')) return { title: link.querySelector('.pc-title'), lights: ['.pc-light', '.pc-band'], root: link };
    if (link.classList.contains('glass-card')) return { title: link.querySelector('.title'), lights: ['.glass-card'], root: link.parentElement, notes: '.idx, .readout, .go' };
    var chapter = link.closest('.pj-chapter');
    return chapter ? { title: link, lights: ['.pj-stage'], root: chapter } : { title: link, lights: ['.pi-anna'], root: d };
  }

  /** The title and the light on this page that belong with the page at the other end. The homepage can
      name a project twice (its card, its chapter): the link that was pressed, else the first in view. */
  function parts(here, there) {
    function lists(p) { return p === '' || p === '/projects'; }
    if (isPage(here) && lists(there)) return { title: d.querySelector('.art-title'), lights: ['.art-window .glass-stage', '.art-window'], root: d };
    if (!lists(here) || !isPage(there)) return null;
    var links = [].slice.call(d.querySelectorAll('.pc, .pi-lead-title a, .hero a.glass-card, .pj-grid .title a'));
    if (links.indexOf(pressed) >= 0) links.unshift(pressed);
    var found = null;
    for (var i = 0; i < links.length; i++) {
      if (path(links[i].href) !== there) continue;
      var p = carried(links[i]);
      if ((p.title && seen(p.title)) || lightOf(p)) return p;
      found = found || p;
    }
    return found; // none in view: the two pages melt
  }

  function lightOf(p) {
    for (var i = 0; i < p.lights.length; i++) {
      var el = p.root.querySelector(p.lights[i]);
      if (el && seen(el)) return el;
    }
    return null;
  }

  /** The title's words, each under its own name. */
  function split(title) {
    // a card and its page may write the title differently ("Henk, homelab agent", "Henk — Homelab
    // Agent"), so a word is known by its letters, not its place; the ones without a partner fade
    var text = title.textContent, used = {};
    title.textContent = '';
    text.trim().split(/\s+/).forEach(function (word, i) {
      var s = d.createElement('span'), key = word.toLowerCase().replace(/[^a-z0-9]/g, '');
      s.textContent = word; s.style.display = 'inline-block'; s.setAttribute('data-carry-word', '');
      if (key) {
        used[key] = (used[key] || 0) + 1;
        s.style.setProperty('view-transition-name', 'carry-' + key + '-' + used[key]);
        s.style.setProperty('view-transition-class', 'carry');
      }
      if (i) title.append(' ');
      title.append(s);
    });
    undo.push(function () { title.textContent = text; });
  }

  /** On a phone the homepage's cards scroll sideways, and a fresh load starts that row at its first card:
      bring the card of the page being left back into the row, so there is something to land on. */
  function swipeBack(from) {
    var cards = d.querySelectorAll('.hero a.glass-card');
    for (var i = 0; i < cards.length; i++) {
      var li = cards[i].parentElement, r = li.getBoundingClientRect();
      if (path(cards[i].href) === path(from) && (r.right > w.innerWidth || r.left < 0)) li.parentElement.scrollLeft = li.offsetLeft - cards[0].parentElement.offsetLeft;
    }
  }

  function mark(there, vt) {
    clear();
    var p = parts(path(w.location.href), path(there));
    if (!p) { vt.skipTransition(); return false; }
    // each travels on its own: with the title scrolled away the light still goes, and the other way round
    var light = lightOf(p);
    if (p.title && seen(p.title)) split(p.title);
    if (light) name(light, 'light');
    // the card's small print fades where it stands; inside the light it would stretch with it
    if (light && p.notes) light.querySelectorAll(p.notes).forEach(function (el, i) {
      name(el, 'card-note-' + i); el.style.setProperty('view-transition-class', 'card-note');
      undo.push(function () { el.style.removeProperty('view-transition-class'); if (!el.getAttribute('style')) el.removeAttribute('style'); });
    });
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

  d.addEventListener('click', function (e) { pressed = e.target.closest ? e.target.closest('a[href]') : null; }, true);
  w.addEventListener('pageswap', function (e) {
    if (e.viewTransition) mark(e.activation && e.activation.entry && e.activation.entry.url, e.viewTransition);
  });
  w.addEventListener('pagereveal', function (e) {
    clear(); // a page kept by the browser for Back still wears its names
    if (!e.viewTransition) return;
    var a = w.navigation && w.navigation.activation, from = a && a.from && a.from.url;
    swipeBack(from);
    if (!mark(from, e.viewTransition)) return;
    if (e.viewTransition.types) e.viewTransition.types.add(isPage(path(w.location.href)) ? 'carry-out' : 'carry-home');
    e.viewTransition.ready.then(leadOn, function () {});
    e.viewTransition.finished.then(clear, clear);
  });
}
