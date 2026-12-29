#!/usr/bin/env node
// 윤동환 「2027 해커스변호사 민법의 맥 암기장」(2026-03) — 옮겨 적은 글(tools/yun/tx/*.txt) → units/민법윤동환/*.json
//
// 옮겨 적은 글은 책 쪽 그림을 보고 적은 것이다(스캔본의 글자 층은 오독이 많아 쓰지 않았다).
// 표기:
//   @S 003 | 제목 | ★★★ | 5      Set 시작(번호·제목·중요도·책 쪽)      @p 6  쪽 넘김      @part 제1편 민법총칙
//   @sub …  Set 제목 아래 부제      # Ⅰ.  ## 1.  ### (1)  #### 1)  제목 단계      {A-1} 제목 오른쪽의 기본서 방주번호
//   [table … ]table  표(첫 줄이 머리, 칸은 | 로 가른다) 칸 안 줄바꿈은 " // "
//   !  연필 표시가 붙은 비교·주의 문단      >  한 칸 들여 쓴 문단      [box … ]box  바탕이 깔린 상자
//   (박승수 책) {c:93다2629} 위첨자 사건번호  {t:선택 '17, '22} 기출 딱지  {k:물손대상} 테두리 두문자
//   **굵게**  __밑줄__  {s:작은 글씨}  {n:제목 속 보통 굵기}  {.글} 두문자 점  ^[1] 각주 번호  [^1] 각주 글
// 블록 id 는 한번 붙으면 안 바뀐다 — 이미 있는 단원 파일에서 글이 같은 블록의 id 를 되찾고, 없을 때만 새로 짓는다.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
// 책 고르기: `node tools/yun/build.js park …` 이면 박승수 민법 암기장(tools/park/tx → units/민법박승수)
const PARK = process.argv[2] === 'park'; if (PARK) process.argv.splice(2, 1);
const BK = PARK ? { name: '박승수 민법 암기장', pre: '박민', subj: '민법박승수', key: 'CIVIL_PARK_UNITS', cats: 'CIVIL_PARK_CATS_DATA', file: 'data-civil-park.js', tx: path.join(__dirname, '..', 'park', 'tx') }
  : { name: '윤동환 민법 암기장', pre: '윤민', subj: '민법윤동환', key: 'CIVIL_YUN_UNITS', cats: 'CIVIL_YUN_CATS_DATA', file: 'data-civil-yun.js', tx: path.join(__dirname, 'tx') };
const TX = BK.tx;
const OUT = path.join(ROOT, 'units', BK.subj);
const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function inline(s) {
  s = esc(s);
  s = s.replace(/\{\.(.)\}/g, '<span class="y-dot">$1</span>');
  for (let i = 0; i < 3; i++) s = s.replace(/\{s:([^{}]*)\}/g, '<span class="y-s">$1</span>').replace(/\{n:([^{}]*)\}/g, '<span class="y-n">$1</span>')
    .replace(/\{c:([^{}]*)\}/g, '<sup class="y-cn">$1</sup>').replace(/\{t:([^{}]*)\}/g, '<span class="cs-stat y-tag">$1</span>').replace(/\{k:([^{}]*)\}/g, '<span class="y-key">$1</span>');
  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/__(.+?)__/g, '<span class="cs-u">$1</span>');
  s = s.replace(/\^\[(\d+)\]/g, '<sup class="y-fr">$1)</sup>');
  if (/\{[.snctk]:?|\*\*|__|\^\[/.test(s)) throw new Error('안 닫힌 표기: ' + s.slice(0, 80));
  return s;
}
// --check 파일…  : 그 파일들만 읽어 표기가 맞는지만 본다(아무것도 쓰지 않는다)
const CHECK = process.argv[2] === '--check' ? process.argv.slice(3).sort() : null;
function parse() {
  const sets = []; let cur = null, part = '', box = null, page = 0;
  const files = CHECK ? CHECK : fs.readdirSync(TX).filter(f => /\.txt$/.test(f)).sort().map(f => path.join(TX, f));
  for (const f of files) for (const raw of fs.readFileSync(f, 'utf8').split('\n')) {
    const ln = raw.replace(/\s+$/, ''); if (!ln) continue;
    let m;
    if ((m = /^@part (.+)$/.exec(ln))) { part = m[1]; continue; }
    if ((m = /^@S (\d{3}) \| (.+?) \| (★*) ?\| (\d+)$/.exec(ln))) {
      cur = { n: m[1], t: m[2], star: m[3], p0: +m[4], p1: +m[4], part, items: [], fn: {} }; sets.push(cur); page = +m[4]; box = null; continue; }
    if (!cur) throw new Error(f + ': Set 밖의 줄 ' + ln.slice(0, 40));
    if ((m = /^@p (\d+)$/.exec(ln))) { page = +m[1]; cur.p1 = page; continue; }
    if ((m = /^\[\^(\d+)\] (.+)$/.exec(ln))) { cur.fn[m[1]] = (cur.fn[m[1]] ? cur.fn[m[1]] + ' ' : '') + m[2]; continue; }
    if (ln === '[table') { box = { type: 'table', rows: [] }; cur.items.push(box); continue; }
    if (ln === ']table') { box = null; continue; }
    if (box && box.type === 'table') { box.rows.push(ln.replace(/^\|\s*|\s*\|$/g, '').split(/\s*\|\s*/)); continue; }
    if (ln === '[box') { box = { type: 'box', items: [] }; cur.items.push(box); continue; }
    if (ln === ']box') { box = null; continue; }
    const to = box ? box.items : cur.items;
    if ((m = /^@sub (.+)$/.exec(ln))) to.push({ type: 'sub', s: m[1] });
    else if ((m = /^(#{1,5}) (.+)$/.exec(ln))) {
      let s = m[2], ref = ''; const r = /\s*\{(?![snctk]:|\.)([^{}]+)\}$/.exec(s);
      if (r) { ref = r[1]; s = s.slice(0, r.index); }
      to.push({ type: 'h', lv: m[1].length + 1, s, ref });
    }
    else if ((m = /^! (.+)$/.exec(ln))) to.push({ type: 'note', s: m[1] });
    else if ((m = /^(>{1,3}) (.+)$/.exec(ln))) to.push({ type: 'p', ind: m[1].length, s: m[2] });
    else if (/^[@\[\]]/.test(ln) && !/^\[[^\^b]/.test(ln)) throw new Error(f + ': 모르는 줄 ' + ln.slice(0, 40));
    else to.push({ type: 'p', ind: 0, s: ln });
  }
  return sets;
}
function build(set, old) {
  const used = new Set(), byK = {};
  (function walk(bs) { for (const b of bs || []) { if (b.k) (byK[b.k] = byK[b.k] || []).push(b.i); walk(b.b); } })(old && old.b);
  const mk = (o, h, extra) => {
    const k = hash(o.replace(/ style="[^"]*"/, '') + '|' + h.replace(/<[^>]*>/g, ''));
    let i = (byK[k] || []).find(x => !used.has(x));
    for (let n = 0; !i; n++) { const c = hash(BK.pre + set.n + '|' + k + '|' + n); if (!used.has(c)) i = c; }
    used.add(i);
    return Object.assign({ i, o }, extra || { h }, { k });
  };
  const seenFn = new Set();
  const fnAfter = (s, out) => { let m; const re = /\^\[(\d+)\]/g;
    while ((m = re.exec(s))) { const t = set.fn[m[1]]; if (!t) throw new Error('Set ' + set.n + ': 각주 ' + m[1] + ' 글이 없다'); if (seenFn.has(m[1])) continue; seenFn.add(m[1]);
      out.push(mk('<div class="cs-li y-fn">', '<span class="y-fm">' + m[1] + ')</span> ' + inline(t).replace(/ \/\/ /g, '<br>'))); } };
  const conv = items => { const out = [];
    for (const it of items) {
      if (it.type === 'box') { const kids = conv(it.items); const b = mk('<div class="cs-callout y-box">', kids.map(x => x.k).join(''), { b: kids }); out.push(b); continue; }
      if (it.type === 'table') { out.push(mk('<div class="cs-li y-tbl" style="margin-left:0px">', '<table>' + it.rows.map((r, n) => '<tr>' + r.map(c => (n ? '<td>' : '<th>') + inline(c).replace(/ \/\/ /g, '<br>') + (n ? '</td>' : '</th>')).join('') + '</tr>').join('') + '</table>')); continue; }
      if (it.type === 'h') out.push(mk('<div class="cs-h" data-lv="' + it.lv + '">', inline(it.s) + (it.ref ? ' <span class="cs-stat y-ref">[' + esc(it.ref) + ']</span>' : '')));
      else if (it.type === 'sub' && /^\^\[\d+\]$/.test(it.s)) { /* Set 제목 띠에 붙은 각주: 번호 줄은 만들지 않고 각주 글만 */ }
      else if (it.type === 'sub') out.push(mk('<div class="cs-li y-sub" style="margin-left:0px">', inline(it.s)));
      else if (it.type === 'note') out.push(mk('<div class="cs-li y-note" style="margin-left:0px">', inline(it.s)));
      else out.push(mk('<div class="cs-li" style="margin-left:' + it.ind * 16 + 'px">', inline(it.s)));
      fnAfter(it.s, out);
    } return out; };
  const b = conv(set.items);
  for (const n of Object.keys(set.fn)) if (!seenFn.has(n)) throw new Error('Set ' + set.n + ': 각주 ' + n + ' 번호가 본문에 없다');
  const tg = (set.star ? [set.star] : []).concat(['p.' + set.p0 + (set.p1 > set.p0 ? '-' + set.p1 : '')]);
  return { id: BK.pre + set.n, t: set.t, cat: set.part, lv: 1, tg, b };
}
const dump = u => '{' + ['id', 't', 'cat', 'lv', 'tg'].map(k => JSON.stringify(k) + ':' + JSON.stringify(u[k])).join(',') + ',"b":[\n'
  + (function lines(bs, d) { return bs.map(b => ' '.repeat(d) + (b.b ? '{"i":' + JSON.stringify(b.i) + ',"o":' + JSON.stringify(b.o) + ',"k":' + JSON.stringify(b.k) + ',"b":[\n' + lines(b.b, d + 1) + '\n' + ' '.repeat(d) + ']}' : JSON.stringify({ i: b.i, o: b.o, h: b.h, k: b.k }))).join(',\n'); })(u.b, 1) + '\n]}\n';
function main() {
  const sets = parse();
  if (CHECK) { let n = 0; for (const s of sets) { const u = build(s, null); n += u.b.length; } console.log('표기 이상 없음:', sets.length + ' Set', n + '블록', sets.map(s => s.n).join(' ')); return; }
  fs.mkdirSync(OUT, { recursive: true });
  const cats = []; const order = []; let blocks = 0;
  for (const s of sets) {
    if (!s.part) throw new Error('Set ' + s.n + ': 편(@part)이 없다');
    if (!cats.includes(s.part)) cats.push(s.part);
    const f = path.join(OUT, BK.pre + s.n + '.json');
    const u = build(s, fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);
    const ids = new Set(); (function w(bs) { for (const b of bs) { if (ids.has(b.i)) throw new Error('id 겹침 ' + b.i); ids.add(b.i); blocks++; if (b.b) w(b.b); } })(u.b);
    fs.writeFileSync(f, dump(u)); JSON.parse(dump(u)); order.push(u.id);
  }
  fs.writeFileSync(path.join(OUT, '_index.json'), JSON.stringify({ subj: BK.subj, key: BK.key, catsKey: BK.cats, cats: cats.map(c => [c, c]), order }, null, 1) + '\n');
  // 번들 머리의 편 목록(build_bundle.js 는 단원 줄만 다시 쓴다)
  const bf = path.join(ROOT, BK.file);
  if (fs.existsSync(bf)) { const src = fs.readFileSync(bf, 'utf8');
    fs.writeFileSync(bf, src.replace(new RegExp('^window\\.' + BK.cats + ' = .*$', 'm'), 'window.' + BK.cats + ' = ' + JSON.stringify(cats.map(c => [c, c])) + ';')); }
  console.log(BK.name, order.length + ' Set', blocks + '블록');
}
main();
