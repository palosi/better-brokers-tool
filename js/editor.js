window.BT = window.BT || {};

// Editing what is on the board. An observation opens as a large card in the middle of the sheet, over the
// dimmed board (Tuike's interaction spec, section 1); a note is typed in place on the board.
BT.editor = (function () {
  const C = BT.config, S = BT.state, V = BT.canvas;
  const api = {};
  const N = C.NEW_LOOK;

  let box;               // #editor: holds the text box of a note being typed
  let scrim, card;       // #card-scrim and, in it, #card: the open card
  // What is being edited: { id, cat, own, panel, textarea, fresh }.
  // panel is true for the open card, false for a note, which is typed in place on the board.
  let current = null;
  // When the large card was last opened. The press that opens a card (a double-click, the pen button) ends
  // a moment later, by then over the card, and must not press whatever part of the card is under it.
  let openedAt = 0;
  function tooSoon() { return Date.now() - openedAt < 300; }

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

  function board() { return document.getElementById('board'); }

  function hide() {
    box.hidden = true;
    box.textContent = '';
    scrim.hidden = true;
    card.textContent = '';
    document.body.classList.remove('card-open');
    V.setHighlight(null);
    board().inert = false;
    board().classList.remove('typing');
  }

  // The entry of C.VIEWS for the stage that is showing.
  function stageDef() { return C.VIEWS.filter(function (v) { return v.id === V.getMode(); })[0] || {}; }

  // ---- the open card ----

  // Two columns, split by a thin line. Left: the label, the text field with the step's question inside its
  // box, the prompt with its two buttons, and Delete. Right: what the observation relates to.
  function buildFactor(item) {
    const id = item.id, T = C.FACTOR_EDITOR;
    card.textContent = '';
    const close = button('card-close', '✕');
    close.setAttribute('aria-label', T.closeLabel);
    close.setAttribute('data-close', '1');
    close.addEventListener('click', function () { api.close(); });
    const cols = make('div', 'card-cols'), left = make('div', 'card-left'), right = make('div', 'card-right');
    cols.appendChild(left);
    cols.appendChild(right);
    card.appendChild(cols);
    card.appendChild(close);

    // -- left: the observation itself --
    const label = make('div', 'card-label', C.FACTOR_KINDS[0].label);
    label.id = 'card-label';
    left.appendChild(label);
    const field = make('div', 'card-text');
    const q = make('label', '', T.descriptionQuestion);
    q.setAttribute('for', 'card-textarea');
    const ta = make('textarea');
    ta.id = 'card-textarea';
    ta.value = item.text;
    let syncAsk = function () {};
    ta.addEventListener('input', function () { S.updateItem(id, { text: ta.value }); syncAsk(); });
    field.appendChild(q);
    field.appendChild(ta);
    field.addEventListener('mousedown', function (e) { if (e.target === field) { e.preventDefault(); ta.focus(); } });
    left.appendChild(field);

    // The prompt: one more question, and two buttons that each add a new observation, connected to this
    // one. Not in a step with a scale, where the cards are sorted and not added to from one another.
    const st = stageDef();
    if (!st.scale) {
      const prompt = make('div', 'card-prompt');
      prompt.appendChild(make('h3', '', T.askHeading));
      const row = make('div', 'card-prompt-buttons');
      const asks = [['next', T.nextButton], ['why', T.whyButton]].map(function (a) {
        const b = button('', a[1]);
        b.setAttribute('data-ask', a[0]);
        b.addEventListener('click', function () { api.openAsk(id, a[0]); });
        row.appendChild(b);
        return b;
      });
      // They wait until this observation has been described.
      syncAsk = function () { asks.forEach(function (b) { b.disabled = !ta.value.trim(); }); };
      syncAsk();
      prompt.appendChild(row);
      left.appendChild(prompt);
    }

    // Delete, at the bottom left, far from the cross. It asks first, inside the card, in its own place.
    const foot = make('div', 'card-foot');
    const showDelete = function () {
      foot.textContent = '';
      const del = button('card-delete', T.deleteLabel);
      del.setAttribute('data-delete', '1');
      del.addEventListener('click', function () {
        foot.textContent = '';
        const ask = make('div', 'card-confirm');
        ask.setAttribute('role', 'alertdialog');
        ask.appendChild(make('span', '', N.deleteQuestion));
        const keep = button('ask-keep', N.keep), yes = button('ask-delete', T.deleteLabel);
        yes.setAttribute('data-delete-yes', '1');
        keep.addEventListener('click', function () { showDelete(); setTimeout(function () { const b = foot.querySelector('button'); if (b) b.focus(); }, 0); });
        yes.addEventListener('click', function () { api.remove(); });
        ask.appendChild(keep);
        ask.appendChild(yes);
        foot.appendChild(ask);
        keep.focus();
      });
      foot.appendChild(del);
    };
    showDelete();
    left.appendChild(foot);

    // -- right: what it relates to --
    right.appendChild(make('div', 'card-q', T.layerQuestion));
    let chosen = item.layer || '';
    let ownWords = chosen === C.LAYER_OTHER.id ? (item.relates || '').replace(/\s+/g, ' ').trim() : '';
    let tint = chosen === C.LAYER_OTHER.id && item.tint ? item.tint : 0;
    const same = function (a, b) { return a.trim().toLowerCase() === b.trim().toLowerCase(); };
    const pills = [];
    const refresh = function () {
      pills.forEach(function (p) { p.el.setAttribute('aria-pressed', String(p.id === chosen)); });
    };
    // The nine types: one row per theme, its name above the row. One can be chosen, or none; pressing the
    // chosen one again takes it away. A chosen one fills with its colour and gets a darker edge.
    C.LAYER_THEMES.forEach(function (t) {
      right.appendChild(make('div', 'theme', t.name));
      const row = make('div', 'types');
      C.LAYERS.forEach(function (l, i) {
        if (l.theme !== t.id) return;
        const b = button('type', l.name);
        b.setAttribute('data-layer', l.id);
        b.style.setProperty('--fill', 'var(--layer-' + (i + 1) + ')');
        b.style.setProperty('--edge', t.edge);
        b.addEventListener('click', function () {
          chosen = chosen === l.id ? '' : l.id;
          ownWords = ''; tint = 0;
          S.updateItem(id, { layer: chosen, relates: '', tint: 0 });
          refresh();
          drawOwn();
        });
        pills.push({ el: b, id: l.id });
        row.appendChild(b);
      });
      right.appendChild(row);
    });
    refresh();

    // Other: the broker's own types. Those already on the board, each once, in the colour it was first
    // given; the first few, then one button that shows the rest. Under them, on its own line, the button
    // that adds a new one: pressed, it becomes a field with five colours beside it.
    right.appendChild(make('div', 'theme', C.LAYER_OTHER.name));
    const ownBox = make('div', '');
    right.appendChild(ownBox);
    let unfolded = false, adding = false;
    const ownTypes = function () {
      const list = [];
      S.getBoard().items.forEach(function (it) {
        const words = it.layer === C.LAYER_OTHER.id && it.relates ? it.relates.replace(/\s+/g, ' ').trim() : '';
        if (!words || list.some(function (u) { return same(u.words, words); })) return;
        list.push({ words: words, tint: it.tint || 0 });
      });
      return list;
    };
    const choose = function (words, t) {
      chosen = C.LAYER_OTHER.id; ownWords = words; tint = t || 0;
      S.updateItem(id, { layer: chosen, relates: words, tint: tint });
      refresh();
    };
    function drawOwn(focusFrom) {
      ownBox.textContent = '';
      const list = ownTypes(), row = make('div', 'types used');
      const isOn = function (u) { return chosen === C.LAYER_OTHER.id && same(ownWords, u.words); };
      // Folded, the row shows the first few; the chosen one always stays in view.
      const shown = unfolded ? list : list.filter(function (u, i) { return i < C.OWN_TYPES_SHOWN || isOn(u); });
      const made = [];
      shown.forEach(function (u) {
        const b = button('type', u.words);
        b.setAttribute('data-own', u.words);
        b.title = u.words;
        b.style.setProperty('--fill', S.ownColour(u.tint) || 'var(--wash)');
        b.style.setProperty('--edge', S.ownEdge(u.tint) || '#555555');
        b.setAttribute('aria-pressed', String(isOn(u)));
        b.addEventListener('click', function () {
          if (isOn(u)) { chosen = ''; ownWords = ''; tint = 0; S.updateItem(id, { layer: '', relates: '', tint: 0 }); refresh(); }
          else choose(u.words, u.tint);
          drawOwn();
        });
        row.appendChild(b);
        made.push(b);
      });
      if (list.length > shown.length) {
        const more = button('type more', fill(N.showMore, { n: list.length - shown.length }));
        more.setAttribute('data-more', '1');
        more.addEventListener('click', function () { unfolded = true; drawOwn(shown.length); });
        row.appendChild(more);
      }
      if (list.length) ownBox.appendChild(row);
      // After "Show … more", the keyboard goes to the first type it revealed.
      if (typeof focusFrom === 'number' && made[focusFrom]) made[focusFrom].focus();
      const line = make('div', 'own-new');
      if (!adding) {
        const add = button('type add', N.writeOwn);
        add.setAttribute('data-own-add', '1');
        add.addEventListener('click', function () { adding = true; drawOwn(); });
        line.appendChild(add);
        ownBox.appendChild(line);
        if (focusFrom === 'add') add.focus();
        return;
      }
      const input = make('input');
      input.type = 'text';
      input.maxLength = 40;
      input.placeholder = C.LAYER_OTHER.placeholder;
      input.setAttribute('aria-label', N.ownName);
      input.setAttribute('data-own-name', '1');
      let pick = 0, done = false;
      const dots = make('div', 'own-colours');
      const paint = function () {
        input.style.setProperty('--fill', S.ownColour(pick) || '');
        for (let i = 0; i < dots.children.length; i++) dots.children[i].setAttribute('aria-pressed', String(Number(dots.children[i].getAttribute('data-tint')) === pick));
      };
      C.OWN_COLOURS.forEach(function (c, ci) {
        const n = ci * 5 + 3;     // the middle of the colour's five numbers (see C.OWN_COLOURS)
        const dot = button('own-colour');
        dot.setAttribute('data-tint', String(n));
        dot.setAttribute('aria-label', c.name);
        dot.style.background = c.colour;
        dot.style.setProperty('--edge', c.edge);
        // Choosing a colour keeps the cursor in the name.
        dot.addEventListener('mousedown', function (e) { e.preventDefault(); });
        dot.addEventListener('click', function () { pick = pick === n ? 0 : n; paint(); input.focus(); });
        dots.appendChild(dot);
      });
      // Enter, or clicking away, saves the new type and chooses it for this card. An empty name saves
      // nothing; a name that is already there chooses that one. Escape cancels the new type only.
      const finish = function (save) {
        if (done) return;
        done = true;
        adding = false;
        const words = input.value.replace(/\s+/g, ' ').trim();
        if (save && words) {
          const old = ownTypes().filter(function (u) { return same(u.words, words); })[0];
          if (old) choose(old.words, old.tint); else choose(words, pick);
        }
        drawOwn(save ? undefined : 'add');
      };
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); finish(true); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
      });
      line.addEventListener('focusout', function () {
        setTimeout(function () { if (!done && !line.contains(document.activeElement)) finish(true); }, 0);
      });
      line.appendChild(input);
      line.appendChild(dots);
      ownBox.appendChild(line);
      paint();
      input.focus();
    }
    drawOwn();
    return ta;
  }

  // An action (only on boards saved when the tool had them): its text, and Delete.
  function buildAction(item) {
    const id = item.id;
    card.textContent = '';
    const close = button('card-close', '✕');
    close.setAttribute('aria-label', C.FACTOR_EDITOR.closeLabel);
    close.addEventListener('click', function () { api.close(); });
    const left = make('div', 'card-left');
    const label = make('div', 'card-label', C.ACTION_EDITOR.title);
    label.id = 'card-label';
    left.appendChild(label);
    const field = make('div', 'card-text');
    const q = make('label', '', C.ACTION_EDITOR.descriptionQuestion);
    q.setAttribute('for', 'card-textarea');
    const ta = make('textarea');
    ta.id = 'card-textarea';
    ta.value = item.text;
    ta.addEventListener('input', function () { S.updateItem(id, { text: ta.value }); });
    field.appendChild(q);
    field.appendChild(ta);
    left.appendChild(field);
    const foot = make('div', 'card-foot');
    const del = button('card-delete', C.FACTOR_EDITOR.deleteLabel);
    del.addEventListener('click', function () { api.remove(); });
    foot.appendChild(del);
    left.appendChild(foot);
    card.appendChild(left);
    card.appendChild(close);
    return ta;
  }

  // sourceId: the observation this new one was asked from. It gets a halo on the board for as long as the
  // new one is open.
  // fresh: the item was added just now, by the same click that opened the editor.
  function openItem(id, own, sourceId, fresh) {
    const item = S.getItem(id);
    if (!item) { if (own) S.cancel(); return; }
    const cat = S.category(item.kind);
    current = { target: 'item', id: id, cat: cat, own: own, panel: cat !== 'note', textarea: null, fresh: !!fresh, focus: null };
    V.setHighlight(sourceId || null);
    V.select({ type: 'item', id: id });
    box.textContent = '';
    let focus;
    if (cat === 'note') {
      focus = make('textarea');
      focus.rows = 1;
      focus.value = item.text;
      focus.addEventListener('input', function () { S.updateItem(id, { text: focus.value }); });
      current.textarea = focus;
      box.appendChild(focus);
      box.className = 'editor inline note';
      box.hidden = false;
      // While a note is being typed, its connection points and its outline are hidden.
      board().classList.add('typing');
    } else {
      focus = cat === 'action' ? buildAction(item) : buildFactor(item);
      openedAt = Date.now();
      scrim.hidden = false;
      document.body.classList.add('card-open');
      // The board behind the card cannot be reached with Tab while the card is open.
      board().inert = true;
    }
    api.reposition();
    current.focus = focus;
    // The cursor goes to the end of the text.
    focus.focus({ preventScroll: true });
    focus.setSelectionRange(focus.value.length, focus.value.length);
  }

  // ---- public ----

  api.isOpen = function () { return current !== null; };
  // Whether the large card is open (and not a note being typed).
  api.isCard = function () { return !!current && current.panel; };

  // Opens an existing observation in the middle (or, for a note, starts typing in it).
  api.open = function (id) {
    if (current && current.id === id) return;
    api.close();
    openItem(id, S.begin(), null, false);
  };

  // Adds an item and opens it. kind: 'factor', 'action' or 'note'.
  api.openNew = function (kind, x, y) {
    api.close();
    const own = S.begin();
    // A note belongs to the view it is written in: the analysis that is showing, or the map.
    const id = S.addItem(kind === 'factor' ? C.DEFAULT_FACTOR_KIND : kind, x, y, V.getMode() === 'map' ? null : S.currentAnalysis());
    V.revealItem(id);
    openItem(id, own, null, true);
    return id;
  };

  // The prompt's two buttons: keeps what is in the open card and closes it, makes a new card that this one
  // shapes (mode 'next') or that shapes this one (mode 'why'), connected in that direction, and opens the
  // new card in the middle. The new card goes to the free spot nearest the one it came from. The new
  // observation and its connection are one undo step.
  api.openAsk = function (sourceId, mode) {
    api.close();
    const source = S.getItem(sourceId);
    if (!source || S.category(source.kind) !== 'factor' || source.kind === 'factor') return;
    const next = mode === 'next';
    const own = S.begin();
    const p = V.freeSpot(source.x, source.y, C.ITEM_WIDTH, 110, true);
    const id = S.addItem(C.DEFAULT_FACTOR_KIND, p.x, p.y);
    if (next) S.addConnection(sourceId, id, 'to'); else S.addConnection(id, sourceId, 'to');
    openItem(id, own, sourceId, true);
  };

  // Closes the editor and keeps the changes as one undo step.
  api.close = function () {
    if (!current) return;
    const c = current;
    current = null;
    hide();
    const item = S.getItem(c.id);
    // An observation that was added just now and left without a description is removed again, together
    // with the connection it was made with.
    if (item && (item.kind === 'factor' || (c.fresh && (c.cat === 'factor' || c.cat === 'action') && !item.text.trim()))) {
      if (c.own && !c.split) S.cancel();
      else { S.removeItem(c.id); if (c.own) S.commit(); }
      if (api.onIdle) api.onIdle();
      return;
    }
    // An empty note is removed.
    if (item && item.kind === 'note' && !item.text.trim()) S.removeItem(c.id);
    if (c.own) S.commit();
    // The card sits where it was, selected and in view, and the keyboard goes back to it.
    if (S.getItem(c.id)) { V.revealItem(c.id); if (c.panel) V.focusItem(c.id); }
    if (api.onIdle) api.onIdle();
  };

  // Called when a card is about to be dragged or resized on the board. What was written so far becomes its
  // own undo step, so that undoing the move does not take the writing with it.
  api.checkpoint = function () {
    if (!current || !current.own) return;
    S.commit();
    current.own = S.begin();
    current.split = true;
  };

  // Closes the open card and deletes it, with its connections, as one undo step.
  api.remove = function () {
    if (!current) return;
    const c = current;
    current = null;
    hide();
    S.removeItem(c.id);
    if (c.own) S.commit();
    if (api.onIdle) api.onIdle();
  };

  // Keeps a note's text box on top of the note. Called after every state or view change.
  api.reposition = function () {
    if (!current || current.panel) return;
    const stage = box.parentNode.getBoundingClientRect();
    const k = V.getZoom();
    const r = V.itemScreenRect(current.id);
    if (!r) return;
    const ta = current.textarea;
    box.style.width = r.width + 'px';
    box.style.left = (r.left - stage.left) + 'px';
    box.style.top = (r.top - stage.top) + 'px';
    ta.style.fontSize = (13 * k) + 'px';
    ta.style.lineHeight = (17.5 * k) + 'px';
    ta.style.padding = (10 * k) + 'px ' + (13 * k) + 'px';
    ta.style.borderRadius = (11 * k) + 'px';
    ta.style.height = 'auto';
    ta.style.height = Math.max(r.height, ta.scrollHeight) + 'px';
  };

  function onStateChange() {
    if (!current) return;
    if (!S.getItem(current.id)) { current = null; hide(); if (api.onIdle) api.onIdle(); return; }
    api.reposition();
  }

  api.init = function (element) {
    box = element;
    scrim = document.getElementById('card-scrim');
    card = document.getElementById('card');
    S.subscribe(onStateChange);

    // In the open card: Escape closes and keeps what was written, and Tab stays inside the card.
    card.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); api.close(); return; }
      if (e.key !== 'Tab') return;
      const all = [].slice.call(card.querySelectorAll('button, textarea, input')).filter(function (x) { return !x.disabled && x.offsetParent !== null; });
      if (!all.length) return;
      const first = all[0], last = all[all.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    // A press on the dimmed board closes the card and keeps what was written.
    scrim.addEventListener('mousedown', function (e) { if (e.target === scrim && !tooSoon()) { e.preventDefault(); api.close(); } });
    scrim.addEventListener('click', function (e) { if (tooSoon()) { e.stopPropagation(); e.preventDefault(); } }, true);
    // A new press anywhere is the user's own, whatever the clock says.
    document.addEventListener('pointerdown', function () { openedAt = 0; }, true);

    // A note typed on the board is a quick line: Enter closes, Shift+Enter is the line break, Escape closes.
    box.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); api.close(); }
      else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); api.close(); }
    });

    // A note being typed can be moved by dragging the frame around its text box.
    // The move belongs to the same undo step as the typing.
    box.addEventListener('mousedown', function (e) { if (e.target === box) e.preventDefault(); });
    box.addEventListener('pointerdown', function (e) {
      if (e.target !== box || e.button !== 0 || !current || current.cat !== 'note') return;
      const item = S.getItem(current.id);
      if (!item) return;
      const id = current.id, x0 = item.x, y0 = item.y, sx = e.clientX, sy = e.clientY;
      const move = function (ev) {
        const k = V.getZoom();
        S.updateItem(id, { x: x0 + (ev.clientX - sx) / k, y: y0 + (ev.clientY - sy) / k });
      };
      const stop = function () {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', stop);
        window.removeEventListener('pointercancel', stop);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', stop);
      window.addEventListener('pointercancel', stop);
    });

    // While a note is being typed, a press outside it closes it and keeps the text. The note itself stays
    // where it is and can be connected from its points.
    document.addEventListener('pointerdown', function (e) {
      if (!current || current.panel || box.contains(e.target)) return;
      const t = e.target;
      if (t.closest) {
        const itemEl = t.closest('[data-item-id]');
        if (itemEl && itemEl.getAttribute('data-item-id') === current.id) { e.stopPropagation(); return; }
        const handle = t.closest('[data-handle]');
        if (handle && handle.getAttribute('data-handle') === current.id) return;
      }
      api.close();
    }, true);
  };

  return api;
})();
