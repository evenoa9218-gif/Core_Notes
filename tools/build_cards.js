#!/usr/bin/env node
// units/ → data-cards.js (카드 경계)
//
// ★ 카드는 파생물이다. 진도를 카드에 붙이지 않는다.
//   경계 규칙을 손보면 카드가 달라지는데, 거기에 회독·체크가 붙어 있으면 기록이 흔들린다.
//   그래서 진도는 **블록 id** 에 붙이고, 카드는 「한 번에 보여 주고 한 번에 체크하는 묶음」일 뿐이다.
//   카드를 체크하면 그 안의 블록들에 표시가 간다 — 전문 보기와 카드 보기가 같은 기록을 본다.
//
// 모형: 단원을 **잎 블록 열**(문서 순서)로 펼치고, 카드는 그 위의 구간이다.
//   컨테이너(callout·details)는 경계가 아니라 「가르면 안 되는 울타리」로 쓴다.
//   울타리가 작으면(≤MAX) 통으로 두고, 크면 안으로 들어가 가른다 —
//   형소·형법에 5,000자짜리 callout 이 있어서 통으로 두면 카드가 벽이 된다.
//
// 경계는 만들지 않고 찾는다. 본문에 이미 들어 있다.
//   ① cs-h (소제목)                   → 새 카드
//   ② 번호 머리 cs-li (1. 가. (1) Ⅰ.)  → 새 카드
//   ③ 컨테이너가 시작되는 자리          → 새 카드
//   ④ 그래도 길면 글자 수로 끊는다
//
// 목표는 카드 수가 아니라 **카드당 300~800자**다.

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SUBJ = ['민법', '민법윤동환', '민법박승수', '헌법', '행정법', '행정법강성민', '형법', '형소', '민소', '최판', '상법'];
const EXTRA = ['국거'];   // 카드 경계는 아직 안 만들고 진도 분모만 준다

const MIN = 300;    // 이보다 짧으면 다음 것을 붙인다 — 「Ⅰ. 의의」 한 줄 카드를 막는다
const MAX = 800;    // 이보다 길면 경계가 아니어도 끊는다

const txt = h => (h || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ')
  .replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const clsOf = b => b.w !== undefined ? '' : ((/class="([^"]*)"/.exec(b.o) || [, ''])[1]);

// 번호 머리 — 「1. 」「가. 」「(1) 」「Ⅰ. 」「① 」
// ⚠ 2026-12-06 의견 #24: 「1. 의의」 아래 1)·2)·3) 이 「2)」에서 갈라져 뒷카드로 넘어갔다. 하위 번호(1) (1) ① 가))는
//   한 덩어리의 조각이라 카드 경계로 쓰지 않는다 — 윗층 번호(「1.」「가.」「Ⅰ.」)만 경계다. 너무 길면 ④ 글자 수로만 끊는다.
const NUM = /^\s*(?:\d{1,2}\.|[가-힣]\.|[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]+[.)]?)\s/;

// 단원을 잎 열로 펼친다. 각 잎에 조상 울타리(컨테이너)들의 글자 수를 달아 둔다.
function leaves(blocks, anc = [], out = []) {
  blocks.forEach(b => {
    if (b.w !== undefined) return;                 // 블록 사이 공백은 카드와 무관
    if (b.b) {
      // details(사례)는 크기와 상관없이 못 가른다 — 문제와 답을 갈라 놓으면 카드가 못 쓴다.
      // 제일 큰 것이 1,905자라 통으로 둬도 벽이 되지 않는다.
      const size = /^<details/.test(b.o) ? 0 : charsOf(b);
      const a = anc.concat([{ i: b.i, size, first: out.length }]);
      leaves(b.b, a, out);
      return;
    }
    out.push({ i: b.i, cls: clsOf(b), len: txt(b.h).length, head: txt(b.h).slice(0, 30), anc });
  });
  return out;
}
function charsOf(b) {
  return b.w !== undefined ? 0 : b.b ? b.b.reduce((n, x) => n + charsOf(x), 0) : txt(b.h).length;
}

function isBoundary(L, i) {
  const l = L[i];
  if (i === 0) return true;
  // ③ 울타리가 여기서 시작하면 새 카드
  if (l.anc.some(a => a.first === i)) return true;
  if (/\bcs-h\b/.test(l.cls)) return true;                                   // ①
  if (/\bcs-li\b/.test(l.cls) && !/\bcs-bul\b/.test(l.cls) && NUM.test(l.head)) return true;  // ②
  return false;
}

// i 에서 끊어도 되나 — 작은 울타리 한가운데를 가르면 안 된다
function canCut(L, i) {
  if (i === 0 || i >= L.length) return false;
  const prev = L[i - 1].anc, now = L[i].anc;
  // 둘을 함께 감싸는 울타리 중 작은 것(≤MAX)이 있으면 못 끊는다.
  // details 는 size 를 0 으로 두었으니 언제나 여기 걸린다.
  return !now.some(a => a.size <= MAX && prev.some(p => p.i === a.i));
}

function cardsOf(unit) {
  const L = leaves(unit.b);
  if (!L.length) return { L, starts: [] };
  const starts = [0];
  let acc = L[0].len;
  for (let i = 1; i < L.length; i++) {
    const cut = canCut(L, i) && (
      (isBoundary(L, i) && acc >= MIN) ||      // 경계이고 충분히 모았다
      (acc >= MAX)                             // 경계가 아니어도 너무 길다
    );
    if (cut) { starts.push(i); acc = L[i].len; }
    else acc += L[i].len;
  }
  return { L, starts };
}

function main() {
  const out = {}, nOf = {};
  const rows = [];
  let allLens = [], cards = 0, leafTotal = 0;

  for (const s of SUBJ) {
    const dir = path.join(ROOT, 'units', s);
    const idx = JSON.parse(fs.readFileSync(path.join(dir, '_index.json'), 'utf8'));
    const lens = [];
    let n = 0;
    idx.order.forEach(id => {
      const u = JSON.parse(fs.readFileSync(path.join(dir, id + '.json'), 'utf8'));
      const { L, starts } = cardsOf(u);
      // 경계를 잎 번호가 아니라 **블록 id** 로 내보낸다.
      // 앱이 번호를 다시 셀 필요가 없고(세는 규칙이 어긋날 일이 없다),
      // 줄을 고치거나 끼워 넣어도 경계가 제 자리를 지킨다.
      out[id] = starts.map(i => L[i].i);
      nOf[id] = L.length;                 // 이 단원의 잎 블록 수 — 진도의 분모
      n += starts.length; leafTotal += L.length;
      starts.forEach((st, k) => {
        const end = k + 1 < starts.length ? starts[k + 1] : L.length;
        lens.push(L.slice(st, end).reduce((a, x) => a + x.len, 0));
      });
    });
    cards += n;
    allLens = allLens.concat(lens);
    const p = q => lens.slice().sort((a, b) => a - b)[Math.floor(lens.length * q)] || 0;
    rows.push([s, idx.order.length, n, (n / idx.order.length).toFixed(1), p(.5), p(.1), p(.9)]);
  }

  const head = ['과목', '단원', '카드', '단원당', '중앙', '10%', '90%'];
  const w = head.map((h, i) => Math.max(h.length + 1, ...rows.map(r => String(r[i]).length + 1)));
  console.log(head.map((h, i) => h.padStart(w[i])).join(''));
  rows.forEach(r => console.log(r.map((v, i) => String(v).padStart(w[i])).join('')));
  const p = q => allLens.slice().sort((a, b) => a - b)[Math.floor(allLens.length * q)];
  console.log('─'.repeat(w.reduce((a, b) => a + b, 0)));
  console.log('카드', cards.toLocaleString(), '· 잎', leafTotal.toLocaleString(),
    '· 글자 중앙', p(.5), '10%', p(.1), '90%', p(.9), '99%', p(.99));

  const body = '// units/ 에서 만든 카드 경계. 손으로 고치지 않는다 — tools/build_cards.js 가 쓴다.\n' +
    '// { 단원id: [카드가 시작하는 블록 id…] }  — 화면에서는 data-i 로 그 자리를 찾는다\n' +
    '// 카드는 파생물이라 진도를 붙이지 않는다. 진도는 블록 id 에 붙는다.\n' +
    'window.CARDS = ' + JSON.stringify(out) + ';\n' +
    '// { 단원id: 잎 블록 수 } — 「이 단원을 다 봤나」를 앱이 재는 분모.\n' +
    '//   블록 id 25,730개를 싣지 않고 수만 준다. 진도는 기록 쪽에 적힌 u(단원)로 모은다.\n' +
    'window.CARD_N = ' + JSON.stringify(nOf) + ';\n';
  // 첫 화면(과목별 진도)이 과목 번들을 받지 않고 진도를 재려면 「과목 → 단원 목록」과 분모가 있어야 한다.
  //   카드 경계가 없는 과목(국거)도 분모는 같은 잎 셈법으로 준다 — 카드는 만들지 않는다.
  const bySubj = {};
  for (const s of SUBJ.concat(EXTRA)) {
    const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'units', s, '_index.json'), 'utf8'));
    bySubj[s] = idx.order;
    if (EXTRA.indexOf(s) >= 0) idx.order.forEach(id => {
      nOf[id] = leaves(JSON.parse(fs.readFileSync(path.join(ROOT, 'units', s, id + '.json'), 'utf8')).b).length;
    });
  }
  // 핵심 단원(2026-12-06 의견 #22 「급할 때 핵심 단원만 모아보기」, 사용자: 기출 많음 + ★★★ 둘 다)
  //   ★★★ 가 하나라도 있는 단원, 또는 그 과목에서 기출 표시 수가 위 30% 안인 단원.
  const core = {};
  for (const s of SUBJ.concat(EXTRA)) {
    const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'units', s, '_index.json'), 'utf8'));
    const rows = idx.order.map(id => {
      const raw = fs.readFileSync(path.join(ROOT, 'units', s, id + '.json'), 'utf8');
      const star3 = /★\s?★\s?★/.test(raw);
      const exams = (raw.match(/cs-exam|변호\s?\d{1,2}[^"]{0,30}?(?:선택|사례|기록)|변시?\s?\d{1,2}회|\d{2}\s?(?:년\s?|\.\s?)\d{1,2}\s?모/g) || []).length;
      return { id, star3, exams };
    });
    const ex = rows.map(r => r.exams).filter(n => n > 0).sort((a, b) => b - a);
    const cut = ex.length ? ex[Math.max(0, Math.floor(ex.length * 0.3) - 1)] : Infinity;
    let n = 0;
    rows.forEach(r => { if (r.star3 || (r.exams > 0 && r.exams >= cut)) { core[r.id] = 1; n++; } });
    console.log('핵심', s, n, '/', rows.length, '(★★★ 또는 기출 표시 ≥' + cut + ')');
  }
  const full = body.replace(/window\.CARD_N = .*;\n$/, 'window.CARD_N = ' + JSON.stringify(nOf) + ';\n') +
    '// { 단원 폴더: [단원 id…] } — 첫 화면이 과목별 진도를 재는 데 쓴다.\n' +
    'window.CARD_SUBJ = ' + JSON.stringify(bySubj) + ';\n' +
    '// { 단원id: 1 } — 핵심 단원(★★★ 있음 또는 그 과목 기출 표시 수 위 30%). 목차 「★ 핵심」 거르개가 쓴다.\n' +
    'window.CARD_CORE = ' + JSON.stringify(core) + ';\n';
  fs.writeFileSync(path.join(ROOT, 'data-cards.js'), full, 'utf8');
  console.log('data-cards.js', (body.length / 1024).toFixed(0) + 'KB');
}

if (require.main === module) main();
module.exports = { cardsOf, leaves, charsOf, isBoundary, canCut, txt, MIN, MAX };
