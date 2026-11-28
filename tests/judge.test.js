const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.pinyinPro = require('../vendor/pinyin-pro.js');
const J = require('../src/judge.js');

test('同音含聲調', () => {
  assert.equal(J.judgeChar('再', '再', 'tone'), 'correct');
  assert.equal(J.judgeChar('在', '再', 'tone'), 'homophone');
  assert.equal(J.judgeChar('航', '行', 'tone'), 'homophone'); // 破音字
  assert.equal(J.judgeChar('仔', '在', 'tone'), 'wrong');     // zai3 vs zai4
});

test('不分聲調 / 完全同字', () => {
  assert.equal(J.judgeChar('仔', '在', 'toneless'), 'homophone');
  assert.equal(J.judgeChar('在', '再', 'exact'), 'wrong');
  assert.equal(J.judgeChar('再', '再', 'exact'), 'correct');
});

test('輕聲可配任何聲調', () => {
  assert.equal(J.judgeChar('門', '們', 'tone'), 'homophone');
  assert.equal(J.judgeChar('得', '的', 'tone'), 'homophone'); // de2 vs de0
});

test('標點', () => {
  assert.equal(J.judgeChar(',', '，', 'tone'), 'correct');
  assert.equal(J.judgeChar('?', '？', 'tone'), 'correct');
  assert.equal(J.judgeChar('。', '，', 'tone'), 'wrong');
  assert.equal(J.judgeChar('，', '你', 'tone'), 'wrong');
});

test('查無讀音的字退回完全比對', () => {
  assert.equal(J.judgeChar('𠀋', '𠀋', 'tone'), 'correct');
  assert.equal(J.judgeChar('a', '你', 'tone'), 'wrong');
  assert.equal(J.judgeChar('', '你', 'tone'), 'wrong');
});

test('sanitizeText', () => {
  assert.equal(J.sanitizeText('Hello 你好！\n今天——好…嗎?😀', { punct: true }), '你好！今天好嗎？');
  assert.equal(J.sanitizeText('你好，世界。', { punct: false }), '你好世界');
  assert.equal(J.sanitizeText('「引號」，，連續。', { punct: true }), '「引號」，，連續。');
});

test('sanitizeText：英文數字裡的半形標點不轉成中文標點', () => {
  assert.equal(J.sanitizeText('Price: 1,000 元. Hi, 你好', { punct: true }), '元你好');
  assert.equal(J.sanitizeText('你好,世界?對!', { punct: true }), '你好，世界？對！');
});

test('computeStats', () => {
  assert.deepEqual(J.computeStats(['correct', 'homophone', 'wrong', 'correct'], 60000),
    { correct: 2, homophone: 1, wrong: 1, total: 4, cpm: 3, accuracy: 75 });
  assert.deepEqual(J.computeStats([], 0),
    { correct: 0, homophone: 0, wrong: 0, total: 0, cpm: 0, accuracy: 0 });
});
