/* 畫面、輸入法事件、計時、設定與紀錄 */
(function () {
  'use strict';
  const J = window.Judge;
  const $ = (id) => document.getElementById(id);

  const el = {
    optText: $('optText'), optTime: $('optTime'), optMode: $('optMode'), optPunct: $('optPunct'),
    btnNew: $('btnNew'), warn: $('warn'),
    timeLabel: $('timeLabel'), sTime: $('sTime'), sCpm: $('sCpm'), sAcc: $('sAcc'), sProg: $('sProg'),
    board: $('board'), scroller: $('scroller'), passage: $('passage'), ime: $('ime'),
    focusHint: $('focusHint'), measure: $('measure'), best: $('best'),
    resultDlg: $('resultDlg'), rCpm: $('rCpm'), rRecord: $('rRecord'), rAcc: $('rAcc'),
    rOk: $('rOk'), rHomo: $('rHomo'), rBad: $('rBad'), rTime: $('rTime'),
    rRetry: $('rRetry'), rNext: $('rNext'),
    customDlg: $('customDlg'), customInput: $('customInput'), customErr: $('customErr'),
    customOk: $('customOk'), customCancel: $('customCancel'),
  };

  // ---------- 儲存 ----------
  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); }
      catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* 無痕模式等情況忽略 */ }
    },
  };

  const settings = Object.assign(
    { text: 'random', time: 60, mode: 'tone', punct: true },
    store.get('ctt:settings', {})
  );
  let customText = store.get('ctt:custom', '');

  // ---------- 狀態 ----------
  const state = {
    target: [],     // 原文字元陣列
    typed: [],      // 已送出的字
    results: [],    // 每個位置的判定
    startedAt: 0,
    finishedAt: 0,
    finished: false,
  };
  let spans = [];
  let composing = false;
  let timer = null;
  let lastTextIndex = -1;

  // ---------- 文章 ----------
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function pickRaw() {
    const texts = window.TEXTS || [];
    if (settings.text === 'custom' && customText) return customText;
    if (settings.text !== 'random' && settings.text !== 'custom') {
      const t = texts[Number(settings.text)];
      if (t) return t.body;
    }
    if (settings.time > 0) {
      // 計時模式：串接多篇，確保打不完
      const need = (settings.time / 60) * 260;
      let out = '';
      while (out.length < need) out += shuffle(texts).map((t) => t.body).join('');
      return out;
    }
    let i = Math.floor(Math.random() * texts.length);
    if (texts.length > 1 && i === lastTextIndex) i = (i + 1) % texts.length;
    lastTextIndex = i;
    return texts[i].body;
  }

  function newText() {
    state.target = Array.from(J.sanitizeText(pickRaw(), { punct: settings.punct }));
    renderPassage();
    reset();
  }

  // ---------- 繪製 ----------
  function renderPassage() {
    spans.forEach((s) => s.remove());
    const frag = document.createDocumentFragment();
    spans = state.target.map((ch) => {
      const s = document.createElement('span');
      s.textContent = ch;
      frag.appendChild(s);
      return s;
    });
    el.passage.appendChild(frag);
  }

  function paint(i) {
    const s = spans[i];
    if (!s) return;
    const r = state.results[i];
    s.className = r === 'correct' ? 'done' : r === 'homophone' ? 'homo' : r === 'wrong' ? 'bad' : '';
    if (r === 'wrong') s.dataset.typed = state.typed[i];
    else delete s.dataset.typed;
    s.title = r === 'homophone' ? '你打的是「' + state.typed[i] + '」' : '';
  }

  function placeCursor() {
    spans.forEach((s) => s.classList.remove('cur'));
    const idx = state.typed.length;
    const cur = spans[idx];
    if (!cur) return;
    cur.classList.add('cur');
    el.ime.style.left = cur.offsetLeft + 'px';
    el.ime.style.top = cur.offsetTop + 'px';
    el.ime.style.height = cur.offsetHeight + 'px';
    // 讓目前這一行保持在第二行
    const lineH = parseFloat(getComputedStyle(el.passage).lineHeight) || cur.offsetHeight * 1.6;
    const line = Math.floor(cur.offsetTop / lineH);
    const want = Math.max(0, (line - 1) * lineH);
    if (Math.abs(el.scroller.scrollTop - want) > 1) {
      el.scroller.scrollTo({ top: want, behavior: 'smooth' });
    }
  }

  function sizeIme() {
    el.measure.textContent = el.ime.value || '';
    const w = Math.max(el.ime.value ? el.measure.offsetWidth + 4 : 0, 2);
    el.ime.style.width = w + 'px';
    // 行尾的長組字往左推，不要被右邊切掉
    const cur = spans[state.typed.length];
    if (cur) {
      const maxLeft = Math.max(0, el.passage.clientWidth - w);
      el.ime.style.left = Math.min(cur.offsetLeft, maxLeft) + 'px';
    }
  }

  function fmt(sec) {
    sec = Math.max(0, Math.round(sec));
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  }

  function elapsedMs() {
    if (!state.startedAt) return 0;
    return (state.finishedAt || performance.now()) - state.startedAt;
  }

  function updateStats() {
    const ms = elapsedMs();
    const st = J.computeStats(state.results, ms);
    if (settings.time > 0) {
      el.timeLabel.textContent = '剩餘';
      el.sTime.textContent = fmt(settings.time - ms / 1000);
    } else {
      el.timeLabel.textContent = '用時';
      el.sTime.textContent = fmt(ms / 1000);
    }
    // 開頭幾秒字/分會暴衝，前 3 秒不顯示
    el.sCpm.textContent = ms >= 3000 ? st.cpm : '–';
    el.sAcc.textContent = st.total ? st.accuracy + '%' : '–';
    el.sProg.textContent = state.typed.length + '/' + state.target.length;
    return st;
  }

  // ---------- 輸入 ----------
  function commit(text) {
    if (state.finished) return;
    let changed = false;
    for (const raw of Array.from(String(text))) {
      if (/\s/.test(raw)) continue;
      const ch = J.normalizePunct(raw);
      if (!settings.punct && J.isAllowedPunct(ch)) continue; // 關閉標點時忽略順手打的標點
      if (state.typed.length >= state.target.length) break;
      if (!state.startedAt) startTimer();
      const i = state.typed.length;
      state.typed.push(ch);
      state.results.push(J.judgeChar(ch, state.target[i], settings.mode));
      paint(i);
      changed = true;
    }
    if (!changed) return;
    placeCursor();
    updateStats();
    if (state.typed.length >= state.target.length) finish();
  }

  function backspace() {
    if (state.finished || !state.typed.length) return;
    state.typed.pop();
    state.results.pop();
    paint(state.typed.length);
    placeCursor();
    updateStats();
  }

  function flush() {
    // 組字中（例如輸入法自動送出前段後立刻開始下一段）不可清空，留待下次 compositionend
    if (composing) return;
    const v = el.ime.value;
    if (!v) return;
    el.ime.value = '';
    sizeIme();
    commit(v);
  }

  // 計時從第一個按鍵開始，而不是第一個字送出時
  function startIfIdle() {
    if (!state.startedAt && !state.finished) startTimer();
  }

  el.ime.addEventListener('compositionstart', () => {
    composing = true;
    el.ime.classList.add('composing');
    startIfIdle();
  });
  el.ime.addEventListener('compositionupdate', () => requestAnimationFrame(sizeIme));
  el.ime.addEventListener('compositionend', () => {
    composing = false;
    el.ime.classList.remove('composing');
    sizeIme();
    setTimeout(flush, 0);
  });
  el.ime.addEventListener('input', (e) => {
    if (composing || e.isComposing) { sizeIme(); return; }
    flush();
  });
  el.ime.addEventListener('keydown', (e) => {
    if (e.keyCode === 229 || e.isComposing || composing) { startIfIdle(); return; }
    if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) startIfIdle();
    if (e.key === 'Backspace' && el.ime.value === '') {
      e.preventDefault();
      backspace();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      restart();
    } else if (e.key === 'Enter') {
      e.preventDefault(); // 不需要換行
    }
  });
  // 手機鍵盤的刪除常常沒有 keydown，改從 beforeinput 接
  el.ime.addEventListener('beforeinput', (e) => {
    if (e.inputType === 'deleteContentBackward' && !composing && el.ime.value === '') {
      e.preventDefault();
      backspace();
    }
  });

  function focusIme() {
    if (el.resultDlg.open || el.customDlg.open) return;
    el.ime.focus({ preventScroll: true });
  }
  el.board.addEventListener('mousedown', (e) => {
    if (e.target !== el.ime) { e.preventDefault(); focusIme(); }
  });
  el.ime.addEventListener('focus', () => {
    el.board.classList.add('focused');
    el.focusHint.hidden = true;
  });
  el.ime.addEventListener('blur', () => {
    el.board.classList.remove('focused');
    el.focusHint.hidden = state.finished;
  });

  // ---------- 流程 ----------
  function startTimer() {
    state.startedAt = performance.now();
    clearInterval(timer);
    timer = setInterval(() => {
      updateStats();
      if (settings.time > 0 && elapsedMs() >= settings.time * 1000) finish();
    }, 200);
  }

  function reset() {
    clearInterval(timer);
    timer = null;
    state.typed = [];
    state.results = [];
    state.startedAt = 0;
    state.finishedAt = 0;
    state.finished = false;
    composing = false;
    el.ime.classList.remove('composing');
    el.ime.value = '';
    sizeIme();
    spans.forEach((s, i) => paint(i));
    el.scroller.scrollTop = 0;
    placeCursor();
    updateStats();
    focusIme();
  }

  function restart() {
    if (el.resultDlg.open) el.resultDlg.close();
    reset();
  }

  function finish() {
    if (state.finished) return;
    if (settings.time > 0) {
      state.finishedAt = Math.min(performance.now(), state.startedAt + settings.time * 1000);
    } else {
      state.finishedAt = performance.now();
    }
    state.finished = true;
    clearInterval(timer);
    timer = null;
    el.ime.value = '';
    el.ime.blur();
    const st = updateStats();
    const ms = elapsedMs();

    const key = bestKey();
    const bests = store.get('ctt:best', {});
    const prev = bests[key];
    // 計時模式提早打完（單篇或自訂文章太短）不算該時間的紀錄
    const fullRun = settings.time === 0 || ms >= settings.time * 1000 - 50;
    const isRecord = fullRun && st.total > 0 && (!prev || st.cpm > prev.cpm);
    if (isRecord) {
      bests[key] = { cpm: st.cpm, acc: st.accuracy, date: new Date().toISOString().slice(0, 10) };
      store.set('ctt:best', bests);
    }

    el.rCpm.textContent = st.cpm;
    el.rAcc.textContent = st.accuracy + '%';
    el.rOk.textContent = st.correct + ' 字';
    el.rHomo.textContent = st.homophone + ' 字（算正確）';
    el.rBad.textContent = st.wrong + ' 字';
    el.rTime.textContent = fmt(ms / 1000);
    el.rRecord.hidden = !isRecord;
    renderBest();
    el.focusHint.hidden = true;
    if (typeof el.resultDlg.showModal === 'function') el.resultDlg.showModal();
  }

  // ---------- 紀錄 ----------
  function bestKey(time) {
    const t = time == null ? settings.time : time;
    return settings.mode + '|' + t + '|' + (settings.punct ? 'p' : 'np');
  }

  const TIME_LABEL = { 60: '1 分鐘', 180: '3 分鐘', 300: '5 分鐘', 0: '打完整篇' };
  const MODE_LABEL = { tone: '同音（含聲調）', toneless: '同音（不分聲調）', exact: '完全同字' };

  function renderBest() {
    const bests = store.get('ctt:best', {});
    const rows = [60, 180, 300, 0].map((t) => {
      const b = bests[bestKey(t)];
      return '<tr><th>' + TIME_LABEL[t] + '</th>' +
        (b ? '<td class="num">' + b.cpm + ' 字/分</td><td>正確率 ' + b.acc + '%</td><td>' + b.date + '</td>'
           : '<td>–</td><td></td><td></td>') + '</tr>';
    }).join('');
    el.best.innerHTML = '最佳紀錄（' + MODE_LABEL[settings.mode] + '・' +
      (settings.punct ? '含標點' : '不含標點') + '）<table>' + rows + '</table>';
  }

  // ---------- 設定 ----------
  function fillTextOptions() {
    const texts = window.TEXTS || [];
    const opts = ['<option value="random">隨機</option>']
      .concat(texts.map((t, i) => '<option value="' + i + '">' + t.title + '</option>'))
      .concat('<option value="custom">自訂文章…</option>');
    el.optText.innerHTML = opts.join('');
  }

  function applySettingsToUI() {
    el.optText.value = settings.text;
    if (el.optText.value !== settings.text) { settings.text = 'random'; el.optText.value = 'random'; }
    el.optTime.value = String(settings.time);
    el.optMode.value = settings.mode;
    el.optPunct.checked = settings.punct;
  }

  function saveSettings() { store.set('ctt:settings', settings); }

  el.optText.addEventListener('change', () => {
    if (el.optText.value === 'custom') {
      el.customInput.value = customText;
      el.customErr.hidden = true;
      el.customDlg.showModal();
      return;
    }
    settings.text = el.optText.value;
    saveSettings();
    newText();
  });
  el.optTime.addEventListener('change', () => { settings.time = Number(el.optTime.value); saveSettings(); newText(); renderBest(); });
  el.optMode.addEventListener('change', () => { settings.mode = el.optMode.value; saveSettings(); reset(); renderBest(); });
  el.optPunct.addEventListener('change', () => { settings.punct = el.optPunct.checked; saveSettings(); newText(); renderBest(); });
  el.btnNew.addEventListener('click', newText);

  el.customOk.addEventListener('click', () => {
    const raw = el.customInput.value;
    if (!J.sanitizeText(raw, { punct: false })) { el.customErr.hidden = false; return; }
    customText = raw;
    store.set('ctt:custom', customText);
    settings.text = 'custom';
    saveSettings();
    el.customDlg.close();
    newText();
  });
  el.customCancel.addEventListener('click', () => el.customDlg.close());
  el.customDlg.addEventListener('close', () => { applySettingsToUI(); focusIme(); });

  el.rRetry.addEventListener('click', restart);
  el.rNext.addEventListener('click', () => { el.resultDlg.close(); newText(); });
  el.resultDlg.addEventListener('close', () => focusIme());

  // 視窗寬度改變時重新定位游標
  window.addEventListener('resize', () => placeCursor());

  // ---------- 啟動 ----------
  if (!window.pinyinPro) {
    el.warn.hidden = false;
    el.warn.textContent = '讀音資料載入失敗，目前只能比對完全相同的字。';
  }
  fillTextOptions();
  applySettingsToUI();
  renderBest();
  newText();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeCursor);

  window.__typing = { commit, backspace, restart, newText, state, settings };
})();
