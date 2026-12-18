window.BT = window.BT || {};

// The pages that take the place of the board: Reflect and Articulate (one question at a time, with a list of
// the questions on the left and an overview at the end) and Save (Tuike's interaction spec, sections 4, 5c
// and 5d).
BT.pages = (function () {
  const C = BT.config, S = BT.state, V = BT.canvas;
  const api = {};
  const N = C.NEW_LOOK;

  let box;                     // #page
  let showing = '';            // 'reflect', 'carry', 'save' or '' while the board is showing
  // Which question each page is at, counted from 0; the number of questions stands for the overview.
  // Null until the page has been shown for this board.
  let at = { reflect: null, carry: null };
  let typing = false;          // whether the answer being typed has its own undo step open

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
  function count(kind, n) { return fill(N.count[kind][n === 1 ? 0 : 1], { n: n }); }

  // ---- the questions of a page ----

  // Each question with how its answer is read and written. On Reflect: the aim first, then the three that
  // help with it. On Articulate: the aim again (rewriting it changes the AIM bar), then the step's own two.
  function questions(page) {
    const aim = C.ASPIRATION_QUESTIONS[0];
    const asp = function (q) {
      return { id: q.id, text: q.text, aim: q === aim,
        get: function () { return S.getBoard().aspiration[q.id] || ''; },
        set: function (v) { S.setAspiration(q.id, v); } };
    };
    if (page === 'reflect') return C.ASPIRATION_QUESTIONS.map(asp);
    return [asp(aim)].concat(C.CARRY.questions.map(function (q) {
      return { id: q.id, text: q.text,
        get: function () { return S.getCarry(q.id); },
        set: function (v) { S.setCarry(q.id, v); } };
    }));
  }
  function answered(q) { return !!q.get().trim(); }

  // Whether every question of Reflect has an answer: Next there turns blue then.
  api.reflectDone = function () { return questions('reflect').every(answered); };

  // The takeaways written in Analyze, each under the name of its analysis.
  function takeaways() {
    const names = S.analysisNames();
    return S.getAnalyses().filter(function (a) { return a.takeaway && a.takeaway.trim(); })
      .map(function (a) { return { name: names[a.id], text: a.takeaway.trim() }; });
  }
  function takeawayItems(parent) {
    takeaways().forEach(function (t) {
      const one = make('p', 'tk-i');
      one.appendChild(make('b', '', t.name));
      one.appendChild(document.createTextNode(t.text));
      parent.appendChild(one);
    });
  }

  function endTyping() {
    if (typing) S.commit();
    typing = false;
  }

  // ---- Reflect and Articulate ----

  function drawQuestions(page) {
    const def = page === 'reflect' ? C.REFLECT : C.CARRY;
    const qs = questions(page);
    if (at[page] === null) {
      // The first time: at the first question without an answer, or at the overview if all have one.
      // Articulate starts at its first question, the aim, which is already filled in with what was written
      // in Reflect, to be read again and rewritten (Iida, 2026-12-18: before, it opened on the first empty
      // question and so passed the aim by).
      const open = qs.map(answered).indexOf(false);
      at[page] = open < 0 ? qs.length : page === 'carry' ? 0 : open;
    }
    const now = Math.max(0, Math.min(at[page], qs.length));
    const go = function (n) { endTyping(); at[page] = n; draw(); };
    box.textContent = '';
    const wrap = make('div', 'qa');
    wrap.setAttribute('data-page', page);

    // Left: the step's instruction, the own or shared aim, the list of questions, Overview.
    const left = make('div', 'qa-left');
    left.appendChild(make('p', 'qa-text', def.text));
    if (page === 'reflect' && C.WELCOME && C.AIM_CHOICE) {
      const sw = make('div', 'switch'), mode = S.getMode() || C.WELCOME.options[0].id;
      C.WELCOME.options.forEach(function (o) {
        const b = button('', o.name);
        b.setAttribute('data-mode', o.id);
        b.setAttribute('aria-pressed', String(o.id === mode));
        b.addEventListener('click', function () { endTyping(); BT.ui.setFocus(o.id); });
        sw.appendChild(b);
      });
      left.appendChild(sw);
    }
    const list = make('nav', 'qa-list');
    const rows = qs.map(function (q, i) {
      const row = button('qa-row');
      row.setAttribute('data-q', String(i));
      row.appendChild(make('span', 'n'));
      row.appendChild(make('span', 't', q.text));
      row.addEventListener('click', function () { go(i); });
      list.appendChild(row);
      return row;
    });
    list.appendChild(make('div', 'qa-sep'));
    const ov = button('qa-row' + (now === qs.length ? ' on' : ''));
    ov.setAttribute('data-q', 'overview');
    ov.appendChild(make('span', 'n', '≡'));
    ov.appendChild(make('span', 't', N.overview));
    ov.addEventListener('click', function () { go(qs.length); });
    list.appendChild(ov);
    left.appendChild(list);
    // A question with any text in its answer shows a tick; the one being answered is a white row.
    const mark = function () {
      rows.forEach(function (row, i) {
        const done = answered(qs[i]);
        row.className = 'qa-row' + (i === now ? ' on' : '') + (done ? ' done' : '');
        row.firstChild.textContent = done ? '✓' : String(i + 1);
        if (i === now) row.setAttribute('aria-current', 'step'); else row.removeAttribute('aria-current');
      });
    };
    mark();
    wrap.appendChild(left);
    wrap.appendChild(make('div', 'qa-divider'));

    const main = make('div', 'qa-main');
    wrap.appendChild(main);
    box.appendChild(wrap);
    let focus = null;
    if (now < qs.length) {
      // Right, one question: its number, the question large, the answer on a blue line, Back and Next question.
      const q = qs[now];
      main.classList.add('qa-one');
      main.appendChild(make('p', 'qa-num', fill(N.questionOf, { n: now + 1, total: qs.length })));
      const title = make('h2', 'qa-q', q.text);
      title.id = 'qa-question';
      main.appendChild(title);
      const ta = make('textarea', 'qa-a');
      ta.rows = 2;
      ta.setAttribute('aria-labelledby', 'qa-question');
      ta.setAttribute('data-answer', q.id);
      if (q.aim) ta.setAttribute('data-aim-answer', '1');
      ta.value = q.get();
      const grow = function () { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
      // What is written in one go is one undo step.
      ta.addEventListener('focus', function () { if (!typing) typing = S.begin(); });
      ta.addEventListener('blur', endTyping);
      ta.addEventListener('input', function () { q.set(ta.value); grow(); mark(); });
      main.appendChild(ta);
      const buttons = make('div', 'qa-buttons');
      if (now > 0) {
        const back = button('btn outline', ' ' + N.back);
        back.insertBefore(BT.icon('back'), back.firstChild);
        back.setAttribute('data-back', '1');
        back.addEventListener('click', function () { go(now - 1); });
        buttons.appendChild(back);
      }
      const next = button('btn solid', N.nextQuestion + ' ');
      next.appendChild(BT.icon('next'));
      next.setAttribute('data-next-question', '1');
      next.addEventListener('click', function () { go(now + 1); });
      buttons.appendChild(next);
      main.appendChild(buttons);
      // On Articulate the takeaways from Analyze are at hand under the question, for reading.
      if (page === 'carry' && takeaways().length) {
        const tk = make('div', 'tk');
        tk.appendChild(make('p', 'tk-h', C.CARRY.takeaways));
        takeawayItems(tk);
        main.appendChild(tk);
      }
      focus = ta;
      setTimeout(grow, 0);
    } else {
      // Right, the overview: every question with its answer and Edit beside it; the aim first and larger.
      main.appendChild(make('p', 'qa-num', N.overview));
      main.appendChild(make('h2', 'ov-h', N.answers));
      qs.forEach(function (q, i) {
        const item = make('div', 'ov-item' + (q.aim ? ' aim' : ''));
        const head = make('p', 'ov-q');
        head.appendChild(make('span', '', q.text));
        const edit = button('ov-edit', N.edit);
        edit.setAttribute('data-edit', String(i));
        edit.setAttribute('aria-label', N.edit + ': ' + q.text);
        edit.addEventListener('click', function () { go(i); });
        head.appendChild(edit);
        item.appendChild(head);
        if (answered(q)) item.appendChild(make('p', 'ov-a', q.get().trim()));
        main.appendChild(item);
      });
      if (page === 'carry') {
        if (takeaways().length) {
          const tk = make('div', 'ov-tk');
          tk.appendChild(make('p', 'ov-q', C.CARRY.takeaways));
          takeawayItems(tk);
          main.appendChild(tk);
        }
        // Articulate is the last step: its overview leads to the Save tab, the one place where saving happens.
        const save = make('div', 'save-go');
        save.appendChild(make('p', '', C.CARRY.save));
        const b = button('btn solid', N.saveWork + ' ');
        b.appendChild(BT.icon('next'));
        b.setAttribute('data-save-go', '1');
        b.addEventListener('click', function () { BT.ui.go('save'); });
        save.appendChild(b);
        main.appendChild(save);
      }
    }
    box.scrollTop = 0;
    if (focus) {
      focus.focus({ preventScroll: true });
      focus.setSelectionRange(focus.value.length, focus.value.length);
    }
  }

  // ---- Save ----

  const ICONS = {
    file: 'M10 3v9M6 8.5l4 4 4-4M3.5 13.5v3h13v-3',
    pdf: 'M5.5 2.5h6l3.5 3.5v11.5h-9.5zM11.5 2.5v3.5h3.5M7.5 10.5h5M7.5 13.5h5'
  };

  // A small picture of a step's answers: the questions that have an answer, the first one larger.
  function miniAnswers(page) {
    const box = make('div', 'mini');
    box.appendChild(make('h4', '', N.answers));
    questions(page).filter(answered).forEach(function (q) {
      const one = make('div');
      one.appendChild(make('b', '', q.text));
      one.appendChild(make('span', '', q.get().trim()));
      box.appendChild(one);
    });
    return box;
  }
  // A small picture of the board as a step shows it.
  function miniBoard(stage) {
    const holder = make('div');
    holder.innerHTML = V.pictureOf(stage).svg;
    const svg = holder.querySelector('svg');
    if (!svg) return holder;
    svg.removeAttribute('width');
    svg.removeAttribute('height');
    // Without the white sheet of the exported picture: the cards lie on the small picture's own ground.
    const ground = svg.querySelector('rect');
    if (ground && ground.parentNode === svg) ground.remove();
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.setAttribute('aria-hidden', 'true');
    return svg;
  }

  function drawSave() {
    box.textContent = '';
    const wrap = make('div', 'save');
    const left = make('div', 'save-left');
    left.appendChild(make('h2', '', N.saveTitle));
    left.appendChild(make('p', '', N.saveLine));
    // The two ways to save, in Iida's wording; the editable file is the first choice.
    const opts = make('div', 'opts');
    C.SAVE_MENU.options.forEach(function (o) {
      const b = button('opt');
      b.setAttribute('data-save', o.id);
      const icon = make('span', 'oi');
      icon.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="' + ICONS[o.id] + '"/></svg>';
      const words = make('span');
      words.appendChild(make('b', '', o.title));
      words.appendChild(make('small', '', o.text));
      b.appendChild(icon);
      b.appendChild(words);
      b.addEventListener('click', function () { if (o.id === 'pdf') BT.io.savePdf(); else BT.io.saveFile(); });
      opts.appendChild(b);
    });
    left.appendChild(opts);
    wrap.appendChild(left);

    // The four steps as a stack of cards: each with its number, its name, how much it holds, and a picture.
    const items = S.getBoard().items;
    const obs = items.filter(function (it) { return S.category(it.kind) === 'factor'; }).length;
    const notes = items.filter(function (it) { return S.category(it.kind) === 'note'; }).length;
    const worked = S.getAnalyses().filter(function (a) {
      return (a.takeaway && a.takeaway.trim()) || items.some(function (it) { return it.views && it.views[a.id]; });
    }).length;
    const analyze = C.VIEWS.filter(function (v) { return v.scale && !v.columns && !v.hidden; })[0];
    const steps = [
      { def: C.REFLECT, line: count('answers', questions('reflect').filter(answered).length), picture: function () { return miniAnswers('reflect'); } },
      { def: C.VIEWS[0], line: count('observations', obs) + (notes ? ', ' + count('notes', notes) : ''), board: true, picture: function () { return miniBoard(C.VIEWS[0].id); } },
      { def: analyze, line: count('analyses', worked), board: true, picture: function () { return miniBoard(analyze.id); } },
      { def: C.CARRY, line: count('answers', questions('carry').filter(answered).length), picture: function () { return miniAnswers('carry'); } }
    ];
    const deck = make('div', 'deck');
    steps.forEach(function (s, i) {
      if (!s.def) return;
      const parts = /^(\d+)\s+(.*)$/.exec(s.def.label) || [null, '', s.def.label];
      const dk = make('div', 'dk');
      dk.style.setProperty('--i', String(i));
      const label = make('div', 'scl'), name = make('span');
      name.appendChild(make('b', '', ('0' + parts[1]).slice(-2)));
      name.appendChild(document.createTextNode(' ' + parts[2]));
      label.appendChild(name);
      label.appendChild(make('small', '', s.line));
      const pic = make('div', 'sci' + (s.board ? ' board' : ''));
      pic.appendChild(s.picture());
      dk.appendChild(label);
      dk.appendChild(pic);
      deck.appendChild(dk);
    });
    wrap.appendChild(deck);
    box.appendChild(wrap);
    box.scrollTop = 0;
  }

  function draw() {
    if (showing === 'save') drawSave();
    else if (showing) drawQuestions(showing);
  }

  // ---- public ----

  // Shows a page by its name ('reflect', 'carry' or 'save'), drawn from the board as it is now.
  api.show = function (name) {
    endTyping();
    showing = name;
    box.hidden = false;
    draw();
  };
  api.hide = function () {
    endTyping();
    showing = '';
    box.hidden = true;
    box.textContent = '';
  };
  api.showing = function () { return showing; };
  // After another board has taken the place of this one: each page starts again from its first open question.
  api.forget = function () { at = { reflect: null, carry: null }; };
  // Goes to one question of the page that is showing ('overview' for the overview).
  api.goTo = function (n) {
    if (showing !== 'reflect' && showing !== 'carry') return;
    endTyping();
    at[showing] = n === 'overview' ? questions(showing).length : n;
    draw();
  };

  api.init = function (element) {
    box = element;
    // Undo, redo and whatever else changes the board from outside the page: the page is drawn again,
    // unless the change is the typing on the page itself.
    S.subscribe(function () {
      if (!showing || typing) return;
      const active = document.activeElement;
      if (active && box.contains(active) && active.tagName === 'TEXTAREA') return;
      draw();
    });
  };

  return api;
})();
