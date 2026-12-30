#!/usr/bin/env python3
"""옮겨 적은 글(tools/yun/tx·tools/park/tx)의 「꼴」을 책 전체로 맞춘다. 글자는 안 건드린다. 여러 번 돌려도 같다.
  1) 밑줄은 따옴표·마침표·쉼표 안쪽 글자에만   2) 인쇄가 밀려 낱말 한가운데서 끊긴 밑줄은 낱말 끝으로
  3) 최근 판례 연도 괄호는 〈22년〉   4) 가운뎃점은 앞뒤를 띄우지 않는다   5) 연필 제목 아래 본문은 들여 쓴 문단
"""
import re, glob, os, sys
here = os.path.dirname(os.path.abspath(__file__))
OPEN1 = '권신|유권|법성|법행|의 소|이 사|매개|계를|할대|속을|언을|류분|호의'
def u(line):
    p = line.split('__')
    if len(p) % 2 == 0: return line
    for i in range(1, len(p), 2):
        t = p[i]
        m = re.fullmatch(r"(['‘])([^'‘’]+)(['’])([.,]?)", t)
        if m and (m[1], m[3]) in (("‘", "’"), ("'", "'")):
            p[i-1] += m[1]; t = m[2]; p[i+1] = m[3] + m[4] + p[i+1]
        m = re.fullmatch(r'(.*[^.,\s])([.,])', t, re.S)
        if m and not re.search(r'\{\.$|\d$', m[1]): t = m[1]; p[i+1] = m[2] + p[i+1]
        # 시작이 한 글자 밀림: 물|건의 → |물건의
        if re.search(r'(^|[^가-힣])(채|소|위|물|건|경|생|분|상|유)$', p[i-1]) and re.match(OPEN1, t):
            t = p[i-1][-1] + t; p[i-1] = p[i-1][:-1]
        p[i] = t
    s = '__'.join(p)
    for a, b in [('경__우에는', '경우__에는'), ('경__우', '경우__'), ('소__유』', '소유__』'), ('무__효이', '무효__이'), ('보__호되는', '보호되는__'), ('가__능하나', '가능__하나'), ('수 있__다', '수 있다__'), ('수 없__다', '수 없다__'), ('본__다.', '본다__.'), ('아니므__로', '아니므로__')]:
        s = s.replace(a, b)
    return s
def main():
    tot = 0
    for f in sorted(glob.glob(os.path.join(here, 'tx/*.txt')) + glob.glob(os.path.join(here, '../park/tx/*.txt'))):
        src = open(f, encoding='utf8').read(); out = []; title = False
        for l in src.split('\n'):
            o = l; l = u(l)
            l = re.sub(r'\{c:[^{}]*\}', lambda m: re.sub(r'[(〈](\d\d년(?: ?전합)?)[)〉]', r'〈\1〉', m[0]), l)
            if not l.startswith(('|', '@')): l = re.sub(r'(?<=[가-힣’\]*)]) ?· (?=[가-힣‘*(])|(?<=[가-힣’\]*)]) ·(?=[가-힣‘*(])', '·', l)
            if title and l.startswith('! ') and not re.match(r'! \*\*', l): l = '> ' + l[2:]
            elif not l.startswith('! '): title = False
            if l.startswith('! '): title = bool(re.fullmatch(r'! \*\*[^*]+\*\*(\{s:[^}]*\})?', l))
            if l != o:
                tot += 1
                if '-v' in sys.argv: print(os.path.basename(f), '-', o[:0] + next((o[max(0, k-15):k+25] for k in range(min(len(o), len(l))) if o[k] != l[k]), ''), '=>', next((l[max(0, k-15):k+25] for k in range(min(len(o), len(l))) if o[k] != l[k]), ''))
            out.append(l)
        n = '\n'.join(out)
        if n != src: open(f, 'w', encoding='utf8').write(n)
    print('꼴 맞춤', tot, '줄')
main()
