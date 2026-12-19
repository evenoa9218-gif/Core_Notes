#!/usr/bin/env node
// 류정모 암기장(행정법·헌법) 단원을 강성민 행정법과 같은 뼈대로 다듬는다 — 글자는 안 바꾸고 구조만.
//
//   node tools/unit_format.js 행정법 [--dry]
//
//   ① 제목 단계(data-lv) — 「Ⅰ.」 제목은 2, 굵은 글씨 한 줄짜리 「1.」은 3, 「가.」는 4, 그 밖의 굵은 한 줄은 5.
//      소제목은 cs-li + <strong> 이었다 → cs-h 로 올린다(class 는 cs-h 그대로, 단계는 data-lv — 앱 차례가 class="cs-h" 를 글자로 찾는다).
//   ② 끊긴 상자 잇기 — 기출 설문·참조 판례 상자(cs-ans-in)가 문장 한가운데서 두 블록으로 갈라져 있다(전사할 때 쪽·줄이 바뀐 자리).
//      이어 붙인 뒤 **문장 끝**에서 다시 나눈다(설문은 사실관계 / 물음).
//   ③ 끊긴 본문 줄 잇기 — 몇몇 쪽은 전사본이 책의 줄바꿈을 그대로 지녀서 한 문단이 줄마다 블록이 됐다(행정007·008 등).
//      쪽별 전사본(C:/작업/변호사시험/작업/gongbeop/out_<과목>/*.md)에서 **빈 줄 없이 이어진 줄은 한 문단**이므로 그것을 근거로 잇는다(짐작으로 잇지 않는다).
//      줄을 넘어 걸쳐 있던 강조(리터럴 「**」)도 이때 제 꼴(cs-hl)로 돌아온다. 기록형 편(서식)은 줄이 곧 꼴이라 건드리지 않는다.
//   블록 id 는 하나도 없애지 않는다 — 이어 붙여 남는 블록은 비워서 숨긴다(style 에 display:none).
//   블록 id(i)·옛 줄 해시(k)는 그대로 둔다. 여러 번 돌려도 결과가 같다.
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const subj = process.argv[2], DRY = process.argv.includes('--dry');
if (!subj || !fs.existsSync(path.join(ROOT, 'units', subj))) { console.log('과목을 적을 것: node tools/unit_format.js 행정법'); process.exit(1); }
const dir = path.join(ROOT, 'units', subj);
const MD = process.env.SUM_PAGES || ('C:/작업/변호사시험/작업/gongbeop/out_' + subj);
const strip = s => (s || '').replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const clsOf = o => (/class="([^"]*)"/.exec(o) || [])[1] || '';
const hidden = o => /display:none/.test(o);
const hide = o => hidden(o) ? o : /style="/.test(o) ? o.replace(/style="([^"]*)"/, (m, s) => 'style="' + s.replace(/;?$/, ';') + 'display:none"') : o.replace(/>$/, ' style="display:none">');
const show = o => o.replace(/ style="display:none"/, '').replace(/;?display:none/, '');
const { dumpUnit } = require('./build_units.js');   // 단원 파일 꼴(블록 하나가 한 줄)은 한 곳에서만 정한다
const SENT_END = /(?:[가-힣)][.?]|\?)["”’'」)]*$/;

// 문장 끝 자리(HTML 글에서의 위치들) — 태그 속·큰따옴표 속·괄호 속에서는 끊지 않는다. 날짜(「2023. 3. 15.」)는 한글 뒤 마침표가 아니라 안 걸린다.
function sentenceCuts(html) {
  const cuts = []; let depth = 0, quote = 0, paren = 0;
  for (let i = 0; i < html.length; i++) {
    const c = html[i];
    if (c === '<') { const j = html.indexOf('>', i); const tag = html.slice(i, j + 1); if (/^<\//.test(tag)) depth--; else if (!/\/>$/.test(tag) && !/^<br/.test(tag)) depth++; i = j; continue; }
    if (c === '"') quote ^= 1; else if (c === '“') quote = 1; else if (c === '”') quote = 0;
    else if (c === '(') paren++; else if (c === ')') paren = Math.max(0, paren - 1);
    if ((c === '.' || c === '?') && !depth && !quote && !paren && i > 0 && (/[가-힣)]/.test(html[i - 1]) || c === '?')) {
      let j = i + 1; while (j < html.length && /["”’'」)]/.test(html[j])) j++;
      if (j < html.length && html[j] === ' ') cuts.push(j);          // 그 빈칸에서 끊는다
    }
  }
  return cuts;
}
function reflow(run, isQ) {
  if (!isQ) {      // 참조 판례 상자 — 원래 블록 경계(판례 하나가 한 블록)를 지키고, 문장 한가운데서 끊긴 블록만 뒤 블록에 잇는다
    let head = null;
    run.forEach(b => {
      const t = b.h.trim();
      if (!t) { b.h = ''; b.o = hide(b.o); return; }
      if (head) { head.h = head.h.trim() + ' ' + t; b.h = ''; b.o = hide(b.o); } else { head = b; b.o = show(b.o); }
      if (SENT_END.test(strip(head.h).trim())) head = null;
    });
    return;
  }
  const whole = run.map(b => b.h.trim()).filter(Boolean).join(' ');
  const cuts = sentenceCuts(whole), sents = []; let at = 0;
  cuts.forEach(c => { sents.push(whole.slice(at, c).trim()); at = c + 1; }); sents.push(whole.slice(at).trim());
  const N = run.length, groups = [];
  if (isQ && sents.length >= 2) { groups.push(sents.slice(0, -1)); groups.push(sents.slice(-1)); }      // 기출 설문: 사실관계 한 문단 / 물음
  else if (sents.length <= N) sents.forEach(s => groups.push([s]));
  else {
    // 마지막 문장(물음)은 따로, 앞 문장들은 N-1 묶음으로 글자 수가 고르게
    const last = sents.pop(), total = sents.reduce((a, s) => a + s.length, 0); let acc = 0, g = [];
    sents.forEach((s, i) => { g.push(s); acc += s.length; const left = sents.length - 1 - i, need = N - 1 - groups.length - 1; if (groups.length < N - 2 && (acc >= total * (groups.length + 1) / (N - 1) || left <= need)) { groups.push(g); g = []; } });
    if (g.length) groups.push(g); groups.push([last]);
  }
  run.forEach((b, i) => { if (groups[i]) { b.h = groups[i].join(' '); b.o = show(b.o); } else { b.h = ''; b.o = hide(b.o); } });
}

// ── 전사본의 문단 — 빈 줄이 문단을 가른다. 쪽이 바뀌는 자리는 앞 문단이 문장 끝이 아니면 이어진 것으로 본다.
const nrm = s => s.replace(/\*\*/g, '').replace(/[^가-힣A-Za-z0-9]/g, '');
let PARAS = null;
if (fs.existsSync(MD)) {
  const paras = []; let carry = null;
  fs.readdirSync(MD).filter(f => /^\d+\.md$/.test(f)).sort().forEach(f => {
    const chunks = fs.readFileSync(path.join(MD, f), 'utf8').replace(/\r/g, '').split(/\n\s*\n/).map(c => c.split('\n').filter(l => !/^@@page/.test(l)).map(l => l.replace(/^>\s?/, '')).join(' ').trim()).filter(Boolean);
    chunks.forEach((c, i) => {
      if (i === 0 && carry != null && !/^(#|\[기출\]|\*\*참조)/.test(c) && !SENT_END.test(carry.replace(/\*\*/g, '').trim())) { paras[paras.length - 1] += ' ' + c; carry = paras[paras.length - 1]; return; }
      paras.push(c); carry = c;
    });
  });
  PARAS = paras.map(nrm).join('\u0001');          // 문단 사이에 가름표 — 가름표를 넘는 글자열은 없다
} else console.log('   (쪽별 전사본 ' + MD + ' 이 없다 — 본문 줄 잇기 ③은 건너뛴다)');
const samePara = (a, b) => { const x = nrm(strip(a)), y = nrm(strip(b)); if (x.length < 4 || y.length < 4) return false; return PARAS.includes(x.slice(-16) + y.slice(0, 16)); };

const st = { dup: 0, lv2: 0, lv3: 0, lv4: 0, lv5: 0, runs: 0, li: 0, stars: 0, starLeft: 0, hidden: 0, files: 0 };
fs.readdirSync(dir).filter(f => /^[^_].*\.json$/.test(f)).sort().forEach(f => {
  const p = path.join(dir, f), src = fs.readFileSync(p, 'utf8'), u = JSON.parse(src), form = /기록형/.test(u.cat || '');
  (function walk(B) {
    B.forEach(x => {
      if (x.b) return walk(x.b);
      if (x.h == null) return;
      if (x.o === '<div class="cs-h">') { x.o = '<div class="cs-h" data-lv="2">'; st.lv2++; return; }
      const m = /^<strong>([^<]*)<\/strong>$/.exec(x.h);
      if (m && /^<div class="cs-li"/.test(x.o) && !hidden(x.o)) {
        const t = m[1], lv = /^\d{1,2}\.\s/.test(t) ? 3 : /^[가-하]\.\s/.test(t) ? 4 : 5;
        x.o = '<div class="cs-h" data-lv="' + lv + '">'; x.h = t; st['lv' + lv]++;
      }
    });
    // ⓪ 쪽이 바뀌는 자리에서 앞 쪽 마지막 줄이 다음 쪽 첫 줄에 한 번 더 전사된 것 — 뒷줄이 앞줄을 통째로 품고 있으면 앞줄을 비운다
    for (let i = 0; i + 1 < B.length; i++) {
      const x = B[i], y = B[i + 1];
      if (x.b || y.b || x.h == null || y.h == null || hidden(x.o) || clsOf(x.o) !== clsOf(y.o) || /^cs-h/.test(clsOf(x.o))) continue;
      const tx = strip(x.h).trim(), ty = strip(y.h).trim();
      if (tx.length >= 15 && ty.length > tx.length && ty.startsWith(tx)) { x.h = ''; x.o = hide(x.o); st.dup++; }
    }
    // ② 끊긴 상자 — 숨긴 블록을 포함해 연달은 cs-ans-in 을 한 묶음으로 본다
    for (let i = 0; i < B.length; i++) {
      if (!/^cs-ans-in/.test(clsOf(B[i].o)) || B[i].b) continue;
      let j = i; while (j + 1 < B.length && /^cs-ans-in/.test(clsOf(B[j + 1].o)) && !B[j + 1].b) j++;
      if (j > i) {
        const run = B.slice(i, j + 1), live = run.filter(b => b.h.trim());
        if (!run.some(b => /cs-sum/.test(b.o)) && live.slice(0, -1).some(b => !SENT_END.test(strip(b.h).trim()))) {   /* 요약을 입힌 묶음은 다시 흘리지 않는다 */ let q = i - 1; while (q >= 0 && !B[q].b && B[q].h != null && hidden(B[q].o)) q--; reflow(run, q >= 0 && /^<span class="cs-exam">/.test(B[q].h || "")); st.runs++; }
      }
      i = j;
    }
    // ③ 끊긴 본문 줄 — 전사본에서 한 문단인 것만 잇는다
    if (PARAS && !form) {
      const isBody = x => !x.b && x.h != null && /^<div class="cs-li"/.test(x.o) && !hidden(x.o) && !/^<span class="cs-exam">/.test(x.h) && !/cs-sum/.test(x.o);
      for (let i = 0; i < B.length; i++) {
        if (!isBody(B[i])) continue;
        let j = i + 1;
        for (; j < B.length; j++) {
          if (!B[j].b && B[j].h != null && hidden(B[j].o)) continue;       // 앞서 숨긴 빈 블록은 건너 본다
          if (!isBody(B[j]) || !samePara(B[i].h, B[j].h)) break;
          B[i].h = B[i].h.trim() + ' ' + B[j].h.trim(); B[j].h = ''; B[j].o = hide(B[j].o); st.li++;
        }
      }
    }
    // 줄을 넘어 걸쳐 있던 강조 — 「**…**」 가 한 블록 안에서 짝이 맞으면 책의 강조(cs-hl)로
    B.forEach(x => {
      if (x.b || !x.h || !x.h.includes('**')) return;
      const n = (x.h.match(/\*\*/g) || []).length;
      if (n % 2 === 0 && !/<span class="cs-hl">[^<]*\*\*/.test(x.h)) { x.h = x.h.replace(/\*\*([^*<]+)\*\*/g, '<span class="cs-hl">$1</span>'); st.stars += n / 2; }
      // 쪽이 넘어가며 끊긴 강조 — 앞 쪽 끝 「**A」 + 다음 쪽 첫머리 강조 「B」 는 책에서 한 줄의 강조다(헌법 p.158)
      if ((x.h.match(/\*\*/g) || []).length === 1 && /\*\*[^*<]+ <span class="cs-hl">/.test(x.h)) { x.h = x.h.replace(/\*\*([^*<]+) <span class="cs-hl">/, '<span class="cs-hl">$1 '); st.stars++; }
      if (x.h.includes('**')) st.starLeft++;
    });
    st.hidden += B.filter(x => !x.b && x.h != null && hidden(x.o)).length;
  })(u.b);
  const out = dumpUnit(u);
  if (out !== src.replace(/\r\n/g, '\n')) { st.files++; if (!DRY) fs.writeFileSync(p, out, 'utf8'); }
});
console.log(subj, '— 제목 단계: Ⅰ.', st.lv2, '· 1.', st.lv3, '· 가.', st.lv4, '· 그 밖', st.lv5, '| 겹쳐 전사된 줄', st.dup, '· 이어 붙인 상자 묶음', st.runs, '· 이어 붙인 본문 줄', st.li, '· 되살린 강조', st.stars, '(남은 ** ' + st.starLeft + ')', '| 숨긴 빈 블록', st.hidden, '| 바뀐 단원', st.files, DRY ? '(--dry: 쓰지 않음)' : '');
