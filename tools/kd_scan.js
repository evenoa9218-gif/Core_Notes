// 정의·요건 빈칸 후보 (의견 #14): ① 「X(이)란·라 함은 …」 정의 줄  ② 「의의·개념·정의」 소제목 바로 밑 줄  ③ 「요건」 소제목 밑 번호 줄
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const txt = h => (h || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const cls = b => (/class="([^"]*)"/.exec(b.o || '') || [, ''])[1];
const DEFL = /(?:^|\s)[^\s]{1,20}(?:이란|란|라 함은|이라 함은)\s/;
const subs = (process.argv[2] ? [process.argv[2]] : fs.readdirSync(path.join(ROOT, 'units')).filter(d => fs.existsSync(path.join(ROOT, 'units', d, '_index.json'))));
const out = {}; let tot = { d: 0, s: 0, r: 0 };
for (const s of subs) {
  const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'units', s, '_index.json'), 'utf8'));
  const c = { d: 0, s: 0, r: 0, u: 0 };
  idx.order.forEach(id => {
    const u = JSON.parse(fs.readFileSync(path.join(ROOT, 'units', s, id + '.json'), 'utf8'));
    const L = []; const walk = bs => bs.forEach(b => { if (b.b) return walk(b.b); if (b.h !== undefined) L.push({ c: cls(b), t: txt(b.h) }); }); walk(u.b || []);
    let head = '', mode = '', got = [];
    L.forEach(l => {
      if (/\bcs-h\b/.test(l.c) || /^(?:\d{1,2}\.|[가-하]\.|[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]+\.)\s/.test(l.t) && l.t.length < 30) {
        head = l.t; mode = /의\s?의|개\s?념|정\s?의|뜻$/.test(l.t) ? 's' : /요\s?건/.test(l.t) ? 'r' : ''; return;
      }
      if (/\bcs-ans|\bcs-cite/.test(l.c)) return;                 // 답안·인용 상자는 뺀다(사례집 쪽 글)
      if (l.t.length < 12 || l.t.length > 260) return;
      const k = DEFL.test(' ' + l.t) ? 'd' : mode;
      if (!k) return;
      c[k]++; got.push({ k, h: head.slice(0, 40), t: l.t });
    });
    if (got.length) { c.u++; out[s + '/' + id] = got; }
  });
  console.log(s.padEnd(8), '정의줄', c.d, '의의밑', c.s, '요건밑', c.r, '단원', c.u, '/', idx.order.length);
  tot.d += c.d; tot.s += c.s; tot.r += c.r;
}
console.log('합', tot);
fs.writeFileSync(path.join(__dirname, 'ask', '_kd_cand.json'), JSON.stringify(out, null, 0));
