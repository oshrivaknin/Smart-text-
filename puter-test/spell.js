/*! SMART TEXT spell checker v2 — offline dictionary + edit distance, letter-level diagnosis, high-precision flagging. No AI. MIT */
(function (root) {
  'use strict';
  const D = {}; // lang -> { rank: Map(word -> rank), del: Map(deleteKey -> [words]) }
  const HE = /[א-ת]/, TOFINAL = { 'כ': 'ך', 'מ': 'ם', 'נ': 'ן', 'פ': 'ף', 'צ': 'ץ' }, FROMFINAL = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };
  const langOf = w => HE.test(w) ? 'he' : /^[a-z']+$/i.test(w) ? 'en' : null;
  const norm = (w, l) => (l === 'en' ? w.toLowerCase() : w.replace(/[֑-ׇ]/g, '')).replace(/[׳’]/g, "'").replace(/״/g, '"');
  let USER = new Set(); // personal dictionary (saved on the device by the app)
  // common brands / product names that are never spelling mistakes
  const PLACES = 'ירושלים תל אביב חיפה באר שבע אשדוד אשקלון נתניה חולון בת ים רמת גן גבעתיים פתח תקווה ראשון לציון רחובות הרצליה כפר סבא רעננה הוד השרון מודיעין בני ברק רמלה לוד נהריה עכו צפת טבריה כנרת עפולה נצרת כרמיאל קריית שמונה אילת דימונה ערד בית שמש בית שאן קיסריה זכרון יעקב חדרה עתלית יבנה גדרה קריית גת קריית מלאכי שדרות אופקים נתיבות יקנעם טירת הכרמל אור יהודה יהוד אריאל מעלה אדומים גליל גולן נגב ערבה כרמל שרון שפלה'.split(' ');
  const BRANDS = new Set(('nike adidas puma reebok samsung apple google microsoft amazon facebook instagram whatsapp tiktok youtube netflix spotify android iphone ipad macbook xiaomi huawei lenovo asus acer dell sony lg panasonic philips bosch siemens ikea zara shein aliexpress ebay paypal visa mastercard toyota mazda hyundai kia honda nissan bmw mercedes audi tesla volkswagen skoda renault peugeot fiat ford chevrolet coca cola pepsi nestle osem strauss tnuva elite intel amd nvidia logitech canon nikon gopro dyson nespresso delonghi kenwood braun gillette colgate nivea dove loreal ' +
    'כרומו פיפי ויניל וניל אקרילי טרנספר פנטון מקט פקע ליבה גליל גלילים pp pvc pms ' +
    'נייקי אדידס פומה סמסונג אפל גוגל מיקרוסופט אמזון פייסבוק אינסטגרם וואטסאפ טיקטוק יוטיוב נטפליקס ספוטיפיי אנדרואיד אייפון אייפד שיאומי הואווי לנובו אסוס דל סוני פיליפס בוש סימנס איקאה זארה שיין אליאקספרס פייפאל ויזה טויוטה מאזדה יונדאי קיה הונדה ניסאן מרצדס אאודי טסלה פולקסווגן סקודה רנו פיג׳ו פיאט פורד שברולט קוקה קולה פפסי נסטלה אסם שטראוס תנובה עלית אינטל לוגיטק קנון ניקון דייסון נספרסו קנווד בראון ג׳ילט קולגייט ניוואה דאב לוריאל סלקום פרטנר הוט יס בזק פלאפון גולן שופרסל רמי לוי ויקטורי יוחננוף אושר עד').split(' '));
  function dict(l) {
    if (D[l]) return D[l];
    const words = ((root.SMARTTEXT_WORDS || {})[l] || '').split(' ').filter(Boolean), rank = new Map(), del = new Map();
    words.forEach((w, i) => {
      if (!rank.has(w)) rank.set(w, i);
      if (w.length < 3 || i > 30000) return;
      for (let k = 0; k < w.length; k++) { const key = w.slice(0, k) + w.slice(k + 1); const a = del.get(key); if (a) { if (a.length < 40) a.push(w); } else del.set(key, [w]); }
    });
    return (D[l] = { rank, del });
  }
  const PREF = /^(?:וכש|ושה|וש|וה|וב|ול|ומ|וכ|כש|שה|שב|של|שמ|ה|ו|ב|ל|מ|ש|כ)/;
  function known(w, l) {
    if (USER.has(w)) return true;
    const d = dict(l); if (d.rank.has(w)) return true;
    if (l === 'he') {
      const p = PREF.exec(w);
      if (p && w.length - p[0].length >= 3) { const rest = w.slice(p[0].length); if (d.rank.has(rest) || d.rank.has('ה' + rest) || USER.has(rest)) return true; }
      if (/^[ובלמהשכ]{1,3}-/.test(w)) return true;
    } else if (/'s$/.test(w) && d.rank.has(w.slice(0, -2))) return true;
    return false;
  }
  function dist(a, b) { // Damerau–Levenshtein (optimal string alignment)
    const m = a.length, n = b.length, d = [];
    for (let i = 0; i <= m; i++) d[i] = [i];
    for (let j = 0; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[m][n];
  }
  // exact letter-level difference between the written word and the correction
  function diff(a, b) {
    const A = a.toLowerCase(), B = b.toLowerCase();
    if (A === B) return [];
    let s = 0; while (s < A.length && s < B.length && A[s] === B[s]) s++;
    let ea = A.length, eb = B.length; while (ea > s && eb > s && A[ea - 1] === B[eb - 1]) { ea--; eb--; }
    const la = ea - s, lb = eb - s;
    if (la === 1 && lb === 1) return [{ type: 'sub', i: s, from: a[s], to: b[s] }];
    if (la === 0 && lb === 1) return [{ type: 'ins', i: s, to: b[s] }];
    if (la === 1 && lb === 0) return [{ type: 'del', i: s, from: a[s] }];
    if (la === 2 && lb === 2 && A[s] === B[s + 1] && A[s + 1] === B[s]) return [{ type: 'swap', i: s, from: a.slice(s, s + 2), to: b.slice(s, s + 2) }];
    return [{ type: 'span', i: s, n: la, from: a.slice(s, ea), to: b.slice(s, eb) }];
  }
  // letters people (and OCR) commonly confuse: sound-alike, look-alike, regular/final form, English vowels
  const SIM = [['כך', 8], ['מם', 8], ['נן', 8], ['פף', 8], ['צץ', 8], ['אהע', 6], ['בו', 6], ['כחק', 6], ['טת', 6], ['סשצ', 4], ['וי', 4], ['דר', 4], ['החת', 3], ['בכ', 3], ['גנ', 3], ['זן', 3], ['םס', 3],
    ['aeiouy', 2], ['csk', 4], ['fv', 3], ['mn', 3], ['bp', 3], ['dt', 3], ['gj', 3]];
  const simPair = (a, b) => { a = (a || '').toLowerCase(); b = (b || '').toLowerCase(); for (const [g, v] of SIM) if (g.includes(a) && g.includes(b)) return v; return 0; };
  function candidates(w, l) {
    const d = dict(l), cand = new Set();
    const keys = [w]; for (let k = 0; k < w.length; k++) keys.push(w.slice(0, k) + w.slice(k + 1));
    for (const key of keys) { if (d.rank.has(key)) cand.add(key); const a = d.del.get(key); if (a) a.forEach(x => cand.add(x)); }
    if (l === 'he') { // final-letter fixes: שלומ → שלום, ם in the middle → מ
      const last = w[w.length - 1]; if (TOFINAL[last]) cand.add(w.slice(0, -1) + TOFINAL[last]);
      const mid = w.slice(0, -1).replace(/[ךםןףץ]/g, c => FROMFINAL[c]) + w[w.length - 1]; if (mid !== w) cand.add(mid);
    }
    const lastFinal = l === 'he' && /[ךםןףץ]$/.test(w);
    const score = x => { const op = diff(w, x.c)[0] || {}; const pr = op.type === 'sub' ? simPair(op.from, op.to) : 0;
      return 0.5 * Math.log2(x.r + 2) - (x.c[0] === w[0] ? 2 : 0) - (x.c[x.c.length - 1] === w[w.length - 1] ? (lastFinal ? 5 : 2) : 0)
        - (x.c.length === w.length - 1 && /(.)\1/.test(w) && !/(.)\1/.test(x.c) ? 9 : 0) - pr; };
    return [...cand].filter(c => c !== w && d.rank.has(c)).map(c => ({ c, dd: dist(w, c), r: d.rank.get(c) })).filter(x => x.dd <= 2).map(x => Object.assign(x, { sc: score(x) })).sort((a, b) => a.dd - b.dd || a.sc - b.sc);
  }
  function suggest(word, max = 5) {
    const l = langOf(word); if (!l) return [];
    const w = norm(word, l); let out = candidates(w, l).slice(0, max).map(x => x.c);
    if (l === 'he' && out.length < max) { const p = PREF.exec(w); if (p && w.length - p[0].length >= 3) out = out.concat(candidates(w.slice(p[0].length), l).slice(0, max).map(x => p[0] + x.c)); }
    if (l === 'en' && /^[A-Z]/.test(word)) out = out.map(x => x[0].toUpperCase() + x.slice(1));
    return [...new Set(out)].slice(0, max);
  }
  // things that are never spelling mistakes
  function skip(word, ctx, anyLength) {
    const l = langOf(word); if (!l) return true;
    if (/\d/.test(word) || /["'״׳]/.test(word.slice(1, -1)) || /[-_./@#]/.test(word)) return true; // codes, acronyms (מק"ט), SKUs
    const w = norm(word, l);
    if (w.length < 3 && !anyLength && !(l === 'he' && w.length === 2 && /[כמנצ]$/.test(w))) return true; // short words — except a 2-letter Hebrew word missing its final letter (עמ → עם)
    if (l === 'en') {
      if (/^[A-Z0-9]{2,}$/.test(word) || /[a-z][A-Z]/.test(word)) return true; // ACRONYMS, iPhone, PayPal
      if (/^[A-Z]/.test(word) && ctx && !ctx.sentenceStart) return true; // a capitalised word mid-sentence: a name or brand
    }
    if (ctx && ctx.isName && ctx.isName(word)) return true;
    if (BRANDS.has(w) || BRANDS.has(w.replace(/^[ובלמהשכ]/, '')) || PLACES.includes(w) || PLACES.includes(w.replace(/^(?:וב|ול|ומ|וה|ב|ל|מ|ה|ו)/, ''))) return true;
    return false;
  }
  // full diagnosis. sure = high-confidence real misspelling (only these are marked in red)
  function check(word, ctx) {
    const l = langOf(word);
    if (skip(word, ctx)) return { ok: true };
    const w = norm(word, l);
    if (USER.has(w)) return { ok: true };
    const d = dict(l);
    let suspect = false;
    if (l === 'he' && (/[כמנצ]$/.test(w) || /[ךםןףץ]./.test(w))) suspect = true; // Hebrew never ends in כ/מ/נ/צ and never has a final letter in the middle
    else if (known(w, l)) {
      const r = d.rank.has(w) ? d.rank.get(w) : 0;
      if (l === 'he' || r < 15000 || USER.has(w)) return { ok: true }; // Hebrew: a dictionary word is never flagged
      const c0 = candidates(w, l).filter(x => x.dd === 1).sort((a, b) => a.r - b.r)[0];
      if (!c0 || c0.r > 1500 || c0.r * 10 > r) return { ok: true };
      suspect = true;
    }
    let cand = candidates(w, l), pre = '';
    if (l === 'he' && (!cand.length || cand[0].dd > 1)) { const p = PREF.exec(w); if (p && w.length - p[0].length >= 3) { const c2 = candidates(w.slice(p[0].length), l); if (c2.length && c2[0].dd === 1) { cand = c2; pre = p[0]; } } }
    const best = cand[0];
    const sugg = suggest(word);
    if (l === 'he' && /ו$/.test(w) && w.length >= 3) { // ו written instead of a final ן (זמו → זמן)
      const f = w.slice(0, -1) + 'ן'; if (d.rank.has(f) && d.rank.get(f) < 20000) return { ok: false, sure: true, fix: f, ops: diff(word, f), sugg: [...new Set([f, ...sugg])].slice(0, 5) };
    }
    if (!best || best.dd > 1) return { ok: false, sure: false, sugg }; // nothing close in the dictionary: a name/term — do not mark
    const target = pre + best.c;
    const finalFix = l === 'he' && (TOFINAL[w[w.length - 1]] || /[ךםןףץ]/.test(w.slice(0, -1)));
    let sure;
    if (l === 'he') { // Hebrew: red only with clear evidence (plain ו/י spelling variants are not errors)
      const op = diff(w, best.c)[0] || {}, rest = w.slice(pre.length);
      sure = finalFix || suspect ||
        (op.type === 'sub' && simPair(op.from, op.to) >= 3) ||
        (op.type === 'del' && (rest[op.i - pre.length] === rest[op.i - pre.length - 1] || rest[op.i - pre.length] === rest[op.i - pre.length + 1])) ||
        op.type === 'swap' ||
        // a missing / extra ו or י that makes a non-word, when the fix is a common word with no close rival (מיחדת → מיוחדת, ניפלאה → נפלאה)
        ((op.type === 'ins' || op.type === 'del') && /[וי]/.test(op.to || op.from || '') && !pre && best.r < 8000 && w.length >= 4 &&
          !cand.slice(1).some(x => { if (x.dd !== 1 || x.r >= best.r * 4) return false; const o = diff(w, x.c)[0] || {}; return (o.type === 'ins' || o.type === 'del') && /[וי]/.test(o.to || o.from || ''); })) ||
        (op.type === 'ins' && op.to === 'י' && /ם$/.test(w) && op.i === w.length - 1);
    } else sure = suspect || (w.length >= 4 ? best.r < 45000 : best.r < 3000);
    const fix = l === 'en' && /^[A-Z]/.test(word) ? target[0].toUpperCase() + target.slice(1) : target;
    return { ok: false, sure, fix, ops: diff(word, fix), sugg: [...new Set([fix, ...sugg])].slice(0, 5) };
  }
  const WORD = /[א-ת][א-ת'"״׳]*[א-ת]|[A-Za-z][A-Za-z']*[A-Za-z]|[א-ת]{1}|[A-Za-z0-9][A-Za-z0-9\-_.]*\d[A-Za-z0-9\-_.]*/g;
  // context rules: a real word that is wrong in its place (local, no AI). Kept narrow so correct text is never marked.
  const PASTM = 'אמר|הלך|הביא|קנה|נתן|לקח|שאל|ביקש|חזר|יצא|בא|הסיע|צעק|כעס|צחק|עבד|קרא|הכין|סיפר|התקשר|שלח|ראה|אוהב|עובד|הולך|אומר|נוסע|רוצה|מבקש|יודע|חושב';
  const CTX = [
    { w: 'הבא', fix: 'אבא', next: new RegExp(`^(?:${PASTM}|שלי|ואמא|והמא)$`) },
    { w: 'והבא', fix: 'ואבא', next: new RegExp(`^(?:${PASTM}|הלכו|אמרו|נסעו|באו|שלי)$`) },
    { w: 'והבא', fix: 'ואבא', prev: /^(?:אמא|המא|ה?אימא)$/ },
    { w: 'והמא', fix: 'ואמא', prev: /^(?:אבא|הבא)$/ },
    { w: 'להבא', fix: 'לאבא', next: /^(?:שלי)$/ },
    { w: 'הימא', fix: 'אמא' }
  ];
  function contextFix(w, next, prev) {
    for (const c of CTX) if (w === c.w && (!c.next || c.next.test(next || '')) && (!c.prev || c.prev.test(prev || ''))) return { ok: false, sure: true, fix: c.fix, ops: diff(w, c.fix), sugg: [c.fix], ctx: true };
    return null;
  }
  function scan(text, opt) {
    const out = []; let m; WORD.lastIndex = 0;
    while ((m = WORD.exec(text))) {
      const before = text.slice(Math.max(0, m.index - 3), m.index);
      const nx = /^[\s,]*([\p{L}]+)/u.exec(text.slice(m.index + m[0].length)), pv = /([\p{L}]+)[\s,]*$/u.exec(text.slice(Math.max(0, m.index - 30), m.index)), cf = contextFix(m[0], nx && nx[1], pv && pv[1]);
      if (cf) { out.push(Object.assign({ s: m.index, e: m.index + m[0].length, w: m[0] }, cf)); continue; }
      const r = check(m[0], { sentenceStart: m.index === 0 || /[.!?\n]\s*$/.test(before) || /^\s*$/.test(text.slice(0, m.index)), isName: opt && opt.isName });
      if (!r.ok) out.push(Object.assign({ s: m.index, e: m.index + m[0].length, w: m[0] }, r));
    }
    return out;
  }
  root.SmartSpell = { check, suggest, scan, diff, contextFix, isProtected: (w, ctx) => { const l = langOf(w); return skip(w, ctx || {}, true) || USER.has(norm(w, l)); }, ready: () => !!root.SMARTTEXT_WORDS, setUser: list => { USER = new Set(list || []); }, user: () => [...USER] };
})(typeof self !== 'undefined' ? self : this);
