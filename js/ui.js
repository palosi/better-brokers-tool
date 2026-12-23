window.BT = window.BT || {};

// The frame around the work: the tabs of the steps, the File and Help menus, the board's floating tools,
// Next, Analyze's page of analyses and panel, the front page and the other start windows, notices, the confirmation dialog and
// keyboard shortcuts. (The new look: Tuike's interaction spec of 14 to 16 December 2026.)
BT.ui = (function () {
  const C = BT.config, S = BT.state, V = BT.canvas, E = BT.editor, P = BT.pages;
  const N = C.NEW_LOOK;
  const api = {};
  const $ = function (id) { return document.getElementById(id); };
  let onConfirm = null;

  function make(tag, className, textContent) {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (textContent) e.textContent = textContent;
    return e;
  }
  function button(className, textContent) {
    const b = make('button', className, textContent);
    b.type = 'button';
    return b;
  }
  function fill(template, values) {
    return String(template).replace(/\{(\w+)\}/g, function (m, k) { return values[k] === undefined ? m : values[k]; });
  }

  // ---- notices and confirmation ----

  // Shows a one-line message at the top of the sheet. An empty message hides it.
  api.notice = function (message) {
    $('notice-text').textContent = message || '';
    $('notice').hidden = !message;
  };

  // Asks a yes/no question inside the page. onOk runs only if the user agrees.
  // With offerSave, a third button saves the board as a file and leaves the question open.
  // With danger, the button that agrees is red: what it does cannot be taken back.
  api.confirm = function (message, okLabel, onOk, offerSave, danger) {
    $('dialog-save').hidden = !offerSave;
    $('dialog-text').textContent = message;
    $('dialog-ok').textContent = okLabel;
    $('dialog-ok').classList.toggle('danger', !!danger);
    onConfirm = onOk;
    $('dialog').hidden = false;
    $('dialog-cancel').focus();
  };

  function closeDialog(agreed) {
    const fn = onConfirm;
    onConfirm = null;
    $('dialog').hidden = true;
    if (agreed && fn) fn();
  }

  // ---- the Instructions ----

  function buildInstructions() {
    const fillList = function (listId, lines) {
      lines.forEach(function (line) {
        const li = document.createElement('li');
        li.textContent = line;
        $(listId).appendChild(li);
      });
    };
    fillList('instructions-list', C.INSTRUCTIONS);
    fillList('instructions-tips', C.INSTRUCTIONS_TIPS);
    $('board-hint').textContent = C.BOARD_HINT;
    // Who to write to, if an address is given.
    fillContact($('instructions-contact'));
  }

  // Writes who to write to (C.CONTACT) into `p`: the sentence, each address as a link and, if there is one,
  // the telephone number. Leaves `p` hidden if there is no address.
  function fillContact(p) {
    const K = C.CONTACT;
    p.hidden = !(K && K.emails && K.emails.length);
    if (p.hidden) return;
    const link = function (href, text) {
      const a = document.createElement('a');
      a.href = href; a.textContent = text;
      p.appendChild(a);
    };
    const lead = document.createElement('strong');
    lead.textContent = K.text;
    p.appendChild(lead);
    p.appendChild(document.createElement('br'));
    const dot = function (i) { if (i) p.appendChild(document.createTextNode('  ·  ')); };
    K.emails.forEach(function (e, i) { dot(i); link('mailto:' + e, e); });
    if (K.phone) { dot(1); link('tel:' + K.phone.replace(/[^+0-9]/g, ''), K.phone); }
  }

  // ---- connection menu ----

  function selectedConnection() {
    const sel = V.getSelection();
    if (!sel || sel.type !== 'connection') return null;
    return S.getBoard().connections.filter(function (c) { return c.id === sel.id; })[0] || null;
  }

  // Shows the arrow choices at the middle of the selected connection, and hides them otherwise.
  function syncConnectionMenu() {
    const menu = $('connection-menu'), c = selectedConnection();
    const mid = c ? V.connectionScreenMid(c.id) : null;
    menu.hidden = !mid;
    if (!mid) return;
    const stage = menu.parentNode.getBoundingClientRect();
    menu.style.left = (mid.x - stage.left) + 'px';
    menu.style.top = (mid.y - stage.top) + 'px';
    const state = !c.arrow ? 'none' : c.arrow === 'both' ? 'both' : 'one';
    const buttons = menu.querySelectorAll('button');
    for (let i = 0; i < buttons.length; i++) {
      const name = buttons[i].getAttribute('data-arrow');
      if (name === 'reverse') buttons[i].disabled = state !== 'one';
      else buttons[i].setAttribute('aria-pressed', String(name === state));
    }
  }

  function wireConnectionMenu() {
    const menu = $('connection-menu');
    const buttons = menu.querySelectorAll('button');
    for (let i = 0; i < buttons.length; i++) buttons[i].textContent = C.CONNECTION_MENU[buttons[i].getAttribute('data-arrow')];
    // Keep the keyboard on the board, so Delete still removes the selected connection.
    menu.addEventListener('mousedown', function (e) { e.preventDefault(); });
    menu.addEventListener('click', function (e) {
      const b = e.target.closest('button'), c = selectedConnection();
      if (!b || !c) return;
      const name = b.getAttribute('data-arrow');
      if (name === 'none') S.setConnectionArrow(c.id, '');
      else if (name === 'both') S.setConnectionArrow(c.id, 'both');
      else if (name === 'one') S.setConnectionArrow(c.id, c.arrow === 'from' ? 'from' : 'to');
      else if (name === 'reverse') S.setConnectionArrow(c.id, c.arrow === 'to' ? 'from' : 'to');
    });
  }

  // ---- deleting a card with a key ----

  // Backspace or Delete on a selected card asks first, in a small box beside the card: the same question
  // as the Delete button in the open card.
  let askingFor = null;
  function hideDeleteAsk() { askingFor = null; $('delete-ask').hidden = true; }
  function askDelete(id) {
    const r = V.itemScreenRect(id);
    if (!r) return;
    askingFor = id;
    const box = $('delete-ask'), stage = $('stage').getBoundingClientRect();
    box.hidden = false;
    // Beside the card, on its right; on its left if there is no room.
    let left = r.left + r.width + 14 - stage.left;
    if (left + box.offsetWidth > stage.width - 8) left = r.left - box.offsetWidth - 14 - stage.left;
    box.style.left = Math.max(8, left) + 'px';
    box.style.top = Math.max(8, Math.min(stage.height - box.offsetHeight - 8, r.top - stage.top)) + 'px';
    $('delete-ask-keep').focus();
  }
  function wireDeleteAsk() {
    $('delete-ask-text').textContent = N.deleteQuestion;
    $('delete-ask-keep').textContent = N.keep;
    $('delete-ask-keep').className = 'ask-keep';
    $('delete-ask-ok').textContent = C.FACTOR_EDITOR.deleteLabel;
    $('delete-ask-ok').className = 'ask-delete';
    $('delete-ask-keep').addEventListener('click', hideDeleteAsk);
    $('delete-ask-ok').addEventListener('click', function () {
      const id = askingFor;
      hideDeleteAsk();
      if (id && S.getItem(id)) {
        // After a card is deleted, the keyboard goes to the nearest card on the board.
        const near = V.nearestItem(id);
        V.select({ type: 'item', id: id });
        V.deleteSelection();
        if (near) V.focusItem(near);
      }
    });
  }

  // ---- the steps ----

  // The steps in their order, as the tabs show them: Reflect, the stages of C.VIEWS that are not hidden,
  // and Articulate. Save is one more tab, after them, and not a step.
  function stepDefs() { return [C.REFLECT].concat(C.VIEWS.filter(function (v) { return !v.hidden; }), [C.CARRY]); }
  // A step's number and name: "1  Reflect" in the config is shown as 01 and REFLECT.
  function labelParts(def) {
    const parts = /^(\d+)\s+(.*)$/.exec(def.label) || [null, '', def.label];
    return { num: parts[1] ? ('0' + parts[1]).slice(-2) : '', name: parts[2] };
  }
  // The entry of C.VIEWS for the stage that is showing on the board.
  function stageDef() { return C.VIEWS.filter(function (v) { return v.id === (onBoard() && step ? step : V.getMode()); })[0]; }

  // Which step is showing: 'reflect', 'carry', 'save' or the id of one of C.VIEWS.
  let step = '';
  api.step = function () { return step; };
  api.go = function (id) { goStep(id); };
  function onBoard() { return step !== C.REFLECT.id && step !== C.CARRY.id && step !== 'save'; }
  function analysing() { const d = stageDef(); return onBoard() && !!d && !!d.scale && !d.columns; }

  // ---- the broker's own aim, or a shared one ----

  // The wording of the steps' pages follows the choice made on the welcome page: the texts in C that have
  // another version in C.SHARED are swapped in place, and swapped back for the broker's own aim.
  let alone = null, wordsFor = null;
  function useWords() {
    const T = C.SHARED, mode = C.AIM_CHOICE && S.getMode() === 'shared' && T ? 'shared' : 'own';
    if (!T || mode === wordsFor) return;
    const carryQ = (T.CARRY && T.CARRY.questions) || {}, asp = T.ASPIRATION || {};
    if (!alone) {
      alone = { reflect: { question: C.REFLECT.question, how: C.REFLECT.how }, carry: { question: C.CARRY.question, how: C.CARRY.how }, asp: {}, carryQ: {} };
      C.ASPIRATION_QUESTIONS.forEach(function (q) { alone.asp[q.id] = q.text; });
      C.CARRY.questions.forEach(function (q) { alone.carryQ[q.id] = q.text; });
    }
    const on = mode === 'shared';
    Object.assign(C.REFLECT, alone.reflect, on ? T.REFLECT : null);
    Object.assign(C.CARRY, alone.carry, on && T.CARRY ? { question: T.CARRY.question || alone.carry.question, how: T.CARRY.how || alone.carry.how } : null);
    C.ASPIRATION_QUESTIONS.forEach(function (q) { q.text = (on && asp[q.id]) || alone.asp[q.id]; });
    C.CARRY.questions.forEach(function (q) { q.text = (on && carryQ[q.id]) || alone.carryQ[q.id]; });
    wordsFor = mode;
  }

  // Changes the choice while working (the two-part pill on the Reflect page): the step that is showing is
  // drawn again in the other wording. What was written stays.
  api.setFocus = function (mode) {
    if (S.getMode() === mode) return;
    if (S.setMode(mode)) goStep(step);
  };

  // ---- before the tool: the front page, the intro, coming back ----

  // The tool always opens on the front page (Tuike, 17 December 2026). From it: the intro, one screen for
  // each step and then the choice of aim; or the pages for coming back, where a saved file is opened or a
  // new piece of work is started (which also asks for the choice of aim). Whichever way, the tool then
  // slides up into Reflect, at its first question.
  // `start`: which window is showing. '' (none: the tool is in use), 'front', 'intro' (at `screen`, 1 to
  // the number of steps), 'aim' (`aimFrom` says where it was reached from, and so where Back leads),
  // 'back' (continue or start anew), 'file' (choose a file) or 'chosen' (the file that was chosen).
  let start = '', screen = 1, aimFrom = 'intro', picked = '', chosen = null, leaving = false;
  function reducedMotion() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function ownWork() { return !S.ownBoardEmpty(); }

  function pick(id) {
    picked = id;
    const o = C.WELCOME.options.filter(function (x) { return x.id === id; })[0];
    const all = $('welcome-options').querySelectorAll('button');
    // The two boxes are one choice (a radio group): the chosen one is checked, and Tab stops on it alone.
    for (let i = 0; i < all.length; i++) {
      const on = all[i].getAttribute('data-mode') === id;
      all[i].setAttribute('aria-checked', String(on));
      all[i].tabIndex = on || !o ? 0 : -1;
    }
    // The line under the boxes goes back to its usual words (it may have said that a choice is missing).
    $('welcome-later').textContent = C.WELCOME.later || '';
    $('welcome-later').classList.remove('missing');
  }
  function stepLabel(id) { return stepDefs().filter(function (x) { return x && x.id === id; })[0]; }
  // A step's picture fills the right half. It lies in a square of 540 by 540, the size it was drawn for,
  // which is made larger or smaller with the window, so that the moving cursor of js/intro.js stays in place.
  function fitScene() {
    const boxEl = $('welcome-image'), scene = boxEl.querySelector('.scene');
    if (!scene || !boxEl.offsetWidth) return;
    const k = Math.max(boxEl.offsetWidth / 540, boxEl.offsetHeight / 540);
    scene.style.transform = 'translate(' + ((boxEl.offsetWidth - 540 * k) / 2) + 'px,' + ((boxEl.offsetHeight - 540 * k) / 2) + 'px) scale(' + k + ')';
  }
  function picture(src, play) {
    const boxEl = $('welcome-image');
    boxEl.textContent = '';
    boxEl.className = src ? '' : 'empty';
    if (!src) { boxEl.textContent = N.pictureToCome; return; }
    const scene = make('div', 'scene'), img = document.createElement('img');
    img.src = src;
    img.alt = '';
    scene.appendChild(img);
    boxEl.appendChild(scene);
    fitScene();
    if (play) BT.intro.play(scene, play);
  }
  // The front page has Tuike's drawing in place of a picture of the tool.
  function drawing(src, alt) {
    const boxEl = $('welcome-image'), img = document.createElement('img');
    boxEl.textContent = '';
    boxEl.className = 'drawing';
    img.src = src;
    img.alt = alt || '';
    boxEl.appendChild(img);
  }
  // Paragraphs; words between ** and ** are set in bold. [Words]{a note} are drawn as a link that leads
  // nowhere yet: the note shows over it while the pointer or the keyboard is on it.
  function paragraphs(parent, list) {
    parent.textContent = '';
    [].concat(list).forEach(function (t) {
      if (!t) return;
      const p = document.createElement('p');
      String(t).split(/(\[[^\]]+\]\{[^}]+\})/).forEach(function (piece) {
        const m = /^\[([^\]]+)\]\{([^}]+)\}$/.exec(piece);
        if (m) {
          const a = make('span', 'soon', m[1]);
          a.tabIndex = 0;
          a.setAttribute('data-note', m[2]);
          a.setAttribute('aria-label', m[1] + '. ' + m[2]);
          p.appendChild(a);
          return;
        }
        piece.split('**').forEach(function (part, i) {
          const e = i % 2 ? document.createElement('strong') : document.createTextNode(part);
          if (i % 2) e.textContent = part;
          p.appendChild(e);
        });
      });
      parent.appendChild(p);
    });
  }

  function showStart(view, n) {
    const W = C.WELCOME, steps = W.steps || [];
    start = view;
    if (view === 'intro') screen = Math.max(1, Math.min(n || 1, steps.length));
    const paged = view === 'front' || view === 'intro' || view === 'aim';
    $('welcome').hidden = false;
    $('welcome-page').hidden = !paged;
    $('welcome-back').hidden = paged;
    BT.intro.stop();
    let focus = null;
    if (paged) {
      const s = view === 'intro' ? steps[screen - 1] : null, aim = view === 'aim', front = view === 'front';
      const title = $('welcome-title');
      title.textContent = '';
      if (s) {
        // A step's screen: its number in blue, as on the tabs, then its name.
        // (The screen before the steps', on what brokering is, names its own number and title.)
        const def = s.step ? stepLabel(s.step) : null;
        const parts = def ? labelParts(def) : { num: s.num || '', name: s.title || '' };
        title.appendChild(make('em', '', parts.num));
        title.appendChild(document.createTextNode(parts.name));
        paragraphs($('welcome-text'), s.text);
        if (s.drawing) drawing(s.drawing, s.alt); else picture(s.image, s.play);
      } else if (aim && !C.AIM_CHOICE) {
        // While the choice of aim is parked, the intro's last screen says that the intro is over and
        // that Start opens the tool (Iida, 2026-12-18).
        title.textContent = W.ready.title;
        paragraphs($('welcome-text'), W.ready.text);
        drawing(W.ready.image);
      } else if (aim) {
        title.textContent = W.aim || '';
        paragraphs($('welcome-text'), W.intro);
      } else {
        // The front page: only the welcome, the two choices and the drawing (Iida, 2026-12-23).
        title.textContent = W.title;
        paragraphs($('welcome-text'), []);
        drawing(W.image);
      }
      $('welcome-image').hidden = aim && !!C.AIM_CHOICE;
      $('welcome-choice').hidden = !aim || !C.AIM_CHOICE;
      $('front-options').hidden = !front;
      $('welcome-page').classList.toggle('front', front);
      $('welcome-foot').hidden = front;
      // One dot for each step and one for the choice of aim. None on the front page, nor when the choice
      // is reached from Start anew.
      const dots = $('welcome-dots').children, at = aim ? steps.length : screen - 1;
      for (let i = 0; i < dots.length; i++) {
        dots[i].classList.toggle('on', i === at);
        if (i === at) dots[i].setAttribute('aria-current', 'step'); else dots[i].removeAttribute('aria-current');
      }
      $('welcome-dots').hidden = front || (aim && aimFrom === 'back');
      // Skip intro shows until the screen before the choice, where Next does the same.
      $('welcome-skip').hidden = !(view === 'intro' && screen < steps.length);
      $('welcome-start').textContent = aim ? W.start : W.next;
      focus = front ? $('front-options').querySelector('button') : $('welcome-start');
    } else {
      $('back-choice').hidden = view !== 'back';
      $('back-file').hidden = view !== 'file';
      $('back-chosen').hidden = view !== 'chosen';
      // The work this browser holds can be carried on with too (it is saved here as the broker goes).
      $('back-browser').hidden = !ownWork();
      if (view === 'file') { $('file-problem').hidden = true; focus = $('file-choose'); }
      else if (view === 'chosen' && chosen) {
        $('chosen-name').textContent = chosen.name;
        $('chosen-saved').textContent = chosen.saved;
        focus = $('chosen-open');
      } else focus = $('back-options').querySelector('button');
    }
    setTimeout(function () { if (focus && !$('welcome').hidden && $('beta-notice').hidden && $('dialog').hidden) focus.focus(); }, 60);
  }

  // When a file was saved, read from its name (brokers-board-2026-12-14-1530.json); if the name has been
  // changed, the day the file was last changed.
  function savedLine(file) {
    const m = /(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})/.exec(file.name);
    const d = m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : new Date(file.lastModified || Date.now());
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const two = function (x) { return ('0' + x).slice(-2); };
    return fill(N.fileSaved, { date: d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear(), time: two(d.getHours()) + ':' + two(d.getMinutes()) });
  }
  // A file chosen on the pages for coming back: it is read and checked at once, and shown by its name. It
  // takes the place of the board only when Open is pressed.
  function startFile(file) {
    const problem = function (text) { $('file-problem').textContent = text; $('file-problem').hidden = false; if (start !== 'file') showStart('file'); $('file-problem').hidden = false; };
    const reader = new FileReader();
    reader.onerror = function () { problem('That file could not be read.'); };
    reader.onload = function () {
      let obj;
      try { obj = JSON.parse(reader.result); }
      catch (e) { problem('That file could not be read as a board file.'); return; }
      const wrong = S.validate(S.upgrade(obj));
      if (wrong) { problem(wrong); return; }
      chosen = { name: file.name, obj: obj, saved: savedLine(file) };
      showStart('chosen');
    };
    reader.readAsText(file);
  }

  // The blue shapes of the background drift slowly while a start window is open. When the tool opens they
  // stop where they are and glide back to their places.
  function settleBackdrop() {
    const blobs = [].slice.call($('backdrop').querySelectorAll('i'));
    blobs.forEach(function (b) { b.style.transform = window.getComputedStyle(b).transform; });
    document.body.classList.remove('breathing');
    void $('backdrop').offsetWidth;
    blobs.forEach(function (b) { b.style.transition = 'transform 1.6s cubic-bezier(.45,0,.2,1)'; b.style.transform = 'none'; });
    setTimeout(function () { blobs.forEach(function (b) { b.style.transition = ''; b.style.transform = ''; }); }, 1800);
  }

  // Leaves the start windows for the tool. `apply` first makes the board what it should be (a new one, the
  // one from a file). The window fades out, then the tabs and the sheet slide up from the bottom, and File
  // and Help down from the top; the tool opens in Reflect, at its first question.
  function leaveStart(apply) {
    if (leaving) return;
    leaving = true;
    BT.intro.stop();
    if (apply) apply();
    E.close();
    V.select(null);
    V.forgetViews();
    fitted = {};
    P.forget();
    goStep(C.REFLECT.id);
    P.goTo(0);
    const win = $('welcome-page').hidden ? $('welcome-back') : $('welcome-page');
    win.classList.add('gone');
    settleBackdrop();
    setTimeout(function () {
      $('welcome').hidden = true;
      win.classList.remove('gone');
      start = '';
      leaving = false;
      chosen = null;
      document.body.classList.add('arriving');
      document.body.classList.remove('starting');
      past = true;
      rememberStep();
      setInert(false);
      setTimeout(function () { document.body.classList.remove('arriving'); }, 1000);
      const answer = $('page').querySelector('textarea');
      if (answer) answer.focus({ preventScroll: true });
    }, reducedMotion() ? 300 : 900);
  }
  // While a start window shows, the tool is set aside: it cannot be clicked or reached by Tab.
  function setInert(on) {
    ['view-switch', 'stage'].forEach(function (id) { $(id).inert = on; });
    document.querySelector('#toolbar .menus').inert = on;
  }

  // One of the boxes of a choice: its name and one line under it. At its end a radio circle, or with
  // `arrow` an arrow: a box with an arrow acts at once.
  function optionBox(o, arrow) {
    const b = button(''), words = make('span');
    words.appendChild(make('b', '', o.name));
    if (o.text) words.appendChild(make('small', '', o.text));
    b.appendChild(words);
    // The arrow is drawn, in a circle (Tuike, 2026-12-17); a box can name another sign in `icon`.
    const mark = make('i');
    mark.setAttribute('aria-hidden', 'true');
    if (arrow) mark.appendChild(BT.icon(o.icon || 'next', 18, o.icon === 'star' ? 2.2 : o.icon ? 2.4 : 2.6));
    b.appendChild(mark);
    return b;
  }
  // On to the choice between one's own aim and a shared one, from the intro or from Start anew. While the
  // choice is parked (C.AIM_CHOICE is false), the intro ends on a screen that says the tool is about to
  // start, and Start anew opens the tool at once, with an empty board.
  function toAim(from) {
    if (!C.AIM_CHOICE && from === 'back') { leaveStart(function () { S.newBoard(); }); return; }
    aimFrom = from;
    if (from === 'back') pick('');
    showStart('aim');
  }
  function buildWelcome() {
    const W = C.WELCOME, B = C.WELCOME_BACK, steps = W.steps || [];
    // The front page's two choices.
    N.front.forEach(function (o) {
      const b = optionBox(o, true);
      b.setAttribute('data-front', o.id);
      b.addEventListener('click', function () { if (o.id === 'first') showStart('intro', 1); else showStart('back'); });
      $('front-options').appendChild(b);
    });
    // The choice of aim.
    $('welcome-question').textContent = W.question || '';
    $('welcome-question').hidden = !W.question;
    W.options.forEach(function (o) {
      const b = optionBox(o);
      b.setAttribute('data-mode', o.id);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', 'false');
      b.addEventListener('click', function () { pick(o.id); });
      $('welcome-options').appendChild(b);
    });
    $('welcome-options').setAttribute('role', 'radiogroup');
    $('welcome-options').setAttribute('aria-labelledby', 'welcome-question');
    $('welcome-later').textContent = W.later || '';
    // One dot for each step's screen and one for the choice; a click on a dot goes to its screen.
    // (While the choice is parked, C.AIM_CHOICE, the last screen is the one that says the tool is about to start.)
    for (let i = 0; i <= steps.length; i++) {
      const d = button('');
      d.setAttribute('aria-label', String(i + 1));
      d.addEventListener('click', function () { if (i < steps.length) showStart('intro', i + 1); else toAim('intro'); });
      $('welcome-dots').appendChild(d);
    }
    $('welcome-prev').textContent = W.back || '';
    $('welcome-skip').textContent = W.skip || '';
    $('welcome-prev').addEventListener('click', function () {
      if (start === 'aim') { if (aimFrom === 'back') showStart('back'); else showStart('intro', steps.length); }
      else if (screen > 1) showStart('intro', screen - 1);
      else showStart('front');
    });
    $('welcome-skip').addEventListener('click', function () { toAim('intro'); });
    $('welcome-start').addEventListener('click', function () {
      // Next, until the choice of aim, where the same button starts the tool.
      if (start === 'intro') {
        if (screen < steps.length) showStart('intro', screen + 1); else toAim('intro');
        return;
      }
      if (!C.AIM_CHOICE) { leaveStart(null); return; }
      // Start can always be pressed; with nothing chosen it says so under the boxes and stays on the screen.
      if (!picked) {
        $('welcome-later').textContent = W.choose || '';
        $('welcome-later').classList.add('missing');
        return;
      }
      const anew = aimFrom === 'back';
      leaveStart(function () { if (anew) S.newBoard(); S.setMode(picked); });
    });

    // Coming back: each of the two boxes acts at once.
    const backText = function (b) { b.textContent = ' ' + (W.back || 'Back'); b.insertBefore(BT.icon('back'), b.firstChild); };
    $('back-title').textContent = B.title;
    $('back-question').textContent = B.question;
    B.options.forEach(function (o) {
      const b = optionBox(o, true);
      b.setAttribute('data-back', o.id);
      b.addEventListener('click', function () {
        if (o.id === 'continue') { showStart('file'); return; }
        // Start anew leads to the choice of aim, and only then to an empty board. If this browser holds
        // work, it first says that the work will be cleared, and offers to save it as a file.
        const go = function () { toAim('back'); };
        if (S.ownBoardEmpty()) go(); else api.confirm(B.warning, B.start, go, true, true);
      });
      $('back-options').appendChild(b);
    });
    backText($('back-to-front'));
    $('back-to-front').addEventListener('click', function () { showStart('front'); });
    // The file to continue from.
    $('file-title').textContent = $('chosen-title').textContent = B.file;
    $('file-hint').textContent = N.fileHint;
    $('file-drop-text').textContent = N.fileDrop;
    $('file-choose').textContent = N.fileChoose;
    $('back-browser').textContent = B.browser;
    backText($('file-back')); backText($('chosen-back'));
    $('chosen-other').textContent = N.fileOther;
    $('chosen-open').textContent = N.fileOpen;
    $('file-choose').addEventListener('click', function () { $('file-input').click(); });
    $('chosen-other').addEventListener('click', function () { $('file-input').click(); });
    $('file-back').addEventListener('click', function () { showStart('back'); });
    $('chosen-back').addEventListener('click', function () { showStart('file'); });
    $('back-browser').addEventListener('click', function () { leaveStart(null); });
    const drop = $('file-drop');
    drop.addEventListener('dragover', function (e) { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', function () { drop.classList.remove('over'); });
    drop.addEventListener('drop', function (e) {
      e.preventDefault();
      drop.classList.remove('over');
      const file = e.dataTransfer && e.dataTransfer.files[0];
      if (file) startFile(file);
    });
    $('chosen-open').addEventListener('click', function () {
      if (!chosen) return;
      const file = chosen;
      const go = function () { leaveStart(function () { S.loadBoard(file.obj); }); };
      // The file takes the place of the work in this browser, so that is asked first if there is any.
      if (S.ownBoardEmpty()) go(); else api.confirm('Replace the current board with the one in "' + file.name + '"?', 'Open board', go, true);
    });
    window.addEventListener('resize', fitScene);

    // While a start window shows, the keys do not reach the tool behind it.
    document.addEventListener('keydown', function (e) {
      if ($('welcome').hidden || !$('beta-notice').hidden || !$('dialog').hidden) return;
      // The arrow keys move the choice between the two boxes, as in any group of radio buttons.
      if (/^Arrow/.test(e.key) && e.target.getAttribute && e.target.getAttribute('role') === 'radio') {
        const all = [].slice.call($('welcome-options').querySelectorAll('button'));
        const fwd = e.key === 'ArrowRight' || e.key === 'ArrowDown';
        const next = all[(all.indexOf(e.target) + (fwd ? 1 : all.length - 1)) % all.length];
        pick(next.getAttribute('data-mode'));
        next.focus();
        e.preventDefault();
      }
      if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Tab') e.stopImmediatePropagation();
    }, true);
  }
  // Opens the tool on the front page. Not while an example is showing, nor with ?step= in the address
  // (which opens one step directly, for looking at it while working on it).
  // Nor on a refresh (Iida, 2026-12-18): for as long as the browser tab stays open, the tool remembers that
  // the front page has been passed and which step was showing, and a refresh comes back to that step. A new
  // visit or a new tab starts on the front page.
  const STEP_KEY = 'brokers-tool-step-v7';
  let past = false;      // the front page has been passed in this tab
  function recallStep() {
    try { return window.sessionStorage.getItem(STEP_KEY) || ''; } catch (e) { return ''; }
  }
  function rememberStep() {
    if (!past) return;
    try { window.sessionStorage.setItem(STEP_KEY, step); } catch (e) { /* the browser keeps nothing: the front page shows again */ }
  }
  function openStart() {
    const known = function (id) { return id === 'save' || stepDefs().some(function (d) { return d.id === id; }); };
    const asked = /[?&]step=/.test(window.location.search), was = recallStep();
    const skip = S.inDemo() || !!BT.startExample || asked || known(was);
    if (skip) {
      past = true;
      if (!asked && !BT.startExample && known(was)) goStep(was);
      rememberStep();
    }
    document.body.classList.toggle('starting', !skip);
    document.body.classList.toggle('breathing', !skip);
    setInert(!skip);
    if (!skip) showStart('front');
  }

  // ---- what shows in each step ----

  // Next sits in the bottom right corner of every step but the last. It is grey until there is enough (on
  // Reflect every question answered, on Observe five observations), then blue; it works at any time.
  function nextStep() {
    const all = stepDefs();
    for (let i = 0; i < all.length - 1; i++) if (all[i].id === step) return all[i + 1];
    return null;
  }
  function syncNext() {
    // (Beside a chart of Analyze the panel has its own way on, and Next waits on the page of analyses.)
    const to = charting() ? null : nextStep();
    $('next-step').hidden = !to;
    if (!to) return;
    $('next-step-text').textContent = fill(N.next, { step: labelParts(to).name });
    let lit = false;
    if (step === C.REFLECT.id) lit = P.reflectDone();
    else if (step === 'map') lit = S.getBoard().items.filter(function (it) { return S.category(it.kind) === 'factor' && it.kind !== 'factor'; }).length >= C.NEXT_AFTER;
    $('next-step').classList.toggle('lit', lit);
  }

  // Shows which step is on: the chosen tab, the step's sentence and guidance, the board's tools, Next.
  function syncStage() {
    useWords();
    const all = $('view-switch').querySelectorAll('button');
    for (let i = 0; i < all.length; i++) {
      const on = all[i].getAttribute('data-view') === step;
      all[i].setAttribute('aria-pressed', String(on));
      if (on) all[i].setAttribute('aria-current', 'page'); else all[i].removeAttribute('aria-current');
    }
    const body = document.body, def = stageDef();
    ['reflect', 'carry', 'save'].concat(C.VIEWS.map(function (v) { return v.id; })).forEach(function (id) { body.classList.toggle('on-' + id, id === step); });
    body.classList.toggle('on-board', onBoard());
    body.classList.toggle('reflecting', !onBoard());     // (js/tour.js reads this)
    // The step's instruction stands at the top left of the Observe board. (Reflect and Articulate have it
    // in their left column, Analyze on its page of analyses.)
    $('view-caption').textContent = onBoard() && def && !def.scale ? def.text || '' : '';
    // + Action belongs to the stage with the action area (hidden for now).
    $('add-action').hidden = !(onBoard() && def && def.columns) && !C.ACTION_BUTTON;
    body.classList.toggle('lenses', analysing() && lensOpen);
    $('lens-page').hidden = !(analysing() && lensOpen);
    $('analysis-side').hidden = !charting();
    syncAnalysis();
    syncNext();
    syncEmpty();
  }
  // The empty Observe board shows a drawing, a heading and a button that adds the first card. All of it
  // goes away when the first card is added.
  function syncEmpty() { $('empty-board').hidden = !(step === C.VIEWS[0].id && !S.getBoard().items.length); }

  // How much of the sheet the board has to itself in the step that is showing: under the aim and the step's
  // text, beside the column of analyses, above the floating tools.
  function setRoom() {
    if (analysing()) {
      // The chart has the sheet under the aim, as far as the white panel on the right.
      const side = $('analysis-side');
      V.setRoom(84, 0, side.hidden ? 0 : side.offsetWidth + 30, 84);
    } else {
      const cap = $('view-caption');
      V.setRoom(Math.max(112, cap.offsetTop + cap.offsetHeight + 14), 0, 0, 84);
    }
  }

  function goStep(id) {
    useWords();
    E.close();
    hideDeleteAsk();
    closeMenus();
    if (id === C.REFLECT.id || id === C.CARRY.id || id === 'save') {
      step = id;
      rememberStep();
      syncStage();
      P.show(id);
      return;
    }
    if (!C.VIEWS.some(function (v) { return v.id === id; })) return;
    const first = !fitted[id];
    // Analyze opens on its page of analyses each time it is come to from another step.
    if (step !== id) lensOpen = true;
    step = id;
    rememberStep();
    P.hide();
    V.setMode(id);     // brings back the pan and zoom the stage was left with
    syncStage();       // draws the step's column and heading, so that the room they leave can be measured
    setRoom();
    if (first) { V.home(); fitted[id] = true; }
    syncZoom();
  }
  // The stages the board has been fitted into the window for (each keeps its own pan and zoom afterwards).
  let fitted = {};

  // ---- Analyze: a page of analyses to choose from, then the chart with a white panel on its right ----

  // (Tuike, 17 December 2026.) The step opens on the page of analyses, which also holds the step's
  // instruction. Choosing one opens its chart, with the panel beside it: the way back to all analyses, the
  // analysis's question and what it is good for, the takeaway, and the way on to the next analysis.
  let lensOpen = true;     // whether the page of analyses is showing, and not a chart
  let lastLens = '';       // the analysis last opened from the page, outlined there
  let drawnFor = '';       // what the panel was last drawn for (see signature)
  function charting() { return analysing() && !lensOpen; }
  // What decides how the panel is built: the analyses and which is showing, whether each is ready-made,
  // and which lenses the broker's own one has. While this stays the same, only the texts are brought up to
  // date, so that a field being typed in keeps the cursor.
  function signature() {
    const L = S.getLenses();
    return JSON.stringify([S.currentAnalysis(), S.getAnalyses().map(function (a) { return [a.id, a.preset]; }), L.v && L.v.name, L.h && L.h.name, S.getMode()]);
  }
  function syncAnalysis() {
    if (!analysing()) { drawnFor = ''; return; }
    if (lensOpen) { drawnFor = ''; $('analysis-side').textContent = ''; drawLensPage(); return; }
    // Drawn again when it has changed; the board is then fitted again into its room.
    if (signature() !== drawnFor) { const refit = drawnFor !== ''; drawAnalysis(); setRoom(); if (refit) V.home(); return; }
    // The same panel: names (an own analysis goes by its scales until it has a name), and what is not being typed in.
    const names = S.analysisNames(), side = $('analysis-side');
    const options = side.querySelectorAll('.ap-pick option');
    for (let i = 0; i < options.length; i++) options[i].textContent = names[options[i].value] || '';
    const active = document.activeElement;
    const ta = side.querySelector('[data-takeaway]');
    if (ta && ta !== active && ta.value !== S.getTakeaway()) { ta.value = S.getTakeaway(); ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; }
    const name = side.querySelector('[data-analysis-name]');
    if (name && name !== active && name.value !== S.getAnalysisName()) name.value = S.getAnalysisName();
    const L = S.getLenses();
    const ends = side.querySelectorAll('.lens input');
    for (let i = 0; i < ends.length; i++) {
      const l = L[ends[i].getAttribute('data-axis')], v = l ? l[ends[i].getAttribute('data-end')] : '';
      if (ends[i] !== active && ends[i].value !== v) ends[i].value = v;
    }
  }
  // Goes to the page of analyses, or from it to the chart of the analysis that is showing.
  function showLenses(on) {
    lensOpen = on;
    E.close();
    hideDeleteAsk();
    V.select(null);
    if (!on) lastLens = S.currentAnalysis();
    syncStage();
    if (!on) { setRoom(); V.home(); syncZoom(); }
  }

  // How far an analysis has come: a takeaway written, cards placed in it, or neither.
  function progress(a) {
    if (a && a.takeaway && a.takeaway.trim()) return { text: '✓ ' + N.takeawayWritten, done: true };
    if (a && S.getBoard().items.some(function (it) { return it.views && it.views[a.id]; })) return { text: N.started };
    return { text: N.notStarted };
  }
  // A small picture of an analysis's chart: the cross, and each card as a chip in its type's colour, where
  // it has been placed (a card not placed yet is where the chart first shows it, near its place on the map).
  function miniChart(a) {
    const boxEl = make('div', 'lp-mini');
    boxEl.setAttribute('aria-hidden', 'true');
    const items = S.getBoard().items.filter(function (it) { return S.category(it.kind) !== 'action' && (S.category(it.kind) !== 'note' || !it.on || (a && it.on === a.id)); });
    if (!items.length) return boxEl;
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    items.forEach(function (it) { x1 = Math.min(x1, it.x - 100); x2 = Math.max(x2, it.x + 100); y1 = Math.min(y1, it.y - 50); y2 = Math.max(y2, it.y + 50); });
    const W = 1460, H = 820, cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
    const squeeze = Math.min(1, (W - 80) / (x2 - x1), (H - 80) / (y2 - y1));
    const part = function (v) { return (Math.max(0.05, Math.min(0.95, 0.5 + v)) * 100) + '%'; };
    items.forEach(function (it) {
      const q = a && it.views && it.views[a.id];
      const x = q ? q.x : cx + (it.x - cx) * squeeze, y = q ? q.y : cy + (it.y - cy) * squeeze;
      const chip = make('i');
      chip.style.left = part((x - cx) / W);
      chip.style.top = part((y - cy) / H);
      let colour = '#d0d0cb';
      if (S.category(it.kind) === 'note') colour = 'var(--note)';
      else {
        const n = C.LAYERS.map(function (l) { return l.id; }).indexOf(it.layer);
        if (n >= 0) colour = 'var(--layer-' + (n + 1) + ')';
        else if (it.layer === C.LAYER_OTHER.id) colour = S.ownColour(it.tint) || colour;
      }
      chip.style.borderBottomColor = colour;
      boxEl.appendChild(chip);
    });
    return boxEl;
  }

  function drawLensPage() {
    const page = $('lens-page'), def = stageDef();
    const all = S.getAnalyses(), names = S.analysisNames();
    const keepScroll = page.scrollTop;
    page.textContent = '';
    const wrap = make('div', 'lp');
    wrap.appendChild(make('p', 'lp-text', def.text));
    const body = make('div', 'lp-body');
    body.appendChild(make('p', 'lt', N.analyses));
    const cards = make('div', 'lp-cards');
    // One card for each ready-made analysis. The first analysis of its kind on the board is the one the
    // card opens; if there is none yet, the card adds it.
    const shown = [];
    C.PRESETS.forEach(function (p) {
      if (p.hidden) return;
      const a = all.filter(function (x) { return x.preset === p.id; })[0];
      if (a) shown.push(a.id);
      const b = button('lp-card' + (a && a.id === lastLens ? ' on' : ''));
      b.setAttribute('data-preset', p.id);
      b.appendChild(miniChart(a));
      b.appendChild(make('b', '', p.title));
      b.appendChild(make('span', '', p.card || p.question));
      const st = progress(a);
      b.appendChild(make('small', st.done ? 'done' : '', st.text));
      b.addEventListener('click', function () {
        if (a) S.showAnalysis(a.id); else S.addAnalysis(p.id);
        showLenses(false);
      });
      cards.appendChild(b);
    });
    // The broker's own analyses, in a dashed box: each by its name, and the way to make a new one.
    const own = make('div', 'lp-own');
    own.appendChild(make('b', '', C.PRESET_OPEN.title));
    all.forEach(function (a) {
      if (shown.indexOf(a.id) >= 0) return;
      const row = make('div', 'lp-row' + (a.id === lastLens ? ' on' : ''));
      const b = button('name');
      b.setAttribute('data-analysis', a.id);
      b.appendChild(make('strong', '', names[a.id]));
      const st = progress(a);
      b.appendChild(make('small', st.done ? 'done' : '', st.text));
      b.addEventListener('click', function () { S.showAnalysis(a.id); showLenses(false); });
      row.appendChild(b);
      // A cross removes that analysis, after asking (the last one on the board cannot be removed).
      if (all.length > 1) {
        const x = button('remove', '×');
        x.setAttribute('data-remove', a.id);
        x.setAttribute('aria-label', C.ANALYSIS.remove + ': ' + names[a.id]);
        x.addEventListener('click', function () {
          api.confirm(C.ANALYSIS.removeQuestion, C.ANALYSIS.remove, function () { S.removeAnalysis(a.id); });
        });
        row.appendChild(x);
      }
      own.appendChild(row);
    });
    const add = button('lp-new', C.ANALYSIS.add);
    add.id = 'lens-new';
    add.addEventListener('click', function () { S.addAnalysis(null); showLenses(false); });
    own.appendChild(add);
    own.appendChild(make('p', '', C.PRESET_OPEN.card || C.PRESET_OPEN.why));
    cards.appendChild(own);
    body.appendChild(cards);
    wrap.appendChild(body);
    page.appendChild(wrap);
    page.scrollTop = keepScroll;
  }

  function drawAnalysis() {
    const side = $('analysis-side');
    const all = S.getAnalyses(), now = S.currentAnalysis(), names = S.analysisNames();
    const preset = S.currentPreset();
    drawnFor = signature();
    side.textContent = '';
    const back = button('ap-all', ' ' + N.allAnalyses);
    back.insertBefore(BT.icon('back'), back.firstChild);
    back.addEventListener('click', function () { showLenses(true); });
    side.appendChild(back);
    // The analysis that is showing, in a list from which another can be chosen.
    const pickBox = make('select', 'ap-pick');
    pickBox.setAttribute('aria-label', N.analyses);
    all.forEach(function (a) { const o = make('option', '', names[a.id]); o.value = a.id; pickBox.appendChild(o); });
    pickBox.value = now;
    pickBox.addEventListener('change', function () { hideDeleteAsk(); lastLens = pickBox.value; S.showAnalysis(pickBox.value); });
    side.appendChild(pickBox);
    const at = all.map(function (a) { return a.id; }).indexOf(now);
    const count = make('p', 'ap-count', fill(N.analysisCount, { n: at + 1, total: all.length }) + ' · ');
    const more = button('', C.ANALYSIS.add);
    more.id = 'analysis-more';
    more.addEventListener('click', function () { showLenses(true); });
    count.appendChild(more);
    side.appendChild(count);

    // The analysis's question, large, and under it what the analysis is good for. The broker's own
    // analysis has, in place of a question, a line where they can give it a name.
    const P0 = preset || C.PRESET_OPEN;
    if (preset) side.appendChild(make('h2', 'ap-q', preset.question));
    else {
      const nameInput = make('input', 'ap-name');
      nameInput.type = 'text';
      nameInput.placeholder = C.PRESET_OPEN.name;
      nameInput.setAttribute('aria-label', C.PRESET_OPEN.name);
      nameInput.setAttribute('data-analysis-name', '1');
      nameInput.value = S.getAnalysisName();
      let naming = false;
      nameInput.addEventListener('focus', function () { naming = S.begin(); });
      nameInput.addEventListener('blur', function () { if (naming) S.commit(); naming = false; });
      nameInput.addEventListener('input', function () { S.setAnalysisName(nameInput.value); });
      side.appendChild(nameInput);
    }
    if (P0.why) side.appendChild(make('p', 'ap-why', P0.why));
    // The broker's own lenses are chosen here: per scale ('v' up and down, 'h' from left to right) the
    // choice and the words at its two ends, which can be changed. A ready-made analysis has none.
    if (!preset) {
      const L = S.getLenses();
      ['v', 'h'].forEach(function (axis) {
        const row = make('div', 'lens');
        row.appendChild(make('h3', '', C.LENS_LABELS[axis]));
        const sel = make('select');
        sel.setAttribute('aria-label', C.LENS_LABELS[axis]);
        sel.setAttribute('data-lens', axis);
        const option = function (value, label) { const o = make('option', '', label); o.value = value; sel.appendChild(o); };
        if (axis === 'h') option('none', C.LENS_NONE);
        S.lensChoices().forEach(function (l, i) { option(String(i), l.name); });
        option('own', C.LENS_OWN);
        const l = L[axis];
        let value = 'none';
        if (l) { value = 'own'; S.lensChoices().forEach(function (x, i) { if (x.name === l.name) value = String(i); }); }
        sel.value = value;
        sel.addEventListener('change', function () {
          focusEnd = sel.value === 'own' ? axis : '';
          if (sel.value === 'none') S.setLens(axis, null);
          else if (sel.value === 'own') S.setLens(axis, { name: C.LENS_OWN, high: '', low: '' });
          else S.setLens(axis, S.lensChoices()[Number(sel.value)]);
        });
        row.appendChild(sel);
        if (l) {
          const ends = make('div', 'ends');
          // The ends are in the order they are seen: top then bottom, left then right.
          (axis === 'v' ? ['high', 'low'] : ['low', 'high']).forEach(function (end) {
            const input = make('input');
            input.type = 'text';
            input.setAttribute('data-axis', axis);
            input.setAttribute('data-end', end);
            input.placeholder = C.LENS_ENDS[axis][end];
            input.setAttribute('aria-label', C.LENS_LABELS[axis] + ': ' + C.LENS_ENDS[axis][end]);
            input.value = l[end] || '';
            input.addEventListener('input', function () {
              const cur = S.getLenses()[axis];
              if (!cur) return;
              cur[end] = input.value;
              S.setLens(axis, cur);
            });
            ends.appendChild(input);
          });
          row.appendChild(ends);
          if (focusEnd === axis) { focusEnd = ''; setTimeout(function () { ends.querySelector('input').focus(); }, 0); }
        }
        side.appendChild(row);
      });
    }
    if (C.LAYER_FILTER) {
      const layerBox = make('div', '');
      layerBox.id = 'analysis-layers';
      const inNow = S.getLayers();
      C.LAYERS.forEach(function (l, i) {
        const b = button('', l.name);
        b.setAttribute('data-layer', l.id);
        b.setAttribute('aria-pressed', String(inNow.indexOf(l.id) >= 0));
        b.style.setProperty('--tint', 'var(--layer-' + (i + 1) + ')');
        b.addEventListener('click', function () {
          const on = S.getLayers().filter(function (x) { return x !== l.id; });
          if (b.getAttribute('aria-pressed') !== 'true') on.push(l.id);
          S.setLayers(on);
          drawAnalysis();
        });
        layerBox.appendChild(b);
      });
      side.appendChild(make('div', 'lsep'));
      side.appendChild(make('p', 'lt', C.ANALYSIS.layers));
      side.appendChild(layerBox);
    }
    // The takeaway, in the broker's own words, on a blue line that grows with the writing.
    side.appendChild(make('div', 'lsep'));
    const label = make('label', 'apt', C.ANALYSIS.takeaway);
    label.setAttribute('for', 'analysis-takeaway');
    side.appendChild(label);
    const ta = make('textarea', 'apa');
    ta.id = 'analysis-takeaway';
    ta.rows = 2;
    ta.setAttribute('data-takeaway', '1');
    ta.value = S.getTakeaway();
    const grow = function () { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
    // What is written in one go is one undo step.
    let own = false;
    ta.addEventListener('focus', function () { own = S.begin(); });
    ta.addEventListener('blur', function () { if (own) S.commit(); own = false; });
    ta.addEventListener('input', function () { S.setTakeaway(ta.value); grow(); });
    side.appendChild(ta);
    setTimeout(grow, 0);
    // Back to the page of analyses, where another can be chosen, or the step left (Iida, 2026-12-18: the
    // words say that more analyses are a choice; before, the button led on to the next one on the board).
    const next = button('btn solid ap-next', N.nextAnalysis + ' ');
    next.appendChild(BT.icon('next'));
    next.addEventListener('click', function () { showLenses(true); });
    side.appendChild(next);
    side.scrollTop = 0;
  }
  let focusEnd = '';

  // ---- the tabs ----

  function buildTabs() {
    const box = $('view-switch');
    stepDefs().forEach(function (v) {
      const b = button(''), parts = labelParts(v);
      b.appendChild(make('b', '', parts.num));
      b.appendChild(make('span', '', parts.name));
      b.setAttribute('data-view', v.id);
      box.appendChild(b);
    });
    // Save: narrower than the steps' tabs, so that it reads as an action, with an arrow into a tray.
    const save = button('save');
    save.setAttribute('data-view', 'save');
    save.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M2.5 11v2.5h11V11"/></svg>';
    save.appendChild(make('span', '', N.save));
    box.appendChild(save);
    // Every tab can be clicked at any time, whatever has been filled in.
    box.addEventListener('click', function (e) {
      const b = e.target.closest('button');
      if (b) goStep(b.getAttribute('data-view'));
    });
    $('next-step').addEventListener('click', function () { const to = nextStep(); if (to) goStep(to.id); });
    S.subscribe(function () { syncNext(); syncAnalysis(); syncEmpty(); });
  }

  // ---- the board's tools ----

  function syncZoom() { $('zoom-fit').textContent = V.zoomPercent() + '%'; }

  // A new observation from the tools goes to the free spot nearest the middle of what is on screen.
  function addObservation() {
    E.close();
    hideDeleteAsk();
    const c = V.viewCentre();
    const spot = V.freeSpot(c.x, c.y, C.ITEM_WIDTH, 110);
    if (V.getMode() === 'map') { E.openNew('factor', spot.x, spot.y); return; }
    // In an analysis the card also needs a place on the map, where it has not been put yet.
    const onMap = S.freeFactorSpot();
    const id = E.openNew('factor', onMap.x, onMap.y);
    S.setPlace(id, S.currentAnalysis(), spot);
  }
  // A new note appears at once in a free spot, with the cursor in it. It asks nothing first.
  function addNote() {
    E.close();
    hideDeleteAsk();
    const c = V.viewCentre();
    const spot = V.freeSpot(c.x, c.y, C.ITEM_WIDTH, 60);
    E.openNew('note', spot.x, spot.y);
  }

  function wireDock() {
    const label = function (id, text) { $(id).setAttribute('aria-label', text); $(id).title = text; };
    label('undo', N.undo); label('redo', N.redo);
    label('zoom-out', N.zoomOut); label('zoom-in', N.zoomIn); label('zoom-fit', N.zoomFit);
    $('add-note').textContent = N.addNote;
    $('empty-title').textContent = N.emptyTitle;
    $('empty-add').textContent = N.emptyAdd;
    $('empty-add').addEventListener('click', addObservation);
    $('add-factor').textContent = N.addObservation;
    $('undo').addEventListener('click', function () { E.close(); hideDeleteAsk(); S.undo(); });
    $('redo').addEventListener('click', function () { E.close(); hideDeleteAsk(); S.redo(); });
    // Also on while something is being edited: Undo then closes it and takes that editing back.
    const syncUndo = function () {
      $('undo').disabled = !S.canUndo() && !S.inTransaction();
      $('redo').disabled = !S.canRedo();
    };
    S.subscribe(syncUndo);
    syncUndo();
    $('zoom-out').addEventListener('click', function () { V.zoomBy(1 / 1.2); });
    $('zoom-in').addEventListener('click', function () { V.zoomBy(1.2); });
    $('zoom-fit').addEventListener('click', function () { setRoom(); V.fit(); });
    $('add-factor').addEventListener('click', addObservation);
    $('add-note').addEventListener('click', addNote);
    $('add-action').addEventListener('click', function () {
      E.close();
      const c = V.viewCentre();
      if (stageDef().columns) {
        const spot = V.newActionSpot();
        const id = E.openNew('action', c.x, c.y);
        S.setPlace(id, 'actions', spot);
        V.revealItem(id);
        return;
      }
      E.openNew('action', c.x, c.y);
    });
    // The tools keep the keyboard where it is (on the board, or in a note being typed).
    $('dock').addEventListener('mousedown', function (e) { e.preventDefault(); });
  }

  // ---- the top bar: File and Help ----

  function closeMenus() {
    ['file', 'help'].forEach(function (name) {
      $(name + '-menu').hidden = true;
      $(name + '-toggle').setAttribute('aria-expanded', 'false');
    });
  }
  function showInstructions(on) {
    $('instructions-panel').hidden = !on;
    $('instructions-toggle').setAttribute('aria-expanded', String(on));
  }

  // The Example button shows the example board; pressed again it brings back the broker's own board.
  // `board`: the board to show as the example; BT.demoBoard if left out (the tour shows parts of it).
  function setDemo(on, board) {
    E.close();
    hideDeleteAsk();
    if (on && (board || BT.demoBoard)) {
      const err = S.showDemo(board || BT.demoBoard);
      if (err) api.notice(err);
    } else {
      S.leaveDemo();
    }
    $('demo').setAttribute('aria-pressed', String(S.inDemo()));
    $('demo').textContent = S.inDemo() ? C.DEMO_BUTTON_ON : C.DEMO_BUTTON;
    // The example board is not the broker's to clear.
    $('clear-board').disabled = S.inDemo();
    V.select(null);
    V.forgetViews();
    fitted = {};
    P.forget();
    if (step) goStep(step);
  }
  api.setDemo = setDemo;

  // Runs `fn` once the window about the beta is closed; at once if it is not showing. (The tour's own
  // window waits for it.)
  let afterBeta = [];
  api.afterBeta = function (fn) { if ($('beta-notice').hidden) fn(); else afterBeta.push(fn); };

  // After the whole board has been replaced (a file opened, the board cleared): the step that is showing is
  // drawn again from the new board.
  api.boardReplaced = function () {
    E.close();
    hideDeleteAsk();
    V.select(null);
    V.forgetViews();
    fitted = {};
    P.forget();
    goStep(S.getMode() || !S.ownBoardEmpty() ? step : C.REFLECT.id);
  };

  function wireToolbar() {
    // The aim stays at the top of every step: the one-sentence aim, or a question while there is none.
    // Clicking it goes to where the aim is written, the first question of Reflect.
    $('aim-label').textContent = C.AIM_TITLE;
    const syncAim = function () {
      const aim = (S.getBoard().aspiration[C.ASPIRATION_QUESTIONS[0].id] || '').trim();
      $('aim-text').textContent = aim || C.AIM_EMPTY;
      $('aim-title').classList.toggle('empty', !aim);
    };
    S.subscribe(syncAim);
    syncAim();
    $('aim-title').addEventListener('click', function () { goStep(C.REFLECT.id); P.goTo(0); });

    // The two menus.
    $('file-toggle').textContent = N.file;
    $('help-toggle').textContent = N.help;
    $('open-file').textContent = N.openFile;
    $('clear-board').textContent = N.clearBoard;
    $('instructions-toggle').textContent = N.instructions;
    $('demo').textContent = C.DEMO_BUTTON;
    ['file', 'help'].forEach(function (name) {
      $(name + '-toggle').addEventListener('click', function () {
        const open = $(name + '-menu').hidden;
        closeMenus();
        $(name + '-menu').hidden = !open;
        $(name + '-toggle').setAttribute('aria-expanded', String(open));
      });
    });
    // A press anywhere else closes the menus and the Instructions, and so does Escape.
    document.addEventListener('pointerdown', function (e) {
      if (!e.target.closest('.menu-wrap')) closeMenus();
      if (!e.target.closest('#instructions-panel') && !e.target.closest('#help-menu')) showInstructions(false);
    }, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeMenus(); showInstructions(false); } }, true);

    // The tag that says the tool is in beta, with more about it while the pointer or the keyboard is on it.
    $('beta').hidden = !(C.BETA && C.BETA.label);
    if (C.BETA) { $('beta-label').textContent = C.BETA.label; $('beta-info').textContent = C.BETA.info || ''; }
    // The window that says the tool is in beta and which version: by itself the first time this version is
    // opened in a browser, and again whenever the Beta tag is pressed.
    const B = C.BETA && C.BETA.notice, SEEN = 'brokers-tool-beta-seen-v7';
    const showBeta = function (on) {
      $('beta-notice').hidden = !on;
      // After the page behind it has settled, so that the keyboard is not left in one of its texts.
      if (on) setTimeout(function () { if (!$('beta-notice').hidden) $('beta-notice-ok').focus(); }, 80);
      else { const run = afterBeta; afterBeta = []; run.forEach(function (fn) { fn(); }); }
    };
    if (B) {
      $('beta-notice-label').textContent = B.label + ' ' + C.BETA.version;
      $('beta-notice-title').textContent = B.title;
      B.text.forEach(function (t) {
        const p = document.createElement('p'), b = document.createElement('strong');
        b.textContent = t.lead;
        p.appendChild(b);
        if (t.text) p.appendChild(document.createTextNode(' ' + t.text));
        $('beta-notice-text').appendChild(p);
      });
      fillContact($('beta-notice-contact'));
      $('beta-notice-ok').textContent = B.ok;
      $('beta-notice-ok').addEventListener('click', function () { showBeta(false); });
      // A press beside the window closes it, and so does Escape; the other keys do nothing meanwhile.
      $('beta-notice').addEventListener('mousedown', function (e) { if (e.target === $('beta-notice')) showBeta(false); });
      document.addEventListener('keydown', function (e) {
        if ($('beta-notice').hidden) return;
        if (e.key === 'Escape') showBeta(false);
        if (e.key === 'Tab') { e.preventDefault(); $('beta-notice-ok').focus(); }
        if (e.key !== 'Enter' && e.key !== ' ') e.stopImmediatePropagation();
      }, true);
      $('beta').addEventListener('click', function () { showBeta(true); });
      $('beta').addEventListener('keydown', function (e) { if (e.key === 'Enter') showBeta(true); });
      let seen = true;
      try { seen = window.localStorage.getItem(SEEN) === C.BETA.version; } catch (e) { seen = true; }
      if (!seen) {
        try { window.localStorage.setItem(SEEN, C.BETA.version); } catch (e) { /* shown again next time */ }
        showBeta(true);
      }
    }
    $('demo').hidden = !BT.demoBoard;
    // The button shows the example board, with the tour on offer in the strip (js/tour.js); pressed again it
    // goes back to the broker's own board.
    $('demo').addEventListener('click', function () { closeMenus(); if (S.inDemo()) BT.tour.leave(); else BT.tour.explore(); });
    $('instructions-toggle').addEventListener('click', function () { const on = $('instructions-panel').hidden; closeMenus(); showInstructions(on); });
    $('open-file').addEventListener('click', function () {
      closeMenus();
      E.close();
      // A file is opened as the broker's own board, not over the example.
      if (S.inDemo()) setDemo(false);
      $('file-input').click();
    });
    // Clear board empties the broker's own board, aim included, after asking; the board can be saved from the question.
    $('clear-board').addEventListener('click', function () {
      closeMenus();
      E.close();
      api.confirm('Clear everything on the board, including the aim? Save a file first if you want to keep it.', 'Clear board', function () {
        S.newBoard();
        api.boardReplaced();
      }, true, true);
    });
    $('dialog-save').addEventListener('click', function () { BT.io.saveFile(); });
    $('file-input').addEventListener('change', function () {
      const file = $('file-input').files[0];
      $('file-input').value = '';
      // On the pages for coming back the file is first shown by its name; in the tool it is opened after asking.
      if (file && start) startFile(file); else if (file) BT.io.openFile(file);
    });
    $('notice-close').addEventListener('click', function () { api.notice(''); });
    $('dialog-cancel').addEventListener('click', function () { closeDialog(false); });
    $('dialog-ok').addEventListener('click', function () { closeDialog(true); });
  }

  // ---- keyboard ----

  // The card last copied with Ctrl/Cmd+C, as it was then, and how many times it has been pasted.
  let copied = null;

  function onKeyDown(e) {
    if (!$('dialog').hidden) {
      if (e.key === 'Escape') closeDialog(false);
      // While a question is open, the keys do nothing else; Tab stays among its buttons.
      if (e.key === 'Tab') {
        const all = [].slice.call($('dialog').querySelectorAll('button')).filter(function (b) { return !b.hidden; });
        const i = all.indexOf(document.activeElement);
        e.preventDefault();
        all[(i + (e.shiftKey ? all.length - 1 : 1)) % all.length].focus();
      }
      e.stopImmediatePropagation();     // (js/tour.js listens too)
      return;
    }
    const tag = e.target && e.target.tagName;
    // In a text field the keys keep their usual meaning, including Cmd/Ctrl+Z for undoing typing.
    if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
    // The small question beside a card: Escape keeps the card.
    if (askingFor) { if (e.key === 'Escape') { e.preventDefault(); hideDeleteAsk(); } return; }
    // With a card open and the keyboard outside its fields (after a click on the card itself, say): Escape
    // still closes it, and Tab goes into the card, never to the dimmed board behind it.
    if (E.isCard()) {
      if (e.key === 'Escape') { e.preventDefault(); E.close(); }
      else if (e.key === 'Tab' && !$('card').contains(document.activeElement)) { e.preventDefault(); const f = $('card').querySelector('textarea, button'); if (f) f.focus(); }
      return;
    }

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      E.close();
      if (e.shiftKey) S.redo(); else S.undo();
    } else if (!onBoard() || (analysing() && lensOpen)) {
      return;
    } else if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'c') {
      // Copies the selected card, unless words on the page are selected: then the key copies those as usual.
      const sel = V.getSelection(), it = sel && sel.type === 'item' ? S.getItem(sel.id) : null;
      if (!it || String(window.getSelection ? window.getSelection() : '')) return;
      e.preventDefault();
      copied = { item: JSON.parse(JSON.stringify(it)), times: 0 };
    } else if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'v') {
      // Pastes a copy beside the card that was copied, and selects it.
      if (!copied) return;
      e.preventDefault();
      E.close();
      // The copy starts from where the card is now, if it is still there, so that it lands beside it.
      const live = S.getItem(copied.item.id);
      const from = live ? Object.assign({}, copied.item, { x: live.x, y: live.y, views: live.views ? JSON.parse(JSON.stringify(live.views)) : undefined }) : copied.item;
      copied.times += 1;
      const id = S.pasteItem(from, copied.times, V.getMode() === 'map' ? '' : S.currentAnalysis());
      if (id) V.select({ type: 'item', id: id });
    } else if (e.key === 'Enter') {
      // Enter on a selected card opens it: the keyboard way to do a double-click.
      const sel = V.getSelection();
      if (!sel || sel.type !== 'item' || e.target.closest && e.target.closest('button')) return;
      e.preventDefault();
      E.open(sel.id);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      const sel = V.getSelection();
      if (!sel) return;
      e.preventDefault();
      E.close();
      // A card asks first; a connection, which can be drawn again in a moment, does not.
      if (sel.type === 'item') askDelete(sel.id); else V.deleteSelection();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      E.close();
      V.select(null);
    }
  }

  // ---- start-up ----

  api.init = function () {
    let store = null;
    try { store = window.localStorage; } catch (e) { store = null; }
    S.init(store);

    buildInstructions();
    wireToolbar();
    wireDock();
    wireDeleteAsk();

    // One click selects a card: it can then be dragged, connected from its points, or deleted with a key,
    // and the pen button on its corner opens it. A double-click opens it too. A note is typed in place.
    V.handlers.onItemClick = function () { hideDeleteAsk(); };
    // The card opens a moment after the press that asked for it has ended. Opened during the press, the
    // large card would appear under the pointer and take the rest of the click: whatever button of it
    // happened to be there would be pressed.
    const soon = function (fn) { setTimeout(fn, 0); };
    V.handlers.onEditItem = function (id) { hideDeleteAsk(); soon(function () { if (S.getItem(id)) E.open(id); }); };
    V.handlers.onBackgroundClick = function () { hideDeleteAsk(); E.close(); };
    V.handlers.onGestureStart = function () { hideDeleteAsk(); E.checkpoint(); };
    // A double-click on empty board adds an observation there. In an analysis the new observation also
    // gets a free spot on the map.
    V.handlers.onBackgroundDoubleClick = function (p) {
      // (Only on the Observe board: Analyze has no way to add an observation since 2026-12-17.)
      soon(function () { if (V.getMode() === 'map') E.openNew('factor', p.x, p.y); });
    };
    V.handlers.onViewChange = function () { E.reposition(); syncConnectionMenu(); syncZoom(); if (askingFor) hideDeleteAsk(); };
    V.handlers.onSelectionChange = function () { syncConnectionMenu(); };

    V.init($('board'));
    // New cards never land under the floating tools or the Next button.
    V.setAvoid(function () { return [$('dock'), $('next-step')].filter(function (e) { return e.offsetParent !== null; }).map(function (e) { return e.getBoundingClientRect(); }); });
    E.init($('editor'));
    P.init($('page'));
    wireConnectionMenu();
    buildTabs();
    S.subscribe(syncConnectionMenu);
    document.addEventListener('keydown', onKeyDown);
    // In Analyze the area fills the room it has, so it follows the window. The map stays as it is.
    window.addEventListener('resize', function () { if (charting()) { setRoom(); V.home(); } });

    // The tool opens in the first step (after the front page: see openStart).
    goStep(C.REFLECT.id);
    if (BT.startExample || S.demoWasOn()) setDemo(true);     // the example stays on over a reload
    BT.tour.init({ example: !!BT.startExample });
    // An example asked for in the address opens in its own stage.
    if (BT.startExample) goStep(BT.startExample.stage || C.VIEWS[0].id);
    // With ?step= in the address the tool opens in that step (for looking at one step while working on it).
    const want = /[?&]step=(\w+)/.exec(window.location.search);
    if (want && (want[1] === 'save' || stepDefs().some(function (d) { return d.id === want[1]; }))) goStep(want[1]);

    buildWelcome();
    openStart();

    if (!S.storageAvailable()) {
      api.notice('This browser is not saving the board. It will be lost if the page is refreshed or closed. Use Save to keep it.');
    }
  };

  return api;
})();
