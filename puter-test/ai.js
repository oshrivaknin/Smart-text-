/*! SMART TEXT — optional AI layer through Puter.js (User-Pays: each user's own free allowance).
   Never required: the local engines always answer first; AI output is checked against the original text
   (verbatim only — nothing invented, nothing dropped). On quota end / error / timeout → local result stays. */
(function (root) {
  'use strict';
  const SRC = 'https://js.puter.com/v2/', MODELS = ['google/gemini-2.5-flash', 'openai/gpt-5.4-mini', 'openai/gpt-5.4-nano'], MKEY = 'smarttext.ai.model', MODEL = MODELS[0], KEY = 'smarttext.ai', QKEY = 'smarttext.ai.quota';
  let loadP = null;
  const st = { on: (() => { try { return localStorage.getItem(KEY) !== 'off'; } catch (e) { return true; } })() };
  const quotaOut = () => { try { const t = +localStorage.getItem(QKEY) || 0; return Date.now() - t < 6 * 3600e3; } catch (e) { return false; } };
  const setQuotaOut = () => { try { localStorage.setItem(QKEY, String(Date.now())); } catch (e) { } };
  function load() {
    if (root.puter) return Promise.resolve(root.puter);
    if (!loadP) loadP = new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = SRC; s.async = true;
      const t = setTimeout(() => no(new Error('timeout')), 12000);
      s.onload = () => { clearTimeout(t); root.puter ? ok(root.puter) : no(new Error('no puter')); };
      s.onerror = () => { clearTimeout(t); loadP = null; no(new Error('offline')); };
      document.head.appendChild(s);
    });
    return loadP;
  }
  const isQuota = e => { const s = (e && (e.status || e.code || '')) + ' ' + (() => { try { return JSON.stringify(e) + ' ' + (e && e.message); } catch (x) { return String(e); } })(); return /402|insufficient|funds|quota|allowance|credit/i.test(s); };
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
  async function guard(fn, ms) {
    if (!st.on) throw Object.assign(new Error('off'), { off: true });
    if (quotaOut()) throw Object.assign(new Error('quota'), { quota: true });
    const p = await load();
    await ensureAuth(p);
    try { return await withTimeout(fn(p), ms); }
    catch (e) { if (isQuota(e)) { setQuotaOut(); throw Object.assign(new Error('quota'), { quota: true }); } throw e; }
  }
  const text = r => r == null ? '' : typeof r === 'string' ? r : r.message ? (typeof r.message.content === 'string' ? r.message.content : Array.isArray(r.message.content) ? r.message.content.map(x => x.text || '').join('') : '') : (r.text || String(r));
  function json(s) { s = String(s || '').replace(/```(?:json)?/g, ''); const a = s.search(/[\[{]/), b = Math.max(s.lastIndexOf(']'), s.lastIndexOf('}')); if (a < 0 || b < a) throw new Error('no json'); return JSON.parse(s.slice(a, b + 1)); }
  // stronger model first; if it is not available on this account, fall back to the light one (remembered on this device)
  // returns {text, model}; stronger model first, falls back if a model is not available on this account (remembered on this device)
  const chatX = (prompt, ms, only) => guard(async p => {
    if (only) return { text: text(await p.ai.chat(prompt, { model: only })), model: only };
    let first = 0; try { first = Math.max(0, MODELS.indexOf(localStorage.getItem(MKEY))); } catch (e) { }
    let last;
    for (let i = first; i < MODELS.length; i++) {
      try { const r = text(await p.ai.chat(prompt, { model: MODELS[i] })); if (r) { try { localStorage.setItem(MKEY, MODELS[i]); } catch (e) { } return { text: r, model: MODELS[i] }; } }
      catch (e) { if (isQuota(e)) throw e; last = e; }
    }
    throw last || new Error('no answer');
  }, ms || 25000);
  const chatT = (prompt, ms, only) => chatX(prompt, ms, only).then(r => r.text);

  // ---------- verbatim check helpers ----------
  const norm = s => String(s).replace(/[֑-ׇ]/g, '').replace(/[״"]/g, '"').replace(/[׳']/g, "'").replace(/\s+/g, ' ').trim();
  const words = s => (String(s).match(/[\p{L}\p{N}][\p{L}\p{N}'"״׳.\-]*/gu) || []).map(w => w.replace(/[.\-]+$/, ''));

  // ---------- table ----------
  async function table(src, cols) {
    const fixed = !!cols;
    const prompt = `אתה מסדר הודעות לטבלה. החזר JSON בלבד, בלי הסבר.\n` +
      (fixed ? `פורמט: {"rows":[{${cols.map(c => `"${c.id}":""`).join(',')}}]}\nמשמעות העמודות: ${cols.map(c => `${c.id}=${c.title}`).join(', ')}.\n` +
        `כללים: שורה אחת לכל פריט/מוצר. order=מספר הזמנה/פק"ע (מופיע בכל השורות). sku=מק"ט/קוד פריט (רק המספר). item=שם המוצר בלבד. qty=כמות כללית (מספר). roll=כמות בגליל (מספר). size=מידות כולל ליבה. color=צבע/פנטון (פנטון ומספר, רקע + צבע, מילות צבע כמו לבן/לבנות/צהוב/חלקות). paper=סוג נייר/חומר (כרומו, PP/פיפי לבן או כסף, נייר, נייר כסף, נייר זוהר, ויניל/וניל, PVC, גלם כסף). glue=סוג דבק (R39, P77, P23, אקרילי, דבק חזק, ניתן להסרה). אם אין מוצר אלא רק חומר — item ריק והחומר ב-paper. demand=דרישות הלקוח (דחוף, להיום, חייב, לקדם, מדבקות כמות...). notes=הערות חשובות (טעות, תלונה, אישור, סכין...). review=כל מה שלא ברור. ` +
        `דרישה/הערה כללית שחלה על כל הפריטים — העתק לכל שורה. "שניהם"/"בהתאמה" — חלק לפי הסדר.\n`
        : `פורמט: {"columns":[{"id":"c1","title":"..."}],"rows":[{"c1":"..."}]}\nבחר עמודות מתאימות לתוכן (למשל פריט, כמות, תאריך, אחראי, הערות). שורה לכל פריט/משימה/רשומה.\n`) +
      `חובה: כל ערך מועתק מילה במילה מהטקסט — בלי לתרגם, בלי לתקן כתיב, בלי לשנות ניסוח ובלי להמציא. ערך ריק = "". השמט ברכות, שמות פנייה ונימוסים (שלום, בוקר טוב, תודה, שבת שלום...).\n\nהטקסט:\n"""\n${src}\n"""`;
    const t0 = Date.now(), r = json(await chatT(prompt, 30000));
    const columns = fixed ? cols.map(c => ({ id: c.id, title: c.title })) : (r.columns || []).filter(c => c && c.id).map(c => ({ id: String(c.id), title: String(c.title || c.id) }));
    const rawRows = Array.isArray(r) ? r : (r.rows || []);
    if (!rawRows.length || !columns.length) throw new Error('empty');
    // verify every value against the original (verbatim); drop anything not found
    const N = norm(src); let dropped = 0;
    const ok = v => { v = norm(v); return !v || N.includes(v); };
    const rows = rawRows.map(x => {
      const cells = {};
      for (const c of columns) {
        let v = x[c.id]; if (v == null) continue; v = Array.isArray(v) ? v.join(' · ') : String(v).trim(); if (!v) continue;
        if (c.id === 'types' && /^\d+$/.test(v)) { cells[c.id] = v; continue; }
        const parts = v.split(/\s*[·|;]\s*/).filter(Boolean), good = parts.filter(ok); dropped += parts.length - good.length;
        if (good.length) cells[c.id] = good.join(' · ');
      }
      if (fixed && (cells.item || cells.paper) && !cells.types) cells.types = '1';
      return { cells, source: '' };
    }).filter(x => Object.keys(x.cells).length);
    if (!rows.length) throw new Error('empty');
    // coverage: every word of the original (except greetings) must appear somewhere in the table
    let clean = src;
    if (root.SmartPrintProfile && SmartPrintProfile.greetMask) { const m = SmartPrintProfile.greetMask(src); clean = [...src.replace(/\r\n?/g, '\n')].map((ch, i) => m[i] ? ' ' : ch).join(''); }
    const inTable = new Set(rows.flatMap(x => Object.values(x.cells).flatMap(words)).map(w => norm(w)));
    const has = w => inTable.has(norm(w)) || [...inTable].some(t => t.length > 2 && (t.endsWith(norm(w)) || norm(w).endsWith(t)));
    const missing = [...new Set(words(clean).filter(w => /[\p{L}\d]{2,}/u.test(w) && !has(w)))];
    // purely glue words are fine to leave out; real content goes to "לבירור"
    const GLUE = new Set('את של עם על אל גם עוד רק זה זאת לי לנו יש אני אנחנו הוא היא הם אם או כי אז כן לא ממש מאוד the a an of to and or for in on is it i we you'.split(' '));
    const real = missing.filter(w => !GLUE.has(w.toLowerCase()) && !GLUE.has(w.replace(/^[ובלהשמכ]/, '')));
    if (real.length) {
      let rc = columns.find(c => c.id === 'review'); if (!rc) { rc = { id: 'review', title: 'לבירור' }; columns.push(rc); }
      rows[0].cells.review = [rows[0].cells.review, real.join(' ')].filter(Boolean).join(' · ');
    }
    const used = columns.filter(c => rows.some(x => x.cells[c.id]));
    return { columns: used, rows, stats: { ms: Date.now() - t0, dropped, missing: real.length } };
  }

  // ---------- proofreading: the model returns the corrected text; the code compares and marks what changed ----------
  const NK = w => String(w).replace(/[֑-ׇ]/g, '').replace(/[״"]/g, '"').replace(/[׳']/g, "'").toLowerCase();
  function toks(str) { const out = []; const re = /[\p{L}\p{N}][\p{L}\p{N}'"״׳\-]*/gu; let m; while ((m = re.exec(str))) { const w = m[0].replace(/[\-'"״׳]+$/, ''); out.push({ w, s: m.index, e: m.index + w.length, k: NK(w) }); } return out; }
  function lev(a, b) { const m = a.length, n = b.length; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; }
  // word alignment (LCS) between the original and the corrected text → pairs of (original word, corrected word)
  function align(A, B) {
    const n = A.length, m = B.length, W = m + 1, dp = new Uint16Array((n + 1) * W);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i * W + j] = A[i].k === B[j].k ? dp[(i + 1) * W + j + 1] + 1 : Math.max(dp[(i + 1) * W + j], dp[i * W + j + 1]);
    const pairs = [], gaps = []; let i = 0, j = 0, gi = 0, gj = 0;
    const flush = () => { const a = A.slice(gi, i), b = B.slice(gj, j); if (a.length || b.length) { if (a.length === b.length) a.forEach((x, t) => pairs.push([x, b[t]])); else gaps.push([a, b]); } };
    while (i < n && j < m) {
      if (A[i].k === B[j].k) { flush(); i++; j++; gi = i; gj = j; }
      else if (dp[(i + 1) * W + j] >= dp[i * W + j + 1]) i++; else j++;
    }
    i = n; j = m; flush();
    return { pairs, gaps, same: dp[0] };
  }
  function extract(raw) {
    const t = String(raw || '');
    let m = /<תיקון>\s*([\s\S]*?)\s*<\/תיקון>/.exec(t) || /<fixed>\s*([\s\S]*?)\s*<\/fixed>/i.exec(t);
    if (m) return m[1];
    m = /<תיקון>\s*([\s\S]*)$/.exec(t); if (m) return m[1].replace(/<רשימה>[\s\S]*$/, '');
    try { const j = json(t); if (j && typeof j.corrected === 'string') return j.corrected; } catch (e) { }
    return null;
  }
  const PROMPT = src => `אתה מגיה מקצועי לעברית ולאנגלית. המשימה: לתקן רק שגיאות כתיב בטקסט שבין <מקור> ל-</מקור>.\n` +
    `קרא כל משפט בשלמותו והבן את משמעותו. בדוק כל מילה — גם מילה שקיימת במילון — האם היא המילה שהכותב התכוון אליה בהקשר של המשפט.\n` +
    `תקן: אות חסרה, אות מיותרת, אות שגויה (כולל אותיות שנשמעות דומה: א/ה/ע, ט/ת, כ/ח/ק, ס/ש, ב/ו), אותיות הפוכות, אות סופית שגויה.\n` +
    `אל תשנה: ניסוח, סדר מילים, פיסוק, שורות, סגנון, מילים נרדפות, שמות, מותגים, מספרים, קודים ומק"טים. אל תוסיף ואל תמחק מילים. כתיב מלא וכתיב חסר תקניים — השאר כמו שהם.\n` +
    `אם יש שתי אפשרויות תיקון (למשל זכר/נקבה), בחר לפי ההקשר; אם אין הקשר — בחר את הצורה הקרובה ביותר למה שנכתב.\n` +
    `ענה בדיוק בפורמט הזה, בלי שום דבר נוסף:\n<תיקון>\nהטקסט המלא אחרי התיקון, שורה בשורה כמו המקור\n</תיקון>\n<רשימה>\nמילה שגויה → מילה מתוקנת (שורה לכל תיקון, או «אין»)\n</רשימה>\n\n<מקור>\n${src}\n</מקור>`;
  function chunks(src, max) { const out = []; let a = 0; while (a < src.length) { let b = Math.min(src.length, a + max); if (b < src.length) { const nl = src.lastIndexOf('\n', b); const dot = src.lastIndexOf('. ', b); const cut = Math.max(nl > a + max / 2 ? nl : -1, dot > a + max / 2 ? dot + 1 : -1); if (cut > a) b = cut; } out.push({ s: a, t: src.slice(a, b) }); a = b; } return out; }
  // returns hits [{w, fix, s, e, occ}]; SmartAI.lastDebug holds what was sent, the raw answer and every accepted / rejected change
  async function spell(src, opt) {
    const dbg = { at: new Date().toISOString(), parts: [], accepted: [], rejected: [] }; SmartAI.lastDebug = dbg;
    const parts = chunks(src, 2500), hits = [];
    await Promise.all(parts.map(async (pc, pi) => {
      const prompt = PROMPT(pc.t), d = { sent: prompt, model: '', raw: '', corrected: null, error: '' }; dbg.parts[pi] = d;
      try { const r = await chatX(prompt, 40000, opt && opt.model); d.raw = r.text; d.model = r.model; }
      catch (e) { d.error = e.quota ? 'quota' : (e.message || String(e)); throw e; }
      const fixed = extract(d.raw); d.corrected = fixed;
      if (fixed == null) { d.error = 'לא התקבל טקסט מתוקן בפורמט הנדרש'; throw new Error('bad response'); }
      const A = toks(pc.t), B = toks(fixed), al = align(A, B);
      if (A.length && al.same < A.length * 0.6) { d.error = 'ה-AI שכתב את הטקסט במקום לתקן כתיב — התשובה נדחתה'; throw new Error('rewrite'); }
      for (const [a, b] of al.gaps) dbg.rejected.push({ w: a.map(x => x.w).join(' '), fix: b.map(x => x.w).join(' '), why: 'שינוי במספר המילים (לא תיקון כתיב)' });
      for (const [a, b] of al.pairs) {
        if (a.k === b.k) continue;
        const dist = lev(a.k, b.k), lim = Math.max(2, Math.ceil(a.k.length / 3));
        if (/\d/.test(a.w)) { dbg.rejected.push({ w: a.w, fix: b.w, why: 'מכיל ספרות (קוד/מק"ט)' }); continue; }
        if (dist > lim) { dbg.rejected.push({ w: a.w, fix: b.w, why: `שינוי גדול מדי (${dist} אותיות) — כנראה החלפת מילה ולא כתיב` }); continue; }
        if (opt && opt.protect && opt.protect(a.w)) { dbg.rejected.push({ w: a.w, fix: b.w, why: 'מילה מוגנת (שם / מותג / מילון אישי)' }); continue; }
        const h = { w: a.w, fix: b.w, s: pc.s + a.s, e: pc.s + a.e }; hits.push(h); dbg.accepted.push({ w: a.w, fix: b.w });
      }
    }));
    hits.sort((x, y) => x.s - y.s);
    for (const h of hits) { let n = 0; for (const t of toks(src)) { if (t.s === h.s) break; if (t.w === h.w) n++; } h.occ = n; }
    return hits;
  }

  // ---------- OCR ----------
  async function ocr(file) {
    return guard(async p => {
      let r;
      try { r = await p.ai.img2txt(file); }
      catch (e) { if (isQuota(e)) throw e; const url = await new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(file); }); r = await p.ai.img2txt(url); }
      return typeof r === 'string' ? r : (r && (r.text || r.message)) || '';
    }, 30000);
  }

  // sign-in only when an AI action needs it; Puter keeps the session on this device for next time
  let authP = null;
  async function ensureAuth(p) {
    let ok = false; try { ok = await p.auth.isSignedIn(); } catch (e) { }
    if (ok) return;
    if (!authP) authP = p.auth.signIn().catch(() => null).finally(() => { authP = null; });
    await authP;
    try { ok = await p.auth.isSignedIn(); } catch (e) { }
    if (!ok) throw Object.assign(new Error('auth'), { auth: true });
  }
  function setOn(v) { st.on = !!v; try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch (e) { } }
  
  root.SmartAI = { get on() { return st.on; }, setOn, load, table, spell, ocr, lastDebug: null, _align: align, _extract: extract, _toks: toks, setModels: m => { MODELS.splice(0, MODELS.length, ...m); try { localStorage.removeItem(MKEY); } catch (e) { } }, quotaOut, clearQuota: () => { try { localStorage.removeItem(QKEY); } catch (e) { } }, model: MODEL };
})(typeof self !== 'undefined' ? self : this);
