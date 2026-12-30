#!/usr/bin/env node
// 민법 암기장 두 책(윤동환·박승수) → 「기출 5지」 단추의 문항표. data-bridge.js 의 BRIDGE_OUT 에 두 과목 칸만 채운다(다른 과목은 그대로).
//   node tools/bridge_books.js        먼저 build_examlinks.js 를 돌려 둘 것. build_bridge.js 를 돌리면 끝에 저절로 돈다.
// 단원과 문항을 잇는 길은 둘이다. ⓐ 책의 선택형 기출 표시가 가리킨 문항(회차가 적혀 있어 확실) ⓑ 단원에 적힌 사건번호가 선지 해설에도 있는 문항.
// 「돌아오는 길」(선택형 오답 → 암기장 줄)은 정연석 책에만 둔다 — 같은 오답이 세 책에 겹쳐 쌓이지 않게.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const MCQ = [process.env.MCQ_DIR, path.join(ROOT, '..', 'MCQ_check'), path.join(ROOT, '..', 'MCQ')].find(d => d && fs.existsSync(d));
const MODS = ['민법총칙5지', '물권법5지', '채권총론5지', '채권각론5지', '가족법5지'], MAX = 30;
const load = f => { const w = {}; vm.runInNewContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { window: w }); return w; };
const strip = s => s.replace(/<[^>]*>/g, ' ');
const cases = t => new Set((t.match(/(?<!\d)\d{2,4}(?:다카|재다|다|므|스|마|그|두|누|도)\d{2,6}/g) || []));
const modOf = {}, byCase = {}, nCase = {};
MODS.forEach(m => JSON.parse(fs.readFileSync(path.join(MCQ, 'data', m + '.json'), 'utf8')).forEach(q => {
  modOf[q[0]] = modOf[q[0]] || m; cases(q[3] || '').forEach(c => (byCase[c] = byCase[c] || new Set()).add(q[0])); }));
const file = path.join(ROOT, 'data-bridge.js'), src = fs.readFileSync(file, 'utf8'), OUT = load('data-bridge.js').BRIDGE_OUT;
[['민법윤동환', 'data-civil-yun.js', 'CIVIL_YUN_UNITS'], ['민법박승수', 'data-civil-park.js', 'CIVIL_PARK_UNITS']].forEach(([s, f, k]) => {
  const L = load(f.replace('data-', 'data-examlinks-')), hit = {};
  Object.keys(L.EXAM_LINKS).forEach(key => { const u = key.split('|')[0]; L.EXAM_LINKS[key].forEach(e => { const r = L.EXAM_REFS[e.r];
    if (r && r.site === '선택형') (r.items || []).forEach(i => { const id = L.EXAM_MCQ[i].no.replace(/\..*$/, ''), q = modOf[id] ? id : modOf['원' + id] ? '원' + id : null;
      if (q) { hit[u] = hit[u] || {}; hit[u][q] = (hit[u][q] || 0) + 3; } }); }); });
  let units = 0, n = 0; OUT[s] = {};
  load(f)[k].forEach(([uid, , html]) => {
    const h = hit[uid] || {};
    cases(strip(html)).forEach(c => (byCase[c] || []).forEach(q => { h[q] = (h[q] || 0) + 2; }));
    const by = {}; Object.keys(h).sort((a, b) => h[b] - h[a] || (a < b ? -1 : 1)).forEach(q => (by[modOf[q]] = by[modOf[q]] || []).push(q));
    if (!Object.keys(by).length) return;
    const o = OUT[s][uid] = {}; Object.keys(by).forEach(m => { o[m] = by[m].slice(0, MAX); n += o[m].length; }); units++;
  });
  console.log(s, '단원', units, '· 문항', n);
});
fs.writeFileSync(file, src.replace(/window\.BRIDGE_OUT = .*?;?\s*$/s, '') + 'window.BRIDGE_OUT = ' + JSON.stringify(OUT) + ';\n');
