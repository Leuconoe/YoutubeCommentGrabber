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

// comments: [{at, name, ch, text}] 오래된 순. subs: {채널ID: 상태} 또는 null(구독 확인 안 함)
// 열: index/작성일/유저명/코멘트 + 쓴 옵션만(키워드/퀴즈/구독)
function buildRows(comments, { kw = '', quiz = '', subs = null, owner = '' } = {}) {
  const useKw = splitList(kw).length > 0;
  const useQuiz = String(quiz).split('\n').some(l => splitList(l).length);
  const opt = (on, v) => on ? [v] : [];
  const head = ['index', '작성일', '유저명', '코멘트', ...opt(useKw, '키워드'), ...opt(useQuiz, '퀴즈'), ...opt(subs, '구독')];
  return [head, ...comments.map((c, i) => [i + 1, c.at, c.name, c.text,
    ...opt(useKw, ox(matchKeywords(c.text, kw))),
    ...opt(useQuiz, ox(matchQuiz(c.text, quiz))),
    ...opt(subs, c.ch === owner ? '채널주인' : (subs && subs[c.ch]) || '')])];
}

// CSV 수식 주입 방지 (댓글은 아무나 쓰는 값). "@핸들"은 함수 호출이 불가능해 그대로 둠
const safe = s => /^[=+\-\t\r]|^@.*\(/.test(s) ? "'" + s : s;

// 결과 표 필터. q: 유저명/코멘트 부분일치(공백·대소문자 무시), cols: {열이름: 값} ('' = 전체)
function filterRows(table, q = '', cols = {}) {
  const [head, ...rows] = table, nq = norm(q);
  return rows.filter(r => (!nq || norm(r[2]).includes(nq) || norm(r[3]).includes(nq)) &&
    Object.entries(cols).every(([k, v]) => !v || r[head.indexOf(k)] === v));
}

const csvCell = v => {
  const s = v == null ? '' : typeof v === 'string' ? safe(v) : String(v);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

// BOM: 엑셀 한글 깨짐 방지
const BOM = String.fromCharCode(0xFEFF);
const toCsv = rows => BOM + rows.map(r => r.map(csvCell).join(',')).join('\r\n');

// ---- XLSX: 외부 라이브러리 없이 무압축 zip + 최소 OOXML. 첫 행 자동 필터 + 틀 고정 ----
const CRC = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc32 = b => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };

function zip(files) { // {경로: 텍스트} -> Uint8Array (store 방식)
  const enc = new TextEncoder(), local = [], central = [];
  let off = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = enc.encode(name), d = enc.encode(text), crc = crc32(d);
    const lh = new DataView(new ArrayBuffer(30)), ch = new DataView(new ArrayBuffer(46));
    // [오프셋, 값, 바이트수]. 날짜 0x21 = 1980-01-01 (0이면 일부 도구가 거부)
    for (const [o, v, s] of [[0, 0x04034b50, 4], [4, 20, 2], [12, 0x21, 2], [14, crc, 4], [18, d.length, 4], [22, d.length, 4], [26, n.length, 2]])
      s === 4 ? lh.setUint32(o, v, true) : lh.setUint16(o, v, true);
    for (const [o, v, s] of [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [14, 0x21, 2], [16, crc, 4], [20, d.length, 4], [24, d.length, 4], [28, n.length, 2], [42, off, 4]])
      s === 4 ? ch.setUint32(o, v, true) : ch.setUint16(o, v, true);
    local.push(new Uint8Array(lh.buffer), n, d);
    central.push(new Uint8Array(ch.buffer), n);
    off += 30 + n.length + d.length;
  }
  const count = central.length / 2, cdSize = central.reduce((s, b) => s + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, count, true); end.setUint16(10, count, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, off, true);
  const all = [...local, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((s, b) => s + b.length, 0));
  let p = 0;
  for (const b of all) { out.set(b, p); p += b.length; }
  return out;
}

// XML에 못 넣는 제어문자는 제거 (남아 있으면 엑셀이 파일을 못 엶)
const xmlEsc = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u{FFFE}\u{FFFF}]/gu, '')
  .replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const colName = i => (i >= 26 ? colName(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + i % 26);
const textWidth = s => [...String(s ?? '')].reduce((n, ch) => n + (ch.codePointAt(0) > 0x1100 ? 2 : 1), 0);

function toXlsx(rows) {
  const lastCol = colName(rows[0].length - 1), ref = `A1:${lastCol}${rows.length}`;
  const ns = 'http://schemas.openxmlformats.org', xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const cell = (v, r, c) => typeof v === 'number'
    ? `<c r="${colName(c)}${r}"><v>${v}</v></c>`  // 문자열은 inlineStr: 수식으로 해석되지 않음
    : `<c r="${colName(c)}${r}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(v ?? '')}</t></is></c>`;
  const cols = rows[0].map((_, c) => {
    const w = Math.min(60, rows.reduce((m, r) => Math.max(m, textWidth(r[c])), 8) + 2);
    return `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`;
  }).join('');
  const sheet = `${xml}<worksheet xmlns="${ns}/spreadsheetml/2006/main">` +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    `<cols>${cols}</cols><sheetData>` +
    rows.map((r, i) => `<row r="${i + 1}">${r.map((v, c) => cell(v, i + 1, c)).join('')}</row>`).join('') +
    `</sheetData><autoFilter ref="${ref}"/></worksheet>`;
  const rel = (type, target) => `${xml}<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/${type}" Target="${target}"/></Relationships>`;
  return zip({
    '[Content_Types].xml': `${xml}<Types xmlns="${ns}/package/2006/content-types">` +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels': rel('officeDocument', 'xl/workbook.xml'),
    'xl/workbook.xml': `${xml}<workbook xmlns="${ns}/spreadsheetml/2006/main" xmlns:r="${ns}/officeDocument/2006/relationships">` +
      '<sheets><sheet name="댓글" sheetId="1" r:id="rId1"/></sheets>' +
      `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'댓글'!$A$1:$${lastCol}$${rows.length}</definedName></definedNames></workbook>`,
    'xl/_rels/workbook.xml.rels': rel('worksheet', 'worksheets/sheet1.xml'),
    'xl/worksheets/sheet1.xml': sheet,
  });
}

if (typeof module !== 'undefined') {
  module.exports = { matchKeywords, matchQuiz, videoId, buildRows, filterRows, toCsv, toXlsx };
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
    assert.deepStrictEqual(buildRows(cs), [['index', '작성일', '유저명', '코멘트'], [1, 't1', '@a', '=1+1 체리스위치'], [2, 't2', '@own', 'hi, "x"']]);
    assert.deepStrictEqual(buildRows(cs, { quiz: '체리 스위치', subs: { A: '구독' }, owner: 'O' }).map(r => r.slice(4)),
      [['퀴즈', '구독'], ['O', '구독'], ['X', '채널주인']]);
    const t = buildRows(cs, { quiz: '체리 스위치', subs: { A: '구독' }, owner: 'O' });
    assert.deepStrictEqual(filterRows(t).map(r => r[0]), [1, 2]);
    assert.deepStrictEqual(filterRows(t, '', { 퀴즈: 'O' }).map(r => r[0]), [1]);
    assert.deepStrictEqual(filterRows(t, '', { 퀴즈: '', 구독: '채널주인' }).map(r => r[0]), [2]);
    assert.deepStrictEqual(filterRows(t, 'OWN').map(r => r[0]), [2]);        // 유저명, 대소문자 무시
    assert.deepStrictEqual(filterRows(t, '체리 스위').map(r => r[0]), [1]);  // 코멘트, 공백 무시
    assert.deepStrictEqual(filterRows(t, '체리', { 구독: '미구독' }), []);

    assert.strictEqual(toCsv([[]]).charCodeAt(0), 0xFEFF);
    assert.strictEqual(toCsv([['a', 'b'], [1, 'x,"y"']]), BOM + 'a,b\r\n1,"x,""y"""');
    assert.strictEqual(toCsv([['@handle', '=1+1', '@SUM(1)', '-_-', '2026-01-01']]), BOM + "@handle,'=1+1,'@SUM(1),'-_-,2026-01-01");

    const x = toXlsx([['index', '코멘트'], [1, 'a & <b> \u0001 😀'], [2, '=1+1']]);
    assert.deepStrictEqual([...x.slice(0, 4)], [0x50, 0x4b, 3, 4]); // zip 시그니처
    if (process.argv[2]) require('fs').writeFileSync(process.argv[2], x); // 엑셀로 열어 확인용
    console.log('ok');
  }
}
