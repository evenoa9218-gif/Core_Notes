#!/usr/bin/env node
// units/{과목}/*.json (정본) → data-*.js (읽기용 번들)
//
// build_units.js 의 역방향. 둘을 왕복시켜 글자 하나까지 같아야 한다 —
// 그게 「읽기 동작이 전과 같다」의 증명이다. verify_units.js 가 그걸 돌린다.

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SUBJ = {
  민법:   ['data-civil.js',   'CIVIL_UNITS'],
  // 윤동환 민법 암기장 — tools/yun/build.js 가 옮겨 적은 글(tools/yun/tx)에서 단원을 짓는다
  민법윤동환: ['data-civil-yun.js', 'CIVIL_YUN_UNITS'],
  // 박승수 민법 암기장 — node tools/yun/build.js park (tools/park/tx)
  민법박승수: ['data-civil-park.js', 'CIVIL_PARK_UNITS'],
  헌법:   ['data-const.js',   'CONST_UNITS'],
  행정법: ['data-admin.js',   'ADMIN_UNITS'],
  // 한 과목에 교재가 둘 — 속으로는 별개 과목이라 번들도 따로다(index.html 의 BOOKS 참고)
  행정법강성민: ['data-admin-kang.js', 'ADMIN_KANG_UNITS'],
  형법:   ['data-crim.js',    'CRIM_GAKRON_CONCEPT'],
  형소:   ['data-crimpro.js', 'CRIMPRO_UNITS'],
  민소:   ['data-minso.js',   'MINSO_UNITS'],
  최판:   ['data-choipan.js', 'CHOIPAN_UNITS'],
  // 국제거래법(장용준 필살기) — C:\작업\변호사시험\작업\intluild_units.py 가 단원을 짓는다
  국거:   ['data-intl.js', 'INTL_UNITS'],
  // 상법(공태용 핵심상법의 맥) — C:/작업/변호사시험/작업/comm 의 book.py·write_units.js 가 단원을 짓는다
  상법:   ['data-comm.js', 'COMM_UNITS'],
};

const closeOf = open => '</' + /^<([a-z]+)/.exec(open)[1] + '>';

// 여는 태그에 블록 id 를 심는다 — 화면의 한 줄과 정본의 한 블록을 잇는 유일한 끈이다.
// 체크·형광펜·수정·카드가 전부 이걸로 자리를 찾는다.
// ⚠ 반드시 class 뒤에 붙인다. 앱과 build_examlinks 의 줄 고르기가
//   /<div class="cs-(?:h|li)[^"]*"[^>]*>/ 라 class 가 먼저여야 한다.
//   (전 블록 27,385개가 class 를 첫 속성으로 가진 것을 확인했다.)
const withId = (open, id) => {
  const m = /^<([a-z]+)([^>]*)>$/.exec(open);
  const at = m[2].indexOf('"', m[2].indexOf('class=') + 7);
  return m[2].indexOf('class=') < 0
    ? '<' + m[1] + ' data-i="' + id + '"' + m[2] + '>'
    : '<' + m[1] + m[2].slice(0, at + 1) + ' data-i="' + id + '"' + m[2].slice(at + 1) + '>';
};

function render(blocks, ids = true) {
  return blocks.filter(b => !b.x).map(b => b.w !== undefined ? b.w   // 숨김(x:1)은 정본에만 남고 화면에는 안 나온다
    : (ids ? withId(b.o, b.i) : b.o) + (b.b ? render(b.b, ids) : b.h) + closeOf(b.o)).join('');
}

function rowsOf(subj) {
  const dir = path.join(ROOT, 'units', subj);
  const idx = JSON.parse(fs.readFileSync(path.join(dir, '_index.json'), 'utf8'));
  return idx.order.map(id => {
    const u = JSON.parse(fs.readFileSync(path.join(dir, id + '.json'), 'utf8'));
    const html = render(u.b);
    // 최판만 4칸이었다 — 이제 전 과목 6칸이다 (f923746)
    return [u.id, u.t, html, u.tg, u.lv, u.cat];
  });
}

function main() {
  for (const [subj, [file, key]] of Object.entries(SUBJ)) {
    const rows = rowsOf(subj);
    const target = path.join(ROOT, file);
    const src = fs.readFileSync(target, 'utf8');
    const at = src.indexOf('window.' + key + ' = ');
    if (at < 0) throw new Error(file + ': window.' + key + ' 줄을 못 찾았다');
    const nl = /\r\n/.test(src) ? '\r\n' : '\n';
    const end = src.indexOf(nl, at);
    // 서식까지 전과 같게 쓴다. 원래 번들은 파이썬 json.dumps 산출물이라
    // 원소 사이가 ", "(쉼표+공백)다. JSON.stringify 는 ","라 바이트 비교가 어긋난다.
    const dumps = v => Array.isArray(v)
      ? '[' + v.map(dumps).join(', ') + ']'
      : JSON.stringify(v);
    const line = 'window.' + key + ' = ' + dumps(rows) + ';';
    fs.writeFileSync(target, src.slice(0, at) + line + src.slice(end < 0 ? src.length : end), 'utf8');
    console.log(file.padEnd(18), rows.length + '단원');
  }
}

if (require.main === module) main();
module.exports = { render, rowsOf, SUBJ };
