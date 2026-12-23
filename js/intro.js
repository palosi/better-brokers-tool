window.BT = window.BT || {};

// The moving cursors over the pictures of the intro (Tuike, 17 December 2026): on each step's screen a cursor
// uses the tool in the picture, again and again while the screen is open. Reflect: an answer is typed.
// Observe: a card is added, filled in and connected to the card it shapes. Analyze: a card is dragged down the chart, from Taking root to Tightening its hold.
// Articulate: the answer to the question about values is typed and Next question is pressed. The places are those of Tuike's
// pictures (img/onboarding), counted in a window of 1080 by 540 whose right half is the picture; the texts
// typed are her stand-ins. With the system's reduced-motion setting nothing moves.
BT.intro = (function () {
  const api = {};
  let run = 0, root = null, L = null, cur = null, cx = 900, cy = 480;
  const sleep = function (t) { return new Promise(function (r) { setTimeout(r, t); }); };
  function chk(id) { if (id !== run) throw 0; }
  function place(x, y) { cx = x; cy = y; cur.style.transform = 'translate(' + (x - 3) + 'px,' + (y - 3) + 'px)'; }
  async function glide(ms, id, f) {
    const t0 = performance.now();
    while (true) {
      chk(id);
      const k = Math.min(1, (performance.now() - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      f(e);
      if (k >= 1) break;
      await new Promise(requestAnimationFrame);
    }
  }
  async function move(x, y, ms, id) { const sx = cx, sy = cy; await glide(ms, id, function (e) { place(sx + (x - sx) * e, sy + (y - sy) * e); }); }
  async function click(id) {
    cur.classList.add('down');
    const r = document.createElement('div');
    r.className = 'ripple'; r.style.left = cx + 'px'; r.style.top = cy + 'px';
    L.appendChild(r);
    await sleep(140); cur.classList.remove('down'); await sleep(160); chk(id);
  }
  async function type(el, text, id, speed) {
    const c = document.createElement('span');
    c.className = 'caret'; el.textContent = ''; el.appendChild(c);
    for (const ch of text) { chk(id); c.before(ch); await sleep(speed + Math.random() * 30); }
    return c;
  }
  const $ = function (i) { return L.querySelector('#oba-' + i); };

  const SCENES = {
    reflect: async function (id) {
      // The picture is the built tool's first question with the Example's aim (retaken 2026-12-18); the
      // patch hides the answer, which is then typed in over it.
      L.innerHTML = '<div class="patch" style="left:570px;top:194px;width:480px;height:46px"></div><div class="typed" id="oba-t" style="left:574px;top:196px;width:473px;font-size:12.8px;line-height:1.45"></div><div class="btnflash" id="oba-f" style="left:574px;top:264px;width:102px;height:28px"></div>';
      place(980, 470); await sleep(700); chk(id); await move(600, 208, 900, id); await click(id);
      const c = await type($('t'), 'I want us to stay in charge of how we work, by choosing our technology knowingly.', id, 30);
      await sleep(500); c.remove(); await move(625, 279, 700, id); $('f').style.opacity = 1; await click(id); $('f').style.opacity = 0; await sleep(1600);
    },
    observe: async function (id) {
      // The picture already holds the card "The old guard…" and its connection to the values card. A piece
      // of empty board (img/onboarding/board-clear.png) covers both, and the cursor then makes them: it
      // presses + Observation, writes the card, which gets its type, Paradigms, and draws the connection
      // to the values card (Iida, 2026-12-23; until then it wrote a Day to day card in the empty corner
      // and drew a line that ended under the values card). The picture is 760 by 700 and is shown at
      // 0.7714 of its size, 23 to the left of the half's edge: a place x, y in it is 516.9 + 0.7714 x,
      // 0.7714 y here. The card stands 15 to the left of the one in the picture, whose last letters touch the
      // edge of the half, and its lines break where the picture's do.
      L.innerHTML = '<img class="sprite" src="img/onboarding/board-clear.png" alt="" style="left:911.1px;top:305.5px;width:192.1px;height:157.4px"><div class="btnflash" id="oba-f" style="left:737px;top:494px;width:99px;height:25px"></div><div class="ncard" id="oba-nc" style="left:938px;top:339.4px"><p id="oba-nt" style="white-space:pre;font-size:9.4px"></p><b id="oba-nb">&nbsp;</b></div><svg style="position:absolute;left:0;top:0;overflow:visible" width="1080" height="540"><defs><marker id="obah" viewBox="0 0 24 24" refX="19" refY="12" markerWidth="14" markerHeight="14" orient="auto" markerUnits="userSpaceOnUse"><path d="M13 6l6 6-6 6" fill="none" stroke="#6f6f6f" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs><path id="oba-ln" d="" fill="none" stroke="#8a8a8a" stroke-width="1.3"/></svg><div class="pt" id="oba-pt" style="left:938px;top:386px"></div>';
      place(1000, 250); await sleep(700); chk(id); await move(786, 506, 900, id); $('f').style.opacity = 1; await click(id); $('f').style.opacity = 0;
      $('nc').classList.add('on'); await sleep(400); await move(970, 362, 600, id);
      const c = await type($('nt'), 'The old guard at the\ncompany had different values\nthan the new employees.\nThey are now a minority, but\nstill hold a lot of power.', id, 20); c.remove();
      $('nb').textContent = 'PARADIGMS'; $('nb').style.background = '#4d86ff'; await sleep(600); chk(id);
      // The connection leaves the middle of the card's left side and arrives at the values card's right side.
      const x0 = 938, y0 = 386, x1 = 912, y1 = 325.5;
      $('pt').style.opacity = 1; await move(x0, y0, 600, id); cur.classList.add('down');
      const ln = $('ln');
      await glide(1000, id, function (e) {
        const x = x0 + (x1 - x0) * e, y = y0 + (y1 - y0) * e, d = Math.max(4, (x0 - x) * 0.6);
        ln.setAttribute('d', 'M' + x0 + ' ' + y0 + ' C ' + (x0 - d) + ' ' + y0 + ' ' + (x + d) + ' ' + y + ' ' + x + ' ' + y);
        place(x, y);
      });
      ln.setAttribute('marker-end', 'url(#obah)'); cur.classList.remove('down'); $('pt').style.opacity = 0;
      await sleep(400); chk(id); await move(1010, 280, 700, id); await sleep(2200);
    },
    articulate: async function (id) {
      // The picture is the built tool's question about values with the Example's answer (retaken
      // 2026-12-23). The patch hides the answer, which is then typed in over it, line for line as in the
      // picture, and Next question is pressed (Iida, 2026-12-23: this question, not the next one; until
      // then Next question was pressed first and "Who needs to hear this, and what would you tell them?"
      // slid in and was answered with "Jari, before anyone else. …").
      L.innerHTML = '<div class="patch" style="left:570px;top:214px;width:480px;height:62px"></div><div class="typed" id="oba-t" style="left:573.75px;top:216.4px;width:500px;font-size:12.83px;line-height:18.6px;white-space:pre"></div><div class="btnflash" id="oba-f" style="left:644px;top:294px;width:102px;height:28px"></div>';
      place(980, 450); await sleep(900); chk(id); await move(600, 228, 900, id); await click(id);
      const c = await type($('t'), 'Everyone here wants the company to keep running, whatever happens. What is\ncontested is what makes it safe: for the old guard, the biggest supplier; for my\nteam, being able to choose.', id, 24);
      await sleep(600); c.remove(); await move(695, 308, 700, id); $('f').style.opacity = 1; await click(id); $('f').style.opacity = 0; await sleep(1800);
    },
    analyze: async function (id) {
      // The card "We are extremely dependent on Microsoft…" starts up in Taking root and is dragged down to
      // its place in the picture, in Tightening its hold (Iida, 2026-12-23; until then it was dragged the
      // other way, from its place in the picture up into Taking root). The patch hides the card in the picture.
      L.innerHTML = '<div class="patch" style="left:633px;top:259px;width:98px;height:62px"></div><img class="sprite" id="oba-sp" src="img/onboarding/analyze-card.png" alt="" style="left:622px;top:140px">';
      place(980, 420); await sleep(700); chk(id); await move(679, 166, 900, id); cur.classList.add('down');
      const sp = $('sp'); sp.classList.add('lift'); await sleep(200);
      await glide(1100, id, function (e) { const x = 622 + 11 * e, y = 140 + 119 * e; sp.style.left = x + 'px'; sp.style.top = y + 'px'; place(x + 57, y + 26); });
      cur.classList.remove('down'); sp.classList.remove('lift'); await sleep(500); await move(880, 345, 800, id); await sleep(2000);
    }
  };

  api.stop = function () { run++; if (root) { root.remove(); root = null; } };

  // Plays one of the scenes over the picture in `scene` (a box of 540 by 540 that holds the picture), until stop.
  api.play = async function (scene, name) {
    api.stop();
    if (!SCENES[name]) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = run;
    root = document.createElement('div');
    root.className = 'oba';
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = '<div class="lay"></div><div class="cur"><svg width="20" height="24" viewBox="0 0 20 24"><path d="M3 2 L3 19 L7.5 14.8 L10.6 21.6 L13.4 20.4 L10.3 13.7 L16.4 13.4 Z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg></div>';
    scene.appendChild(root);
    L = root.firstChild; cur = root.lastChild;
    place(980, 470);
    setTimeout(function () { if (id === run) cur.style.opacity = 1; }, 300);
    try { while (id === run) await SCENES[name](id); } catch (e) { /* stopped */ }
  };

  return api;
})();
