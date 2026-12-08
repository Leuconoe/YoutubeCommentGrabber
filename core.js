// 순수 로직 (브라우저 + node 공용). 자체검사: node core.js

// 공백/대소문자 무시: "체리 스위치" == "체리스위치"
const norm = s => String(s).toLowerCase().replace(/\s+/g, '');

const splitList = s => String(s).split(',').map(norm).filter(Boolean);

// 키워드: 쉼표 구분, 하나라도 포함되면 true. 키워드 없으면 null(검사 안 함)
function matchKeywords(text, keywords) {
  const ks = splitList(keywords);
  if (!ks.length) return null;
  const t = norm(text);
  return ks.some(k => t.includes(k));
}

// 퀴즈: 줄마다 한 문제, 줄 안의 쉼표는 허용 정답(예: "체리 스위치, 2번").
// 모든 문제를 맞혀야 true. 정답 없으면 null
function matchQuiz(text, answers) {
  const qs = String(answers).split('\n').map(splitList).filter(a => a.length);
  if (!qs.length) return null;
  const t = norm(text);
  return qs.every(alts => alts.some(a => t.includes(a)));
}

function videoId(input) {
  const s = String(input).trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(/(?:v=|youtu\.be\/|shorts\/|live\/|embed\/)([\w-]{11})/);
  return m ? m[1] : null;
}

const ox = v => v == null ? '' : v ? 'O' : 'X';

// 엑셀 수식 주입 방지 (댓글은 아무나 쓰는 값)
const safe = s => /^[=+\-@\t\r]/.test(s) ? "'" + s : s;

// comments: [{at, name, ch, text}] 오래된 순. subs: {채널ID: 상태} 또는 null(구독 확인 안 함)
// 열: index/작성일/유저명/코멘트 + 쓴 옵션만(키워드/퀴즈/구독)
function buildRows(comments, { kw = '', quiz = '', subs = null, owner = '' } = {}) {
  const useKw = splitList(kw).length > 0;
  const useQuiz = String(quiz).split('\n').some(l => splitList(l).length);
  const opt = (on, v) => on ? [v] : [];
  const head = ['index', '작성일', '유저명', '코멘트', ...opt(useKw, '키워드'), ...opt(useQuiz, '퀴즈'), ...opt(subs, '구독')];
  return [head, ...comments.map((c, i) => [i + 1, c.at, c.name, safe(c.text),
    ...opt(useKw, ox(matchKeywords(c.text, kw))),
    ...opt(useQuiz, ox(matchQuiz(c.text, quiz))),
    ...opt(subs, c.ch === owner ? '채널주인' : (subs && subs[c.ch]) || '')])];
}

const csvCell = v => {
  const s = v == null ? '' : String(v);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

// BOM: 엑셀 한글 깨짐 방지
const toCsv = rows => '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n');

if (typeof module !== 'undefined') {
  module.exports = { matchKeywords, matchQuiz, videoId, buildRows, toCsv };
  if (require.main === module) {
    const assert = require('assert');
    assert.strictEqual(matchKeywords('정답은 체리스위치!', '체리 스위치, 적축'), true);
    assert.strictEqual(matchKeywords('적축이요', '체리 스위치'), false);
    assert.strictEqual(matchKeywords('아무거나', ''), null);
    assert.strictEqual(matchQuiz('2번 입니다', '체리 스위치, 2번'), true);
    assert.strictEqual(matchQuiz('체리 스위치 / B', '체리 스위치, 2번\nB'), true);
    assert.strictEqual(matchQuiz('체리 스위치', '체리 스위치, 2번\nB'), false);
    assert.strictEqual(matchQuiz('x', '\n \n'), null);
    assert.strictEqual(videoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1'), 'dQw4w9WgXcQ');
    assert.strictEqual(videoId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.strictEqual(videoId('https://youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.strictEqual(videoId('nope'), null);

    const cs = [{ at: 't1', name: '@a', ch: 'A', text: '=1+1 체리스위치' }, { at: 't2', name: '@own', ch: 'O', text: 'hi, "x"' }];
    assert.deepStrictEqual(buildRows(cs), [['index', '작성일', '유저명', '코멘트'], [1, 't1', '@a', "'=1+1 체리스위치"], [2, 't2', '@own', 'hi, "x"']]);
    assert.deepStrictEqual(buildRows(cs, { quiz: '체리 스위치', subs: { A: '구독' }, owner: 'O' }).map(r => r.slice(4)),
      [['퀴즈', '구독'], ['O', '구독'], ['X', '채널주인']]);
    assert.strictEqual(toCsv([['a', 'b'], [1, 'x,"y"']]), '﻿a,b\r\n1,"x,""y"""');
    console.log('ok');
  }
}
