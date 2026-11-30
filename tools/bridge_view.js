// 손 판정 후보를 점수 구간별로 줄여 본다 —  node tools/bridge_view.js <과목> <lo> <hi> [표본 수]
//   _cand_<과목>.txt 의 「#번호 … (점수)」 묶음에서 점수가 lo 이상 hi 미만인 것만, 물음 150자 · 후보 110자로 잘라 낸다.
const fs = require('fs');
const [s, lo, hi, samp] = process.argv.slice(2);
const blocks = fs.readFileSync('tools/_cand_' + s + '.txt', 'utf8').split(/\n(?=#\d+ )/);
let pick = blocks.filter(b => { const m = /^#\d+ \S+ \S+ \(([\d.]+)/.exec(b); return m && +m[1] >= +lo && +m[1] < +hi; });
if (samp) { const n = +samp, step = Math.max(1, Math.floor(pick.length / n)); pick = pick.filter((_, i) => i % step === 0).slice(0, n); }
const cut = (t, n) => t.length > n ? t.slice(0, n) + '…' : t;
for (const b of pick) {
  const L = b.trim().split('\n');
  const h = /^#(\d+) \S+ (\S+) \(([\d.]+)/.exec(L[0]);
  console.log('#' + h[1] + ' ' + h[3] + ' ' + cut(L[1].replace(/^ Q /, ''), 125));
  L.slice(2).forEach(x => console.log('  ' + cut(x.trim().replace(/^([AB]) \[[^\]]*\] /, '$1 '), 96)));
}
console.log('── ' + s + ' ' + lo + '~' + hi + ' : ' + pick.length + '건');
