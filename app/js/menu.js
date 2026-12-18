/* Destiny Unbound main menu: the themed title screen, keyboard and controller navigation (with matching button
   prompts), the first-run guide, Credits, and remembering the last legend for "Continue".
   SPDX-License-Identifier: GPL-3.0-or-later */
(function () {
  'use strict';
  const FW = window.FW,
    H = FW.html,
    App = window.FWApp,
    D = window.fatewheelDesktop || null;
  const $ = s => document.querySelector(s);
  const LOOKS = ['ashen', 'astral', 'iron', 'bloodmoon', 'wild'];
  const t = s => (FW.t ? FW.t(s) : s);

  /* ---------------- the last legend, for Continue / Story / Arena ---------------- */
  const last = () => App.store.get('fw.last', null);
  /* save slots (162): up to six sagas side by side, newest first. Each legend keeps one slot (by its seed), updated
     when its card shows and after every finished chapter. "fw.last" stays the newest, for Continue, Story and Arena.
     When all six are used, the oldest ended saga goes first, then the oldest of all. */
  const SLOT_MAX = 6;
  const slots = () => {
    const s = App.store.get('fw.slots', null);
    if (Array.isArray(s)) return s.filter(x => x && x.code);
    const l = last();
    return l ? [Object.assign({ id: 'last' }, l)] : [];
  };
  const slotOf = L => ({
    id: String(L.seed),
    code: L.toCode(),
    name: L.displayName(),
    race: L.raceName(),
    ch: L.saga ? L.saga.ch || 0 : 0,
    end: L.saga ? L.saga.end || '' : '',
    date: new Date().toISOString().slice(0, 10),
  });
  App.saveSlot = L => {
    try {
      const e = slotOf(L),
        s = slots().filter(x => x.id !== e.id && x.code !== e.code);
      s.unshift(e);
      while (s.length > SLOT_MAX) {
        const k = s.map(x => !!x.end).lastIndexOf(true);
        s.splice(k > 0 ? k : s.length - 1, 1);
      }
      App.store.set('fw.slots', s);
      App.store.set('fw.last', e);
    } catch (e) {
      /* not finished yet */
    }
  };
  App.slots = slots;
  const prevShown = App.hooks.cardShown;
  App.hooks.cardShown = L => {
    if (prevShown) prevShown(L);
    App.saveSlot(L);
  };
  const endText = x =>
    x.end
      ? ((FW.Story && FW.Story.endIcon && FW.Story.endIcon[x.end]) || '') +
        ' ' +
        t((FW.Story && FW.Story.endLabel && FW.Story.endLabel[x.end]) || 'Saga ended')
      : x.ch
        ? t('Chapter') + ' ' + x.ch
        : t('Story not started');
  function slotsModal() {
    const s = slots();
    App.openModal(
      '<h2>' +
        H.esc(t('Your sagas')) +
        '</h2><p class="legend-key">' +
        H.esc(t('Newest first. Up to six are kept; the oldest ended saga makes room for a new one.')) +
        '</p><div class="slot-list">' +
        s
          .map(
            (x, i) =>
              '<div class="slot"><button class="btn slot-go" data-go="' +
              i +
              '"><b>' +
              H.esc(x.name) +
              '</b><small>' +
              H.esc([x.race, endText(x).trim(), x.date].filter(Boolean).join('  ◆  ')) +
              '</small></button><button class="btn small ghost" data-forget="' +
              i +
              '" aria-label="' +
              H.esc(t('Forget') + ' ' + x.name) +
              '">' +
              H.esc(t('Forget')) +
              '</button></div>'
          )
          .join('') +
        '</div><div class="cta"><button class="btn ghost close">' +
        H.esc(t('Close')) +
        '</button></div>'
    );
    const box = document.querySelector('#modalRoot .slot-list');
    box.addEventListener('click', e => {
      const go = e.target.closest('[data-go]'),
        fg = e.target.closest('[data-forget]');
      const list = slots();
      if (go) {
        const x = list[+go.dataset.go];
        if (!x) return;
        App.closeModal();
        if (App.loadCode(x.code) !== true) {
          App.store.set(
            'fw.slots',
            list.filter(y => y !== x)
          );
          return App.toast(t('That saga could not be read, so it was removed'));
        }
        App.store.set('fw.slots', [x].concat(list.filter(y => y !== x)));
        App.store.set('fw.last', x);
        return;
      }
      if (fg) {
        // two presses: the first asks, the second forgets (the legend stays in the Hall if it was saved there)
        if (!fg.dataset.sure) {
          fg.dataset.sure = '1';
          fg.textContent = t('Forget? Press again');
          return;
        }
        const x = list[+fg.dataset.forget],
          rest = list.filter(y => y !== x);
        App.store.set('fw.slots', rest);
        App.store.set('fw.last', rest[0] || null);
        if (rest.length) slotsModal();
        else App.closeModal();
        render();
      }
    });
    setTimeout(() => {
      const b = box.querySelector('.slot-go');
      if (b) b.focus({ preventScroll: true });
    }, 10);
  }
  App.slotsModal = slotsModal;
  function needLegend(what) {
    App.toast(t('Spin a legend first') + ' - ' + what);
    App.flow.show('home');
  }
  function withLast(fn, what) {
    const l = last();
    if (!l) return needLegend(what);
    if (App.loadCode(l.code) !== true) {
      App.store.set('fw.last', null);
      return needLegend(what);
    }
    fn(l);
  }

  /* ---------------- menu items ---------------- */
  const ITEMS = [
    {
      k: 'Continue',
      run: () => (slots().length > 1 ? slotsModal() : withLast(() => {}, '')),
      sub: () => {
        const l = last(),
          n = slots().length;
        return l
          ? n > 1
            ? l.name + '  ◆  ' + n + ' ' + t('sagas')
            : l.name + '  ◆  ' + (l.end ? t('Saga ended') : l.ch ? t('Chapter') + ' ' + l.ch : t('Story not started'))
          : '';
      },
      hide: () => !last(),
    },
    { k: 'New Legend', run: () => App.flow.show('home') },
    {
      k: 'Story',
      run: () => {
        const l = last();
        if (l && l.end)
          return withLast(() => App.toast(t('That saga has ended: spin a new legend or continue as an heir')), '');
        withLast(() => {
          FW.Audio.init();
          App.runStory();
        }, t('its story begins on the card'));
      },
    },
    {
      k: 'Arena',
      run: () =>
        withLast(() => {
          FW.Audio.init();
          App.runFight();
        }, t('then send it into the arena')),
    },
    {
      k: 'Daily Challenge',
      // today's challenge and this month's, in one small chooser (the menu has no room for another line)
      run: () => {
        FW.Audio.init();
        return App.challengesModal ? App.challengesModal() : App.startDaily();
      },
      sub: () => (App.dailySub && App.dailySub()) || (App.monthlySub ? App.monthlySub() : ''),
    },
    {
      k: 'World Boss',
      run: () => App.bossModal && App.bossModal(),
      sub: () => (FW.Boss ? t(FW.Boss.current().name) : ''),
    },
    { k: 'Hall of Legends', run: () => App.hallModal(), sub: () => (App.hallSub ? App.hallSub() : '') },
    { k: 'Content & mods', run: () => App.contentModal() },
    { k: 'Options', run: () => FW.Options.open() },
    { k: 'Quit', run: () => D && D.quit(), hide: () => !(D && D.quit) },
  ];
  let sel = 0;
  const looks = () => {
    const id = App.state.theme,
      th = FW.THEMES[id] || {};
    const k = LOOKS.indexOf(id) >= 0 ? id : th.base;
    return LOOKS.indexOf(k) >= 0 ? k : 'ashen';
  };
  const visible = () => [...document.querySelectorAll('#screen-title .item')].filter(b => !b.hidden);

  function render() {
    const k = looks(),
      el = $('#screen-title');
    if (!el) return;
    const mods = ((FW.Mods && FW.Mods.loaded) || []).filter(m => m.enabled !== false).map(m => m.name);
    el.innerHTML =
      '<div class="tscr" data-look="' +
      k +
      '"><div class="bgart"></div><div class="fxlayer">' +
      (k === 'ashen' || k === 'wild'
        ? '<div class="embers"></div>'
        : k === 'astral'
          ? '<div class="stars"></div>'
          : '') +
      '</div>' +
      '<div class="stage"><div class="wheelart" aria-hidden="true"></div>' +
      '<div class="title"><h2 class="logoart">Destiny Unbound</h2><p>' +
      H.esc(t((FW.MENU_TAGS || {})[k] || '')) +
      '</p></div>' +
      '<nav class="panel" role="menu" aria-label="' +
      H.esc(t('Main menu')) +
      '">' +
      ITEMS.map((it, i) => {
        const sub = it.sub ? it.sub() : '';
        return (
          '<button class="item" role="menuitem" data-i="' +
          i +
          '"' +
          (it.hide && it.hide() ? ' hidden' : '') +
          '>' +
          icon(it.k) +
          '<div>' +
          H.esc(t(it.k)) +
          (sub ? '<small>' + H.esc(sub) + '</small>' : '') +
          '</div></button>'
        );
      }).join('') +
      '</nav>' +
      memo() +
      '</div>' +
      '<div class="foot"><span>v' +
      H.esc(FW.VERSION) +
      ' · <b class="discont">' +
      H.esc(t('Discontinued: no further updates. Thank you for playing!')) +
      '</b>' +
      (mods.length ? ' · ' + H.esc(t('Mods')) + ': ' + H.esc(mods.join(', ')).slice(0, 80) : '') +
      '</span><span class="hint" id="navHint"></span>' +
      '<span class="links"><button data-l="ach">' +
      H.esc(t('Achievements')) +
      '</button>·<button data-l="codex">' +
      H.esc(t('Codex')) +
      '</button>·<button data-l="credits">' +
      H.esc(t('Credits')) +
      '</button>·<button data-l="feedback">' +
      H.esc(t('Feedback')) +
      '</button>·<a class="fl" href="' +
      H.esc(FW.DISCORD_URL) +
      '" target="_blank" rel="noopener">Discord</a>·<a href="https://ko-fi.com/bzrkherja" target="_blank" rel="noopener"><b>☕ ' +
      H.esc(t('Support on Ko-fi')) +
      '</b></a></span></div></div>';
    el.querySelectorAll('.item').forEach(b => {
      b.addEventListener('mouseenter', () => pick(+b.dataset.i, false));
      b.addEventListener('focus', () => pick(+b.dataset.i, false));
      b.addEventListener('click', () => activate(+b.dataset.i));
    });
    el.querySelectorAll('[data-l]').forEach(b =>
      b.addEventListener('click', () =>
        ({
          ach: () => App.achievementsModal(),
          codex: () => App.codexModal(),
          credits: credits,
          feedback: () => FW.System.feedbackModal(),
        })[b.dataset.l]()
      )
    );
    const vis = visible();
    if (!vis.some(b => +b.dataset.i === sel)) sel = vis.length ? +vis[0].dataset.i : 0;
    pick(sel, false);
    fit();
    hint();
    if (coachItem >= 0 && $('#coach')) {
      const c = el.querySelector('.item[data-i="' + coachItem + '"]');
      if (c) c.classList.add('coach-hl');
    } // a redraw (e.g. when mods finish loading) keeps the guide's highlight
  }
  /* a title screen that remembers (160): the last hero, and where their saga stands or how it ended */
  function memo() {
    const l = last();
    if (!l || !l.name) return '';
    return (
      '<p class="tmemo">' +
      H.esc(t('Last hero')) +
      ': <b>' +
      H.esc(l.name) +
      '</b>' +
      (l.race ? ', ' + H.esc(l.race) : '') +
      '  ◆  ' +
      H.esc(endText(l).trim()) +
      '</p>'
    );
  }
  let coachItem = -1;
  function icon(k) {
    const d = (FW.MENU_ICONS || {})[k === 'Content & mods' ? 'Mods' : k === 'World Boss' ? 'Arena' : k]; // the hub keeps the Mods icon
    return d
      ? '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
          d +
          '"/></svg>'
      : '';
  }
  function pick(i, focus) {
    sel = i;
    document.querySelectorAll('#screen-title .item').forEach(b => b.classList.toggle('on', +b.dataset.i === i));
    const b = document.querySelector('#screen-title .item[data-i="' + i + '"]');
    if (focus && b) b.focus({ preventScroll: true });
  }
  function move(d) {
    const vis = visible().map(b => +b.dataset.i);
    if (!vis.length) return;
    const at = Math.max(0, vis.indexOf(sel));
    pick(vis[(at + d + vis.length) % vis.length], true);
    if (FW.Audio) FW.Audio.click();
  }
  function activate(i) {
    if (FW.Audio) {
      FW.Audio.init();
      FW.Audio.click();
    }
    try {
      ITEMS[i].run();
    } catch (e) {
      FW.System && FW.System.log('error', 'menu ' + ITEMS[i].k + ': ' + e.message);
    }
  }
  function fit() {
    const st = document.querySelector('#screen-title .stage');
    if (!st) return;
    if (matchMedia('(max-aspect-ratio: 1/1)').matches) {
      st.style.zoom = '';
      st.style.left = st.style.top = '';
      return;
    } // stacked phone layout
    const z = parseFloat(document.documentElement.style.zoom) || 1,
      W = innerWidth / z,
      Hh = innerHeight / z;
    const s = Math.min(W / 1280, Hh / 720);
    // zoom (not transform) keeps the painted wheel and logo blending with the background behind them
    st.style.zoom = s.toFixed(4);
    st.style.left = ((W / s - 1280) / 2).toFixed(1) + 'px';
    st.style.top = ((Hh / s - 720) / 2).toFixed(1) + 'px';
  }
  window.addEventListener('resize', fit);

  /* ---------------- screens: the title screen becomes the home of the game ---------------- */
  const prevScreen = App.hooks.screenShown;
  App.hooks.screenShown = name => {
    if (prevScreen) prevScreen(name);
    if (name === 'title') {
      render();
      setTimeout(() => pick(sel, true), 30);
      if (!askMusic()) firstRun();
    }
  };

  /* ---------------- asked once: HD music (recorded tracks) or the classic synthesized music ---------------- */
  function askMusic() {
    if (FW.prefs.hdMusic != null || !FW.hasMusicFiles || !FW.hasMusicFiles() || $('#modalRoot').firstChild)
      return false;
    App.openModal(
      '<div class="thanks"><h2>' +
        H.esc(t('Use HD music?')) +
        '</h2><p>' +
        H.esc(
          t(
            'HD music plays recorded tracks for the menus, hero making, stories and battles. They are placeholders made with an AI music model. Classic keeps the original music, synthesized live in code.'
          )
        ) +
        '</p><div class="cta"><button class="btn primary" id="hdYes">' +
        H.esc(t('Use HD music')) +
        '</button><button class="btn ghost" id="hdNo">' +
        H.esc(t('Keep classic')) +
        '</button></div><small>' +
        H.esc(t('You can change this any time in Options > Audio.')) +
        '</small></div>'
    );
    const choose = on => {
      FW.setPref('hdMusic', on);
      FW.Audio.init();
      FW.Audio.refreshMusic();
      App.closeModal();
      setTimeout(firstRun, 200);
    };
    $('#hdYes').onclick = () => choose(true);
    $('#hdNo').onclick = () => choose(false);
    // closed some other way (Esc, a click outside, the update banner): still start the guide, and ask again next time
    const root = $('#modalRoot');
    if (root && typeof MutationObserver !== 'undefined') {
      const mo = new MutationObserver(() => {
        if (root.firstChild) return;
        mo.disconnect();
        setTimeout(firstRun, 200);
      });
      mo.observe(root, { childList: true });
    }
    setTimeout(() => {
      const b = $('#hdYes');
      if (b) b.focus();
    }, 30);
    return true;
  }
  const toTitle = () => {
    App.flow.abortRun();
    App.closeModal();
    App.flow.show('title');
  };
  /* confirm before leaving a saga (154): going to the main menu in the middle of a story asks first. Finished
     chapters are kept (save slots), only the chapter in play starts again. "Don't ask again" turns it off
     (Options > Accessibility brings it back). */
  App.showTitle = () => {
    if (App.state.screen === 'spin' && App.inStory && App.inStory() && FW.prefs.leaveAsk !== false) return leaveModal();
    toTitle();
  };
  function leaveModal() {
    App.openModal(
      '<h2>' +
        H.esc(t('Leave the saga?')) +
        '</h2><p>' +
        H.esc(
          t(
            'Your saga is kept up to the last finished chapter, so you can carry on from Continue. The chapter in play starts again.'
          )
        ) +
        '</p><label class="o-check"><input type="checkbox" id="leaveNoAsk"> ' +
        H.esc(t("Don't ask again")) +
        '</label><div class="cta"><button class="btn primary" data-lv="stay">' +
        H.esc(t('Stay')) +
        '</button> <button class="btn" data-lv="go">' +
        H.esc(t('Leave')) +
        '</button></div>'
    );
    const dlg = document.querySelector('#modalRoot .modal');
    dlg.querySelector('[data-lv="stay"]').onclick = () => App.closeModal();
    dlg.querySelector('[data-lv="go"]').onclick = () => {
      if ($('#leaveNoAsk').checked) FW.setPref('leaveAsk', false);
      toTitle();
    };
    setTimeout(() => dlg.querySelector('[data-lv="stay"]').focus({ preventScroll: true }), 10);
  }
  const brand = $('#brand');
  if (brand) {
    brand.onclick = () => App.showTitle();
    brand.title = t('Main menu');
  }
  const homeHead = document.querySelector('#screen-home .hero');
  if (homeHead) {
    const b = document.createElement('button');
    b.className = 'btn small ghost back-menu';
    b.textContent = '◂ ' + t('Main menu');
    b.onclick = () => App.showTitle();
    homeHead.prepend(b);
  }
  /* ---------------- the pause menu (36): Esc, the Back key or B/Circle while the wheels turn ----------------
     Auto stops while it is open and comes back when it closes. */
  let pausedAuto = false;
  App.pauseModal = function () {
    const st = App.state,
      story = !!st.legend && !!st.legend.saga && !st.legend.saga.end && !$('#btnStoryExit').hidden;
    pausedAuto = !!st.auto;
    if (pausedAuto) $('#btnAutoToggle').click(); // Auto off while paused
    const b = (id, label, cls) =>
      '<button class="btn' + (cls ? ' ' + cls : '') + '" data-pause="' + id + '">' + H.esc(t(label)) + '</button>';
    const speed = { normal: 'Normal', fast: 'Fast', slow: 'Slow' }[st.speed] || 'Normal';
    App.openModal(
      '<h2>' +
        H.esc(t('Paused')) +
        '</h2><div class="pause-menu">' +
        b('resume', 'Resume', 'primary') +
        b('speed', t('Spin speed') + ': ' + t(speed)) +
        b('auto', pausedAuto ? 'Auto: on' : 'Auto: off') +
        b('options', 'Options') +
        (story ? b('story', 'Pause the story (back to the card)') : '') +
        b('title', 'Main menu', 'ghost') +
        '</div><p class="legend-key">' +
        H.esc(t('Auto waits while this is open.')) +
        '</p>'
    );
    const box = document.querySelector('#modalRoot .pause-menu');
    box.addEventListener('click', e => {
      const x = e.target.closest('[data-pause]');
      if (!x) return;
      const a = x.dataset.pause;
      if (a === 'resume') return App.closeModal();
      if (a === 'speed') {
        $('#btnSpeed').click();
        x.textContent = t('Spin speed') + ': ' + t({ normal: 'Normal', fast: 'Fast', slow: 'Slow' }[st.speed]);
        return;
      }
      if (a === 'auto') {
        pausedAuto = !pausedAuto;
        x.textContent = t(pausedAuto ? 'Auto: on' : 'Auto: off');
        return;
      }
      if (a === 'options') {
        App.closeModal();
        return FW.Options && FW.Options.open();
      }
      if (a === 'story') {
        pausedAuto = false;
        App.closeModal();
        return $('#btnStoryExit').click();
      }
      if (a === 'title') {
        pausedAuto = false;
        return App.showTitle();
      }
    });
    setTimeout(() => {
      const r = box.querySelector('[data-pause="resume"]');
      if (r) r.focus({ preventScroll: true });
    }, 10);
  };
  const prevClosed = App.hooks.modalClosed;
  App.hooks.modalClosed = () => {
    if (prevClosed) prevClosed();
    if (!document.querySelector('#modalRoot .pause-menu')) return;
    // closing the pause menu, however it closes: Auto comes back if it was on
    if (pausedAuto && !App.state.auto) setTimeout(() => $('#btnAutoToggle').click(), 0);
    pausedAuto = false;
  };
  App.isPaused = () => !!document.querySelector('#modalRoot .pause-menu');
  if ($('#btnPause')) $('#btnPause').onclick = () => App.pauseModal();
  // the pause button sits in the top bar and shows only while the wheels are up
  const prevPauseShown = App.hooks.screenShown;
  App.hooks.screenShown = name => {
    if (prevPauseShown) prevPauseShown(name);
    if ($('#btnPause')) $('#btnPause').hidden = name !== 'spin';
  };
  const prevTheme = App.setTheme;
  App.setTheme = function (n) {
    prevTheme(n);
    if (App.state.screen === 'title') render();
  };
  if (FW.Mods && FW.Mods.ready && FW.Mods.ready.then)
    FW.Mods.ready.then(() => {
      if (App.state.screen === 'title') render();
    });

  /* ---------------- input: keyboard, mouse and controllers ---------------- */
  const Nav = (FW.Nav = { device: 'kb' });
  const GLYPHS = {
    kb: () => '↑↓ ' + t('Select') + ' · Enter ' + t('Confirm') + ' · Esc ' + t('Back'),
    xbox: () => 'Ⓐ ' + t('Confirm') + ' · Ⓑ ' + t('Back') + ' · ☰ ' + t('Options'),
    ps: () => '✕ ' + t('Confirm') + ' · ○ ' + t('Back') + ' · ' + t('Options') + ': OPTIONS',
    nin: () => 'Ⓐ ' + t('Confirm') + ' · Ⓑ ' + t('Back') + ' · ＋ ' + t('Options'),
  };
  function hint() {
    const el = $('#navHint');
    if (el) el.textContent = GLYPHS[Nav.device]();
    document.body.dataset.input = Nav.device;
  }
  function setDevice(d) {
    if (Nav.device !== d) {
      Nav.device = d;
      hint();
    }
  }
  document.addEventListener(
    'mousemove',
    () => {
      if (Nav.device !== 'kb') setDevice('kb');
    },
    { passive: true }
  );

  const typing = () =>
    /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '') &&
    !(document.activeElement.type === 'range' || document.activeElement.type === 'checkbox');
  const modalOpen = () => !!$('#modalRoot').firstChild;
  const K = () => FW.prefs.keys;
  /* move focus through the buttons and controls of whatever is in front (a dialog, Options or the current screen) */
  function focusables() {
    const root = modalOpen() ? $('#modalRoot') : document.querySelector('.screen.active') || document.body;
    return [...root.querySelectorAll('button,a[href],input,select,textarea,[tabindex="0"]')].filter(
      e => !e.disabled && !e.hidden && e.offsetParent !== null && e.tabIndex >= 0
    );
  }
  function step(d) {
    const list = focusables();
    if (!list.length) return;
    const i = list.indexOf(document.activeElement);
    const n = list[i < 0 ? (d > 0 ? 0 : list.length - 1) : (i + d + list.length) % list.length];
    n.focus();
    n.scrollIntoView({ block: 'nearest' });
  }
  /* one place that turns keys and controller buttons into game actions */
  Nav.act = function (a) {
    const ae = document.activeElement;
    if (App.state.screen === 'title' && !modalOpen()) {
      if (a === 'up') return move(-1);
      if (a === 'down') return move(1);
      if (a === 'ok') return activate(sel);
      if (a === 'options') return FW.Options.open();
      return;
    }
    if (a === 'back') {
      if (modalOpen()) return App.closeModal();
      // B / Circle closes the Spin settings pop-up first, as Esc does (34)
      const ss = $('#spinSet');
      if (ss && !ss.hidden) {
        $('#btnSpinSet').click();
        return $('#btnSpinSet').focus();
      }
      if (FW.Options && FW.Options.isOpen()) return FW.Options.close();
      if (App.state.screen === 'home' || App.state.screen === 'card') return App.showTitle();
      if (App.state.screen === 'spin' && App.pauseModal) return App.pauseModal();
      return;
    }
    if (a === 'options') {
      if (FW.Options) return FW.Options.isOpen() ? FW.Options.close() : FW.Options.open();
    }
    if (App.state.screen === 'spin' && !modalOpen()) {
      if (a === 'ok' || a === 'advance') {
        if (ae && ae.tagName === 'BUTTON' && a === 'ok') return ae.click();
        return document.dispatchEvent(new KeyboardEvent('keydown', { key: K().advance, bubbles: true }));
      }
      if (a === 'respin') return $('#btnRespin').hidden ? null : $('#btnRespin').click();
      if (a === 'auto') return $('#btnAutoToggle').click();
    }
    if (a === 'up' || a === 'left') {
      if (ae && ae.type === 'range') return nudge(ae, -1);
      return step(-1);
    }
    if (a === 'down' || a === 'right') {
      if (ae && ae.type === 'range') return nudge(ae, 1);
      return step(1);
    }
    if (a === 'ok' && ae && ae !== document.body) {
      if (ae.type === 'checkbox') {
        ae.click();
        return;
      }
      ae.click();
    }
  };
  function nudge(r, d) {
    const s = +r.step || 1;
    r.value = Math.max(+r.min, Math.min(+r.max, +r.value + d * s * (r.max - r.min > 20 ? 5 : 1)));
    r.dispatchEvent(new Event('input', { bubbles: true }));
    r.dispatchEvent(new Event('change', { bubbles: true }));
  }

  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
    setDevice('kb');
    if (FW.Options && FW.Options.capturing) return;
    // keyboard help (155): ? anywhere outside a text box
    if (e.key === '?' && !typing()) {
      e.preventDefault();
      return keysModal();
    }
    if (e.defaultPrevented && (e.key === 'Escape' || e.key === K().back)) return; // a dialog just closed on this key
    const k = e.key,
      kk = K();
    if (App.state.screen === 'title' && !modalOpen()) {
      if (k === 'ArrowUp' || k === 'w' || k === 'W') {
        e.preventDefault();
        return Nav.act('up');
      }
      if (k === 'ArrowDown' || k === 's' || k === 'S') {
        e.preventDefault();
        return Nav.act('down');
      }
      if (k === 'Enter' || k === ' ') {
        e.preventDefault();
        return Nav.act('ok');
      }
      if (k.toLowerCase() === (kk.options || '').toLowerCase()) return Nav.act('options');
      return;
    }
    if (typing()) return;
    if (k === kk.back && k !== 'Escape' && !modalOpen()) {
      e.preventDefault();
      return Nav.act('back');
    }
    if (k === 'Escape' && !modalOpen()) {
      if (FW.Options && FW.Options.isOpen()) {
        e.preventDefault();
        return FW.Options.close();
      }
      if (App.state.screen === 'home' || App.state.screen === 'card') return App.showTitle();
      if (App.state.screen === 'spin' && App.pauseModal) {
        e.preventDefault();
        return App.pauseModal();
      }
    }
    if (modalOpen()) return;
    const low = k.length === 1 ? k.toLowerCase() : k;
    if (low === (kk.options || '').toLowerCase()) return Nav.act('options');
    if (low === (kk.menu || '').toLowerCase() && App.state.screen !== 'spin') return App.showTitle();
    if (App.state.screen === 'spin') {
      if (low === (kk.respin || '').toLowerCase()) return Nav.act('respin');
      if (low === (kk.auto || '').toLowerCase()) return Nav.act('auto');
    }
  });

  /* ---------------- keyboard help (155): every shortcut on one page, with the player's own keys ---------------- */
  function keysModal() {
    if (document.querySelector('#modalRoot .keys-help')) return App.closeModal();
    const kn = FW.keyName || (k => k),
      P = FW.prefs || { keys: {} },
      kb = k => '<kbd>' + H.esc(k) + '</kbd>',
      row = (keys, what) => '<tr><td>' + keys + '</td><td>' + H.esc(t(what)) + '</td></tr>',
      ps = Nav.device === 'ps';
    const mine = (FW.KEY_ACTIONS || []).map(a => row(kb(kn(P.keys[a[0]])), a[1])).join('');
    const fixed = [
      [kb('↑') + kb('↓') + kb('W') + kb('S'), 'Move through the main menu'],
      [kb('Tab') + kb('Shift+Tab'), 'Move between buttons'],
      [kb('Enter'), 'Press the button that has focus'],
      [kb('Esc'), 'Close a window, go back, or pause while the wheels turn'],
      [H.esc(t('Hold Spin')), 'Charge the spin, then let go (mouse or touch)'],
      [kb('?'), 'Show or hide this help'],
    ]
      .map(r => row(r[0], r[1]))
      .join('');
    const pad = [
      ['D-pad / left stick', 'Move'],
      [ps ? '✕' : 'Ⓐ', 'Confirm, spin, next'],
      [ps ? '○' : 'Ⓑ', 'Back, close, pause'],
      [ps ? '□' : 'Ⓧ', 'Re-spin'],
      [ps ? '△' : 'Ⓨ', 'Auto-play on or off'],
      ['Start / Options', 'Open Options'],
    ]
      .map(r => row(kb(t(r[0])), r[1]))
      .join('');
    App.openModal(
      '<div class="keys-help"><h2>' +
        H.esc(t('Keyboard and controller')) +
        '</h2><h3>' +
        H.esc(t('Your keys')) +
        '</h3><table class="table keys">' +
        mine +
        '</table><h3>' +
        H.esc(t('Always')) +
        '</h3><table class="table keys">' +
        fixed +
        '</table><h3>' +
        H.esc(t('Controller')) +
        '</h3><table class="table keys">' +
        pad +
        '</table><p class="legend-key">' +
        H.esc(t('Change your keys in Options > Controls.')) +
        '</p><div class="cta"><button class="btn primary close">' +
        H.esc(t('Close')) +
        '</button></div></div>'
    );
  }
  App.keysModal = keysModal;

  /* controllers (standard mapping): d-pad or left stick to move, A/Cross to confirm, B/Circle to go back,
     Start/Options for Options, X/Square to re-spin, Y/Triangle for auto-play */
  const pads = {};
  let polling = false;
  const kindOf = id =>
    /054c|playstation|dualsense|dualshock|ps4|ps5/i.test(id)
      ? 'ps'
      : /057e|nintendo|switch|joy-con|pro controller/i.test(id)
        ? 'nin'
        : 'xbox';
  window.addEventListener('gamepadconnected', e => {
    setDevice(kindOf(e.gamepad.id));
    if (FW.System) FW.System.log('info', 'controller connected: ' + e.gamepad.id.slice(0, 60));
    if (!polling) {
      polling = true;
      requestAnimationFrame(poll);
    }
  });
  function poll(now) {
    const list = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    if (!list.length) {
      polling = false;
      return;
    }
    list.forEach(gp => {
      const st = pads[gp.index] || (pads[gp.index] = { held: {}, next: {} });
      const b = i => !!(gp.buttons[i] && gp.buttons[i].pressed);
      const ax = gp.axes || [];
      const dirs = {
        up: b(12) || ax[1] < -0.55,
        down: b(13) || ax[1] > 0.55,
        left: b(14) || ax[0] < -0.55,
        right: b(15) || ax[0] > 0.55,
      };
      const btns = { ok: b(0), back: b(1), respin: b(2), auto: b(3), options: b(9) };
      const fire = (name, on, repeat) => {
        if (!on) {
          st.held[name] = false;
          return;
        }
        if (!st.held[name]) {
          st.held[name] = true;
          st.next[name] = now + 380;
          setDevice(kindOf(gp.id));
          Nav.act(name);
        } else if (repeat && now >= st.next[name]) {
          st.next[name] = now + 110;
          Nav.act(name);
        }
      };
      Object.keys(dirs).forEach(k => fire(k, dirs[k], true));
      Object.keys(btns).forEach(k => fire(k, btns[k], false));
    });
    requestAnimationFrame(poll);
  }

  /* ---------------- first-run guide ---------------- */
  const GUIDE = [
    {
      item: 'New Legend',
      title: 'Welcome to Destiny Unbound',
      text: 'Spin the wheels of fate to forge a legend: race, powers, weapon, weakness and more. Bigger slices are likelier. Fate Tokens are your re-spins: spend one to spin a result you dislike again. Start here with New Legend.',
    },
    {
      item: 'Story',
      title: 'Then live the story',
      text: 'A finished legend can begin its saga: spin chapters of quests, wars, love and heirs until you retire, ascend or die.',
    },
    {
      item: 'Daily Challenge',
      title: 'Challenges and the Hall',
      text: 'The Daily Challenge gives everyone the same spins each day. Save your favourite legends to the Hall of Legends.',
    },
    {
      item: 'Options',
      title: 'Make it yours',
      text: 'Options has graphics, sound, accessibility and controls (keyboard or controller). Mods add your own themes, sounds and wheel entries.',
    },
  ];
  function firstRun() {
    if (App.store.get('fw.guide', false) || $('#coach')) return;
    let n = 0;
    const box = document.createElement('div');
    box.id = 'coach';
    box.className = 'coach';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-live', 'polite');
    document.body.appendChild(box);
    const done = () => {
      coachItem = -1;
      App.store.set('fw.guide', true);
      box.remove();
      document.querySelectorAll('.coach-hl').forEach(e => e.classList.remove('coach-hl'));
    };
    const draw = () => {
      const g = GUIDE[n];
      document.querySelectorAll('.coach-hl').forEach(e => e.classList.remove('coach-hl'));
      const i = ITEMS.findIndex(x => x.k === g.item),
        b = document.querySelector('#screen-title .item[data-i="' + i + '"]');
      coachItem = i;
      if (b) {
        b.classList.add('coach-hl');
        pick(i, false);
      }
      box.innerHTML =
        '<small>' +
        (n + 1) +
        ' / ' +
        GUIDE.length +
        '</small><b>' +
        H.esc(t(g.title)) +
        '</b><p>' +
        H.esc(t(g.text)) +
        '</p><div><button class="btn small ghost" id="coSkip">' +
        H.esc(t('Skip')) +
        '</button><button class="btn small primary" id="coNext">' +
        H.esc(t(n === GUIDE.length - 1 ? 'Got it' : 'Next')) +
        '</button></div>';
      $('#coSkip').onclick = done;
      $('#coNext').onclick = () => {
        n++;
        if (n >= GUIDE.length) done();
        else draw();
      };
      setTimeout(() => {
        const nx = $('#coNext');
        if (nx) nx.focus();
      }, 20);
    };
    draw();
  }
  Nav.resetGuide = () => App.store.set('fw.guide', false);

  /* ---------------- a one-time thank-you, after the player's first finished legend ---------------- */
  function thanks() {
    App.openModal(
      '<div class="thanks"><img src="icons/icon-192.png" alt="" width="84" height="84"><h2>' +
        H.esc(t('Thank you for trying Destiny Unbound')) +
        '</h2>' +
        '<p>' +
        H.esc(
          t(
            'This game is made by one person, in their spare time, and it is free and open source. If you enjoy it, please consider supporting me and my future projects. Every coffee helps more than you would think.'
          )
        ) +
        '</p>' +
        '<div class="cta"><a class="btn primary" id="thKofi" href="https://ko-fi.com/bzrkherja" target="_blank" rel="noopener">☕ ' +
        H.esc(t('Support on Ko-fi')) +
        '</a><button class="btn ghost" id="thLater">' +
        H.esc(t('Maybe later')) +
        '</button></div>' +
        '<small>' +
        H.esc(t('You will not see this again. The Ko-fi link is always in the main menu.')) +
        '</small></div>'
    );
    $('#thLater').onclick = App.closeModal;
    $('#thKofi').addEventListener('click', () => setTimeout(App.closeModal, 300));
    setTimeout(() => {
      const b = $('#thLater');
      if (b) b.focus();
    }, 30);
  }
  const prevCard = App.hooks.cardShown;
  App.hooks.cardShown = L => {
    if (prevCard) prevCard(L);
    if (App.store.get('fw.thanks', false) || !L || !L.picks || !L.picks.mark) return;
    App.store.set('fw.thanks', true);
    setTimeout(() => {
      if (!$('#modalRoot').firstChild) thanks();
      else App.store.set('fw.thanks', false);
    }, 2600); // after the card settles; retried next time if a dialog was open
  };
  App.thanksModal = thanks;

  /* ---------------- credits ---------------- */
  function credits() {
    const fonts = [
      'Cinzel',
      'Cormorant Garamond',
      'Cormorant SC',
      'EB Garamond',
      'IM Fell English',
      'IM Fell English SC',
      'Share Tech Mono',
      'UnifrakturCook',
    ];
    App.openModal(
      '<button class="btn small ghost close">' +
        H.esc(t('Close')) +
        ' ✕</button><h2>' +
        H.esc(t('Credits')) +
        '</h2><div class="credits">' +
        '<h3 class="opt-h">Destiny Unbound</h3><p>v' +
        H.esc(FW.VERSION) +
        ' · ' +
        H.esc(t('Made by the Destiny Unbound contributors.')) +
        '</p>' +
        '<p>' +
        H.esc(
          t(
            'Free software under the GNU General Public License v3.0 or later: you may use, study, share and change it.'
          )
        ) +
        ' <a href="https://www.gnu.org/licenses/gpl-3.0.html" target="_blank" rel="noopener">GPL-3.0</a></p>' +
        '<h3 class="opt-h">' +
        H.esc(t('Art')) +
        '</h3><p>' +
        H.esc(
          t(
            'Painted art: Created with Grok. The title-screen backgrounds, wheel paintings, painted wheel rims and hubs, hero portraits, chapter illustrations, ending paintings, boss portraits, arena backdrops, logos and app icon were generated with Grok Imagine (xAI) for this game. The playable wheels, character cards, icons and interface are drawn in code.'
          )
        ) +
        '</p>' +
        '<h3 class="opt-h">' +
        H.esc(t('Made with AI help')) +
        '</h3><p>' +
        H.esc(
          t(
            'This game is made by one person without funding for a team. Much of the code was written with an AI coding assistant (Claude, by Anthropic), and many wheel entries, story texts and the translations were drafted with AI help, then edited and tested by hand.'
          )
        ) +
        '</p>' +
        '<h3 class="opt-h">' +
        H.esc(t('Sound and music')) +
        '</h3><p>' +
        H.esc(
          FW.hasMusicFiles && FW.hasMusicFiles()
            ? t(
                'Sound effects are synthesized live in code. The optional HD music tracks are placeholders made with ACE-Step, an open-source AI music model; the classic music is synthesized in code. Mods may add their own sounds; their authors keep their rights.'
              )
            : t(
                'All sound effects and music are synthesized live in code. Mods may add their own sounds; their authors keep their rights.'
              )
        ) +
        '</p>' +
        '<h3 class="opt-h">' +
        H.esc(t('Fonts')) +
        '</h3><p>' +
        fonts.map(H.esc).join(', ') +
        '. ' +
        H.esc(t('Each under the SIL Open Font License 1.1 (the license files are in the fonts folder).')) +
        '</p>' +
        '<h3 class="opt-h">' +
        H.esc(t('Built with')) +
        '</h3><p>Electron (MIT), electron-updater (MIT).</p>' +
        '<h3 class="opt-h">' +
        H.esc(t('Community')) +
        '</h3><p>' +
        H.esc(t('Report bugs, suggest ideas, and share your legends and mods on the Destiny Unbound Discord.')) +
        ' <a href="' +
        H.esc(FW.DISCORD_URL) +
        '" target="_blank" rel="noopener">' +
        H.esc(t('Join the Discord')) +
        '</a></p>' +
        '<h3 class="opt-h">' +
        H.esc(t('Thanks')) +
        '</h3><p>' +
        H.esc(t('Everyone who plays, tests, reports bugs, makes mods or supports the game on Ko-fi.')) +
        '</p></div>'
    );
  }
  App.creditsModal = credits;

  /* ---------------- start on the title screen ---------------- */
  if (App.state.screen === 'title') App.flow.show('title');
})();
