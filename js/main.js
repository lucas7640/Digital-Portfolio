/* Tabs, section switchers, pinned project notes and the photo viewer. */
(function () {
  'use strict';
  var root = document.documentElement;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var phone = window.matchMedia('(max-width: 899px) and (min-height: 521px)');

  var panels = $$('.panel');
  var tabs = $$('.tab');
  var order = panels.map(function (p) { return p.id; });
  var current = null;

  /* ----- orange bar that slides to the active link ----- */
  function moveBar(list, link) {
    var bar = $('.bar', list);
    if (!bar || !link) return;
    bar.style.setProperty('--x', link.offsetLeft + 'px');
    bar.style.setProperty('--w', link.offsetWidth / 100);
  }
  function mark(links, active) {
    links.forEach(function (a) {
      if (a === active) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
  }

  /* ----- tabs ----- */
  function show(id) {
    current = id;
    panels.forEach(function (p) { p.classList.toggle('is-active', p.id === id); });
    var tab = tabs.filter(function (t) { return t.hash === '#' + id; })[0];
    mark(tabs, tab);
    moveBar($('.tabs'), tab);
    $$('video').forEach(function (v) { v.pause(); });
    refresh();
  }

  function jump(el, y, smooth) {
    if (typeof y === 'number') window.scrollTo({ top: y, behavior: 'instant' });
    else if (!el || el.classList.contains('panel')) window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'instant' });
    else el.scrollIntoView({ behavior: smooth ? 'smooth' : 'instant', block: 'start' });
  }

  /* id can be a tab or anything inside one; y restores a saved position */
  function go(id, y) {
    var el = document.getElementById(id) || panels[0];
    var panel = el.closest('.panel');
    if (panel.id === current) { jump(el, y, typeof y !== 'number' && !calm.matches); return; }

    root.style.setProperty('--dir', order.indexOf(panel.id) >= order.indexOf(current) ? 1 : -1);
    var swap = function () { show(panel.id); jump(el, y); };

    if (current === null || calm.matches) { swap(); return; }
    if (document.startViewTransition) {
      var vt = document.startViewTransition(swap), ignore = function () { /* a newer click took over */ };
      vt.ready.catch(ignore);
      vt.finished.catch(ignore);
      return;
    }
    swap();
    if (panel.animate) {
      var dx = getComputedStyle(root).getPropertyValue('--dir') * 36;
      panel.animate([{ opacity: 0, transform: 'translateX(' + dx + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.22,1,.36,1)' });
    }
  }

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  function savePosition() { try { history.replaceState({ y: window.scrollY }, ''); } catch (e) { /* sandboxed */ } }

  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    var id = a.hash.slice(1);
    if (!document.getElementById(id)) return;
    e.preventDefault();
    savePosition();
    try { if (location.hash !== a.hash) history.pushState({}, '', a.hash); } catch (err) { /* sandboxed */ }
    go(id);
  });
  window.addEventListener('popstate', function (e) {
    go(location.hash.slice(1) || order[0], e.state && typeof e.state.y === 'number' ? e.state.y : undefined);
  });
  var saveTimer;
  window.addEventListener('scroll', function () { clearTimeout(saveTimer); saveTimer = setTimeout(savePosition, 200); }, { passive: true });

  /* arrow keys move between tabs */
  $('.tabs').addEventListener('keydown', function (e) {
    var step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    var i = tabs.indexOf(document.activeElement);
    if (!step || i < 0) return;
    e.preventDefault();
    var next = tabs[(i + step + tabs.length) % tabs.length];
    next.focus();
    next.click();
  });

  /* ----- section switchers ----- */
  var switchers = $$('.subnav').map(function (nav) {
    var links = $$('a', nav);
    return { panel: nav.closest('.panel').id, nav: nav, list: $('.subnav-list', nav), links: links, targets: links.map(function (a) { return document.getElementById(a.hash.slice(1)); }), on: null };
  });
  function updateSwitcher(s) {
    var line = window.innerHeight * 0.4, on = 0;
    s.targets.forEach(function (t, i) { if (t.getBoundingClientRect().top <= line) on = i; });
    if (window.innerHeight + window.scrollY >= root.scrollHeight - 4) on = s.links.length - 1;
    var link = s.links[on];
    if (s.on !== link) {
      s.on = link;
      mark(s.links, link);
      var box = $('.wrap', s.nav);
      if (box.scrollWidth > box.clientWidth) box.scrollTo({ left: link.offsetLeft - 40, behavior: calm.matches ? 'instant' : 'smooth' });
    }
    moveBar(s.list, link);
  }

  /* ----- pinned drawings: the step nearest the reading line sets the drawing ----- */
  var features = $$('.pinned').map(function (el) {
    var stage = $('.stage', el);
    return { el: el, stage: stage, steps: $$('.step', el), view: $('.stage-view', stage), items: $$('[data-id]', stage), model: stage.dataset.model, on: -1, viewer: null, loading: false };
  });
  function setStep(f, i) {
    if (f.on === i) return;
    f.on = i;
    f.steps.forEach(function (s, n) { s.classList.toggle('is-active', n === i); });
    var d = f.steps[i].dataset;
    $('.part dd', f.stage).textContent = d.part;
    $('.spec dd', f.stage).textContent = d.spec;
    $('.sheet dd', f.stage).textContent = (i + 1) + ' of ' + f.steps.length;
    var show = d.show.split(':'), next = f.steps[i + 1] && f.steps[i + 1].dataset.show;
    f.items.forEach(function (el) {
      var on = el.dataset.id === show[0];
      if (on || el.dataset.id === next) el.loading = 'eager';
      el.classList.toggle('is-on', on);
      if (el.tagName === 'VIDEO') { if (on && !calm.matches) { var p = el.play(); if (p) p.catch(function () { /* poster stays */ }); } else el.pause(); }
    });
    f.view.classList.toggle('is-model', show[0] === 'model');
    if (f.viewer && show[0] === 'model') f.viewer.setStep(+show[1]);
  }
  function updateFeature(f) {
    var h = window.innerHeight, box = f.el.getBoundingClientRect();
    if (box.bottom < -h || box.top > h * 2) { if (f.viewer) f.viewer.setVisible(false); return; }
    var line = phone.matches ? h * 0.74 : h * 0.54, best = 0, dist = Infinity;
    f.steps.forEach(function (s, i) {
      var r = s.getBoundingClientRect();
      var d = line < r.top ? r.top - line : line > r.bottom ? line - r.bottom : 0;
      if (d < dist) { dist = d; best = i; }
    });
    setStep(f, best);
    if (f.model && !f.viewer && !f.loading) loadModel(f);
    if (f.viewer) f.viewer.setVisible(box.bottom > 0 && box.top < h);
  }
  function loadModel(f) {
    f.loading = true;
    import('./viewer.js').then(function (m) {
      return m.createViewer(f.stage, f.model, calm);
    }).then(function (v) {
      f.viewer = v;
      if (v.key.length) {
        var key = document.createElement('ul');
        key.className = 'key';
        v.key.forEach(function (k) {
          var li = document.createElement('li'), dot = document.createElement('i');
          dot.style.background = k[1];
          li.append(dot, k[0]);
          key.appendChild(li);
        });
        f.view.appendChild(key);
      }
      var show = f.steps[Math.max(f.on, 0)].dataset.show.split(':');
      v.setStep(show[0] === 'model' ? +show[1] : 0);
      v.setVisible(true);
      f.stage.classList.add('is-ready');
    }).catch(function () { /* the still image stays in place */ });
  }

  var queued = false;
  function refresh() {
    switchers.forEach(function (s) { if (s.panel === current) updateSwitcher(s); });
    if (current === 'projects') features.forEach(updateFeature);
    else features.forEach(function (f) { if (f.viewer) f.viewer.setVisible(false); });
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(function () { queued = false; refresh(); }); } }
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', function () { moveBar($('.tabs'), $('.tab[aria-current]')); queue(); });

  /* ----- photo viewer ----- */
  var box = $('.viewer'), boxImg = $('.viewer img'), boxCap = $('.viewer p'), set = [], at = 0;
  function openAt(i) {
    at = (i + set.length) % set.length;
    var b = set[at], thumb = $('img', b);
    boxImg.src = b.dataset.full || thumb.currentSrc || thumb.src;
    boxImg.alt = thumb.alt;
    boxImg.className = b.classList.contains('sheet') ? 'sheet' : b.classList.contains('white') ? 'white' : '';
    var cap = $('figcaption', b.closest('figure'));
    boxCap.textContent = (cap ? cap.textContent : thumb.alt) + ' (' + (at + 1) + ' of ' + set.length + ')';
  }
  $$('.zoom').forEach(function (b) {
    b.addEventListener('click', function () {
      set = $$('.zoom', b.closest('[data-gallery]'));
      openAt(set.indexOf(b));
      box.showModal();
      root.style.overflow = 'hidden';
    });
  });
  $('.viewer-prev').addEventListener('click', function () { openAt(at - 1); });
  $('.viewer-next').addEventListener('click', function () { openAt(at + 1); });
  $('.viewer-close').addEventListener('click', function () { box.close(); });
  box.addEventListener('close', function () { root.style.overflow = ''; });
  box.addEventListener('click', function (e) { if (e.target.classList.contains('viewer-img')) box.close(); });
  box.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') openAt(at - 1);
    if (e.key === 'ArrowRight') openAt(at + 1);
  });
  var x0 = null;
  box.addEventListener('touchstart', function (e) { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  box.addEventListener('touchend', function (e) {
    if (x0 === null) return;
    var dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 50) openAt(at + (dx < 0 ? 1 : -1));
    x0 = null;
  });

  /* ----- YouTube loads only when asked for ----- */
  $$('.yt').forEach(function (b) {
    $('img', b).addEventListener('error', function () { this.remove(); });
    b.addEventListener('click', function () {
      var f = document.createElement('iframe');
      f.src = 'https://www.youtube-nocookie.com/embed/' + b.dataset.id + '?autoplay=1';
      f.title = b.getAttribute('aria-label');
      f.allow = 'autoplay; encrypted-media; picture-in-picture';
      f.allowFullscreen = true;
      var d = document.createElement('div');
      d.className = 'yt';
      d.appendChild(f);
      b.replaceWith(d);
    }, { once: true });
  });

  go(location.hash.slice(1) || order[0], history.state && typeof history.state.y === 'number' ? history.state.y : undefined);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { moveBar($('.tabs'), $('.tab[aria-current]')); refresh(); });
})();
