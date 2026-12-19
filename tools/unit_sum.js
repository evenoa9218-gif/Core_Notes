#!/usr/bin/env node
// 맞춤요약 층 — 교재 원문은 그대로 두고, 긴 본문·참조 판례에 **외우기 좋게 다듬은 글**을 얹는다(강성민 행정법 kn_sum 과 같은 수준·같은 꼴).
// 요약이 블록 본문이 되고, 교재 원문은 블록의 data-orig 에 실려 「원문」 단추로 펼쳐진다. 블록 id 는 그대로다.
//
//   node tools/unit_sum.js 행정법 todo [묶음당 글자=6500]   아직 요약이 없는 항목을 tools/sum/행정법/_todo/bNNN.txt 로 (원문 + 열쇠)
//   node tools/unit_sum.js 행정법 apply                    요약(tools/sum/행정법/sNNN.txt)을 단원에 입힌다
//   node tools/unit_sum.js 행정법 check                    검수 — 사건번호·조문 빠짐 · 원문에 없는 번호 · 원문보다 긴 것 · 주인 없는 요약
//
// 요약은 **사람(Claude)이 쓴다** — tools/sum/<과목>/sNNN.txt 에 아래 꼴로.
//
//   @ 행정010 1f5n8s4               ← 열쇠 = 단원 + 블록 id (todo 가 적어 준다)
//   # 부관의 한계 (행정기본법 §17④)   ← 머리줄(굵게). 끝의 괄호(사건번호·조문)는 굵게 안 한다
//   = ① 해당 처분의 목적에 …          ← 들여쓴 줄(번호가 있는 줄)
//   - 불릿 줄                        ← 들여쓰고 가운뎃점을 붙인 줄
//   그냥 줄                          ← 들여쓰지 않은 줄
//   {…} = 책의 강조(점선 밑줄) · (사건번호)는 저절로 작게
//
//   @ 행정010 abc123
//   !keep                           ← 다듬지 않고 원문 그대로 둔다(이미 짧고 분명함). todo 에 다시 안 나온다
//
// 수준(2026-11-23 강성민에서 사용자와 견본으로 정한 「2단계 다듬기」 그대로):
//   · 판례의 **요건·결론 문구는 원문 그대로**. 군말(「~라 할 것이므로」「~에 비추어 보면」)과 되풀이만 던다
//   · 한 줄에 법리 하나. 주제 + 사건번호를 머리줄로 올리고, ①②·원칙/예외·요건/효과 꼬리표로 갈래를 보인다
//   · 문체는 명사조(~함 · ~임 · 명사 종결). 사건번호·조문·당사자(甲乙)·숫자·강조한 핵심어는 지킨다
//   · **짧은 줄(본문 150자·참조 판례 120자 미만)·제목·기출 설문·기록형 편(서식·예문)은 손대지 않는다**
//
// 원문은 tools/sum/<과목>/orig.json 에 처음 입힐 때 떠 둔다 — apply 는 늘 그 원문에서 다시 시작하므로 요약을 고치거나 지우면 그대로 따라간다.
// 쪽 번호(원문 상자의 「p.31」)는 C:/작업/변호사시험/작업/gongbeop/out_<과목>/*.md(쪽별 전사본)에서 찾아 pages.json 에 적어 둔다(D 드라이브가 없으면 적어 둔 것을 쓴다).
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const { dumpUnit } = require('./build_units.js');
const [, , subj, cmd, arg] = process.argv;
const UDIR = path.join(ROOT, 'units', subj || '_'), SDIR = path.join(__dirname, 'sum', subj || '_');
if (!subj || !fs.existsSync(UDIR) || !/^(todo|apply|check)$/.test(cmd || '')) { console.log('쓰는 법: node tools/unit_sum.js <과목> todo|apply|check'); process.exit(1); }
fs.mkdirSync(SDIR, { recursive: true });
const PAGE_SRC = process.env.SUM_PAGES || ('C:/작업/변호사시험/작업/gongbeop/out_' + subj);
const LI_MIN = 150, BOX_MIN = 120;
const strip = s => (s || '').replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const clsOf = o => (/class="([^"]*)"/.exec(o) || [])[1] || '';
const CASE = /(?:19|20)?\d{2}(?:헌[가-아]|[가-힣]{1,2})\d{2,6}/g, ART = /제\s?\d+조(?:의\d+)?|§\s?\d+(?:의\d+)?/g;
const readJson = (f, d) => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : d;
const ORIG_F = path.join(SDIR, 'orig.json'), PAGE_F = path.join(SDIR, 'pages.json');
const ORIG = readJson(ORIG_F, {}), PAGES = readJson(PAGE_F, {});

// ── 단원 읽기 — 원문 기준으로(이미 요약을 입힌 블록은 떠 둔 원문으로 되돌려 본다)
const units = fs.readdirSync(UDIR).filter(f => /^[^_].*\.json$/.test(f)).sort().map(f => ({ f, u: JSON.parse(fs.readFileSync(path.join(UDIR, f), 'utf8')) }));
function leaves(u) { const out = []; (function w(B) { B.forEach(x => x.b ? w(x.b) : x.h != null && out.push(x)); })(u.b); return out; }
const origOf = x => ORIG[x.i] || { o: x.o, h: x.h };
function items(u) {              // → [{ x, o, h, text, box, head }]  요약 대상만
  const L = leaves(u), out = []; let h2 = '', h3 = '';
  if (/기록형/.test(u.cat || '')) return out;      // 기록형 편은 서식·예문이라 문구가 곧 답안이다 — 다듬지 않는다
  L.forEach((x, i) => {
    const { o, h } = origOf(x), cls = clsOf(o), t = strip(h).trim();
    if (/^cs-h/.test(cls)) { const lv = (/data-lv="(\d)"/.exec(o) || [])[1]; if (lv === '2' || !lv) { h2 = t; h3 = ''; } else if (lv === '3') h3 = t; return; }
    if (o.includes('display:none') || !t) return;
    let box = false;
    if (/^cs-ans-in/.test(cls)) { let j = i - 1; while (j >= 0 && /^cs-ans-in/.test(clsOf(origOf(L[j]).o))) j--; box = j >= 0 && /cs-glabel/.test(L[j].o); if (!box) return; }      // 기출 설문은 건드리지 않는다
    else if (!/^cs-li/.test(cls) || /^<span class="cs-exam">/.test(h)) return;
    if (t.length < (box ? BOX_MIN : LI_MIN)) return;
    out.push({ x, o, h, text: t, box, head: [h2, h3].filter(Boolean).join(' > ') });
  });
  return out;
}

// ── 요약 읽기
function load() {
  const out = {};
  fs.readdirSync(SDIR).filter(f => /^s\d+\.txt$/.test(f)).sort().forEach(fn => {
    let key = null;
    fs.readFileSync(path.join(SDIR, fn), 'utf8').split(/\r?\n/).forEach((ln, n) => {
      ln = ln.replace(/\s+$/, '');
      if (!ln.trim() || ln.startsWith('//')) return;
      const m = /^@\s*(\S+)\s+(\S+)/.exec(ln);
      if (m) { key = m[2]; if (out[key]) console.log('   ⚠ 요약이 두 번 적힘 — ' + m[1] + ' ' + key + ' (' + fn + ':' + (n + 1) + ')'); out[key] = { unit: m[1], rec: [], fn }; return; }
      if (key == null) return;
      if (ln.startsWith('!keep')) out[key].rec.push(['!', '']);
      else if (/^[#=-] /.test(ln)) out[key].rec.push([ln[0], ln.slice(2).trim()]);
      else out[key].rec.push(['', ln.trim()]);
    });
  });
  return out;
}
const plain = rec => rec.filter(r => r[0] !== '!').map(r => r[1].replace(/[{}]/g, '')).join(' ');
function inline(t) {
  let s = '', on = false;
  for (const ch of t) { if (ch === '{') { if (!on) s += '\u0001'; on = true; } else if (ch === '}') { if (on) s += '\u0002'; on = false; } else s += ch; }
  if (on) s += '\u0002';
  s = esc(s).replace(/\u0001/g, '<span class="cs-hl">').replace(/\u0002/g, '</span>');
  // 괄호 속 사건번호·「판결/결정」은 작게(원문의 cs-stat 과 같은 꼴). 강조 span 을 걸친 괄호는 그대로 둔다
  return s.replace(/\(([^()<>]*(?:\d{2}(?:헌[가-아]|[가-힣]{1,2})\d{2,6}|판결|결정)[^()<>]*)\)/g, '<span class="cs-stat">($1)</span>');
}
function render(rec) {
  const ob = '<span class="cs-ob"></span>', out = []; let pend = ob;
  rec.forEach(([k, t], n) => {
    let h;
    if (k === '#') { const m = /\s*(\([^()]*\))\s*$/.exec(t); h = '<strong>' + inline(m ? t.slice(0, m.index) : t) + '</strong>' + (m ? ' ' + inline(m[1]) : ''); }
    else h = inline(t);
    if (n === 0 && (k === '#' || k === '')) { out.push(h + (rec.length > 1 ? pend : '')); if (rec.length > 1) pend = ''; }   // 「원문」 단추는 머리줄 끝에
    else out.push('<span class="' + ({ '-': 'cs-sl cs-sb', '=': 'cs-sl' }[k] || 'cs-sl cs-s0') + '">' + h + '</span>');
  });
  return out.join('') + pend;
}

// ── 쪽 찾기
function findPages(targets) {
  if (!fs.existsSync(PAGE_SRC)) { console.log('   (쪽별 전사본 ' + PAGE_SRC + ' 이 없다 — 적어 둔 쪽 번호만 쓴다)'); return; }
  const nrm = s => s.replace(/\*\*|^>\s?|^#+\s?|\[기출\]/gm, '').replace(/[^가-힣A-Za-z0-9]/g, '');
  const pages = fs.readdirSync(PAGE_SRC).filter(f => /^\d+\.md$/.test(f)).sort().map(f => { const s = fs.readFileSync(path.join(PAGE_SRC, f), 'utf8'); return { p: +((/@@page\s+(\d+)/.exec(s) || [])[1] || 0), t: nrm(s) }; }).filter(x => x.p);
  let hit = 0, miss = 0;
  targets.forEach(({ it, u }) => {
    const r = /p\.(\d+)(?:-(\d+))?/.exec((u.tg || []).join(' ')) || [], lo = +r[1] || 0, hi = +(r[2] || r[1]) || 9999, n = nrm(it.text);
    let found = 0;
    for (const len of [28, 18, 12]) {
      const key = n.slice(0, len); if (key.length < 10) break;
      const c = pages.filter(pg => pg.p >= lo - 1 && pg.p <= hi + 1 && pg.t.includes(key));
      if (c.length) { found = c[0].p; break; }
    }
    if (found) { PAGES[it.x.i] = found; hit++; } else miss++;
  });
  fs.writeFileSync(PAGE_F, JSON.stringify(PAGES), 'utf8');
  console.log('   쪽 번호 찾음', hit, '· 못 찾음', miss);
}

const sums = load();
if (cmd === 'todo') {
  const per = +arg || 6500, dst = path.join(SDIR, '_todo');
  fs.mkdirSync(dst, { recursive: true }); fs.readdirSync(dst).forEach(f => fs.unlinkSync(path.join(dst, f)));
  let batch = [], size = 0, n = 0, tot = 0, all = 0;
  const flush = () => { if (batch.length) { n++; fs.writeFileSync(path.join(dst, 'b' + String(n).padStart(3, '0') + '.txt'), batch.join('\n') + '\n', 'utf8'); } batch = []; size = 0; };
  units.forEach(({ u }) => {
    let lastU = false, lastH = null;
    items(u).forEach(it => {
      all++;
      if (sums[it.x.i]) return;
      if (!lastU) { batch.push('// ══ ' + u.id + ' ' + u.t + '  (' + (u.tg || []).join(' ') + ')'); lastU = true; }
      if (it.head !== lastH) { batch.push('// ── ' + it.head); lastH = it.head; }
      const t = strip(it.h.replace(/<span class="cs-hl">([\s\S]*?)<\/span>/g, '⟦$1⟧')).trim();
      batch.push('@ ' + u.id + ' ' + it.x.i + '   // ' + (it.box ? '참조 판례 · ' : '') + it.text.length + '자', t, '');
      size += t.length; tot++;
      if (size >= per) { flush(); lastU = false; lastH = null; }
    });
  });
  flush();
  console.log(subj, '요약 대상', all, '· 남은 것', tot, '→', n, '묶음 (' + path.relative(ROOT, dst) + ')');
} else if (cmd === 'check') {
  const byId = {}; units.forEach(({ u }) => items(u).forEach(it => (byId[it.x.i] = { it, u })));
  let bad = 0; const say = (k, m) => { bad++; console.log(' ', k, m); };
  Object.keys(sums).forEach(k => {
    const s = sums[k], t = byId[k];
    if (!t) return say(s.unit + ' ' + k, '주인 없는 요약(요약 대상이 아니거나 블록이 없다) — ' + s.fn);
    if (s.rec.some(r => r[0] === '!')) return;
    const p = plain(s.rec), o = t.it.text, set = (re, x) => new Set((x.match(re) || []).map(v => v.replace(/\s/g, '').replace(/^§/, '제').replace(/^제(\d+)$/, '제$1조')));
    const co = set(CASE, o), cs = set(CASE, p);
    [...co].filter(c => !cs.has(c)).forEach(c => say(s.unit + ' ' + k, '사건번호 빠짐 ' + c));
    [...cs].filter(c => !co.has(c)).forEach(c => say(s.unit + ' ' + k, '원문에 없는 사건번호 ' + c));
    const ao = new Set([...set(ART, o)].map(v => (/\d+(?:의\d+)?/.exec(v) || [])[0])), as = new Set([...set(ART, p)].map(v => (/\d+(?:의\d+)?/.exec(v) || [])[0]));
    [...as].filter(c => !ao.has(c)).forEach(c => say(s.unit + ' ' + k, '원문에 없는 조문 ' + c));
    [...ao].filter(c => !as.has(c)).forEach(c => say(s.unit + ' ' + k, '조문 빠짐 ' + c));
    if (p.length > o.length * 1.2) say(s.unit + ' ' + k, '원문보다 김 ' + o.length + ' → ' + p.length);
    if ((p.match(/[{]/g) || []).length !== (p.match(/[}]/g) || []).length) say(s.unit + ' ' + k, '강조 괄호 짝이 안 맞음');
  });
  const left = Object.keys(byId).filter(k => !sums[k]).length;
  console.log(subj, '요약', Object.keys(sums).length, '(그대로 둠', Object.values(sums).filter(s => s.rec.some(r => r[0] === '!')).length + ') · 남은 대상', left, '· 걸린 것', bad);
  process.exitCode = bad ? 1 : 0;
} else {
  const targets = []; units.forEach(({ u }) => items(u).forEach(it => { if (sums[it.x.i] && !sums[it.x.i].rec.some(r => r[0] === '!')) targets.push({ it, u }); }));
  findPages(targets);
  let n = 0, changed = 0;
  units.forEach(({ f, u }) => {
    const p = path.join(UDIR, f), before = fs.readFileSync(p, 'utf8');
    const want = {}; items(u).forEach(it => (want[it.x.i] = it));
    leaves(u).forEach(x => {
      const og = ORIG[x.i];
      if (og) { x.o = og.o; x.h = og.h; }                       // 늘 원문에서 다시 시작
      const s = sums[x.i], it = want[x.i];
      if (!s || !it || s.rec.some(r => r[0] === '!')) { if (og && !s) delete ORIG[x.i]; return; }
      if (!og) ORIG[x.i] = { o: x.o, h: x.h };
      const pg = PAGES[x.i], box = (pg ? '<span class="cs-stat">p.' + pg + '</span>' : '') + '<span class="o-p">' + x.h + '</span>';
      x.o = x.o.replace(/class="([^"]*)"/, (m, c) => 'class="' + c + ' cs-sum"').replace(/>$/, ' data-orig="' + attr(box) + '">');
      x.h = render(s.rec); n++;
    });
    const out = dumpUnit(u);
    if (out !== before) { fs.writeFileSync(p, out, 'utf8'); changed++; }
  });
  fs.writeFileSync(ORIG_F, JSON.stringify(ORIG, null, 0).replace(/\},"/g, '},\n"') + '\n', 'utf8');
  console.log(subj, '요약 입힌 블록', n, '· 바뀐 단원', changed);
}
