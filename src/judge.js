/* 判定與計分邏輯：瀏覽器（globalThis.Judge）與 Node（module.exports）共用 */
(function (root) {
  'use strict';

  const ALLOWED_PUNCT = '，。、？！：；「」';
  const HALF_TO_FULL = { ',': '，', '?': '？', '!': '！', ':': '：', ';': '；' };
  const HAN = /\p{Script=Han}/u;

  function normalizePunct(ch) {
    return HALF_TO_FULL[ch] || ch;
  }

  function isAllowedPunct(ch) {
    return ALLOWED_PUNCT.includes(ch);
  }

  /** 只留下漢字與允許的標點（半形先轉全形），其餘全部濾掉 */
  function sanitizeText(raw, opts) {
    const punct = !opts || opts.punct !== false;
    let out = '';
    let prev = '';
    for (const c of Array.from(String(raw || ''))) {
      const ch = normalizePunct(c);
      if (HAN.test(ch)) out += ch;
      else if (punct && isAllowedPunct(ch)) {
        // 半形標點只有緊接在中文字後面才轉換，避免 "1,000"、"Hi," 留下中文標點
        if (ch === c || HAN.test(prev)) out += ch;
      }
      prev = c;
    }
    return out;
  }

  const readingCache = new Map();

  /** 回傳字的讀音集合（如 'zai4'），查不到則回傳空集合 */
  function readings(ch, toneless) {
    const key = ch + (toneless ? '0' : '1');
    if (readingCache.has(key)) return readingCache.get(key);
    const set = new Set();
    const lib = root.pinyinPro;
    if (lib && HAN.test(ch)) {
      let list = [];
      try {
        list = lib.pinyin(ch, { multiple: true, type: 'array', toneType: 'num' });
      } catch (e) {
        list = [];
      }
      for (const r of list) {
        const m = /^([a-zü]+)([0-5])$/i.exec(r);
        if (!m) continue; // 查無讀音時 pinyin-pro 會原樣回傳該字
        const base = m[1].toLowerCase();
        if (toneless) set.add(base);
        else if (m[2] === '0' || m[2] === '5') {
          // 輕聲：可配任何聲調
          for (let t = 0; t <= 4; t++) set.add(base + t);
        } else set.add(base + m[2]);
      }
    }
    readingCache.set(key, set);
    return set;
  }

  /** @returns {'correct'|'homophone'|'wrong'} */
  function judgeChar(typed, target, mode) {
    if (!typed) return 'wrong';
    const t = normalizePunct(typed);
    if (t === target) return 'correct';
    if (mode === 'exact') return 'wrong';
    if (!HAN.test(t) || !HAN.test(target)) return 'wrong';
    const toneless = mode === 'toneless';
    const a = readings(t, toneless);
    const b = readings(target, toneless);
    for (const r of a) if (b.has(r)) return 'homophone';
    return 'wrong';
  }

  function computeStats(results, elapsedMs) {
    let correct = 0, homophone = 0, wrong = 0;
    for (const r of results) {
      if (r === 'correct') correct++;
      else if (r === 'homophone') homophone++;
      else wrong++;
    }
    const total = results.length;
    const minutes = elapsedMs / 60000;
    const cpm = minutes > 0 ? Math.round((correct + homophone) / minutes) : 0;
    const accuracy = total > 0 ? Math.round(((correct + homophone) / total) * 100) : 0;
    return { correct, homophone, wrong, total, cpm, accuracy };
  }

  const Judge = { ALLOWED_PUNCT, normalizePunct, isAllowedPunct, sanitizeText, judgeChar, computeStats };
  root.Judge = Judge;
  if (typeof module !== 'undefined' && module.exports) module.exports = Judge;
})(typeof globalThis !== 'undefined' ? globalThis : this);
