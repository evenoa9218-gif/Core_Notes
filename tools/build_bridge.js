// 네 앱을 잇는 대응표를 만든다 — 「나가는 길」(암기장 단원 → 그 단원 기출 5지)과
// 「돌아오는 길」(선택형 오답·사례형에서 빠뜨린 쟁점 → 암기장 그 줄의 「?」).
//
//   node tools/build_bridge.js            → 아래 세 곳에 쓴다 + tools/bridge_report.txt
//   node tools/build_bridge.js --dry      → 재기만 한다(쓰지 않는다)
//
//   ../MCQ_check/data/br_<모듈>.json      선택형 문항 → 암기장 줄.  OX: { 문항id: "과목번호|단원|블록;…" }
//                                         5지: { 문항id: { "①": "…", "ㄱ": "…" } }  (선지·보기마다)
//   ../MCQ_check/data/br_index.json       { subs: [암기장 과목 이름], mods: [표가 있는 모듈] }
//   data-bridge.js                        window.BRIDGE_OUT = { 과목: { 단원: { "<모듈>5지": [문항id] } } }
//   ../CASE_Practice/data/br_issues.json  { 회차id: { 쟁점id: "과목번호|단원|블록;…" }, subs: [...] }
//
// 줄을 찾는 열쇠는 셋이다. 위에서부터 믿을 만하다.
//   ① 기출 연결표(data-examlinks-*.js) — 본문의 기출 표시(「변25」「객빈」)가 가리키는 선택형 지문·사례 회차.
//      표시가 그 줄에 직접 달려 있으므로 가장 확실하다. 형법·형소 선택형과 전 과목 사례형이 이 길로 온다.
//   ② 사건번호 — 줄에 적힌 판례 번호와 문항 해설의 판례 번호가 같으면 잇는다. 공법 본문에는 번호가 있고
//      (강성민 985줄 · 류정모 349줄 · 헌법 290줄), 민법·최판은 본문에는 없지만 **O·X 문항 해설**에는 있어
//      그 문항이 나온 줄(bid)로 잇는다(C:/작업/변호사시험/작업/audit/quiz_audit.json — 없으면 이 길만 빠진다).
//   ③ 5지 ↔ OX 대조표(C:/작업/변호사시험/작업/mcq/mc5law/match_*.json) — 5지 선지가 어느 OX 지문과 같은 글인지. ①②로 OX 지문이
//      닿은 줄을 5지 선지가 물려받는다. 없으면 이 길만 빠진다.
// 민법·민소·형법·형소는 요약 줄에 사건번호가 거의 없다. 그래서 「원문 펼침」(data-orig-*.js, 블록 → 책 원문)의 사건번호도 쓴다(②).
//   ④ 손 판정표(tools/bridge_hand.json) — ①②로 못 닿은 문항을, 주제→단원 표로 단원을 좁혀 후보 줄을 뽑은 뒤 **한 건씩 읽어** 맞는 것만 적은 표.
//      글 닮음 점수로 자르지 않는다(점수 0.4 이상도 열에 한둘은 틀렸다). 후보는 tools/bridge_cand.js 가 뽑는다.
// 주제→단원 표(tools/topic_units.json)는 선택형의 주제 이름과 암기장 단원을 손으로 짝지은 것이다(민법·민소는 같은 목차라 거의 1:1).
//   · 한 판례가 여러 단원에 적혀 있을 때 그 문항 주제의 단원 줄을 먼저 고른다.
//   · 나가는 길(단원 → 기출 5지)은 그 단원 주제의 문항을 먼저 싣는다.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const firstDir = (...ds) => ds.find(d => d && fs.existsSync(d)) || ds[ds.length - 1];
const MCQ = firstDir(process.env.MCQ_DIR, path.join(ROOT, '..', 'MCQ_check'), path.join(ROOT, '..', 'MCQ'));
const CASE = firstDir(process.env.CASE_DIR, path.join(ROOT, '..', 'CASE_Practice'));
const AUDIT = process.env.QUIZ_AUDIT || 'C:/작업/변호사시험/작업/audit/quiz_audit.json';
const MATCH = process.env.MC5_MATCH || 'C:/작업/변호사시험/작업/mcq/mc5law';
const DRY = process.argv.includes('--dry');

// 암기장 과목(앱이 쓰는 이름) — 순서가 곧 과목번호다. 뒤에만 덧붙일 것(전달함에 번호가 아니라 이름을 싣지만 표는 번호를 쓴다).
const SUBS = ['민법', '민사소송법', '최신판례', '형법', '형사소송법', '헌법', '행정법강성민', '행정법'];
const SUBJ = {
  민법: { file: 'data-civil.js', key: 'CIVIL_UNITS', links: 'civil', orig: 'data-orig-civil.js' },
  민사소송법: { file: 'data-minso.js', key: 'MINSO_UNITS', orig: 'data-orig-minso.js' },
  최신판례: { file: 'data-choipan.js', key: 'CHOIPAN_UNITS' },
  형법: { file: 'data-crim.js', key: 'CRIM_GAKRON_CONCEPT', links: 'crim', orig: 'data-orig-crim.js' },
  형사소송법: { file: 'data-crimpro.js', key: 'CRIMPRO_UNITS', links: 'crimpro', orig: 'data-orig-crimpro.js' },
  헌법: { file: 'data-const.js', key: 'CONST_UNITS', links: 'const' },
  행정법강성민: { file: 'data-admin-kang.js', key: 'ADMIN_KANG_UNITS', links: 'admin-kang' },
  행정법: { file: 'data-admin.js', key: 'ADMIN_UNITS', links: 'admin' },
};
// 선택형 모듈 → 어느 암기장 과목의 줄로 돌아가나(앞이 먼저. 앞에서 닿으면 뒤는 보지 않는다 — 같은 오답이 두 과목에 「?」를 남기지 않게)
const MODS = {
  민법총칙: ['민법', '최신판례'], 물권법: ['민법', '최신판례'], 채권총론: ['민법', '최신판례'], 채권각론: ['민법', '최신판례'],
  민사소송법: ['민사소송법', '최신판례'],
  형법총론: ['형법'], 형법각론: ['형법'], 형사소송법: ['형사소송법'],
  헌법: ['헌법'], 행정법총론: ['행정법강성민', '행정법'], 행정법각론: ['행정법강성민', '행정법'],
};
const MATCH_OF = { 민법총칙: '민사', 물권법: '민사', 채권총론: '민사', 채권각론: '민사', 민사소송법: '민사', 형법총론: '형사', 형법각론: '형사', 형사소송법: '형사' };
const TOPIC = fs.existsSync(path.join(__dirname, 'topic_units.json')) ? JSON.parse(fs.readFileSync(path.join(__dirname, 'topic_units.json'), 'utf8')) : {};
const topicUnits = (mod, topic) => (TOPIC[mod.replace(/5지$/, '')] || {})[topic] || [];
const OUT_MAX = 30;        // 나가는 길 한 묶음의 상한 — 넘으면 그 단원과 가장 가까운 문항부터
const TH_MATCH = 0.5;      // mc5law/build.py 의 TH_E 와 같다 — 그 이상이면 「같은 지문」으로 해설을 붙였다

// ── index.html · build_examlinks.js 와 똑같이 계산해야 같은 줄을 찾는다 ──
const stripTags = s => (s || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
function hash32(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
const decAttr = s => (s || '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const keyOf = t => hash32((t || '').replace(/\s+/g, ''));
const BLOCK_RE = /<div class="cs-(?:h|li|ans-in)[^"]*"[^>]*>[\s\S]*?<\/div>/g;

// 사건번호 — 「2019다12345」「2011헌바129」「99도1234」. 사건부호가 아닌 것(「10년 5월」)을 줍지 않게 부호를 정해 둔다.
const CASE_RE = /(?<![0-9])((?:19|20)?\d{2})\s?(헌[가-힣]|[가-힣]{1,2})\s?(\d{1,7})(?![0-9])/g;
const SIGNS = new Set('다 나 가 마 므 도 노 고 모 두 누 구 무 그 스 으 카 재다 재나 재두 재도 다카 누카 도카 추 수 초 헌가 헌나 헌다 헌라 헌마 헌바 헌사 헌아 오 감도 전도 초기 재누 재므 카기 카담 카합 가합 가단 느 브 즈 준재'.split(' '));
function casesOf(t) {
  const out = new Set(); let m; CASE_RE.lastIndex = 0;
  while ((m = CASE_RE.exec(t || ''))) if (SIGNS.has(m[2]) && m[3].length >= 2) out.add(m[1] + m[2] + m[3]);
  return out;
}
const norm = s => (s || '').replace(/[^가-힣A-Za-z0-9]/g, '');
const grams = s => { const n = norm(s), g = new Set(); for (let i = 0; i < n.length - 1; i++) g.add(n.slice(i, i + 2)); return g; };
const overlap = (a, b) => { if (!a.size || !b.size) return 0; let n = 0; const [s, l] = a.size < b.size ? [a, b] : [b, a]; s.forEach(x => { if (l.has(x)) n++; }); return n / s.size; };

// ── 암기장 본문 ──────────────────────────────────────────────
const UNITS = {};          // 과목 → [{ uid, title, blocks: [{ bid, text, key }] }]
const blockOf = {};        // 과목 → "단원|블록id" → 블록
const caseIdx = {};        // 과목 → 사건번호 → [{ uid, bid, text }]
const lineOf = {};         // 과목 → "단원|줄해시" → { uid, bid, text }
SUBS.forEach(s => {
  const f = path.join(ROOT, SUBJ[s].file), win = {};
  UNITS[s] = []; caseIdx[s] = {}; lineOf[s] = {}; blockOf[s] = {};
  if (!fs.existsSync(f)) return console.log('⚠ ' + s + ': ' + SUBJ[s].file + ' 이 없다');
  vm.runInNewContext(fs.readFileSync(f, 'utf8'), { window: win });
  // 「원문 펼침」(data-orig-*.js, 블록 id → 책 원문) — 요약 줄에는 사건번호가 없어도 원문에는 있다. 그 번호로도 잇는다.
  let ORIG = {}; const fo = SUBJ[s].orig && path.join(ROOT, SUBJ[s].orig);
  if (fo && fs.existsSync(fo)) { const w2 = {}; vm.runInNewContext(fs.readFileSync(fo, 'utf8'), { window: w2 }); ORIG = w2.ORIG || {}; }
  (win[SUBJ[s].key] || []).forEach(([uid, title, html]) => {
    const u = { uid, title, blocks: [] };
    ((html || '').match(BLOCK_RE) || []).forEach(blk => {
      const bid = (/^<div[^>]*data-i="([^"]+)"/.exec(blk) || [])[1];
      if (!bid) return;
      const text = stripTags(blk), b = { uid, bid, text, title, head: /^<div class="cs-h/.test(blk), link: /href="[^"]*(?:CASE_Practice|RECORD_Practice|MCQ)[/]/.test(blk), orig: stripTags(ORIG[bid] || decAttr((/^<div[^>]*data-orig="([^"]*)"/.exec(blk) || [])[1])) };   // 원문: 따로 받는 파일(data-orig-*.js) 또는 블록의 data-orig 속성(강성민)
      { const nc = casesOf(b.orig).size; if (nc >= 10 && b.orig.length / nc < 60) b.orig = ''; }   // 책 끝의 판례색인이 붙은 블록 — 사건번호 100여 개가 한 줄에 몰린다
      u.blocks.push(b); blockOf[s][uid + '|' + bid] = b;
      lineOf[s][uid + '|' + keyOf(text)] = b;
      casesOf(text + ' ' + b.orig).forEach(c => (caseIdx[s][c] = caseIdx[s][c] || []).push(b));
    });
    UNITS[s].push(u);
  });
});
// O·X 문항 해설의 사건번호 → 그 문항이 나온 줄
let auditN = 0;
if (fs.existsSync(AUDIT)) {
  JSON.parse(fs.readFileSync(AUDIT, 'utf8')).forEach(c => {
    if (!c.bid || !caseIdx[c.subj]) return;
    const b = { uid: c.unit, bid: c.bid, text: (c.text || '') + ' ' + (c.why || '') };
    casesOf(b.text).forEach(k => { (caseIdx[c.subj][k] = caseIdx[c.subj][k] || []).push(b); auditN++; });
  });
} else console.log('⚠ ' + AUDIT + ' 이 없다 — 민법·최판은 O·X 해설 사건번호 길이 빠진다');

// ── ① 기출 연결표 ───────────────────────────────────────────
const oxRef = {};          // 모듈 → 문항 → Map("과목번호|단원|블록" → 점수)
const examLines = {};      // 사례 회차id → [{ si, b }]   (그 회차 표시가 달린 줄)
const addOx = (mod, no, ref, w) => { const m = ((oxRef[mod] = oxRef[mod] || {})[no] = oxRef[mod][no] || new Map()); m.set(ref, Math.max(m.get(ref) || 0, w)); };
const refOf = (si, b) => si + '|' + b.uid + '|' + b.bid;
[';', '|'].forEach(ch => SUBS.forEach(s => UNITS[s].forEach(u => { if ((u.uid + u.blocks.map(b => b.bid).join('')).includes(ch)) throw new Error('단원·블록 id 에 구분자 ' + ch + ' 가 들어 있다: ' + u.uid); })));
const stLinks = {};
SUBS.forEach((s, si) => {
  const slug = SUBJ[s].links; if (!slug) return;
  const f = path.join(ROOT, 'data-examlinks-' + slug + '.js'); if (!fs.existsSync(f)) return;
  const win = {}; vm.runInNewContext(fs.readFileSync(f, 'utf8'), { window: win });
  const L = win.EXAM_LINKS || {}, R = win.EXAM_REFS || {}, M = win.EXAM_MCQ || {};
  const st = stLinks[s] = { mcq: 0, cases: 0, lost: 0 };
  Object.keys(L).forEach(k => {
    const p = k.split('|'), b = lineOf[s][p[0] + '|' + p[1]];
    if (!b) { st.lost++; return; }
    L[k].forEach(e => {
      if (e.none) return;
      const r = R[e.r]; if (!r) return;
      if (r.site === '선택형') {
        // 연결표는 「내용이 가장 가까운 지문」을 셋까지 든다. 첫째만 그 줄의 지문으로 본다 — 둘째·셋째는 옆 줄의 지문인 일이 많다.
        const it = M[(r.items || [])[0]]; if (!it) return;
        addOx(it.mod, String(it.no), refOf(si, b), 3); st.mcq++;
      } else if (r.site === '사례형' && !e.alt) {
        (examLines[r.examId] = examLines[r.examId] || []).push({ si, b, group: r.group, sure: !!e.sure }); st.cases++;
      }
    });
  });
});

// ── ② 사건번호 ─────────────────────────────────────────────
// 한 판례가 여러 줄에 적혀 있으면 문항 글과 가장 닮은 두 줄만 고른다.
function byCase(mod, text, topic) {
  const home = topicUnits(mod, topic);
  const cs = casesOf(text); if (!cs.size) return [];
  const g = grams(text);
  for (const s of MODS[mod]) {
    const si = SUBS.indexOf(s), seen = new Map();
    cs.forEach(c => (caseIdx[s][c] || []).forEach(b => { const r = refOf(si, b); if (!seen.has(r)) seen.set(r, Math.max(overlap(grams(b.text), g), b.orig ? overlap(grams(b.orig), g) : 0) + (home.includes(b.uid) ? 0.15 : 0)); }));
    if (seen.size) return [...seen].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([r]) => r);
  }
  return [];
}
const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const HAND = fs.existsSync(path.join(__dirname, 'bridge_hand.json')) ? readJson(path.join(__dirname, 'bridge_hand.json')) : {};
let handLost = 0;
const report = [], stat = {};
Object.keys(MODS).forEach(mod => {
  const f = path.join(MCQ, 'data', mod + '.json'); if (!fs.existsSync(f)) return;
  const rows = readJson(f), st = stat[mod] = { n: rows.length, link: 0, cas: 0, hand: 0, hit: 0 };
  const hand = HAND[mod] || {}, si0 = SUBS.indexOf(MODS[mod][0]);
  rows.forEach(([no, q, , why, topic]) => {
    no = String(no);
    if (oxRef[mod] && oxRef[mod][no]) st.link++;
    const refs = byCase(mod, (q || '').split('§').pop() + ' ' + (why || ''), topic);
    if (refs.length) { st.cas++; refs.forEach(r => addOx(mod, no, r, 2)); }
    // ④ 손 판정 — 다른 길로 못 닿은 문항만. 줄이 없어졌으면(본문이 바뀌었으면) 버린다.
    if (hand[no] && !(oxRef[mod] && oxRef[mod][no])) {
      const [uid, bid] = hand[no].split('|');
      if (blockOf[MODS[mod][0]][uid + '|' + bid]) { addOx(mod, no, si0 + '|' + uid + '|' + bid, 2); st.hand++; } else handLost++;
    }
    if (oxRef[mod] && oxRef[mod][no]) st.hit++;
  });
});
const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([r]) => r);

// ── ⑤ 줄을 못 찾은 문항 → 단원 ────────────────────────────────
// 암기장에 그 지문을 받을 줄이 없어도(헌법은 지문의 2/3가 그렇다) 「어느 단원을 다시 볼지」는 남긴다.
// 주제→단원 표(topic_units.json)가 있는 모듈만. 주제의 단원이 여럿이면 지문 글이 가장 많이 겹치는 단원 —
// 그 주제 단원들 가운데 드문 2글자 묶음일수록 크게 친다(어느 단원에나 있는 말은 가르는 힘이 없다).
// 표에 적는 꼴은 줄과 같되 블록 id 자리가 비어 있다: "과목번호|단원|"
const unitGram = {};
const gramsOfUnit = (s0, uid) => {
  const k = s0 + '|' + uid;
  if (!unitGram[k]) { const u = UNITS[s0].find(x => x.uid === uid); unitGram[k] = grams(u ? u.title + ' ' + u.blocks.map(b => b.text).join(' ') : ''); }
  return unitGram[k];
};
const bestUnit = (mod, text, topic) => {
  const s0 = MODS[mod.replace(/5지$/, '')][0];
  const us = topicUnits(mod, topic).filter(uid => UNITS[s0] && UNITS[s0].some(u => u.uid === uid));
  if (!us.length) return null;
  if (us.length === 1) return us[0];
  const g = grams(text), sets = us.map(uid => gramsOfUnit(s0, uid));
  let best = us[0], bs = 0;
  us.forEach((uid, i) => {
    let sc = 0;
    g.forEach(x => { if (sets[i].has(x)) { let df = 0; sets.forEach(t => { if (t.has(x)) df++; }); sc += 1 / df; } });
    if (sc > bs) { bs = sc; best = uid; }
  });
  return best;
};
const unitRef = {};        // 모듈 → 문항 → "과목번호|단원|"
Object.keys(MODS).forEach(mod => {
  const f = path.join(MCQ, 'data', mod + '.json'); if (!fs.existsSync(f) || !TOPIC[mod]) return;
  const si0 = SUBS.indexOf(MODS[mod][0]), st = stat[mod];
  st.unit = 0; unitRef[mod] = {};
  readJson(f).forEach(([no, q, , why, topic]) => {
    no = String(no);
    if (oxRef[mod] && oxRef[mod][no]) return;
    const uid = bestUnit(mod, (q || '').split('§').pop() + ' ' + (why || ''), topic);
    if (uid) { unitRef[mod][no] = si0 + '|' + uid + '|'; st.unit++; }
  });
});

// ── ③ 5지 — 선지·보기마다 ───────────────────────────────────
const LAB = '①②③④⑤ㄱㄴㄷㄹㅁㅂㅅㅇ';
const mcRef = {}, out = {};          // out: 과목 → 단원 → 모듈5지 → Map(문항id → 점수). 점수 = 주제가 그 단원이면 10 + 그 단원에 닿은 선지 수
const addOut = (s, uid, m5, qid, w) => { const m = (((out[s] = out[s] || {})[uid] = out[s][uid] || {})[m5] = out[s][uid][m5] || new Map()); m.set(qid, (m.get(qid) || 0) + w); };
const matchCache = {};
const matchOf = kind => { if (!(kind in matchCache)) { const f = path.join(MATCH, 'match_' + kind + '.json'); matchCache[kind] = fs.existsSync(f) ? readJson(f) : null; if (!matchCache[kind]) console.log('⚠ ' + f + ' 이 없다 — 5지↔OX 대조 길이 빠진다'); } return matchCache[kind]; };
Object.keys(MODS).forEach(mod => {
  const m5 = mod + '5지', f = path.join(MCQ, 'data', m5 + '.json'); if (!fs.existsSync(f)) return;
  const rows = readJson(f), st = stat[m5] = { n: rows.length, hit: 0, labs: 0, labHit: 0 };
  const match = MATCH_OF[mod] ? matchOf(MATCH_OF[mod]) : null;
  mcRef[m5] = {};
  rows.forEach(([qid, q, , exp, topic, choices]) => {
    // 나가는 길 ⓐ 그 단원 주제의 문항(주제→단원 표) — 줄이 닿았는지와 상관없이 그 단원의 기출이다
    // 주제가 굵은 모듈(형법·형소 — 한 주제에 단원이 열 몇 개, 표의 _coarse)은 주제만으로 그 단원의 기출이라 하지 않는다.
    // 그런 모듈의 주제표는 「줄을 못 찾은 문항 → 단원」과 사건번호 가산에만 쓴다.
    if (!(TOPIC._coarse || []).includes(mod)) topicUnits(mod, topic).forEach(uid => { const s0 = MODS[mod][0]; if (blockOf[s0] && UNITS[s0].some(u => u.uid === uid)) addOut(s0, uid, m5, qid, 10); });
    const part = {};                                           // 표시 → 그 선지·보기의 글(문제 쪽 + 해설 쪽)
    const put = (l, t) => { if (LAB.includes(l)) part[l] = (part[l] || '') + ' ' + t; };
    ((q || '').split('§')[1] || '').split('\n').forEach(ln => { const m = /^\s*([ㄱ-ㅇ])\s*[.．]\s*(.*)$/.exec(ln); if (m) put(m[1], m[2]); });
    const boxed = Object.keys(part).length > 0;                // 보기(ㄱㄴㄷ) 문제면 선지는 조합일 뿐이다
    if (!boxed) (choices || []).forEach(([l, t]) => put(l, t));
    (exp || '').split('\n').forEach(ln => { const m = /^▸\s*([①-⑤ㄱ-ㅇ])\s*(?:\([OX○×]\))?\s*(.*)$/.exec(ln); if (m && part[m[1]] != null) put(m[1], m[2]); });
    const tm = /^원?(.*)-(\d+)$/.exec(qid), o = {};   // 「원」= 유니온 밖 「기출 원본」 책(원모16-1-05) — 대조표는 원래 id
    Object.keys(part).forEach(l => {
      st.labs++;
      const refs = new Map();
      byCase(mod, part[l], topic).forEach(r => refs.set(r, 2));
      const v = match && tm ? match[tm[1] + '|' + (+tm[2]) + '|' + l] : null;
      if (v && v[2] >= TH_MATCH && oxRef[v[0]] && oxRef[v[0]][v[1]]) oxRef[v[0]][v[1]].forEach((w, r) => refs.set(r, Math.max(refs.get(r) || 0, w)));
      const same = !match && oxRef[mod] && oxRef[mod][qid + '.' + l];   // 공법 — O·X 문항이 곧 이 선지(id = 문항id.표시)
      if (same) same.forEach((w, r) => refs.set(r, Math.max(refs.get(r) || 0, w)));
      if (!refs.size) return;
      st.labHit++;
      const keep = top(refs, 2);
      o[l] = keep.join(';');
      keep.forEach(r => { const [si, uid] = r.split('|'); addOut(SUBS[+si], uid, m5, qid, 1); });   // ⓑ 선지의 줄이 그 단원에 있는 문항
    });
    if (Object.keys(o).length) { mcRef[m5][qid] = o; st.hit++; }
    // 줄이 없는 선지·보기 → 단원. 공법은 O·X 문항이 곧 이 선지라 거기서 고른 단원을 그대로 쓴다.
    if (TOPIC[mod]) {
      const si0 = SUBS.indexOf(MODS[mod][0]), uo = {};
      Object.keys(part).forEach(l => {
        if (o[l]) return;
        const same = !match && unitRef[mod] && unitRef[mod][qid + '.' + l];
        const uid = same ? same.split('|')[1] : bestUnit(mod, part[l], topic);
        if (uid) uo[l] = si0 + '|' + uid + '|';
      });
      if (Object.keys(uo).length) { mcRef[m5][qid] = Object.assign(mcRef[m5][qid] || {}, uo); st.unitLabs = (st.unitLabs || 0) + Object.keys(uo).length; }
    }
  });
});

// ── 사례형: 쟁점 → 줄 ──────────────────────────────────────
// 기출 연결표의 사례 표시는 **회차까지만** 안다(그 줄이 어느 쟁점인지는 모른다). 그래서
//   ⓐ 그 회차 표시가 달린 줄 가운데 쟁점 이름(레지스트리 label·aliases)이 든 줄 — 가장 확실하다
//   ⓑ 없으면 그 법 영역 암기장 전체에서 쟁점 이름이 든 줄 — 제목 줄(cs-h)을 먼저, 짧은 줄을 먼저
// 순으로 찾는다. 레지스트리의 cases[] 는 회차 단위로 뭉쳐 있어(취득시효 쟁점에 민소 판례가 달려 있다) 쓰지 않는다.
const TRACK = { 민사법: ['민법', '민사소송법', '최신판례'], 형사법: ['형법', '형사소송법'], 공법: ['헌법', '행정법강성민', '행정법'] };
const issueRef = { '*': {} }, stIssue = {};
const namesOf = is => { const a = [is.label].concat(is.aliases || []); return [...new Set(a.concat(a.map(n => n.replace(/\(.*?\)/g, ''))).map(norm).filter(n => n.length >= 4))]; };
Object.keys(TRACK).forEach(track => {
  const fi = path.join(CASE, 'data', 'issues_' + track + '.json'), fx = path.join(CASE, 'data', track, 'index.json');
  if (!fs.existsSync(fi) || !fs.existsSync(fx)) return;
  const issues = {}; (readJson(fi).issues || []).forEach(i => (issues[i.id] = i));
  const st = stIssue[track] = { n: Object.keys(issues).length, glob: 0, exams: 0, examsLinked: 0, issues: 0, byExam: 0, hit: 0 };
  // ⓑ 영역 전체 — 과목은 TRACK 순서대로(강성민이 류정모보다 먼저). 같은 과목 안에서 고른다(두 과목에 「?」를 남기지 않게).
  const pool = TRACK[track].map(s => ({ si: SUBS.indexOf(s), rows: [].concat(...UNITS[s].map(u => u.blocks)).map(b => ({ b, t: norm(b.text) })) }));
  Object.values(issues).forEach(is => {
    const names = namesOf(is); if (!names.length) return;
    for (const { si, rows } of pool) {
      const hits = [];
      // 기출 연결 줄(「박승수 69 — 채권자대위권 (10점)」)은 공부할 줄이 아니다 — 뺀다. 단원 제목이 쟁점 이름과 맞으면(채권자대위권 ↔ 단원 「채권자대위권」) 그 단원을 먼저 본다.
      rows.forEach(({ b, t }) => { if (t.length > 400 || b.link) return; const n = names.find(x => t.includes(x)); if (!n) return;
        const ut = norm(b.title || ''), own = ut.length >= 3 && names.some(x => x.includes(ut) || ut.includes(x));
        hits.push([b, (own ? 4 : 0) + (b.head ? 2 : 0) + n.length / Math.max(t.length, 1)]); });
      if (hits.length) { issueRef['*'][is.id] = hits.sort((a, b) => b[1] - a[1]).slice(0, 2).map(([b]) => refOf(si, b)).join(';'); st.glob++; break; }
    }
  });
  // ⓒ 이름이 줄에 통째로 없는 쟁점 — 이름이 짧거나(「상계」「유치권」「공갈죄」: 넉 자 미만은 위에서 뺐다) 풀어 쓴 이름(「채권양도의대항요건」)이다.
  //   ① 단원 제목이 곧 쟁점 이름인 단원을 찾아(제목 = 이름 / 이름+죄 / 이름이 제목으로 시작) 그 단원에서 이름과 가장 닮은 줄 둘
  //   ② 그래도 없으면 영역 전체에서 이름의 글자쌍이 80% 넘게 든 줄(다섯 자 넘는 이름만) — 제목 줄·그 이름의 단원을 먼저
  //   손으로 정한 것은 tools/issue_hand.json { 쟁점 이름: "" (보내지 않음) | "@단원id" (그 단원에서 고름) } — 위 규칙들보다 먼저다
  const IHAND = fs.existsSync(path.join(__dirname, 'issue_hand.json')) ? readJson(path.join(__dirname, 'issue_hand.json')) : {};
  const allNames = is => { const a = [is.label].concat(is.aliases || []); return [...new Set(a.concat(a.map(n => n.replace(/\(.*?\)/g, ''))).map(norm).filter(n => n.length >= 2))]; };
  pool.forEach(p => { p.units = UNITS[SUBS[p.si]].map(u => ({ u, ut: norm(u.title) })); });
  const gOf = r => r.g || (r.g = grams(r.t));
  const names0 = is => is.label.replace(/[(].*?[)]/g, '');
  st.title = 0; st.fuzzy = 0;
  Object.values(issues).forEach(is => {
    // 손 지정 — "" 보내지 않음 · "@단원" 그 단원에서 이름과 가장 닮은 줄 둘(블록 id 가 바뀌어도 따라간다).
    // 열쇠는 쟁점 이름, 영역마다 다르게 하려면 「형사법:기판력」. 그 영역에 없는 단원이면 손 지정을 건너뛰고 아래 규칙으로 간다.
    const hv = (track + ':' + is.label) in IHAND ? IHAND[track + ':' + is.label] : IHAND[is.label];
    if (hv === '') { delete issueRef['*'][is.id]; return; }
    if (hv && hv[0] === '@') { const uid = hv.slice(1); let hit = null;
      for (const p of pool) { const x = p.units.find(o => o.u.uid === uid); if (x) { hit = [p.si, x.u]; break; } }
      if (hit) {
        const ng0 = grams(names0(is));
        const rows = hit[1].blocks.filter(b => !b.link && norm(b.text).length <= 400 && norm(b.text).length >= 4)
          .map((b, i) => [b, overlap(ng0, grams(b.text)) * 3 + (b.head ? 1 : 0) - i * 0.001]).sort((a, b) => b[1] - a[1]).slice(0, 2);
        if (rows.length) { issueRef['*'][is.id] = rows.map(([b]) => refOf(hit[0], b)).join(';'); st.hand = (st.hand || 0) + 1;
          if (process.env.ISSUE_DUMP) console.log('H', is.label, '→', uid, hit[1].title, '|', rows.map(([b]) => b.text.slice(0, 40)).join(' ‖ '));
          return; }
      }
    }
    if (issueRef['*'][is.id]) return;
    const names = allNames(is); if (!names.length) return;
    const ng = grams(names[0]);
    // ① 단원 제목
    let bestU = null, bu = 0, bsi = 0;
    for (const p of pool) {
      p.units.forEach(({ u, ut }) => { if (ut.length < 2) return;
        let sc = 0;
        names.forEach(n => { if (ut === n || ut === n + '죄' || ut + '죄' === n) sc = Math.max(sc, 3); else if (n.length > ut.length && n.startsWith(ut) && ut.length >= 3) sc = Math.max(sc, 2); });
        if (sc > bu) { bu = sc; bestU = u; bsi = p.si; } });
      if (bestU) break;
    }
    if (bestU) {
      const rows = bestU.blocks.filter(b => !b.link && norm(b.text).length <= 400 && norm(b.text).length >= 4)
        .map((b, i) => [b, overlap(ng, grams(b.text)) * 3 + (b.head ? 1 : 0) - i * 0.001]).sort((a, b) => b[1] - a[1]).slice(0, 2);
      if (rows.length) { issueRef['*'][is.id] = rows.map(([b]) => refOf(bsi, b)).join(';'); st.title++; st.glob++;
        if (process.env.ISSUE_DUMP) console.log('T', is.label, '→', bestU.uid, bestU.title, '|', rows.map(([b]) => b.text.slice(0, 40)).join(' ‖ '));
        return; }
    }
    // ② 글자쌍
    const long = names.filter(n => n.length >= 5); if (!long.length) return;
    for (const p of pool) {
      const hits = [];
      p.rows.forEach(r => { if (r.t.length > 400 || r.t.length < 6 || r.b.link) return;
        let cov = 0; long.forEach(n => { const g = grams(n); let c = 0; const rg = gOf(r); g.forEach(x => { if (rg.has(x)) c++; }); cov = Math.max(cov, c / g.size); });
        if (cov < 0.8) return;
        const ut = norm(r.b.title || ''), own = ut.length >= 3 && long.some(x => x.includes(ut));
        hits.push([r.b, cov + (own ? 0.5 : 0) + (r.b.head ? 0.2 : 0) - r.t.length / 4000]); });
      if (hits.length) { const top2 = hits.sort((a, b) => b[1] - a[1]).slice(0, 2);
        issueRef['*'][is.id] = top2.map(([b]) => refOf(p.si, b)).join(';'); st.fuzzy++; st.glob++;
        if (process.env.ISSUE_DUMP) console.log('F', is.label, '→', top2[0][0].uid, top2[0][0].title, '|', top2.map(([b]) => b.text.slice(0, 44)).join(' ‖ '));
        break; }
    }
  });
  (readJson(fx).exams || []).forEach(ex => {
    st.exams++;
    const lines = examLines[ex.id] || []; if (lines.length) st.examsLinked++;
    const o = {};
    (ex.issueIds || []).forEach(id => {
      const is = issues[id]; if (!is) return;
      st.issues++;
      const names = namesOf(is);
      const sc = lines.map(({ si, b }) => { const t = norm(b.title + ' ' + b.text); const n = names.find(x => t.includes(x)); return [refOf(si, b), n ? n.length : 0]; })
        .filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
      const keep = [...new Set(sc.map(x => x[0]))].slice(0, 2);
      if (keep.length) { o[id] = keep.join(';'); st.byExam++; }
      if (keep.length || issueRef['*'][id]) st.hit++;
    });
    if (Object.keys(o).length) issueRef[ex.id] = o;
  });
});

// ── 쓰기 ───────────────────────────────────────────────────
const kb = s => (Buffer.byteLength(s, 'utf8') / 1024).toFixed(0) + 'KB';
const sizes = {}, mods = [];
const write = (f, body) => { sizes[path.basename(f)] = kb(body); if (!DRY) fs.writeFileSync(f, body); };
Object.keys(oxRef).forEach(mod => {
  const o = {}; Object.keys(oxRef[mod]).forEach(no => (o[no] = top(oxRef[mod][no], 2).join(';')));
  Object.keys(unitRef[mod] || {}).forEach(no => { if (!o[no]) o[no] = unitRef[mod][no]; });   // 줄이 없으면 단원
  if (!Object.keys(o).length) return;
  mods.push(mod); write(path.join(MCQ, 'data', 'br_' + mod + '.json'), JSON.stringify(o));
});
Object.keys(mcRef).forEach(m5 => { if (!Object.keys(mcRef[m5]).length) return; mods.push(m5); write(path.join(MCQ, 'data', 'br_' + m5 + '.json'), JSON.stringify(mcRef[m5])); });
write(path.join(MCQ, 'data', 'br_index.json'), JSON.stringify({ subs: SUBS, mods }));
const outPlain = {};
Object.keys(out).forEach(s => { outPlain[s] = {}; Object.keys(out[s]).forEach(u => { outPlain[s][u] = {}; Object.keys(out[s][u]).forEach(m => (outPlain[s][u][m] = [...out[s][u][m]].map((x, i) => [x[0], x[1], i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).slice(0, OUT_MAX).map(x => x[0]))); }); });
write(path.join(ROOT, 'data-bridge.js'), '// tools/build_bridge.js 로 만든다 — 손으로 고치지 말 것\n// { 과목: { 단원: { "<모듈>5지": [문항 id] } } } — 그 단원의 줄이 선지로 나온 기출 5지\nwindow.BRIDGE_OUT = ' + JSON.stringify(outPlain) + ';\n');
write(path.join(CASE, 'data', 'br_issues.json'), JSON.stringify(Object.assign({ subs: SUBS }, issueRef)));
// 기록형 앱도 첨삭의 「놓친 것」을 암기장 줄로 보낸다 — 쟁점 id 가 사례형과 같은 표라 공통 칸(*)을 그대로 쓴다.
// 기록형 쟁점 표에 있는 id 만 추려 싣는다(회차별 칸은 없다 — 암기장의 기출 표시는 사례형 회차에만 달려 있다).
const RECORD = path.join(CASE, '..', 'RECORD');
if (fs.existsSync(path.join(RECORD, 'data'))) {
  const star = {};
  Object.keys(TRACK).forEach(track => { const fi = path.join(RECORD, 'data', 'issues_' + track + '.json'); if (!fs.existsSync(fi)) return;
    (readJson(fi).issues || []).forEach(i => { if (issueRef['*'][i.id]) star[i.id] = issueRef['*'][i.id]; }); });
  write(path.join(RECORD, 'data', 'br_issues.json'), JSON.stringify({ subs: SUBS, '*': star }));
  console.log('기록형 쟁점 → 줄', Object.keys(star).length, '칸 · RECORD/data/br_issues.json');
}

const pct = (a, b) => (b ? Math.round(a * 100 / b) : 0) + '%';
const lines = ['선택형 문항 → 암기장 줄   (연결표 = 기출 표시 · 사건 = 사건번호(본문·원문 펼침·O·X 해설) · 손 = 손 판정표)', '모듈            문항   연결표   사건     손   닿음'];
Object.keys(MODS).forEach(m => { const s = stat[m]; if (s) lines.push(m.padEnd(10) + String(s.n).padStart(8) + String(s.link).padStart(8) + String(s.cas).padStart(7) + String(s.hand).padStart(7) + String(s.hit).padStart(7) + '  ' + pct(s.hit, s.n)); });
lines.push('', '줄을 못 찾은 문항 → 단원   (주제→단원 표가 있는 모듈만 · 단원 = 줄은 없어도 「이 단원」이라고는 알려 준다)', '모듈            문항     줄   단원   줄+단원');
Object.keys(MODS).forEach(m => { const s = stat[m]; if (s && s.unit != null) lines.push(m.padEnd(10) + String(s.n).padStart(8) + String(s.hit).padStart(7) + String(s.unit).padStart(7) + '  ' + pct(s.hit + s.unit, s.n)); });
lines.push('', '5지 문항 → 암기장 줄', '모듈              문항   닿음        선지·보기   닿음');
Object.keys(MODS).forEach(m => { const s = stat[m + '5지']; if (s) lines.push((m + '5지').padEnd(12) + String(s.n).padStart(8) + String(s.hit).padStart(7) + ' ' + pct(s.hit, s.n).padStart(4) + String(s.labs).padStart(12) + String(s.labHit).padStart(7) + ' ' + pct(s.labHit, s.labs).padStart(4)); });
lines.push('', '암기장 단원 → 기출 5지 (나가는 길)', '과목          단원   5지 있는 단원   문항(겹침 포함)');
SUBS.forEach(s => { const o = out[s] || {}; const n = Object.values(o).reduce((a, u) => a + Object.values(u).reduce((x, y) => x + Math.min(y.size, OUT_MAX), 0), 0); lines.push(s.padEnd(8) + String(UNITS[s].length).padStart(8) + String(Object.keys(o).length).padStart(12) + String(n).padStart(14)); });
lines.push('', '기출 연결표에서 읽은 것', '과목          선택형 줄   사례 줄   줄 못 찾음');
Object.keys(stLinks).forEach(s => { const v = stLinks[s]; lines.push(s.padEnd(8) + String(v.mcq).padStart(10) + String(v.cases).padStart(9) + String(v.lost).padStart(10)); });
lines.push('', '사례형 쟁점 → 암기장 줄   (표시 줄 = 그 회차 표시가 달린 줄에서 찾음 · 이름 = 영역 전체에서 쟁점 이름으로 찾음)', '과목      쟁점   이름    회차   표시 달린 회차   쟁점(회차별)   표시 줄   닿음');
Object.keys(stIssue).forEach(t => { const v = stIssue[t]; lines.push(t.padEnd(6) + String(v.n).padStart(7) + String(v.glob).padStart(7) + String(v.exams).padStart(8) + String(v.examsLinked).padStart(12) + String(v.issues).padStart(14) + String(v.byExam).padStart(10) + String(v.hit).padStart(8) + '  ' + pct(v.hit, v.issues)); });
if (handLost) lines.push('', '⚠ 손 판정표의 줄 ' + handLost + '개가 본문에 없다(본문이 바뀌었다) — tools/bridge_cand.js 로 다시 뽑아 판정할 것');
lines.push('', 'O·X 해설 사건번호 ' + auditN + '건 · 파일 ' + Object.entries(sizes).map(([k, v]) => k + ' ' + v).join(' · ') + (DRY ? '  (--dry: 쓰지 않음)' : ''));
const text = lines.join('\n') + '\n';
if (!DRY) fs.writeFileSync(path.join(__dirname, 'bridge_report.txt'), text);
console.log(text);

// 민법의 다른 두 책(윤동환·박승수)의 「기출 5지」 칸 — 위에서 표를 통째로 새로 썼으니 다시 채운다
if (!DRY) require('./bridge_books.js');
