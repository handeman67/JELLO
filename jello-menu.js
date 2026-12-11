(function () {
  // Run the bookmarklet again to toggle the menu closed/open.
  if (window.__jelloMenu) { window.__jelloMenu.toggle(); return; }

  /* ---------- EDIT YOUR BUTTONS HERE ---------- */
  var ITEMS = [
    { icon: '⬆', label: 'Top',    run: function () { scrollTo({ top: 0, behavior: 'smooth' }); } },
    { icon: '⬇', label: 'Bottom', run: function () { scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' }); } },
    { icon: '⟳', label: 'Reload', run: function () { location.reload(); } },
    { icon: '◐', label: 'Invert', run: function () {
        var d = document.documentElement;
        d.style.filter = d.style.filter ? '' : 'invert(1) hue-rotate(180deg)';
      } },
    { icon: '{ }', label: 'CSS',    run: function () { toggleEditor('css'); } },
    { icon: 'JS',  label: 'JS',     run: function (b) { toggleEditor('js'); } },
    { icon: '◎',   label: 'Inspect', run: function (b) { toggleInspect(b); } },
    { icon: '✕', label: 'Close',  hue: 352, run: function () { api.close(); } }
  ];
  /* -------------------------------------------- */

  var BASE_SHADOW = '0 8px 18px rgba(0,0,0,.28),inset 0 2px 3px rgba(255,255,255,.55),inset 0 -4px 6px rgba(0,0,0,.18)';
  var FONT = 'system-ui,-apple-system,Segoe UI,Roboto,sans-serif';
  var MONO = 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace';

  // Spring physics: p = position, v = velocity, t = target, k = stiffness, d = damping.
  // Low damping = overshoot and wobble = jello.
  function Spring(p, k, d) { this.p = p; this.v = 0; this.t = p; this.k = k; this.d = d; }
  Spring.prototype.step = function (dt) {
    var a = this.k * (this.t - this.p) - this.d * this.v;
    this.v += a * dt;
    this.p += this.v * dt;
  };
  Spring.prototype.rest = function () {
    return Math.abs(this.v) < 0.05 && Math.abs(this.t - this.p) < 0.002;
  };
  function newBody(y) {
    return {
      wait: 0, pending: null,
      y: new Spring(y, 170, 9), sx: new Spring(1, 320, 8), sy: new Spring(1, 320, 8),
      rot: new Spring(0, 220, 6), skw: new Spring(0, 220, 6)
    };
  }
  function mk(tag, css, text) {
    var e = document.createElement(tag);
    if (css) e.style.cssText = css;
    if (text != null) e.textContent = text;
    return e;
  }

  // Shadow DOM keeps the page's CSS from touching the menu.
  var host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;left:0;right:0;bottom:0;z-index:2147483647;pointer-events:none;';
  var root = host.attachShadow({ mode: 'open' });

  var bar = mk('div',
    'display:flex;justify-content:center;align-items:flex-end;gap:10px;flex-wrap:wrap;' +
    'padding:14px 12px calc(14px + env(safe-area-inset-bottom,0px));box-sizing:border-box;' +
    'overflow:visible;pointer-events:none;');
  root.appendChild(bar);

  var buttons = [];
  var open = false, closing = false, running = false, last = 0, acc = 0;

  /* ================= MENU BUTTONS ================= */
  ITEMS.forEach(function (item, i) {
    var hue = item.hue != null ? item.hue : 190 + i * 38;
    var el = mk('button',
      'all:unset;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;' +
      'gap:3px;min-width:62px;height:62px;padding:0 14px;border-radius:20px;cursor:pointer;color:#fff;' +
      'font:600 11px/1 ' + FONT + ';letter-spacing:.3px;' +
      'background:linear-gradient(160deg,hsla(' + hue + ',90%,68%,.95),hsla(' + hue + ',85%,50%,.95));' +
      'box-shadow:' + BASE_SHADOW + ';' +
      'transform-origin:50% 100%;pointer-events:auto;user-select:none;-webkit-user-select:none;' +
      'touch-action:manipulation;-webkit-tap-highlight-color:transparent;will-change:transform;' +
      'transform:translateY(200px);');
    el.type = 'button';
    el.setAttribute('aria-label', item.label);
    var ic = mk('span', item.icon.length > 1
      ? 'font:800 16px/1 ' + FONT + ';letter-spacing:-.5px;text-shadow:0 1px 2px rgba(0,0,0,.3);height:22px;display:flex;align-items:center;'
      : 'font-size:22px;line-height:1;text-shadow:0 1px 2px rgba(0,0,0,.3);', item.icon);
    var lb = mk('span', '', item.label);
    el.appendChild(ic); el.appendChild(lb);
    bar.appendChild(el);

    var b = newBody(200);
    b.el = el; b.item = item; b.i = i; b.pressed = false;
    b.y.t = 200;
    buttons.push(b);

    function kick(amount) {
      b.rot.v += (Math.random() < .5 ? -1 : 1) * amount;
      b.skw.v += (Math.random() < .5 ? -1 : 1) * amount * .6;
    }
    function down() {
      if (b.pressed || closing) return;
      b.pressed = true;
      b.sx.t = 1.18; b.sy.t = .76; b.y.t = 4;
      kick(60);
      wake();
    }
    function up() {
      if (!b.pressed) return;
      b.pressed = false;
      b.sx.t = 1; b.sy.t = 1; b.y.t = 0;
      b.sx.v -= 3; b.sy.v += 5; // fling the squash the other way so it bounces back
      kick(260);
      wake();
    }
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', function () { up(); if (!closing) { b.y.t = 0; } });
    el.addEventListener('pointerenter', function (e) {
      if (e.pointerType === 'mouse' && !b.pressed && !closing) { b.y.t = -7; b.sy.v += 1.5; kick(90); wake(); }
    });
    el.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      setTimeout(function () { item.run(b); }, 260); // let the wobble play first
    });
  });

  function setBtnOn(b, on) {
    b.el.style.boxShadow = on ? BASE_SHADOW + ',0 0 0 3px #fff,0 0 18px 5px rgba(255,255,255,.65)' : BASE_SHADOW;
  }

  /* ================= EDITOR WINDOW ================= */
  var P = newBody(0);          // the editor panel is animated like a button
  P.el = null; P.hidden = true; P.closing = false;
  var ed = { open: false, kind: null, sources: [], idx: 0 };
  var cache = new Map();       // element -> source (keeps drafts + overrides between opens)
  var ui = {};                 // panel parts

  function fileName(u) {
    try {
      var p = new URL(u, location.href);
      var n = decodeURIComponent(p.pathname.split('/').filter(Boolean).pop() || p.hostname);
      return n + (p.origin !== location.origin ? '  (' + p.hostname + ')' : '');
    } catch (e) { return u; }
  }
  function preview(t) { return (t || '').replace(/\s+/g, ' ').trim().slice(0, 34); }

  function collect(kind) {
    var out = [], ni = 0;
    var nodes = kind === 'css'
      ? document.querySelectorAll('link[rel~="stylesheet"],style')
      : document.querySelectorAll('script');
    [].forEach.call(nodes, function (n) {
      if (n.hasAttribute('data-jello-override') || n.hasAttribute('data-jello-run')) return;
      var inline, src;
      if (kind === 'css') {
        inline = n.tagName === 'STYLE'; src = inline ? null : n.href;
        if (!inline && !src) return;
      } else {
        var ty = (n.type || '').toLowerCase();
        if (ty && !/javascript|ecmascript|module/.test(ty)) return; // skip JSON etc.
        inline = !n.src; src = inline ? null : n.src;
      }
      var s = cache.get(n);
      if (!s) {
        s = { kind: kind, el: n, inline: inline, src: src, text: null, draft: null, failed: null, note: null };
        cache.set(n, s);
      }
      ni += inline ? 1 : 0;
      s.label = inline
        ? '<' + (kind === 'css' ? 'style' : 'script') + '> #' + ni + (n.id ? ' #' + n.id : '') + '  —  ' + preview(n.textContent)
        : fileName(src);
      if (n.type === 'module') s.label += '  [module]';
      out.push(s);
    });
    return out;
  }

  function sheetText(sheet) {
    return [].map.call(sheet.cssRules, function (r) { return r.cssText; }).join('\n');
  }

  function loadSource(s, done) {
    if (s.inline) {
      var t = s.el.textContent;
      if (!t.trim() && s.kind === 'css' && s.el.sheet) { try { t = sheetText(s.el.sheet); } catch (e) {} }
      s.text = t; return done();
    }
    if (s.text !== null) return done();
    fetch(s.src, { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then(function (t) { s.text = t; done(); })
      .catch(function (err) {
        if (s.kind === 'css' && s.el.sheet) {
          try { s.text = sheetText(s.el.sheet); s.note = 'Fetch was blocked, so this is read back from the live stylesheet (comments/formatting may differ).'; return done(); } catch (e) {}
        }
        s.text = ''; s.failed = err && err.message ? err.message : 'blocked';
        done();
      });
  }

  function setStatus(msg, level) {
    ui.status.textContent = msg || '';
    ui.status.style.color = level === 'err' ? '#ff8a8a' : level === 'warn' ? '#ffd37a' : level === 'ok' ? '#8ff0b0' : '#9aa6bd';
  }
  function hintFor(kind) {
    return kind === 'css'
      ? 'Save applies your changes live on this page (they reset on reload). Ctrl/Cmd+S also saves. Download keeps a copy.'
      : 'Save re-runs this script on the live page, so listeners/timers it creates may run twice. Download keeps a copy.';
  }

  function tap(btn) {
    btn.style.transition = 'transform .28s cubic-bezier(.3,2.2,.5,1)';
    btn.addEventListener('pointerdown', function () { btn.style.transform = 'scale(.9,.82)'; });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (t) {
      btn.addEventListener(t, function () { btn.style.transform = ''; });
    });
  }
  function pbtn(text, bg) {
    var b = mk('button', 'all:unset;box-sizing:border-box;padding:7px 13px;border-radius:10px;cursor:pointer;' +
      'font:600 12px ' + FONT + ';color:#fff;background:' + bg + ';white-space:nowrap;', text);
    b.type = 'button'; tap(b); return b;
  }

  function buildPanel() {
    if (P.el) return;
    var p = P.el = mk('div',
      'position:fixed;top:12px;left:0;right:0;margin:0 auto;width:min(960px,96vw);display:none;flex-direction:column;' +
      'box-sizing:border-box;background:#161a22;color:#e8ecf3;border-radius:18px;overflow:hidden;pointer-events:auto;' +
      'transform-origin:50% 100%;font:13px/1.3 ' + FONT + ';' +
      'box-shadow:0 18px 50px rgba(0,0,0,.5),0 0 0 1px rgba(255,255,255,.08);');
    var head = mk('div', 'display:flex;align-items:center;gap:8px;padding:10px;background:#1e2430;flex:0 0 auto;');
    ui.title = mk('span', 'font-weight:700;white-space:nowrap;padding:0 4px;');
    ui.select = mk('select', 'flex:1;min-width:0;background:#0f1218;color:#e8ecf3;border:1px solid #2c3445;border-radius:8px;padding:7px 8px;font:12px ' + FONT + ';');
    ui.lbl = mk('span', 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#b8c2d8;font:12px ' + MONO + ';');
    ui.save = pbtn('Save', 'linear-gradient(160deg,#37d67a,#1fa85a)');
    ui.dl = pbtn('Download', 'linear-gradient(160deg,#5b9dff,#3a6fe0)');
    ui.x = pbtn('✕', 'linear-gradient(160deg,#ff6b7d,#d93a52)');
    head.appendChild(ui.title); head.appendChild(ui.select); head.appendChild(ui.lbl);
    head.appendChild(ui.save); head.appendChild(ui.dl); head.appendChild(ui.x);

    ui.ta = mk('textarea',
      'flex:1;min-height:0;width:100%;box-sizing:border-box;resize:none;border:0;outline:0;padding:12px 14px;' +
      'background:#0f1218;color:#e8ecf3;font:12.5px/1.5 ' + MONO + ';tab-size:2;-moz-tab-size:2;white-space:pre;overflow:auto;');
    ui.ta.setAttribute('wrap', 'off');
    ui.ta.spellcheck = false;
    ui.ta.setAttribute('autocapitalize', 'off');
    ui.ta.setAttribute('autocomplete', 'off');
    ui.status = mk('div', 'flex:0 0 auto;padding:7px 14px;background:#1e2430;font:11.5px/1.4 ' + FONT + ';color:#9aa6bd;');

    p.appendChild(head); p.appendChild(ui.ta); p.appendChild(ui.status);
    root.appendChild(p);

    // keep keystrokes away from the page's own hotkeys
    ['keydown', 'keyup', 'keypress'].forEach(function (t) { p.addEventListener(t, function (e) { e.stopPropagation(); }); });
    ui.ta.addEventListener('keydown', function (e) {
      if (e.key === 'Tab') {
        e.preventDefault();
        ui.ta.setRangeText('  ', ui.ta.selectionStart, ui.ta.selectionEnd, 'end');
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault(); save();
      } else if (e.key === 'Escape') { closeEditor(); }
    });
    ui.select.addEventListener('change', function () {
      var cur = ed.sources[ed.idx]; if (cur) cur.draft = ui.ta.value;
      showSource(+ui.select.value);
    });
    ui.save.addEventListener('click', save);
    ui.dl.addEventListener('click', download);
    ui.x.addEventListener('click', closeEditor);
  }

  function showSource(i) {
    ed.idx = i;
    var s = ed.sources[i];
    ui.select.value = String(i);
    ui.ta.disabled = true; ui.ta.value = 'Loading…'; setStatus('');
    loadSource(s, function () {
      if (ed.sources[ed.idx] !== s) return;
      ui.ta.disabled = false;
      ui.ta.value = s.draft !== null ? s.draft : s.text;
      ui.ta.placeholder = '';
      if (s.failed) {
        ui.ta.placeholder = 'Could not load ' + s.src;
        setStatus('Could not load this file (' + s.failed + '). That is usually a cross-origin (CORS) block. You can still paste a replacement and Save.', 'warn');
      } else setStatus(s.note || hintFor(s.kind), s.note ? 'warn' : '');
      ui.ta.scrollTop = 0; ui.ta.scrollLeft = 0;
    });
  }

  function openEditor(kind) {
    buildPanel();
    ed.kind = kind; ed.sources = collect(kind); ed.idx = 0; ed.open = true;
    ui.title.textContent = kind === 'css' ? 'CSS' : 'JavaScript';
    ui.select.textContent = '';
    ed.sources.forEach(function (s, i) {
      var o = mk('option', '', (i + 1) + '. ' + s.label); o.value = String(i); ui.select.appendChild(o);
    });
    var many = ed.sources.length > 1;
    ui.select.style.display = many ? '' : 'none';
    ui.lbl.style.display = many ? 'none' : '';
    ui.lbl.textContent = ed.sources.length ? ed.sources[0].label : '';
    ui.save.style.opacity = ui.dl.style.opacity = ed.sources.length ? '' : '.4';
    if (ed.sources.length) showSource(0);
    else {
      ui.ta.disabled = true; ui.ta.value = '';
      ui.ta.placeholder = 'No ' + (kind === 'css' ? 'stylesheets' : 'scripts') + ' found on this page.';
      setStatus('');
    }
    showPanel();
  }
  function closeEditor() { ed.open = false; hidePanel(); }
  function toggleEditor(kind) { if (ed.open && ed.kind === kind) closeEditor(); else openEditor(kind); }

  function absUrls(css, base) {
    return css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, function (m, q, u) {
      if (/^(data:|#|[a-z][a-z0-9+.-]*:|\/\/)/i.test(u)) return m;
      try { return 'url(' + q + new URL(u, base).href + q + ')'; } catch (e) { return m; }
    }).replace(/@import\s+(['"])([^'"]+)\1/gi, function (m, q, u) {
      if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(u)) return m;
      try { return '@import ' + q + new URL(u, base).href + q; } catch (e) { return m; }
    });
  }

  function applyCss(s, text) {
    if (s.inline) { s.el.textContent = text; return setStatus('Applied live ✓', 'ok'); }
    if (!s.over) {
      s.over = document.createElement('style');
      s.over.setAttribute('data-jello-override', '');
      if (s.el.media) s.over.media = s.el.media;
      s.el.insertAdjacentElement('afterend', s.over); // same cascade position as the original
    }
    s.over.textContent = absUrls(text, s.src);
    try { s.el.disabled = true; if (s.el.sheet) s.el.sheet.disabled = true; } catch (e) {}
    setStatus('Applied live ✓ (original file switched off, your version injected in its place)', 'ok');
  }

  function runJs(s, text) {
    var blocked = false, err = null;
    var onV = function () { blocked = true; };
    var onE = function (e) { err = e.message || 'error'; };
    document.addEventListener('securitypolicyviolation', onV);
    window.addEventListener('error', onE);
    var sc = document.createElement('script');
    sc.setAttribute('data-jello-run', '');
    if (s.el.type === 'module') sc.type = 'module';
    if (s.el.nonce) sc.nonce = s.el.nonce;
    sc.textContent = text + '\n//# sourceURL=' + (s.src || 'jello-inline-' + (ed.idx + 1) + '.js');
    document.documentElement.appendChild(sc);
    sc.remove();
    setStatus('Running…');
    setTimeout(function () {
      document.removeEventListener('securitypolicyviolation', onV);
      window.removeEventListener('error', onE);
      if (blocked) setStatus("Blocked by this page's Content-Security-Policy, so inline scripts can't be run here.", 'err');
      else if (err) setStatus('Ran, but it threw an error: ' + err, 'warn');
      else setStatus('Script re-run on the live page ✓', 'ok');
    }, 150);
  }

  function save() {
    var s = ed.sources[ed.idx]; if (!s) return;
    var text = ui.ta.value; s.draft = text;
    if (s.failed && !text.trim()) return setStatus('Nothing to save: the original could not be loaded.', 'warn');
    s.failed = null;
    if (s.kind === 'css') applyCss(s, text); else runJs(s, text);
  }

  function download() {
    var s = ed.sources[ed.idx]; if (!s) return;
    var ext = s.kind === 'css' ? '.css' : '.js';
    var name = s.src ? (fileName(s.src).replace(/\s+\(.*\)$/, '').split('?')[0] || 'file') : 'inline-' + (ed.idx + 1);
    if (name.slice(-ext.length) !== ext) name += ext;
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ui.ta.value], { type: 'text/plain' }));
    a.download = name;
    root.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  function showPanel() {
    P.el.style.bottom = (bar.offsetHeight + 8) + 'px';
    if (P.hidden || P.closing) {
      var fresh = P.hidden;
      P.hidden = false; P.closing = false; P.el.style.display = 'flex';
      if (fresh) { P.sx.p = .6; P.sy.p = .5; P.y.p = 60; P.sx.v = P.sy.v = P.y.v = 0; }
      P.sx.k = P.sy.k = 320; P.sx.d = P.sy.d = 8; P.y.k = 170; P.y.d = 9;
      P.sx.t = P.sy.t = 1; P.y.t = 0;
      P.rot.v += (Math.random() < .5 ? -1 : 1) * 140;
      P.skw.v += (Math.random() < .5 ? -1 : 1) * 60;
      P.sy.v += 3;
    } else { // already open (switching CSS <-> JS): give it a little wobble
      P.sy.v += 2.5; P.rot.v += (Math.random() < .5 ? -1 : 1) * 90;
    }
    wake();
  }
  function hidePanel() {
    if (P.hidden) return;
    P.closing = true;
    P.sx.k = P.sy.k = 420; P.sx.d = P.sy.d = 46; P.y.k = 300; P.y.d = 40;
    P.sx.t = P.sy.t = .02; P.y.t = 50;
    wake();
  }

  /* ================= INSPECTOR ================= */
  var insp = { on: false, btn: null, hover: null, x: 0, y: 0 };
  var hl, tip, tipHint;

  function buildOverlay() {
    if (hl) return;
    hl = mk('div', 'position:fixed;display:none;pointer-events:none;box-sizing:border-box;border:2px solid #ff4fa3;background:rgba(255,79,163,.14);border-radius:3px;');
    tip = mk('div', 'position:fixed;display:none;pointer-events:none;max-width:min(340px,90vw);box-sizing:border-box;padding:8px 10px;' +
      'border-radius:12px;background:rgba(18,20,28,.96);color:#fff;font:12px/1.5 ' + MONO + ';white-space:pre-wrap;word-break:break-all;' +
      'box-shadow:0 8px 24px rgba(0,0,0,.4);');
    root.appendChild(hl); root.appendChild(tip);
  }
  function esc(s) { return (window.CSS && CSS.escape) ? CSS.escape(s) : s; }
  function selectorOf(t) {
    var s = t.tagName.toLowerCase();
    if (t.id) s += '#' + esc(t.id);
    [].forEach.call(t.classList || [], function (c) { s += '.' + esc(c); });
    return s;
  }
  function placeBox(t) {
    var r = t.getBoundingClientRect();
    hl.style.display = 'block';
    hl.style.left = r.left + 'px'; hl.style.top = r.top + 'px';
    hl.style.width = r.width + 'px'; hl.style.height = r.height + 'px';
    return r;
  }
  function showInfo(t, x, y) {
    insp.hover = t; insp.x = x; insp.y = y;
    var r = placeBox(t);
    var cls = [].slice.call(t.classList || []);
    tip.textContent = '';
    tip.appendChild(mk('div', 'font-weight:700;color:#7ee2ff;', t.tagName.toLowerCase() + '   ' + Math.round(r.width) + '×' + Math.round(r.height)));
    tip.appendChild(mk('div', 'color:#ffd37a;', 'id     ' + (t.id ? '#' + t.id : '—')));
    tip.appendChild(mk('div', 'color:#9dffb0;', 'class  ' + (cls.length ? cls.map(function (c) { return '.' + c; }).join(' ') : '—')));
    tipHint = mk('div', 'margin-top:4px;color:#8b93a7;font-size:11px;', 'click to copy selector');
    tip.appendChild(tipHint);
    tip.style.display = 'block';
    var w = tip.offsetWidth, h = tip.offsetHeight;
    var px = x + 14, py = y + 16;
    if (px + w > innerWidth - 8) px = x - w - 14;
    if (py + h > innerHeight - 8) py = y - h - 14;
    tip.style.left = Math.max(4, px) + 'px'; tip.style.top = Math.max(4, py) + 'px';
  }
  function hideInfo() { insp.hover = null; if (hl) { hl.style.display = 'none'; tip.style.display = 'none'; } }

  function onMove(e) {
    var t = e.target;
    if (t === host || !t || t.nodeType !== 1) return hideInfo();
    showInfo(t, e.clientX, e.clientY);
  }
  function onBlock(e) {
    if (e.target === host) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
  }
  function onClick(e) {
    if (e.target === host) return;
    onBlock(e);
    var t = e.target, text = selectorOf(t);
    function ok() { if (tipHint && insp.hover === t) tipHint.textContent = 'copied ✓  ' + text; }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.cssText = 'position:fixed;opacity:0;';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); ok(); } catch (er) {}
      ta.remove();
    }
    try { navigator.clipboard.writeText(text).then(ok, fallback); } catch (er) { fallback(); }
  }
  function onScroll() { if (insp.hover && insp.hover.isConnected) placeBox(insp.hover); }

  function startInspect(b) {
    buildOverlay();
    insp.on = true; insp.btn = b; setBtnOn(b, true);
    document.addEventListener('pointermove', onMove, true);
    document.addEventListener('pointerdown', onMove, true);
    ['mousedown', 'mouseup', 'dblclick', 'contextmenu'].forEach(function (t) { document.addEventListener(t, onBlock, true); });
    document.addEventListener('click', onClick, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
  }
  function stopInspect() {
    if (!insp.on) return;
    insp.on = false; if (insp.btn) setBtnOn(insp.btn, false);
    document.removeEventListener('pointermove', onMove, true);
    document.removeEventListener('pointerdown', onMove, true);
    ['mousedown', 'mouseup', 'dblclick', 'contextmenu'].forEach(function (t) { document.removeEventListener(t, onBlock, true); });
    document.removeEventListener('click', onClick, true);
    window.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('resize', onScroll);
    hideInfo();
  }
  function toggleInspect(b) { if (insp.on) stopInspect(); else startInspect(b); }

  /* ================= ANIMATION LOOP ================= */
  function launch(opening) {
    buttons.forEach(function (b, idx) {
      var order = opening ? idx : buttons.length - 1 - idx;
      b.wait = order * 70 + 1; // stagger (ms); the +1 makes the first button launch too
      b.pending = opening ? 'in' : 'out';
    });
    wake();
  }

  function applyTransform(b) {
    // Extra stretch while moving fast; shape follows speed.
    var s = Math.min(Math.abs(b.y.v) / 2600, .35);
    var sy = Math.max(.01, b.sy.p * (1 + s)), sx = Math.max(.01, b.sx.p * (1 - s * .6));
    b.el.style.transform =
      'translateY(' + b.y.p.toFixed(2) + 'px) rotate(' + b.rot.p.toFixed(2) + 'deg) ' +
      'skewX(' + b.skw.p.toFixed(2) + 'deg) scale(' + sx.toFixed(4) + ',' + sy.toFixed(4) + ')';
  }

  function frame(now) {
    var dtFrame = Math.min((now - last) / 1000, .05);
    last = now;
    acc += dtFrame;
    var H = 1 / 240;
    var list = P.hidden ? buttons : buttons.concat([P]);
    while (acc >= H) {
      acc -= H;
      list.forEach(function (b) {
        if (b.wait > 0) { b.wait -= H * 1000; if (b.wait <= 0) {
          if (b.pending === 'in') {
            b.y.t = 0; b.rot.v += (b.i % 2 ? 1 : -1) * 320; b.skw.v += (b.i % 2 ? -1 : 1) * 160;
            b.sx.v -= 1; b.sy.v += 2;
          } else { b.y.t = 220; b.rot.v += (b.i % 2 ? -1 : 1) * 200; }
          b.pending = null;
        } return; }
        b.y.step(H); b.sx.step(H); b.sy.step(H); b.rot.step(H); b.skw.step(H);
      });
    }
    if (P.closing && P.sx.p < .06) { P.hidden = true; P.closing = false; P.el.style.display = 'none'; }
    var settled = true;
    list.forEach(function (b) {
      if (b === P && P.hidden) return;
      applyTransform(b);
      if (b.wait > 0 || b.pending || !(b.y.rest() && b.sx.rest() && b.sy.rest() && b.rot.rest() && b.skw.rest())) settled = false;
    });
    if (settled) {
      running = false;
      if (closing) { host.remove(); open = false; closing = false; }
      return;
    }
    requestAnimationFrame(frame);
  }

  function wake() {
    if (running) return;
    running = true; last = performance.now(); acc = 0;
    requestAnimationFrame(frame);
  }

  var api = window.__jelloMenu = {
    open: function () {
      if (open) return;
      if (!host.isConnected) document.documentElement.appendChild(host);
      open = true; closing = false;
      buttons.forEach(function (b) { b.y.p = 200; b.y.v = 0; });
      launch(true);
    },
    close: function () {
      if (!open || closing) return;
      stopInspect();
      if (ed.open) closeEditor();
      closing = true; launch(false);
    },
    toggle: function () {
      if (closing) { closing = false; launch(true); return; }
      if (!open || !host.isConnected) api.open(); else api.close();
    }
  };

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (insp.on) stopInspect();
    else if (ed.open) closeEditor();
    else api.close();
  });

  document.documentElement.appendChild(host);
  api.open();
})();
