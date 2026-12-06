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
  const chat = (prompt, ms, only) => guard(async p => {
    if (only) return text(await p.ai.chat(prompt, { model: only }));
    let first = 0; try { first = Math.max(0, MODELS.indexOf(localStorage.getItem(MKEY))); } catch (e) { }
    let last;
    for (let i = first; i < MODELS.length; i++) {
      try { const r = text(await p.ai.chat(prompt, { model: MODELS[i] })); if (r) { try { localStorage.setItem(MKEY, MODELS[i]); } catch (e) { } return r; } }
      catch (e) { if (isQuota(e)) throw e; last = e; }
    }
    throw last || new Error('no answer');
  }, ms || 25000);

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
    const t0 = Date.now(), r = json(await chat(prompt, 30000));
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

  // ---------- spelling: the model reads every sentence in context ----------
  // returns [{w, fix, s, e, occ}] — exact position in the text (the same word can be right in one sentence and wrong in another)
  function sentences(src) { const out = []; const re = /[^.!?\n]+[.!?]*/g; let m; while ((m = re.exec(src))) if (m[0].trim()) out.push({ t: m[0], s: m.index }); return out; }
  function spellPrompt(src) {
    const ss = sentences(src);
    return { ss, prompt: `אתה מגיה מקצועי לעברית ולאנגלית. לפניך משפטים ממוספרים. קרא כל משפט בשלמותו והבן את משמעותו, ואז בדוק כל מילה: האם היא כתובה נכון והאם היא המילה שהכותב התכוון אליה בהקשר הזה.\n` +
      `שגיאה היא גם מילה שקיימת במילון אבל לא מתאימה למשפט (למשל «בבוקר שתיתי כוס כפה» — צריך «קפה»; «הוא סגר את הדלת» — תקין). אותה מילה יכולה להיות תקינה במשפט אחד ושגויה באחר.\n` +
      `סוגי שגיאות: אותיות שנשמעות דומה (א/ה/ע, ט/ת, כ/ח/ק, ס/ש, ב/ו), אות סופית שגויה או אות סופית חסרה, אות חסרה או מיותרת, אותיות הפוכות.\n` +
      `אל תסמן: שמות אנשים ומקומות, מותגים, מק"טים, מספרים, קודים, קיצורים, מונחים מקצועיים, סלנג, פיסוק, סגנון, או מילה שתקינה גם בכתיב מלא וגם בכתיב חסר. אל תשנה ניסוח ואל תחליף מילה בנרדפת — רק תיקון כתיב של אותה מילה.\n` +
      `החזר JSON בלבד: [{"n":מספר המשפט,"w":"המילה בדיוק כפי שכתובה, כולל ו/ה/ב/ל/מ/ש בתחילתה","fix":"המילה המתוקנת"}]. אם אין שגיאות החזר [].\n\n` +
      ss.map((x, i) => `[${i + 1}] ${x.t.trim()}`).join('\n') };
  }
  function locate(src, ss, list) {
    const L = '\\p{L}\\p{N}', out = [];
    for (const x of list) {
      if (!x || !x.w || !x.fix) continue;
      const w = String(x.w).trim().replace(/^[\s"'«(]+|[\s"'»).,!?:;]+$/g, ''), fix = String(x.fix).trim().replace(/^[\s"'«(]+|[\s"'»).,!?:;]+$/g, '');
      if (!w || !fix || w === fix) continue;
      const re = new RegExp(`(?<![${L}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![${L}])`, 'gu');
      const sn = ss[(+x.n || 0) - 1];
      const all = [...src.matchAll(re)].map(m => m.index);
      let at = sn ? all.find(a => a >= sn.s && a < sn.s + sn.t.length) : undefined;
      if (at === undefined && all.length === 1) at = all[0];        // sentence number missing but the word is unique
      if (at === undefined || out.some(o => o.s === at)) continue;
      out.push({ w, fix, s: at, e: at + w.length, occ: all.indexOf(at) });
    }
    return out;
  }
  async function spell(src, opt) {
    const { ss, prompt } = spellPrompt(src);
    const r = json(await chat(prompt, 30000, opt && opt.model));
    return locate(src, ss, Array.isArray(r) ? r : r.errors || []);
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
  
  root.SmartAI = { get on() { return st.on; }, setOn, load, table, spell, spellPrompt, ocr, setModels: m => { MODELS.splice(0, MODELS.length, ...m); try { localStorage.removeItem(MKEY); } catch (e) { } }, quotaOut, clearQuota: () => { try { localStorage.removeItem(QKEY); } catch (e) { } }, model: MODEL };
})(typeof self !== 'undefined' ? self : this);
