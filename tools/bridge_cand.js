// 손 판정 후보 뽑기 — build_bridge.js 가 못 이은 선택형 문항에 「이 줄일 것 같다」는 후보를 붙여 준다.
// 후보는 **사람(또는 Claude)이 한 건씩 읽어** 맞는 것만 tools/bridge_hand.json 에 적는다. 점수로 자동 채택하지 않는다.
//
//   node tools/build_bridge.js                      먼저 대응표를 만든다(닿은 문항을 알아야 한다)
//   node tools/bridge_cand.js [과목] [최저점수=0.25]   → tools/_cand_<과목>.txt (읽을 것) · _cand_<과목>.json (줄 id)
//   판정한 뒤 bridge_hand.json 에 { 모듈: { 문항id: "단원|블록id" } } 로 더하고 build_bridge.js 를 다시 돌린다.
//
// 후보를 뽑는 법: 문항의 주제(topic)를 주제→단원 표(tools/topic_units.json)로 단원에 맞추고, 그 단원의 줄 가운데
// 문항 글(지문+해설)과 세 글자 조각이 가장 많이 겹치는 줄을 고른다(흔한 조각은 가볍게). 줄의 글에는 「원문 펼침」과
// 그 줄에서 낸 O·X 문항도 더해 본다. 제목 줄 · 사례집 참조 줄(「박승수 39 — …」)은 후보에서 뺀다.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), MCQ = path.join(ROOT, '..', 'MCQ_check');
const CASE_RE = /(?<![0-9])((?:19|20)?\d{2})\s?(헌[가-힣]|[가-힣]{1,2})\s?(\d{1,7})(?![0-9])/g;
const ART_RE = /(?:제\s?|§\s?)(\d{2,4})\s?조?(?:의\s?(\d))?|(?<![0-9다나가마도누])(\d{3,4})조(?:의\s?(\d))?/g;
const artOf = t => { const o = new Set(); let m; ART_RE.lastIndex = 0; while ((m = ART_RE.exec(t || ''))) { const n = m[1] || m[3]; if (n) o.add(n + ((m[2] || m[4]) ? '-' + (m[2] || m[4]) : '')); } return o; };
const strip = s => (s || '').replace(/<[^>]*>/g, ' ').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const RE = /<div class="cs-(?:h|li|ans-in)[^"]*"[^>]*>[\s\S]*?<\/div>/g;
const norm = s => (s || '').replace(CASE_RE, ' ').replace(/[^가-힣A-Za-z]/g, '');
const grams = s => { const n = norm(s), g = new Set(); for (let i = 0; i <= n.length - 3; i++) g.add(n.slice(i, i + 3)); return g; };
const MAP = JSON.parse(fs.readFileSync(path.join(__dirname, 'topic_units.json'), 'utf8'));
const HAND = fs.existsSync(path.join(__dirname, 'bridge_hand.json')) ? JSON.parse(fs.readFileSync(path.join(__dirname, 'bridge_hand.json'), 'utf8')) : {};
const AUD = {};
if (fs.existsSync('C:/작업/변호사시험/작업/audit/quiz_audit.json')) JSON.parse(fs.readFileSync('C:/작업/변호사시험/작업/audit/quiz_audit.json', 'utf8')).forEach(c => { if (c.bid) (AUD[c.subj + '|' + c.bid] = AUD[c.subj + '|' + c.bid] || []).push((c.ask || '') + ' ' + (c.text || '') + ' ' + (c.why || '')); });
const S = {
  민법: ['data-civil.js', 'CIVIL_UNITS', 'data-orig-civil.js', ['민법총칙', '물권법', '채권총론', '채권각론']],
  민사소송법: ['data-minso.js', 'MINSO_UNITS', 'data-orig-minso.js', ['민사소송법']],
  // 공법은 원문 파일이 따로 없다 — 블록의 data-orig 속성에 실려 있다
  헌법: ['data-const.js', 'CONST_UNITS', null, ['헌법']],
  행정법: ['data-admin-kang.js', 'ADMIN_KANG_UNITS', null, ['행정법총론', '행정법각론']],
};
const only = process.argv[2] && S[process.argv[2]] ? process.argv[2] : null, TH = +(process.argv[3] || 0.25);
const cut = (t, n) => t.length > n ? t.slice(0, n) + '…' : t;
for (const s in S) {
  if (only && s !== only) continue;
  const [f, k, of, mods] = S[s];
  const win = {}; vm.runInNewContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { window: win });
  const w2 = {}; if (of) vm.runInNewContext(fs.readFileSync(path.join(ROOT, of), 'utf8'), { window: w2 }); const O = w2.ORIG || {};
  const decA = t => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const B = [], byUnit = {};
  win[k].forEach(([uid, , html]) => ((html || '').match(RE) || []).forEach(b => {
    const bid = (/data-i="([^"]+)"/.exec(b) || [])[1]; if (!bid) return;
    const text = strip(b); const da = (/^<div[^>]*data-orig="([^"]*)"/.exec(b) || [])[1];
    let orig = O[bid] ? strip(O[bid]).replace(/^p\.[\d~]+/, '') : da ? strip(decA(da)).replace(/^p\.[\d~]+/, '') : '';
    const nc = (orig.match(CASE_RE) || []).length; if (nc >= 10 && orig.length / nc < 60) orig = '';
    if (/^<div class="cs-h/.test(b) || /^(박승수|로사정|강성민|정선균) ?\d+ ?—/.test(text)) return;
    const o = { uid, bid, text, orig, gt: grams(text), ga: grams(text + ' ' + orig + ' ' + (AUD[s + '|' + bid] || []).join(' ')), art: artOf(text + ' ' + orig) };
    if (o.gt.size < 8) return;
    B.push(o); (byUnit[uid] = byUnit[uid] || []).push(o);
  }));
  const df = new Map(); B.forEach(b => b.ga.forEach(g => df.set(g, (df.get(g) || 0) + 1)));
  const idf = g => Math.log(1 + B.length / (1 + (df.get(g) || 0)));
  B.forEach(b => { b.wt = 0; b.gt.forEach(g => b.wt += idf(g)); });
  const txt = [], js = []; let left = 0;
  mods.forEach(m => {
    const done = fs.existsSync(path.join(MCQ, 'data', 'br_' + m + '.json')) ? JSON.parse(fs.readFileSync(path.join(MCQ, 'data', 'br_' + m + '.json'), 'utf8')) : {};
    JSON.parse(fs.readFileSync(path.join(MCQ, 'data', m + '.json'), 'utf8')).forEach(([no, q, , why, topic]) => {
      no = String(no);
      if (done[no] || no in (HAND[m] || {})) return;      // 빈 값("") = 읽어 봤지만 맞는 줄이 없던 문항 — 다시 묻지 않는다
      left++;
      const units = (MAP[m] || {})[topic] || []; if (!units.length) return;
      const qt = ((q || '').split('§').pop() + ' ' + (why || '')).replace(/\s+/g, ' ');
      const gq = grams(qt), aq = artOf(qt); let wq = 0; gq.forEach(g => wq += idf(g)); if (!wq) return;
      const r = [];
      units.forEach(u => (byUnit[u] || []).forEach(b => {
        let a = 0, t = 0; gq.forEach(g => { if (b.ga.has(g)) { const w = idf(g); a += w; if (b.gt.has(g)) t += w; } });
        r.push({ b, sc: Math.max(a / wq, b.gt.size >= 20 ? t / b.wt * 0.9 : 0), art: [...aq].some(x => b.art.has(x)) });
      }));
      r.sort((x, y) => y.sc - x.sc);
      if (!r.length || r[0].sc < TH) return;
      const c = r.slice(0, 2).filter((x, i) => i === 0 || r[0].sc - x.sc < 0.08);
      js.push({ m, no, c: c.map(x => x.b.uid + '|' + x.b.bid) });
      txt.push('#' + js.length + ' ' + m + ' ' + no + ' (' + r[0].sc.toFixed(2) + (r[0].art ? ' 조' : '') + ')\n Q ' + cut(qt, 200) + '\n' +
        c.map((x, j) => ' ' + 'AB'[j] + ' [' + x.b.uid + '] ' + cut(x.b.text, 140) + (x.b.text.length < 60 && x.b.orig ? ' ⟪' + cut(x.b.orig, 100) + '⟫' : '')).join('\n'));
    });
  });
  fs.writeFileSync(path.join(__dirname, '_cand_' + s + '.txt'), txt.join('\n') + '\n');
  fs.writeFileSync(path.join(__dirname, '_cand_' + s + '.json'), JSON.stringify(js));
  console.log(s, '못 닿은 문항', left, '· 후보(점수 ' + TH + ' 이상)', js.length, '· tools/_cand_' + s + '.txt');
}
