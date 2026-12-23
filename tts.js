/* 음성으로 읽어주기 (2026-12-23)

   세 층으로 나눈다 — 엔진을 바꿔도 앞의 두 층은 그대로 쓴다.
     1. 읽기용 글로 바꾸기  NoteTTS.normalize(글)
        「제1115조 제2항」→「제천백십오조 제이항」, 「2002다21882」→「이천이년 다 이일팔팔이」,
        ①②·㉠·甲乙·○×·→ 같은 표기를 소리 내어 읽을 말로 바꾼다. 엔진과 상관없다.
     2. 읽을 줄 고르기·이어 읽기  NoteTTS.toggle(뿌리) — 화면의 줄(data-i)을 차례로 읽고,
        읽는 줄에 표시를 하고, 줄이 화면 밖이면 따라 내려간다. 멈춘 자리에서 다시 읽는다.
     3. 엔진  NoteTTS.engines.device(기기 내장 음성, 지금) · .cloud(Google Chirp 3 HD, 나중)
        엔진은 speak(글, {rate, voice, onend, onerror}) · stop() 만 지키면 된다.

   ⚠ 아이폰: 첫 speak 는 반드시 누른 손(click) 안에서 불러야 소리가 난다. 그래서 toggle 은
     눌림 처리 안에서 setState 보다 **먼저** 부른다. 한 번 소리가 나면 그 뒤 줄은 onend 에서 이어 불러도 된다.
   ⚠ 일시정지는 speechSynthesis.pause() 를 쓰지 않는다 — 안드로이드 크롬은 pause 가 cancel 처럼 굴고,
     데스크톱 크롬은 멈춘 채로 다음 speak 를 삼킨다. 멈춘 조각 번호를 들고 있다가 그 조각부터 다시 읽는다.
   ⚠ 데스크톱 크롬은 한 번에 긴 글(15초 남짓)을 넘기면 말을 끊는다 — 조각을 160자 안으로 자른다. */
(function () {
  'use strict';

  // ── 1. 숫자 읽기 ────────────────────────────────────────────────
  var D = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
  var DIGIT = ['공', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];

  function under10000(n) {             // 0..9999 → 한자어 수(일백→백, 일천→천)
    var s = '', u = ['천', '백', '십', ''], ds = String(n);
    while (ds.length < 4) ds = '0' + ds;
    for (var i = 0; i < 4; i++) {
      var d = +ds[i];
      if (!d) continue;
      s += (d === 1 && i < 3 ? '' : D[d]) + u[i];
    }
    return s;
  }

  // "1115" → "천백십오", "10000" → "만", "250000000" → "이억오천만"
  function sino(str) {
    str = String(str).replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
    if (!str) return '';
    if (/^0+$/.test(str)) return '영';
    var big = ['', '만', '억', '조', '경'], out = [], k = 0;
    for (var end = str.length; end > 0; end -= 4, k++) {
      var g = +str.slice(Math.max(0, end - 4), end);
      if (!g) continue;
      var part = under10000(g);
      if (k === 1 && g === 1 && end - 4 <= 0) part = '';    // 만(일만 아님)
      out.unshift(part + big[k]);
    }
    return out.join('');
  }
  function digits(str) { return String(str).replace(/\d/g, function (d) { return DIGIT[+d]; }); }
  function decimal(str) {             // "5.5" → "오 점 오"
    var p = String(str).split('.');
    return sino(p[0]) + (p[1] ? ' 점 ' + digits(p[1]).split('').join(' ').replace(/공/g, '영') : '');
  }
  // 달 이름은 6월·10월만 소리가 다르다
  function month(n) { n = +n; return n === 6 ? '유' : n === 10 ? '시' : sino(n); }
  function year(y) { y = String(y); return sino(y.length === 2 ? y : y) + '년'; }

  // ── 2. 낱말·기호 표 ─────────────────────────────────────────────
  // 한자 단어(먼저) → 한 글자 한자(나중, 두음법칙)
  var HANJA_WORDS = [
    ['大判全合', ' 대법원 전원합의체 판결 '], ['大判', ' 대법원 판결 '], ['大決', ' 대법원 결정 '],
    ['全合', '전원합의체'], ['判例', '판례'], ['正辯', '정변'], ['私見', '사견'],
    ['甲', '갑'], ['乙', '을'], ['丙', '병'], ['丁', '정'], ['戊', '무'], ['己', '기'],
    ['庚', '경'], ['辛', '신'], ['壬', '임'], ['癸', '계']
  ];
  var HANJA = '江강一일中중要요下하子자父부前전不불上상羊양可가母모後후女녀同동因인市시西서人인必필三삼反반丄상的적伊이石석法법成성印인引인男남之지問문妻처心심刀도郡군日일十십弓궁地지死사定정行행實실手수償상果과權권刑형訴소入입凍동時시以이仁인公공過과先선防방尿뇨否부養양生생非비期기代대利리夕석事사用용司사海해卜복乂예船선限한存존外외異이列렬才재始시者자性성伴반朴박鍾종授수移이政정量량信신裁재國국物물增증認인任임給급垈대田전品품么마電전兵병注주意의繼계分분明명章장化화新신茶다終종方방順순取취卽즉芮예知지凡범宣선失실原원案안毒독求구出출減감相상是시送송主주議의員원軍군務무損손理리却각濱빈簿부稅세籍적度도額액係계屬속續속火화切절川천沙사使사荷하附부受수旦단山산罪죄最최輕경承승説설說설洪홍足족倒도第제少소門문比비牛우宜의詐사僞위孔공爲위作작衡형義의仲중在재樹수神신捐연堤제團단殘잔餘여計계置치改개修수專전路로部부二이元원民민誘유導도補보塡전命명廢폐職직俸봉延연拂불譴견責책功공績적橫횡領령背배流류亡망毁훼審심願원棄기多다士사危위害해效효得득經경緯위租조位위令령街가調조整정區구域역目목沓답着착高고架가畓답買매決결只지蠶잠業업社사起기算산軌궤道도砂사風풍潮조誤오納납金금還환天천午오祀사舌설準준據거本본報보常상居거所소舊구罷파覽람字자標표傭용共공內내有유無무大대全전合합見견正정判판例례私사辯변';
  var HANJA_MAP = {};
  for (var hi = 0; hi < HANJA.length; hi += 2) HANJA_MAP[HANJA[hi]] = HANJA[hi + 1];
  var DUEUM = { '례': '예', '녀': '여', '리': '이', '량': '양', '렬': '열', '류': '유', '령': '영', '뇨': '요', '로': '노', '람': '남' };

  var CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
  var PAREN_NUM = '⑴⑵⑶⑷⑸⑹⑺⑻⑼⑽⑾⑿⒀⒁⒂⒃⒄⒅⒆⒇';
  var ORDINAL = ['', '첫째', '둘째', '셋째', '넷째', '다섯째', '여섯째', '일곱째', '여덟째', '아홉째', '열째'];
  var JAMO = { '㉠': '기역', '㉡': '니은', '㉢': '디귿', '㉣': '리을', '㉤': '미음', '㉥': '비읍', '㉦': '시옷',
               '㉧': '이응', '㉨': '지읒', '㉩': '치읓', '㉪': '키읔', '㉫': '티읕', '㉬': '피읖', '㉭': '히읗',
               '㉮': '가', '㉯': '나', '㉰': '다', '㉱': '라', '㉲': '마', '㉳': '바', '㉴': '사', '㉵': '아',
               '㉶': '자', '㉷': '차', '㉸': '카', '㉹': '타', '㉺': '파', '㉻': '하',
               'ⓐ': '에이', 'ⓑ': '비', 'ⓒ': '씨', 'ⓓ': '디', 'ⓔ': '이', 'ⓕ': '에프',
               'Ⓐ': '에이', 'Ⓑ': '비', 'Ⓒ': '씨', 'Ⓓ': '디' };
  var ROMAN = 'ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ', ROMAN_S = 'ⅰⅱⅲⅳⅴⅵⅶⅷⅸⅹⅺⅻ';
  // 사건번호 가운데 글자(사건 종류) — 긴 것부터. 「2개월3일」 같은 글을 사건번호로 잘못 잡지 않게 목록으로 묶는다.
  var CASE_CODES = ['재가합', '재가단', '가합', '가단', '가소', '가기', '카합', '카단', '카기', '고합', '고단', '고정', '고약',
    '구합', '구단', '즈합', '즈단', '헌가', '헌나', '헌다', '헌라', '헌마', '헌바', '헌사', '헌아', '재다', '재두', '재도',
    '다카', '감도', '전도', '초기', '다', '나', '가', '머', '카', '타', '파', '하', '그', '라', '마', '바', '사', '아', '자',
    '차', '도', '노', '고', '초', '모', '로', '보', '오', '코', '토', '포', '두', '누', '구', '므', '르', '드', '스', '브',
    '느', '츠', '추', '후', '허', '흐', '수', '우', '어'];
  var CASE_RE = new RegExp('(^|[^0-9가-힣])(\\d{2,4})\\s?(' + CASE_CODES.join('|') + ')\\s?(\\d{1,7})(?![0-9])', 'g');

  function ordinal(n) { return n <= 10 ? ORDINAL[n] : sino(n) + '번째'; }

  // ── 3. 읽기용 글로 바꾸기 ───────────────────────────────────────
  function normalize(t) {
    if (!t) return '';
    t = String(t).normalize ? String(t).normalize('NFC') : String(t);
    t = t.replace(/[\u00ad\u200b-\u200f\ufeff]/g, '').replace(/[\u2000-\u200a\u3000\u00a0\t\r\n]+/g, ' ');

    // 「해약금(§565)은」 → 「해약금은, §565,」 — 괄호 뒤에 붙은 토씨가 떨어져 홀로 읽히지 않게
    t = t.replace(/([가-힣A-Za-z0-9])\(([^()]{1,40})\)(은|는|이|가|을|를|의|에서|에게|에|과|와|으로|로|도|만|이란|란)(?=[\s,.]|$)/g,
                  '$1$3, $2,');

    // 한자 단어 → 한 글자 한자(낱말 첫머리는 두음법칙)
    HANJA_WORDS.forEach(function (w) { t = t.split(w[0]).join(w[1]); });
    t = t.replace(/[\u4e00-\u9fff]/g, function (ch, i, s) {
      var r = HANJA_MAP[ch];
      if (!r) return '';
      var prev = s[i - 1];
      var first = !prev || !/[\u4e00-\u9fff]/.test(prev);
      return first && DUEUM[r] ? DUEUM[r] : r;
    });

    // 판례 약칭
    t = t.replace(/대판\s*(?=\(?\s*(전합|\d))/g, '대법원 판결 ')
         .replace(/대결\s*(?=\(?\s*(전합|\d))/g, '대법원 결정 ')
         .replace(/헌재\s*(?=\d)/g, '헌법재판소 ')
         .replace(/전합/g, '전원합의체')
         .replace(/최판/g, '최신 판례')
         .replace(/판례\s?(\d{4})(?!\d)/g, function (m, y) { return '판례 ' + year(y) + ', '; });

    // 숫자 안의 쉼표(1,000)
    t = t.replace(/(\d),(?=\d{3}(?!\d))/g, '$1');

    // 앞이 빈 물결(「② ~2021.7.7. 前」)은 소리 내지 않는다
    t = t.replace(/(^|[\s,(\[])[~〜∼～]\s?/g, '$1');

    // 날짜 2001.5.8. / 2001. 5. 8.
    t = t.replace(/(\d{4})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.?/g, function (m, y, mo, d) {
      return ' ' + year(y) + ' ' + month(mo) + '월 ' + sino(d) + '일 ';
    });
    t = t.replace(/(\d{4})\s*\.\s*(\d{1,2})\s*\.(?!\d)/g, function (m, y, mo) { return ' ' + year(y) + ' ' + month(mo) + '월 '; });

    // 사건번호 2002다21882 → 이천이년 다 이일팔팔이
    t = t.replace(CASE_RE, function (m, pre, y, code, no) {
      return pre + ' ' + year(y) + ' ' + code + ' ' + digits(no) + ' ';
    });

    // 조문: §404②·③ / 제3조의2 제1항 제2호
    t = t.replace(/§§?\s*(\d+)(?:\s*의\s*(\d+))?/g, function (m, n, k) {
      return ' 제' + sino(n) + '조' + (k ? '의 ' + sino(k) : '');
    });
    t = t.replace(/제\s?(\d+)\s?조\s?의\s?(\d+)/g, function (m, n, k) { return '제' + sino(n) + '조의 ' + sino(k); });
    t = t.replace(/제\s?(\d+)/g, function (m, n) { return '제' + sino(n); });
    t = t.replace(/(\d+)\s?조(?!\s?원)/g, function (m, n) { return sino(n) + '조'; })    // 「107조」(3조 원은 돈)
         .replace(/(\d+)\s?항(?![가-힣])/g, function (m, n) { return sino(n) + '항'; });
    // 조 뒤 원문자는 항: 「제사백오조 ②」 → 「제사백오조 제이항」, 이어지는 「·③」도 항
    var circ = '[' + CIRCLED + ']';
    t = t.replace(new RegExp('(제[가-힣]+조(?:의 [가-힣]+)?)\\s?(' + circ + ')', 'g'), function (m, a, c) {
      return a + ' 제' + sino(CIRCLED.indexOf(c) + 1) + '항';
    });
    var hangRe = new RegExp('(제[가-힣]+항)\\s?[·‧ㆍ,]\\s?(' + circ + ')');
    for (var guard = 0; guard < 20 && hangRe.test(t); guard++) {
      t = t.replace(hangRe, function (m, a, c) { return a + ', 제' + sino(CIRCLED.indexOf(c) + 1) + '항'; });
    }

    // 기출 딱지(본문에 섞여 있을 때만 — 화면 딱지는 읽기 전에 뺀다)
    t = t.replace(/변사\s?(\d{2})(?!\d)/g, function (m, n) { return '변시 사례 ' + sino(n) + '년'; })
         .replace(/변기\s?(\d{2})(?!\d)/g, function (m, n) { return '변시 기록 ' + sino(n) + '년'; })
         .replace(/모사\s?(\d{2})(?!\d)/g, function (m, n) { return '모의 사례 ' + sino(n) + '년'; })
         .replace(/모기\s?(\d{2})(?!\d)/g, function (m, n) { return '모의 기록 ' + sino(n) + '년'; })
         .replace(/(^|[^가-힣])변\s?(\d{2})(?!\d)/g, function (m, p, n) { return p + '변시 ' + sino(n) + '년'; })
         .replace(/(^|[^가-힣])모\s?(\d{2})-(\d)(?!\d)/g, function (m, p, n, k) { return p + '모의 ' + sino(n) + '년 ' + sino(k) + '차'; })
         .replace(/법모/g, '법전협 모의');

    // 퍼센트·연월일·범위·쪽
    t = t.replace(/(\d+(?:\.\d+)?)\s?%/g, function (m, n) { return decimal(n) + ' 퍼센트'; });
    t = t.replace(/(\d{4})\s?년/g, function (m, y) { return year(y); });
    t = t.replace(/(\d{1,2})\s?월(?![가-힣])/g, function (m, n) { return month(n) + '월'; });
    t = t.replace(/(\d+)\s?[~〜∼～]\s?(\d+)/g, function (m, a, b) { return a + '에서 ' + b; });
    t = t.replace(/\bp\.\s?(\d+)/gi, function (m, n) { return sino(n) + '쪽'; });

    // 원문자·괄호 숫자·로마 숫자·자모
    t = t.replace(/[①-⑳]/g, function (c) { return ', ' + ordinal(CIRCLED.indexOf(c) + 1) + ', '; });
    t = t.replace(/[⑴-⒇]/g, function (c) { return ' ' + sino(PAREN_NUM.indexOf(c) + 1) + ', '; });
    t = t.replace(/[Ⅰ-Ⅻ]/g, function (c) { return ' ' + sino(ROMAN.indexOf(c) + 1) + ' '; });
    t = t.replace(/[ⅰ-ⅻ]/g, function (c) { return ' ' + sino(ROMAN_S.indexOf(c) + 1) + ' '; });
    t = t.replace(/[㉠-㉻ⓐ-ⓕⒶ-Ⓓ]/g, function (c) { return ', ' + (JAMO[c] || '') + ', '; });
    t = t.replace(/(^|\s)\((\d{1,2})\)\s/g, function (m, p, n) { return p + sino(n) + ', '; });
    t = t.replace(/(^|\s)(\d{1,2})\)\s/g, function (m, p, n) { return p + sino(n) + ', '; });
    t = t.replace(/^\s*(\d{1,2})\.\s/, function (m, n) { return sino(n) + '. '; });

    // 맞음·틀림(괄호 안 O·X), 있음·없음(낱말 뒤 O·X), 오엑스(낱말)
    t = t.replace(/[(\[]\s*[OoＯ○◯]\s*[)\]]/g, ' 맞음. ').replace(/[(\[]\s*[XxＸ✕×✗]\s*[)\]]/g, ' 틀림. ');
    t = t.replace(/O\s?[·‧/,]\s?X|\bOX\b|○\s?[·‧/]\s?[×✕]/g, '오엑스');
    t = t.replace(/[○◯]\s?(?=[월일년시])/g, '모');                         // ○월 ○일
    t = t.replace(/[○△□]{2,}/g, '아무개');
    t = t.replace(/([0-9가-힣)])\s?×\s?(?=[0-9가-힣(])/g, '$1 곱하기 ');   // 차임×100
    t = t.replace(/(^|[\s가-힣)\]】」])\s?(?:[OoＯ○◯])(?=$|[\s,.)\]·‧/—–\-:;】【「(\[]|[가-힣])/g, '$1 있음 ');
    t = t.replace(/(^|[\s가-힣)\]】」])\s?(?:[XxＸ✕×✗])(?=$|[\s,.)\]·‧/—–\-:;】【「(\[]|[가-힣])/g, '$1 없음 ');

    // 영어 약어
    t = t.replace(/\bex\)\s?/gi, '예를 들어, ').replace(/\bex\.\s?/gi, '예를 들어, ')
         .replace(/\be\.g\.\s?/gi, '예를 들어, ').replace(/\bcf\.\s?/gi, '참고로, ')
         .replace(/\bi\.e\.\s?/gi, '즉, ').replace(/\bvs\.?(?=\s)/gi, '대').replace(/\betc\.?/gi, '등');

    // 기호
    t = t.replace(/(\d)\s?\+\s?(\d)/g, '$1 더하기 $2').replace(/(\d)\s?[−-]\s?(\d)/g, '$1 빼기 $2')
         .replace(/(\d)\s?=\s?(\d)/g, '$1 는 $2').replace(/\s\+\s?|\s?\+\s/g, ' 더하기 ');
    t = t.replace(/[→⇒⇨⟹]/g, ', 그러면 ').replace(/☞/g, ', 참고, ').replace(/[↔⇔]/g, ' 대 ')
         .replace(/←/g, ', ').replace(/∵/g, ', 왜냐하면 ').replace(/∴/g, ', 따라서 ')
         .replace(/≠/g, ', 다름, ').replace(/≒/g, ', 거의 같음, ').replace(/=/g, ', 곧, ')
         .replace(/※/g, ' 참고, ').replace(/⚠\ufe0f?/g, ' 주의, ');
    t = t.replace(/[✕×✗Ⓧ]/g, ' 없음 ').replace(/[○◯]/g, ' 있음 ').replace(/[+＋]/g, ' 더하기 ')
         .replace(/[~〜∼～]/g, '에서 ').replace(/[|┣┃│]/g, ', ');
    t = t.replace(/[★☆■□▪▫◇◆◎●•▶▷◀◁♧♣♦♢®©¥£°✓✔▲△▼▽*#_↑↓¹²³⁴⁵⁶⁷⁸⁹⁰⁾⁽⅓]/g, ' ');
    t = t.replace(/[«「『“‘〈《〔【｢]/g, ' ').replace(/[»」』”’〉》〕】｣"']/g, '');   // 닫는 따옴표 뒤 토씨가 떨어지지 않게
    t = t.replace(/[()\[\]{}]/g, ', ');
    t = t.replace(/([가-힣A-Za-z0-9])\s?[·‧ㆍ․]\s?(?=[가-힣A-Za-z0-9])/g, '$1, ');
    t = t.replace(/[·‧ㆍ․]/g, ' ');
    t = t.replace(/\s[—–―\-]{1,2}\s|[—–―]/g, ', ').replace(/[／/]/g, ', ').replace(/…|\.{3}/g, ', ');
    t = t.replace(/\s?[:;]\s/g, ', ').replace(/\s?[:;](?=\S)/g, ', ');

    // 정리
    t = t.replace(/\s+/g, ' ')
         .replace(/\s+([,.?!])/g, '$1')
         .replace(/([,.])(?:\s*[,])+/g, '$1')
         .replace(/,\s*\./g, '.')
         .replace(/^[\s,.]+/, '').replace(/[\s,]+$/, '');
    return t;
  }

  // 160자 안팎 조각으로 — 문장 끝, 모자라면 쉼표, 그래도 길면 띄어쓰기에서 자른다
  function chunks(text, max) {
    max = max || 160;
    var out = [];
    (text.match(/[^.?!]+[.?!]+|[^.?!]+$/g) || []).forEach(function (s) {
      s = s.trim();
      while (s.length > max) {
        var cut = s.lastIndexOf(', ', max);
        if (cut < max * 0.4) cut = s.lastIndexOf(' ', max);
        if (cut < max * 0.4) cut = max;
        out.push(s.slice(0, cut + 1).trim());
        s = s.slice(cut + 1).trim();
      }
      if (s && /[가-힣A-Za-z0-9]/.test(s)) out.push(s);
    });
    return out;
  }

  // ── 4. 화면에서 읽을 줄 고르기 ──────────────────────────────────
  // 읽지 않는 것: ★ 딱지, 기출 딱지(【변15】), 체크 단추 줄, 원문 출처 꼬리표, 빈 단추 자리
  var SKIP = '.cs-star,.cs-exam,.cs-ob,.cs-ext-src,.q-blk,button,script,style,[aria-hidden="true"],.tts-skip';

  function visible(el) { return !!(el.getClientRects && el.getClientRects().length); }

  function blocksOf(root) {
    if (!root) return [];
    var all = Array.prototype.slice.call(root.querySelectorAll('[data-i]'));
    return all.filter(function (el) {
      return !el.querySelector('[data-i]') && !el.closest('.q-blk') && visible(el) && textOf(el);
    });
  }

  function textOf(el) {
    var c = el.cloneNode(true);
    Array.prototype.forEach.call(c.querySelectorAll(SKIP), function (n) { n.remove(); });
    Array.prototype.forEach.call(c.querySelectorAll('.cs-o'), function (n) { n.textContent = ' 맞음. '; });
    Array.prototype.forEach.call(c.querySelectorAll('.cs-x'), function (n) { n.textContent = ' 틀림. '; });
    // 줄바꿈·칸 사이에 쉼을 둔다
    Array.prototype.forEach.call(c.querySelectorAll('br,td,th,li,div,p'), function (n) {
      n.insertAdjacentText('afterend', ' , ');
    });
    var raw = (c.textContent || '').trim();
    return /[가-힣A-Za-z0-9\u4e00-\u9fff]/.test(raw) ? raw : '';
  }

  // ── 5. 엔진 ────────────────────────────────────────────────────
  var keep = [];   // 아이폰은 utterance 를 붙들어 두지 않으면 onend 가 안 올 때가 있다
  var device = {
    id: 'device', label: '기기 음성',
    ok: function () { return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window; },
    voices: function () {
      if (!device.ok()) return [];
      return speechSynthesis.getVoices().filter(function (v) { return /^ko/i.test(v.lang); });
    },
    // 고른 목소리가 없으면 좋은 것부터: 향상된·고품질·Natural·Google 한국어
    voice: function (uri) {
      var vs = device.voices();
      if (!vs.length) return null;
      if (uri) for (var i = 0; i < vs.length; i++) if (vs[i].voiceURI === uri) return vs[i];
      var rank = function (v) {
        var n = v.name || '';
        return (/premium|프리미엄/i.test(n) ? 50 : 0) + (/enhanced|향상|고품질/i.test(n) ? 40 : 0)
             + (/natural|neural|online/i.test(n) ? 35 : 0) + (/google/i.test(n) ? 20 : 0)
             + (/yuna|유나|sora|소라|sunhi|선희|injoon|인준/i.test(n) ? 5 : 0) + (v.localService ? 1 : 0);
      };
      return vs.slice().sort(function (a, b) { return rank(b) - rank(a); })[0];
    },
    speak: function (text, o) {
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'ko-KR';
      var v = device.voice(o.voice);
      if (v) u.voice = v;
      u.rate = o.rate || 1;
      u.pitch = 1;
      u.onend = function () { drop(u); o.onend && o.onend(); };
      u.onerror = function (e) { drop(u); o.onerror && o.onerror(e && e.error); };
      keep.push(u);
      speechSynthesis.speak(u);
    },
    stop: function () { if (device.ok()) speechSynthesis.cancel(); }
  };
  function drop(u) { var i = keep.indexOf(u); if (i > -1) keep.splice(i, 1); }
  if (device.ok() && speechSynthesis.addEventListener) {
    speechSynthesis.addEventListener('voiceschanged', function () { NoteTTS.emit(); });
  }

  // 나중 단계 — Google Cloud TTS(Chirp 3 HD). 서버 함수(예: Cloudflare 워커)가 글을 받아 음성(mp3)을 돌려주면
  // 아래 URL 만 채우면 켜진다. 키는 서버에만 둔다(저장소가 public). 같은 글은 서버·기기에서 캐시해 다시 돈이 안 들게.
  // 아이폰은 <audio> 도 첫 재생을 누른 손 안에서 해야 하므로 한 개를 돌려 쓴다.
  var CLOUD_URL = '';
  var audio = null;
  var cloud = {
    id: 'cloud', label: 'Google Chirp 3 HD',
    ok: function () { return !!CLOUD_URL; },
    speak: function (text, o) {
      if (!audio) audio = new Audio();
      audio.onended = function () { o.onend && o.onend(); };
      audio.onerror = function () { o.onerror && o.onerror('audio'); };
      audio.src = CLOUD_URL + '?voice=' + encodeURIComponent(o.voice || 'ko-KR-Chirp3-HD-Aoede')
                + '&rate=' + (o.rate || 1) + '&text=' + encodeURIComponent(text);
      audio.play().catch(function (e) { o.onerror && o.onerror(e && e.name); });
    },
    stop: function () { if (audio) { audio.pause(); audio.removeAttribute('src'); } }
  };

  // ── 6. 읽기 진행 ───────────────────────────────────────────────
  var P = { state: 'idle', root: null, blocks: [], bi: 0, ci: 0, parts: [], token: 0, timer: 0, opts: {} };
  var listeners = [];

  function setting(k, def) { try { return localStorage.getItem('lawmj_tts_' + k) || def; } catch (e) { return def; } }
  function engine() { return (setting('engine', 'device') === 'cloud' && cloud.ok()) ? cloud : device; }

  function mark(on) {
    var b = P.blocks[P.bi];
    if (b && b.classList) b.classList[on ? 'add' : 'remove']('q-tts-now');
  }

  function follow(el) {
    if (!el || !el.getBoundingClientRect) return;
    var r = el.getBoundingClientRect(), top = 70, bottom = innerHeight - 80;
    if (r.top < top || r.bottom > bottom) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  // 화면 위쪽(고정 띠 바로 아래)에 걸친 첫 줄부터
  function firstInView(blocks) {
    var bar = document.querySelector('.q-topbar'), top = bar ? bar.getBoundingClientRect().bottom : 0;
    for (var i = 0; i < blocks.length; i++) if (blocks[i].getBoundingClientRect().bottom > top + 8) return i;
    return 0;
  }

  function setState(s) { P.state = s; NoteTTS.emit(); }

  function speakNext() {
    var tok = ++P.token;
    // 화면이 바뀌어(다른 단원·카드) 줄이 떨어져 나갔으면 멈춘다
    if (!P.root || !P.root.isConnected) return stop();
    if (P.blocks[P.bi] && !P.blocks[P.bi].isConnected) return stop();
    while (P.bi < P.blocks.length && P.ci >= P.parts.length) {
      mark(false);
      P.bi++; P.ci = 0;
      var b = P.blocks[P.bi];
      if (!b) break;
      if (!b.isConnected) return stop();
      P.parts = chunks(normalize(textOf(b)));
    }
    if (P.bi >= P.blocks.length) {
      var fin = P.opts.onFinish;
      stop();
      if (fin) fin();
      return;
    }
    mark(true);
    if (P.ci === 0) follow(P.blocks[P.bi]);
    engine().speak(P.parts[P.ci], {
      rate: +setting('rate', '1'), voice: setting('voice', ''),
      onend: function () { if (tok !== P.token || P.state !== 'playing') return; P.ci++; speakNext(); },
      onerror: function (err) {
        if (tok !== P.token || P.state !== 'playing') return;
        if (err === 'interrupted' || err === 'canceled') return;
        P.ci++; speakNext();                     // 한 조각이 실패해도 다음으로
      }
    });
  }

  function start(root, opts) {
    opts = opts || {};
    var eng = engine();
    if (!eng.ok()) { setState('unsupported'); return false; }
    var blocks = blocksOf(root);
    if (!blocks.length) return false;
    stopQuiet();
    P.root = root; P.blocks = blocks; P.opts = opts;
    P.bi = opts.from === 'start' ? 0 : firstInView(blocks);
    P.ci = 0;
    P.parts = chunks(normalize(textOf(blocks[P.bi])));
    P.state = 'playing';
    speakNext();                                   // ⚠ 아이폰: 누른 손 안에서 바로
    clearInterval(P.timer);
    // 다른 단원·카드로 넘어가 화면 줄이 갈리면 읽던 조각 끝을 기다리지 않고 바로 멈춘다
    P.timer = setInterval(function () {
      var b = P.blocks[P.bi];
      if ((P.root && !P.root.isConnected) || (b && !b.isConnected)) stop();
    }, 500);
    NoteTTS.emit();
    return true;
  }

  function pause() {
    if (P.state !== 'playing') return;
    P.token++; engine().stop();
    setState('paused');
  }
  function resume() {
    if (P.state !== 'paused') return;
    if (!P.root || !P.root.isConnected) return stop();
    P.state = 'playing';
    P.ci = Math.min(P.ci, Math.max(0, P.parts.length - 1));
    speakNext();
    NoteTTS.emit();
  }
  function stopQuiet() {
    P.token++;
    mark(false);
    clearInterval(P.timer);
    try { device.stop(); cloud.stop(); } catch (e) {}
    P.root = null; P.blocks = []; P.bi = 0; P.ci = 0; P.parts = [];
  }
  function stop() {
    var was = P.state;
    stopQuiet();
    P.state = 'idle';
    if (was !== 'idle') NoteTTS.emit();
  }
  function toggle(root, opts) {
    if (P.state === 'playing') return pause();
    if (P.state === 'paused' && P.root === root && root && root.isConnected) return resume();
    return start(root, opts);
  }

  var NoteTTS = {
    normalize: normalize, chunks: chunks, sino: sino, textOf: textOf, blocksOf: blocksOf,
    engines: { device: device, cloud: cloud },
    start: start, pause: pause, resume: resume, stop: stop, toggle: toggle,
    get state() { return P.state; },
    supported: function () { return engine().ok(); },
    voices: function () { return device.voices(); },
    currentVoice: function () { var v = device.voice(setting('voice', '')); return v ? v.voiceURI : ''; },
    on: function (f) { listeners.push(f); },
    emit: function () { listeners.forEach(function (f) { try { f(P.state); } catch (e) {} }); }
  };

  // 앱을 내리거나 화면을 끄면 기기 음성이 끊긴다 — 상태도 「멈춤」으로 맞춘다(다시 누르면 그 줄부터)
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', function () { if (document.hidden && P.state === 'playing') pause(); });
  }

  if (typeof window !== 'undefined') window.NoteTTS = NoteTTS;
  if (typeof module !== 'undefined') module.exports = NoteTTS;
})();
