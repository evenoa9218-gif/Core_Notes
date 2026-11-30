// 후보 판정 결과를 bridge_hand.json 에 더한다.  node tools/bridge_apply.js <과목> <판정.json>   판정 = {"rej":[버릴 번호],"B":[둘째 후보를 고를 번호],"map":{"73":"74.B"},"set":{"140":"헌법031|33xeef"}}  set = 후보에 없는 줄을 직접 지정  (번호 = _cand_<과목>.txt 의 #번호. 적지 않은 번호는 첫째 후보 채택)
const fs = require('fs');
const s = process.argv[2], v = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const cand = JSON.parse(fs.readFileSync('tools/_cand_' + s + '.json', 'utf8'));
const h = JSON.parse(fs.readFileSync('tools/bridge_hand.json', 'utf8'));
const rej = new Set(v.rej || []), B = new Set(v.B || []), map = v.map || {}, set = v.set || {};
let ok = 0, no = 0;
cand.forEach((x, i) => {
  const k = i + 1; let ref;
  if (set[k]) ref = set[k];
  else if (rej.has(k)) ref = '';
  else if (map[k]) { const [n, ab] = map[k].split('.'); ref = cand[+n - 1].c[ab === 'B' ? 1 : 0]; if (!ref) throw new Error('map ' + k); }
  else { ref = x.c[B.has(k) ? 1 : 0]; if (!ref) throw new Error('B 없음 ' + k); }
  (h[x.m] = h[x.m] || {})[x.no] = ref; ref ? ok++ : no++;
});
fs.writeFileSync('tools/bridge_hand.json', JSON.stringify(h).replace(/\},/g, '},\n') + '\n');
console.log(s, '채택', ok, '버림', no, '|', Object.keys(h).map(m => m + ' ' + Object.values(h[m]).filter(Boolean).length + '/' + Object.keys(h[m]).length).join(' · '));
