#!/usr/bin/env node
/* 교재 원문(data-orig-*.js) 손 교정 다시 입히기 — 2026-12-21
 *
 * 원본 PDF 지면과 눈으로 대조해 확인한 고침을 hand.json 에 적어 두고, 여기서 입힌다.
 * data-orig-*.js 는 orig_align.py 로 다시 만들 수 있어서, 파일만 고치면 다시 만들 때 되살아난다 —
 * 그래서 고침을 규칙으로 남긴다(같은 PDF 에서는 같은 오독이 다시 나온다). 이미 고친 글에는 아무 일도 하지 않는다.
 *
 *   node tools/origlint/hand.js            → 입힌다
 *   node tools/origlint/hand.js --check    → 입힐 곳이 있으면 1로 끝난다(자동 검사용)
 *   node tools/origlint/hand.js --stat     → 규칙마다 맞은 수를 보인다(안 맞는 규칙 찾기)
 *
 * hand.json = { "minso": [ { "re": 정규식(블록 html 에 건다), "to": 바꿀 글($1 쓸 수 있음),
 *                           "ids": [블록 id…](없으면 그 과목 전체), "p": "대조한 책 쪽·메모" } … ], "civil": […], … }
 * 규칙은 적힌 차례로 건다. 짧은 꼴(「(기」처럼 다른 자리를 건드릴 수 있는 것)은 ids 로 묶거나 둘레 글을 같이 적는다.
 * 추측으로 넣지 않는다 — 지면에서 본 것만. 과목 전체에 거는 규칙은 그 과목의 맞는 자리를 모두 본 뒤에만 넣는다.
 * tools/origlint/origlint.js(꼴) 보다 먼저 돌린다: 여기서 살아난 머리표((2)·②)를 origlint 가 떼어 내어쓴다.
 */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const CHECK = process.argv.includes('--check'), STAT = process.argv.includes('--stat');
const HAND = JSON.parse(fs.readFileSync(path.join(__dirname, 'hand.json'), 'utf8'));
let total = 0; const changed = [];
for (const key of Object.keys(HAND)) {
  const f = 'data-orig-' + key + '.js', fp = path.join(ROOT, f);
  if (!fs.existsSync(fp)) continue;
  const src = fs.readFileSync(fp, 'utf8');
  const a = src.indexOf('{"', src.indexOf('Object.assign(')), e = src.lastIndexOf('}') + 1;
  const obj = JSON.parse(src.slice(a, e)); let n = 0;
  for (const r of HAND[key]) {
    const re = new RegExp(r.re, 'g'); let k = 0;
    for (const id of (r.ids || Object.keys(obj))) {
      if (typeof obj[id] !== 'string') continue;
      const out = obj[id].replace(re, (...m) => { k++; return r.to.replace(/\$\{?(\d)\}?/g, (_, d) => m[+d] || ''); });
      if (out !== obj[id]) obj[id] = out;
    }
    if (STAT) console.log((k ? '  ' : '· ') + key + ' ' + k + '  ' + r.re.slice(0, 60) + ' → ' + r.to.slice(0, 30));
    n += k;
  }
  if (n) { total += n; changed.push(f + ' ' + n); if (!CHECK) fs.writeFileSync(fp, src.slice(0, a) + JSON.stringify(obj) + src.slice(e)); }
}
console.log((CHECK ? '입힐 손 교정: ' : '입힌 손 교정: ') + total + (changed.length ? '  ' + changed.join(', ') : ''));
if (CHECK && total) process.exit(1);
