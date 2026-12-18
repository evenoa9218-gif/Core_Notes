#!/usr/bin/env node
/* 교재 원문(data-orig-*.js) 정렬 점검·교정 — 2026-12-18
 *
 * PDF에서 가져온 원문은 글자(오독)와 꼴(정렬) 두 가지가 틀어진다. 이 도구는 「꼴」만 고친다.
 * 글자는 절대 바꾸지 않는다 — 오독은 원본과 대조한 뒤 tools/textlint/dict.json 에 넣어 고친다.
 *
 *   node tools/origlint/origlint.js            → 고치고(꼴만) 남은 의심을 보고
 *   node tools/origlint/origlint.js --check    → 고칠 꼴이 있으면 목록을 보이고 1로 끝난다(자동 검사용)
 *   node tools/origlint/origlint.js --report F → 의심 목록(오독·끊긴 줄 등)을 F(JSON)로 쓴다
 *
 * 고치는 것(글자 그대로, 꾸밈만):
 *   F1 빈 문단 지우기
 *   F2 문단 첫머리에 붙은 머리표(①, ㉠, ⓐ, ○, •, ※, 1), (1), 1., 가.)를 o-m 으로 떼고 내어쓰기(o-hg)를 건다
 *      — 그래야 둘째 줄부터 글머리가 머리표 뒤에 맞춰진다. 넓은 머리표(1) (1) 1. 가. (10))는 o-hw(1.9em 칸).
 *      제목 문단(o-h)은 건드리지 않는다.
 * 보고만 하는 것(원본 대조가 필요한 것):
 *   S1 문장이 문단 중간에서 끊겨 다음 문단으로 넘어간 듯한 곳
 *   S2 원숫자 순서가 건너뛴 곳(한 문단에 두 항목이 붙었거나 머리표 오독)
 *   S3 굵은 글씨가 글자 단위로 조각난 곳(<b>(제</b>327<b>조</b>)
 *   S4 오독 꼴: 「(삐」「(되」처럼 원숫자가 괄호+글자로 읽힌 것, 한자·영문이 한글 사이에 끼인 것, 가운뎃점이 마침표로 읽힌 「주물. 종물」
 */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const args = process.argv.slice(2);
const CHECK = args.includes('--check');
const REPORT = args.includes('--report') ? args[args.indexOf('--report') + 1] : null;
const FILES = fs.readdirSync(ROOT).filter(f => /^data-orig-.*\.js$/.test(f)).sort();

// 머리표: 한 글자 기호 / 넓은 번호
const ONE = '[①-⑳ⓐ-ⓩ㉠-㉭○※]|•(?= )';
const WIDE = '\\(\\d{1,2}\\)|\\d{1,2}\\)|\\d{1,2}\\.(?!\\d)|[가-하]\\.(?![가-힣])';
const LEAD = new RegExp('^(' + ONE + '|' + WIDE + ')(?=\\s|<|[가-힣A-Za-z\\[(「‘“\'"甲乙丙丁])');

function strip(h) { return h.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'); }

// 문단 쪼개기 — o-p 는 안쪽에 다른 o-p 를 품지 않는다(도구가 만드는 꼴). span 깊이를 세어 닫는 자리를 찾는다.
function paras(html) {
  const out = []; const re = /<span class="(o-p[^"]*)">/g; let m;
  while ((m = re.exec(html))) {
    let i = re.lastIndex, d = 1;
    const tag = /<(\/?)span\b[^>]*>/g; tag.lastIndex = i; let t;
    while ((t = tag.exec(html))) { d += t[1] ? -1 : 1; if (d === 0) break; }
    if (!t) break;
    out.push({ start: m.index, end: tag.lastIndex, cls: m[1], inner: html.slice(i, t.index), innerStart: i });
    re.lastIndex = tag.lastIndex;
  }
  return out;
}

function fixBlock(html, note) {
  let changed = false;
  // F1 빈 문단
  html = html.replace(/<span class="o-p[^"]*">(?:\s|&nbsp;)*<\/span>/g, () => { changed = true; note('F1'); return ''; });
  // F2 붙은 머리표
  const ps = paras(html); let out = '', last = 0;
  for (const p of ps) {
    const cls = p.cls.split(/\s+/);
    if (cls.includes('o-h') || cls.includes('o-img') || /^<span class="o-m">/.test(p.inner)) continue;
    const m = p.inner.match(LEAD);
    if (!m) continue;
    const mk = m[1];
    const rest = p.inner.slice(mk.length).replace(/^ /, '');
    if (!strip(rest).trim()) continue;           // 머리표만 있는 문단은 둔다
    const wide = mk.length >= 2;
    const nc = cls.filter(c => c !== 'o-hg' && c !== 'o-hw');
    nc.push(wide ? 'o-hw' : 'o-hg');
    out += html.slice(last, p.start) + '<span class="' + nc.join(' ') + '"><span class="o-m">' + mk + '</span>' + rest + '</span>';
    last = p.end; changed = true; note('F2');
  }
  if (last) html = out + html.slice(last);
  return { html, changed };
}

const SUS = [];
function suspects(id, file, html) {
  const add = (k, ex) => SUS.push({ k, file, id, ex });
  let prev = null; const seq = {};
  for (const p of paras(html)) {
    const lvl = +((p.cls.match(/o-l(\d)/) || [0, 0])[1]);
    const mk = (p.inner.match(/^<span class="o-m">([^<]*)<\/span>/) || [])[1] || null;
    const body = strip(p.inner.replace(/^<span class="o-m">[^<]*<\/span>/, '')).trim();
    if (/o-img/.test(p.cls)) { prev = null; continue; }
    if (prev && !mk && !/\bo-h\b/.test(p.cls) && prev.lvl === lvl && prev.body && body.length > 4
        && !/[.。:;)\]」』”’?!다음함됨임요✕OXO○]$/.test(prev.body)
        && /^[을를이가은는에의와과로도만]\s|^[가-힣]{1,2}(?:을|를|이|가|은|는|에|의|와|과|로|도|만)\s/.test(body))
      add('S1 끊긴 줄', '…' + prev.body.slice(-25) + ' ⏎ ' + body.slice(0, 30));
    if (mk && /[①-⑳]/.test(mk)) {
      const n = mk.charCodeAt(0) - 0x245f;
      if (n > 1 && seq[lvl] !== undefined && seq[lvl] !== n - 1) add('S2 원숫자 순서', seq[lvl] + '→' + n + ' ' + body.slice(0, 40));
      seq[lvl] = n;
    }
    prev = { lvl, body };
  }
  if (/<b>[^<]{1,3}<\/b>[^<\s]{1,4}<b>[^<]{1,3}<\/b>/.test(html)) add('S3 조각난 굵은 글씨', (html.match(/.{0,40}<b>[^<]{1,3}<\/b>[^<\s]{1,4}<b>[^<]{1,3}<\/b>.{0,20}/) || [''])[0]);
  const t = strip(html);
  const pats = [
    [/\((?:삐|되|긔|띠|씨|뇨|띠|디|비)\s/, '원숫자가 「(글자」로 읽힘'],
    [/[가-힣][A-Za-z]{1,2}\d|[가-힣]人[A-Z]|[가-힣][|丨]{1}[가-힣]/, '한글 사이 영문·기호 끼임'],
    [/(?:주물|작위|일탈|채취|특별시)\.\s?(?:종물|부작위|남용|제조|광역시)/, '가운뎃점이 마침표로'],
    [/[가-힣],[가-힣]{1,3},\(/, '쉼표가 끼어든 낱말'],
    [/[\uFFFD\u25A1]/, '깨진 글자'],
  ];
  for (const [re, k] of pats) { const m = t.match(re); if (m) add('S4 오독 꼴: ' + k, t.slice(Math.max(0, m.index - 15), m.index + 25)); }
}

let total = {}, filesChanged = [];
for (const f of FILES) {
  const fp = path.join(ROOT, f); const src = fs.readFileSync(fp, 'utf8');
  const jsonStart = src.indexOf('{"', src.indexOf('Object.assign('));
  const head = src.slice(0, jsonStart);
  const jsonEnd = src.lastIndexOf('}') + 1;
  const obj = JSON.parse(src.slice(jsonStart, jsonEnd));
  let any = false;
  for (const id of Object.keys(obj)) {
    const r = fixBlock(obj[id], k => { total[k] = (total[k] || 0) + 1; });
    if (r.changed) { any = true; if (!CHECK) obj[id] = r.html; }
    suspects(id, f, r.html);
  }
  if (any) filesChanged.push(f);
  if (any && !CHECK) fs.writeFileSync(fp, head + JSON.stringify(obj) + src.slice(jsonEnd));
}
const sc = {}; SUS.forEach(s => sc[s.k] = (sc[s.k] || 0) + 1);
console.log((CHECK ? '고칠 꼴: ' : '고친 꼴: ') + JSON.stringify(total) + (filesChanged.length ? '  ' + filesChanged.join(', ') : ''));
console.log('원본 대조가 필요한 의심: ' + JSON.stringify(sc));
if (REPORT) fs.writeFileSync(REPORT, JSON.stringify(SUS, null, 1));
if (CHECK && Object.keys(total).length) process.exit(1);
