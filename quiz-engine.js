/* quiz-engine.js — محرّك الأسئلة المشترك بين كل مواقع الأسئلة (نفس الملف بالحرف في كل ريبو).
   اللي بيختلف من موقع لموقع: questions.js (الأسئلة) + quiz.config.js (الاسم والهوية) + theme.css (الألوان والخط).
   من غير مكتبات. شكل البيانات المحفوظة على الجهاز زي النسخ القديمة بالظبط:
     kit:<id>            الإعدادات
     <id>:custom         أسئلة المستخدم    [{question, answers, correct}]
     <id>:mistakes       {معرّف السؤال: عدد مرات الغلط}
     <id>:stats          الإحصائيات
     <id>:leaderboard    [{name, score, correct, total, date}]
     <id>:playerName / soundEnabled / theme   (نصوص عادية مش JSON)
   والجديد: <id>:round (الجولة المفتوحة) و<id>:overrides (تعديلات على الأسئلة الأصلية). */
(function () {
  'use strict';
  var C = window.QUIZ_CONFIG || {}, ID = C.id || 'quiz', NS = ID + ':', KKEY = 'kit:' + ID;
  var app = document.getElementById('app');

  /* ================= التخزين ================= */
  var store = {
    raw: function (k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
    setRaw: function (k, v) { try { localStorage.setItem(k, v); return true; } catch (_) { return false; } },
    del: function (k) { try { localStorage.removeItem(k); } catch (_) {} },
    get: function (k, d) { try { var v = localStorage.getItem(NS + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
    set: function (k, v) {
      var ok = store.setRaw(NS + k, JSON.stringify(v));
      if (!ok && !store.warned) { store.warned = true; toast(T('مساحة التخزين مقفولة أو مليانة — تقدّمك مش هيتحفظ', 'Storage is full or blocked — progress will not be saved'), 'bad'); }
      return ok;
    }
  };
  // أقدم نسخة كانت بتحفظ من غير اسم الموقع: ننقل القيم مرة واحدة ومانمسحش الأصل
  ['leaderboard', 'playerName', 'soundEnabled', 'theme'].forEach(function (k) { if (store.raw(NS + k) === null && store.raw(k) !== null) store.setRaw(NS + k, store.raw(k)); });
  var obj = function (x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; };
  var arr = function (x) { return Array.isArray(x) ? x : []; };
  var num = function (x) { x = +x; return isFinite(x) ? x : 0; };

  /* ================= أدوات ================= */
  var vals = (function () { try { return obj(JSON.parse(store.raw(KKEY) || '{}')); } catch (_) { return {}; } })();
  var isAr = function () { return S('lang') !== 'en'; };
  function T(ar, en) { return isAr() ? ar : en; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function hash(s) { var h = 5381; s = String(s); for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); }
  function dayStr(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function clock(ms) { var s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); }
  function nQ(n) { return !isAr() ? n + (n === 1 ? ' question' : ' questions') : n === 1 ? 'سؤال واحد' : n === 2 ? 'سؤالين' : n % 100 >= 3 && n % 100 <= 10 ? n + ' أسئلة' : n + ' سؤال'; }
  var ICONS = {
    gear: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    sound: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/>',
    mute: '<path d="M4 9v6h4l5 4V5L8 9zM17 9.5l5 5M22 9.5l-5 5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M4 12.5l5 5L20 6.5"/>', flag: '<path d="M6 21V4M6 5h11l-2.5 4L17 13H6"/>',
    skip: '<path d="M5 5l8 7-8 7zM18 5v14"/>', clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>', half: '<path d="M4 6h16M4 12h16M4 18h16M3 20L21 4"/>',
    grid: '<path d="M3 5h8v4H3zM13 5h8v4h-8zM3 15h8v4H3zM13 15h8v4h-8z"/>', back: '<path d="M15 5l-7 7 7 7"/>', heart: '<path d="M12 20S4 14.5 4 9a4 4 0 0 1 8-1.5A4 4 0 0 1 20 9c0 5.5-8 11-8 11z"/>', keys: '<rect x="3" y="6" width="18" height="12" rx="1.5"/><path d="M7 10h.01M11 10h.01M15 10h.01M8 14h8"/>'
  };
  function ic(n) { return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[n] + '</svg>'; }
  function download(name, text, type) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function readFile(file, max, cb) {
    if (!file) return;
    if (file.size > max) return toast(T('الملف كبير زيادة', 'File is too large'), 'bad');
    var r = new FileReader(); r.onload = function () { cb(String(r.result)); }; r.onerror = function () { toast(T('مقدرتش أقرا الملف', 'Could not read the file'), 'bad'); }; r.readAsText(file);
  }
  var toastBox;
  function toast(msg, kind, action) {
    if (!toastBox) { toastBox = document.createElement('div'); toastBox.className = 'toasts'; toastBox.setAttribute('role', 'status'); document.body.appendChild(toastBox); }
    // لو فيه نافذة مفتوحة الرسالة لازم تبقى جواها علشان تبان فوقها
    var host = $$('dialog[open]').pop() || document.body; if (toastBox.parentNode !== host) host.appendChild(toastBox);
    var t = document.createElement('div'); t.className = 'toast ' + (kind || ''); t.textContent = msg;
    if (action) { var b = document.createElement('button'); b.type = 'button'; b.textContent = action.label; b.onclick = function () { t.remove(); action.run(); }; t.appendChild(b); }
    toastBox.appendChild(t); while (toastBox.children.length > 3) toastBox.firstChild.remove();
    setTimeout(function () { t.remove(); }, action ? 7000 : 4200);
  }
  function dialog(title, html, cls) {
    var d = document.createElement('dialog'); d.className = 'dlg ' + (cls || ''); d.setAttribute('aria-label', title);
    d.innerHTML = '<div class="dlg-h"><h2>' + esc(title) + '</h2><button type="button" class="icon-btn" data-close aria-label="' + T('قفل', 'Close') + '">' + ic('x') + '</button></div><div class="dlg-b">' + html + '</div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
    d.addEventListener('close', function () { if (toastBox && d.contains(toastBox)) document.body.appendChild(toastBox); d.remove(); });
    d.showModal(); return d;
  }
  function ask(text, okLabel, danger) {
    return new Promise(function (res) {
      var v = false, d = dialog(T('تأكيد', 'Confirm'), '<p>' + esc(text) + '</p><div class="row end"><button type="button" class="btn ghost" data-close>' + T('رجوع', 'Back') + '</button><button type="button" class="btn ' + (danger ? 'danger' : '') + '" data-ok>' + esc(okLabel) + '</button></div>', 'small');
      $('[data-ok]', d).onclick = function () { v = true; d.close(); };
      d.addEventListener('close', function () { res(v); });
    });
  }

  /* ================= الأسئلة ================= */
  var MAX = { q: 1000, a: 500, n: 6, list: 3000 };
  // كل المشاكل الشكلية في سؤال واحد — نفس الفحص للأسئلة الأصلية والمستوردة والمكتوبة باليد
  function problems(q) {
    var p = [];
    if (!q || typeof q !== 'object') return [T('مش سؤال', 'Not a question')];
    if (typeof q.question !== 'string' || !q.question.trim()) p.push(T('نص السؤال فاضي', 'Question text is empty'));
    else if (q.question.length > MAX.q) p.push(T('السؤال طويل زيادة', 'Question is too long'));
    if (!Array.isArray(q.answers) || q.answers.length < 2) p.push(T('محتاج اختيارين على الأقل', 'Needs at least two options'));
    else {
      if (q.answers.length > MAX.n) p.push(T('أكتر من 6 اختيارات', 'More than 6 options'));
      var n = q.answers.map(function (a) { return String(a == null ? '' : a).trim().toLowerCase(); });
      if (n.some(function (a) { return !a; })) p.push(T('فيه اختيار فاضي', 'An option is empty'));
      if (n.some(function (a, i) { return a && n.indexOf(a) !== i; })) p.push(T('فيه اختيارين زي بعض', 'Two options are the same'));
      if (n.some(function (a) { return a.length > MAX.a; })) p.push(T('فيه اختيار طويل زيادة', 'An option is too long'));
      if (!(typeof q.correct === 'number' && q.correct % 1 === 0 && q.correct >= 0 && q.correct < q.answers.length)) p.push(T('الإجابة الصحيحة مش من الاختيارات', 'The correct answer is not one of the options'));
    }
    return p;
  }
  // المعرّف = بصمة نص السؤال (زي القديم). was = النص القديم لو اتصلّح خطأ إملائي، علشان التقدّم المحفوظ يفضل مربوط
  function qid(q) { return q.id || hash(q.was || q.question); }
  function clean(q) {
    var o = { question: String(q.question).trim(), answers: q.answers.map(function (a) { return String(a).trim(); }), correct: q.correct };
    if (typeof q.explain === 'string' && q.explain.trim()) o.explain = q.explain.trim().slice(0, 2000);
    return o;
  }
  var SRC = typeof questions !== 'undefined' && Array.isArray(questions) ? questions : [], broken = [], BUILTIN = [], byId = {};
  SRC.forEach(function (q, i) {
    var p = problems(q); if (p.length) { broken.push({ n: i + 1, q: q, p: p }); return; }
    var c = clean(q); c._id = qid(q); if (q.off) c._held = String(q.off); if (byId[c._id]) { broken.push({ n: i + 1, q: q, p: [T('مكرر', 'Duplicate')] }); return; }
    byId[c._id] = c; BUILTIN.push(c);
  });
  if (broken.length && window.console) console.warn('[quiz] ' + broken.length + ' broken question(s) skipped', broken);
  var custom = arr(store.get('custom', [])).filter(function (q) { return !problems(q).length; }).map(clean);
  var overrides = obj(store.get('overrides', {}));
  Object.keys(overrides).forEach(function (k) { var o = overrides[k]; if (!o || (!o.off && problems(o).length)) delete overrides[k]; });

  function builtins(withOff) {
    return BUILTIN.map(function (q) {
      var o = overrides[q._id]; if (!o) return q._held && !withOff ? null : q; // off في questions.js = متوقف ومش بيظهر لحد ما يتعدّل
      if (o.off) return withOff ? Object.assign({}, q, { _off: true }) : null;
      return Object.assign(clean(o), { _id: q._id, _edited: true });
    }).filter(Boolean);
  }
  function customs() { var seen = {}; return custom.map(function (q, i) { return Object.assign({}, q, { _id: hash(q.question), _c: i }); }).filter(function (q) { if (byId[q._id] || seen[q._id]) return false; seen[q._id] = 1; return true; }); }
  function pool() { return builtins().concat(S('includeCustom') ? customs() : []); }

  var REF = /\b(both|[a-d]\s*(and|&|,|or)\s*[a-d]|option\s*[a-d]|[a-d]\s*only)\b|الإجابتان|الإجابتين|(^|\s)[أابجد]\s*و\s*[أابجد](?=\s|$|\.)/i;
  var PIN = /(all|none|neither|any|both)\s+(of\s+)?(the\s+)?(above|these|them|mentioned|options)|^(all|none)$|كل ما سبق|جميع ما سبق|جميع ما ذكر|كل ما ذكر|لا شيء مما سبق|ليس مما سبق|غير ذلك/i;
  var TF = /^(true|false|صح|خطأ|غلط|صحيح|yes|no|نعم|لا)$/i;
  // ترتيب عرض الاختيارات: قايمة بأماكنها الأصلية. الإجابة الصح بتتحدد دايمًا بالمكان الأصلي فمستحيل تتلخبط بالخلط
  function order(q) {
    var idx = q.answers.map(function (_, i) { return i; });
    if (!S('shuffleAnswers') || q.answers.some(function (a) { return REF.test(a); }) || q.answers.every(function (a) { return TF.test(a); })) return idx;
    var free = idx.filter(function (i) { return !PIN.test(q.answers[i]); }), sh = shuffle(free.slice()), k = 0;
    return idx.map(function (i) { return PIN.test(q.answers[i]) ? i : sh[k++]; });
  }
  var ltr = function (q) { return /[A-Za-z]/.test(q.question) && !/[؀-ۿ]/.test(q.question); };
  function letters(q) { return ltr(q) ? ['A', 'B', 'C', 'D', 'E', 'F'] : ['أ', 'ب', 'ج', 'د', 'هـ', 'و']; }

  /* ================= الإعدادات ================= */
  var SIZE_DEF = BUILTIN.length > 30 ? '20' : 'all';
  var COLORS = [['default', 'لون الموقع', 'Site color'], ['green', 'أخضر', 'Green'], ['purple', 'بنفسجي', 'Purple'], ['blue', 'أزرق', 'Blue'], ['orange', 'برتقالي', 'Orange'], ['pop', 'أحمر', 'Red'], ['pop1', 'ليموني', 'Lime'], ['pop2', 'وردي', 'Pink']];
  function schema() {
    var sizes = ['10', '15', '20', '30', '50'].filter(function (s) { return +s < pool().length || s === SIZE_DEF; }).map(function (s) { return [s, s]; }).concat([['all', T('كل الأسئلة', 'All')]]);
    return [
      { t: T('الجولة', 'Round'), items: [
        ['roundSize', 'select', T('عدد الأسئلة', 'Questions per round'), '', sizes],
        ['newFirst', 'toggle', T('ابدأ بالأسئلة اللي لسه ماتحلّتش', 'Unseen questions first')],
        ['shuffleAnswers', 'toggle', T('خلط ترتيب الإجابات', 'Shuffle options'), T('«كل ما سبق» وصح/غلط بيفضلوا مكانهم', '“All of the above” and True/False stay in place')],
        ['includeCustom', 'toggle', T('ضمّ «أسئلتي» للجولات', 'Include my questions')]
      ] },
      { t: T('التدريب', 'Practice'), items: [
        ['timerOn', 'toggle', T('مؤقّت لكل سؤال', 'Timer per question')],
        ['timerSec', 'range', T('وقت السؤال', 'Seconds per question'), '', [10, 90, 5], 'timerOn'],
        ['timeBonus', 'toggle', T('نقاط زيادة للسرعة', 'Speed bonus'), T('لحد +5 نقط لو جاوبت بسرعة', 'Up to +5 points'), null, 'timerOn'],
        ['tick', 'toggle', T('تكتكة آخر 5 ثواني', 'Tick in the last 5 seconds'), '', null, 'timerOn'],
        ['hearts', 'select', T('المحاولات', 'Lives'), T('الجولة تنتهي لما تخلص', 'The round ends when they run out'), [['0', T('بلا حد', 'Unlimited')], ['3', T('3 أخطاء', '3 mistakes')], ['5', T('5 أخطاء', '5 mistakes')]]],
        ['lifelines', 'toggle', T('وسائل المساعدة', 'Lifelines'), T('حذف إجابتين، تخطّي، وقت إضافي', '50:50, skip, extra time')],
        ['lifelineCount', 'select', T('مرات كل وسيلة', 'Uses of each lifeline'), '', [['1', '1'], ['2', '2'], ['3', '3']], 'lifelines'],
        ['autoNext', 'select', T('الانتقال للسؤال التالي', 'Next question'), '', [['0', T('بزرار «التالي»', 'With the button')], ['1500', T('بعد ثانية ونص', 'After 1.5 s')], ['3000', T('بعد 3 ثواني', 'After 3 s')]]]
      ] },
      { t: T('الامتحان', 'Exam'), items: [
        ['examPace', 'select', T('وقت الامتحان', 'Exam time'), '', [['0', T('من غير وقت', 'No limit')], ['30', T('نص دقيقة للسؤال', '30 s per question')], ['60', T('دقيقة للسؤال', '1 min per question')], ['90', T('دقيقة ونص للسؤال', '1.5 min per question')], ['120', T('دقيقتين للسؤال', '2 min per question')]]],
        ['passMark', 'select', T('درجة النجاح', 'Pass mark'), '', [['50', '50%'], ['60', '60%'], ['70', '70%'], ['80', '80%']]]
      ] },
      { t: T('المذاكرة', 'Study'), items: [
        ['trackMistakes', 'toggle', T('احفظ أخطائي للتدريب عليها', 'Keep my mistakes for practice')],
        ['reviewAfter', 'toggle', T('مراجعة الإجابات بعد الجولة', 'Answer review after a round')],
        ['bank', 'toggle', T('بنك الأسئلة', 'Question bank'), T('تصفّح كل الأسئلة وإجاباتها', 'Browse all questions and answers')]
      ] },
      { t: T('الشكل', 'Appearance'), items: [
        ['lang', 'select', T('لغة الواجهة', 'Interface language'), '', [['ar', 'العربية'], ['en', 'English']]],
        ['mode', 'select', T('الوضع', 'Theme'), '', [['auto', T('زي الجهاز', 'System')], ['light', T('فاتح', 'Light')], ['dark', T('غامق', 'Dark')]]],
        ['color', 'colors', T('اللون', 'Color')],
        ['scale', 'range', T('حجم الخط', 'Text size'), '', [85, 130, 5], null, '%'],
        ['motion', 'toggle', T('الحركة', 'Animations')],
        ['confetti', 'toggle', T('احتفال عند النتيجة العالية', 'Celebrate high scores')]
      ] },
      { t: T('الصوت', 'Sound'), items: [
        ['sfx', 'toggle', T('صوت الإجابة', 'Answer sounds')],
        C.music ? ['music', 'toggle', T('موسيقى أثناء الجولة', 'Music during rounds'), T('محتاجة نت', 'Needs internet')] : null
      ].filter(Boolean) }
    ];
  }
  var DEF = { roundSize: SIZE_DEF, newFirst: false, shuffleAnswers: true, includeCustom: true, timerOn: false, timerSec: 30, timeBonus: true, tick: true, hearts: '0', lifelines: true, lifelineCount: '1', autoNext: '0', examPace: '60', passMark: '60', trackMistakes: true, reviewAfter: true, bank: true, lang: C.lang || 'ar', mode: C.mode || 'auto', color: store.raw(NS + 'theme') || 'default', scale: 100, motion: true, confetti: true, sfx: true, music: false };
  function S(k) { return Object.prototype.hasOwnProperty.call(vals, k) ? vals[k] : DEF[k]; }
  function setS(k, v) { vals[k] = v; store.setRaw(KKEY, JSON.stringify(vals)); if (k === 'color') store.setRaw(NS + 'theme', v); applyLook(); if (k === 'music') music(); }
  var mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : { matches: false };
  function applyLook() {
    var h = document.documentElement, dark = S('mode') === 'dark' || (S('mode') === 'auto' && mq.matches);
    h.lang = isAr() ? 'ar' : 'en'; h.dir = isAr() ? 'rtl' : 'ltr';
    h.setAttribute('data-mode', dark ? 'dark' : 'light'); h.setAttribute('data-color', S('color')); h.setAttribute('data-motion', S('motion') === false ? 'off' : 'on');
    var z = num(S('scale')) || 100; h.style.fontSize = z === 100 ? '' : Math.min(130, Math.max(85, z)) + '%';
    var m = $('meta[name="theme-color"]'); if (m) m.content = getComputedStyle(h).getPropertyValue('--bg').trim() || m.content;
    paintHeader();
  }
  if (mq.addEventListener) mq.addEventListener('change', applyLook);

  /* ================= بيانات اللاعب ================= */
  var EMPTY = function () { return { games: 0, answered: 0, correct: 0, bestScore: 0, bestStreak: 0, lastDay: '', dayStreak: 0, bestDayStreak: 0, seen: {}, history: [] }; };
  var stats, mistakes;
  function loadPlayer() {
    stats = Object.assign(EMPTY(), obj(store.get('stats', {})));
    ['games', 'answered', 'correct', 'bestScore', 'bestStreak', 'dayStreak', 'bestDayStreak'].forEach(function (k) { stats[k] = num(stats[k]); });
    stats.seen = obj(stats.seen); stats.history = arr(stats.history).filter(function (h) { return h && typeof h === 'object'; }); mistakes = obj(store.get('mistakes', {}));
  }
  loadPlayer();
  function savePlayer() { store.set('stats', stats); store.set('mistakes', mistakes); }
  function mark(id, ok) { stats.answered++; if (ok) stats.correct++; stats.seen[id] = ok ? 1 : 0; if (ok) delete mistakes[id]; else if (S('trackMistakes')) mistakes[id] = num(mistakes[id]) + 1; }
  var mistakeList = function () { return pool().filter(function (q) { return mistakes[q._id]; }); };
  function state(id) { return mistakes[id] ? 'bad' : stats.seen[id] === 1 ? 'ok' : stats.seen[id] === 0 ? 'bad' : ''; }

  /* ================= الصوت ================= */
  var soundOn = store.raw(NS + 'soundEnabled') !== 'false', actx, bg;
  function beep(f, ms, when) {
    if (!soundOn || !S('sfx')) return;
    try {
      var A = window.AudioContext || window.webkitAudioContext; if (!A) return; actx = actx || new A(); if (actx.state === 'suspended') actx.resume();
      var o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + (when || 0); o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.14, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + ms / 1000); o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + ms / 1000 + .03);
    } catch (_) {}
  }
  function sfx(ok) { if (ok) { beep(660, 110); beep(990, 180, .09); } else { beep(240, 160); beep(180, 240, .12); } }
  function music() {
    var want = C.music && soundOn && S('music') === true && view === 'quiz' && !document.hidden;
    if (want) { if (!bg) { bg = new Audio(C.music); bg.loop = true; bg.volume = .25; bg.onerror = function () { toast(T('الموسيقى محتاجة نت', 'Music needs internet'), ''); }; } var p = bg.play(); if (p && p.catch) p.catch(function () {}); }
    else if (bg) bg.pause();
  }

  /* ================= الجولة ================= */
  var R = null, view = '', tickId = null, autoId = null, last = null;
  function saveRound() {
    if (!R || R.done) return store.del(NS + 'round');
    var c = {}; Object.keys(R).forEach(function (k) { if (k !== 'qs' && k !== 'seg') c[k] = R[k]; });
    c.qs = R.qs.map(function (x) { return { id: x.id, ord: x.ord, k: hash(x.q.question + '|' + x.q.answers.join('|') + '|' + x.q.correct) }; });
    c.elapsed = activeMs(); store.set('round', c);
  }
  function loadRound() {
    var c = store.get('round', null); if (!c || c.v !== 1 || !Array.isArray(c.qs) || !Array.isArray(c.ans)) return null;
    var map = {}, ok = true; builtins().concat(customs()).forEach(function (q) { map[q._id] = q; });
    c.qs = c.qs.map(function (x) { var q = x && map[x.id]; if (!q || !Array.isArray(x.ord) || x.k !== hash(q.question + '|' + q.answers.join('|') + '|' + q.correct) || x.ord.slice().sort().join() !== q.answers.map(function (_, i) { return i; }).join()) { ok = false; return null; } return { id: x.id, ord: x.ord, q: q }; });
    // سؤال اتعدّل أو اتمسح بعد ما الجولة بدأت: الجولة القديمة مابقتش سليمة
    if (!ok || !c.qs.length || c.ans.length !== c.qs.length) { store.del(NS + 'round'); return null; }
    c.i = Math.min(Math.max(0, num(c.i)), c.qs.length - 1); c.flag = obj(c.flag); c.cut = obj(c.cut); c.left = obj(c.left); c.seg = null;
    return c;
  }
  function activeMs() { return num(R.elapsed) + (R.seg ? Date.now() - R.seg : 0); }
  function pause() { if (R && R.seg) { R.elapsed = activeMs(); R.seg = null; } stopTick(); clearTimeout(autoId); }
  function stopTick() { clearInterval(tickId); tickId = null; }

  function start(mode, ids) {
    var list = pool();
    if (mode === 'mistakes') list = list.filter(function (q) { return ids ? ids.indexOf(q._id) >= 0 : mistakes[q._id]; });
    if (!list.length) return toast(mode === 'mistakes' ? T('مفيش أخطاء متسجّلة', 'No recorded mistakes') : T('مفيش أسئلة — ضيف أسئلة من «أسئلتي»', 'No questions — add some first'));
    shuffle(list);
    if (S('newFirst') && mode !== 'mistakes') list.sort(function (a, b) { return (a._id in stats.seen ? 1 : 0) - (b._id in stats.seen ? 1 : 0); });
    var size = S('roundSize'); if (mode !== 'mistakes' && size !== 'all') list = shuffle(list.slice(0, Math.max(1, num(size) || 10)));
    var lc = mode !== 'exam' && S('lifelines') ? num(S('lifelineCount')) || 1 : 0, hearts = mode === 'exam' ? 0 : num(S('hearts')), pace = num(S('examPace'));
    pause();
    R = { v: 1, mode: mode, qs: list.map(function (q) { return { id: q._id, ord: order(q), q: q }; }), i: 0, ans: list.map(function () { return null; }), flag: {}, cut: {}, score: 0, streak: 0, maxStreak: 0, lives: hearts, maxLives: hearts, left: { fifty: lc, skip: lc, time: lc }, startAt: Date.now(), elapsed: 0, seg: null, tLeft: null, tTotal: null, deadline: mode === 'exam' && pace ? Date.now() + pace * 1000 * list.length : null, hasCustom: list.some(function (q) { return q._c != null; }) };
    armQuestion(); saveRound(); go('quiz');
  }
  function resume() { R = loadRound(); if (!R) { toast(T('الجولة القديمة مابقتش متاحة', 'That round is no longer available')); return go('home', 1); } if (R.deadline && Date.now() >= R.deadline) return finish(true); go('quiz'); }
  function armQuestion() { if (R.mode !== 'exam' && S('timerOn')) { R.tTotal = R.tLeft = (num(S('timerSec')) || 30) * 1000; } else R.tTotal = R.tLeft = null; R.tAt = null; }
  function startTick() {
    stopTick(); if (!R || R.done || document.hidden) return;
    if (!R.seg) R.seg = Date.now();
    if (R.mode === 'exam' ? !R.deadline : (R.tLeft == null || R.ans[R.i] !== null)) return;
    R.tAt = Date.now(); var lastSec = null;
    tickId = setInterval(function () {
      var left;
      if (R.mode === 'exam') { left = R.deadline - Date.now(); if (left <= 0) { stopTick(); toast(T('انتهى وقت الامتحان — اتسلّم تلقائيًا', 'Time is up — exam submitted')); return finish(true); } }
      else { var now = Date.now(); R.tLeft -= now - R.tAt; R.tAt = now; left = R.tLeft; if (left <= 0) { R.tLeft = 0; return answer(-1); } }
      var s = Math.ceil(left / 1000), el = $('#time'); if (el && s !== lastSec) { el.textContent = clock(left); if (R.mode !== 'exam' && s <= 5 && S('tick')) beep(700, 50); lastSec = s; }
      var bar = $('#tbar'); if (bar) { bar.style.width = Math.max(0, left / (R.mode === 'exam' ? (R.deadline - R.startAt) : R.tTotal) * 100) + '%'; bar.parentNode.classList.toggle('low', left < (R.mode === 'exam' ? 60000 : 5000)); }
    }, 200);
  }
  // k = المكان الأصلي للإجابة، -1 = الوقت خلص، -2 = تخطّي
  function answer(k) {
    if (!R || R.done || view !== 'quiz') return;
    var x = R.qs[R.i];
    if (R.mode === 'exam') { if (k < 0) return; R.ans[R.i] = R.ans[R.i] === k ? null : k; saveRound(); return drawQuiz(true); }
    if (R.ans[R.i] !== null || (R.cut[R.i] || []).indexOf(k) >= 0) return;
    stopTick(); R.ans[R.i] = k; var ok = k === x.q.correct; R.gain = 0;
    if (ok) { R.streak++; R.maxStreak = Math.max(R.maxStreak, R.streak); R.gain = 10 * Math.min(R.streak, 5); if (R.tTotal && S('timeBonus')) R.gain += Math.round(5 * Math.min(1, Math.max(0, R.tLeft) / R.tTotal)); R.score += R.gain; }
    else { R.streak = 0; if (R.maxLives) R.lives = Math.max(0, R.lives - 1); }
    mark(x.id, ok); savePlayer(); sfx(ok); saveRound(); drawQuiz(true);
    var nb = $('#next'); if (nb) nb.focus({ preventScroll: true });
    var au = num(S('autoNext')); if (au) autoId = setTimeout(next, au);
  }
  function next() {
    if (!R || R.done || view !== 'quiz') return; clearTimeout(autoId);
    if (R.mode !== 'exam' && R.ans[R.i] === null) return;
    if (R.mode !== 'exam' && R.maxLives && R.lives <= 0) return finish();
    if (R.i >= R.qs.length - 1) return R.mode === 'exam' ? submitExam() : finish();
    jump(R.i + 1);
  }
  function jump(i) { if (i < 0 || i >= R.qs.length) return; R.i = i; if (R.mode !== 'exam') armQuestion(); saveRound(); drawQuiz(); }
  function lifeline(w) {
    if (!R || R.mode === 'exam' || R.ans[R.i] !== null || !(R.left[w] > 0)) return;
    var x = R.qs[R.i];
    if (w === 'skip') { R.left.skip--; R.ans[R.i] = -2; saveRound(); return R.i >= R.qs.length - 1 ? finish() : jump(R.i + 1); }
    if (w === 'time') { if (R.tLeft == null) return; R.tLeft += 15000; R.tTotal += 15000; }
    if (w === 'fifty') { var cut = R.cut[R.i] || [], wrong = x.ord.filter(function (k) { return k !== x.q.correct && cut.indexOf(k) < 0; }); if (wrong.length < 2) return; R.cut[R.i] = cut.concat(shuffle(wrong).slice(0, Math.min(2, wrong.length - 1))); }
    R.left[w]--; saveRound(); drawQuiz(true);
  }
  function submitExam() {
    var un = R.ans.filter(function (a) { return a === null; }).length;
    ask(un ? T('لسه ' + nQ(un) + ' من غير إجابة. تسلّم الامتحان؟', nQ(un) + ' unanswered. Submit the exam?') : T('تسلّم الامتحان وتشوف النتيجة؟', 'Submit and see the result?'), T('سلّم الامتحان', 'Submit exam')).then(function (y) { if (y && R && !R.done) finish(); });
  }
  function finish(auto) {
    if (!R || R.done) return; clearTimeout(autoId); $$('dialog[open]').forEach(function (d) { d.close(); });
    if (!R || R.done) return;
    var ms = R.mode === 'exam' ? Math.min(Date.now(), R.deadline || Infinity) - R.startAt : activeMs(); pause(); R.done = true; store.del(NS + 'round');
    if (R.mode === 'exam') R.qs.forEach(function (x, i) { var a = R.ans[i]; if (a !== null) mark(x.id, a === x.q.correct); });
    var ok = R.qs.filter(function (x, i) { return R.ans[i] === x.q.correct; }).length, total = R.qs.length, secs = Math.max(0, Math.round(ms / 1000));
    R.res = { ok: ok, total: total, pct: Math.round(ok / total * 100), secs: secs, dead: !!(R.maxLives && R.lives <= 0), auto: !!auto, best: R.mode === 'normal' && R.score > stats.bestScore, at: Date.now(), saved: false };
    stats.games++; if (R.res.best) stats.bestScore = R.score; stats.bestStreak = Math.max(stats.bestStreak, R.maxStreak);
    var t = dayStr(), y = new Date(); y.setDate(y.getDate() - 1);
    if (stats.lastDay !== t) { stats.dayStreak = stats.lastDay === dayStr(y) ? stats.dayStreak + 1 : 1; stats.lastDay = t; stats.bestDayStreak = Math.max(stats.bestDayStreak, stats.dayStreak); }
    stats.history = stats.history.concat([{ at: R.res.at, score: R.score, correct: ok, total: total, mode: R.mode, secs: secs }]).slice(-30);
    savePlayer(); last = R; R = null; go('results', 1);
    if (last.res.pct >= 90 && !last.res.dead && S('confetti')) confetti();
  }
  function confetti() {
    if (S('motion') === false || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    var w = document.createElement('div'); w.className = 'fall'; w.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 36; i++) { var p = document.createElement('i'); p.style.cssText = 'left:' + Math.random() * 100 + '%;animation-delay:' + (Math.random() * .7).toFixed(2) + 's;animation-duration:' + (1.6 + Math.random() * 1.4).toFixed(2) + 's;opacity:' + (.45 + Math.random() * .55).toFixed(2); w.appendChild(p); }
    document.body.appendChild(w); setTimeout(function () { w.remove(); }, 4200);
  }

  /* ================= الحيطة: كل طوبة = سؤال ================= */
  function wall(states, cols, cur) {
    var rows = '', n = states.length;
    for (var i = 0, r = 0; i < n; r++) { var row = ''; for (var c = 0; c < cols; c++, i++) row += '<i class="' + (i < n ? 'b ' + (states[i] || '') + (i === cur ? ' cur' : '') : 'b void') + '"></i>'; rows += '<div class="course' + (r % 2 ? ' off' : '') + '">' + row + '</div>'; }
    return rows;
  }
  function stripCols(n) { return n <= 12 ? n : n <= 30 ? Math.ceil(n / 2) : n <= 60 ? 20 : 50; }
  function roundStates(r) { return r.ans.map(function (a, i) { if (r.mode === 'exam' && !r.done) return (a !== null ? 'set' : '') + (r.flag[i] ? ' flg' : ''); return a === null ? (r.done ? 'miss' : '') : a === -2 ? 'miss' : a === r.qs[i].q.correct ? 'ok' : 'bad'; }); }

  /* ================= الشاشات ================= */
  function go(v, replace) {
    if (v !== 'quiz') pause();
    if (v === 'results' && !last) v = 'home';
    if (v === 'bank' && !S('bank')) v = 'home';
    try { history[replace || v === view ? 'replaceState' : 'pushState']({ quizView: v }, ''); } catch (_) {}
    render(v);
  }
  function render(v) {
    view = v; if (v !== 'results') $$('.fall').forEach(function (f) { f.remove(); }); document.body.setAttribute('data-view', v); clearTimeout(autoId);
    if (v === 'quiz' && !R) { R = loadRound(); if (!R) return render('home'); if (R.deadline && Date.now() >= R.deadline) return finish(true); }
    ({ home: drawHome, quiz: drawQuiz, results: drawResults, bank: drawBank, mine: drawMine, board: drawBoard, stats: drawStats })[v]();
    window.scrollTo(0, 0); var h = $('h1', app); if (h && v !== 'home') { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    music(); document.title = C.docTitle || C.title || document.title;
  }
  window.addEventListener('popstate', function (e) { $$('dialog[open]').forEach(function (d) { d.close(); }); var v = (e.state && e.state.quizView) || 'home'; if (v !== 'quiz') { if (R) saveRound(); pause(); } else if (!R && !loadRound()) v = 'home'; if (v === 'results' && !last) v = 'home'; render(v); });

  function paintHeader() {
    var b = $('#btn-sound'); if (!b) return;
    b.innerHTML = ic(soundOn ? 'sound' : 'mute'); b.setAttribute('aria-pressed', String(soundOn)); b.setAttribute('aria-label', T('الصوت', 'Sound'));
    $('#btn-settings').innerHTML = ic('gear'); $('#btn-settings').setAttribute('aria-label', T('الإعدادات', 'Settings'));
    $('#btn-home').setAttribute('aria-label', (C.title || '') + ' — ' + T('الرئيسية', 'Home'));
  }
  function head(title, extra) { return '<div class="page-h"><button type="button" class="icon-btn back" data-act="home" aria-label="' + T('الرئيسية', 'Home') + '">' + ic('back') + '</button><h1>' + esc(title) + '</h1>' + (extra || '') + '</div>'; }
  function empty(t, btn) { return '<div class="empty"><div class="wall mini" aria-hidden="true">' + wall(['', '', '', '', ''], 3) + '</div><p>' + esc(t) + '</p>' + (btn || '') + '</div>'; }

  function drawHome() {
    var all = pool(), n = all.length, st = all.map(function (q) { return state(q._id); }), ok = st.filter(function (s) { return s === 'ok'; }).length, bad = mistakeList().length, cur = S('roundSize'), sv = loadRound();
    if (sv && sv.deadline && Date.now() >= sv.deadline) sv = Object.assign(sv, { over: true });
    var cols = n <= 6 ? 2 : n <= 12 ? 4 : n <= 30 ? 6 : n <= 80 ? 10 : n <= 220 ? 15 : 18, sizes = ['10', '20', '50'].filter(function (s) { return +s < n; }); if (cur !== 'all' && sizes.indexOf(cur) < 0 && +cur < n) sizes.unshift(cur);
    var link = function (act, label, note) { return '<button type="button" class="line" data-act="' + act + '"><span>' + label + '</span><small>' + note + '</small></button>'; };
    app.innerHTML = '<div class="home"><section class="hero"><h1 dir="auto">' + esc(C.title) + '</h1>' + (C.tagline ? '<p class="tag" dir="auto">' + esc(C.tagline) + '</p>' : '') +
      '<div class="wall' + (cols > 12 ? ' many' : '') + '" role="img" aria-label="' + esc(T('أتقنت ' + ok + ' من ' + n + '، و' + bad + ' محتاجين مراجعة', ok + ' of ' + n + ' mastered, ' + bad + ' to review')) + '">' + wall(st, cols) + '</div>' +
      '<p class="legend"><span><i class="b ok"></i>' + T('أتقنتها', 'Mastered') + ' <b>' + ok + '</b></span><span><i class="b bad"></i>' + T('غلطت فيها', 'Missed') + ' <b>' + bad + '</b></span><span><i class="b"></i>' + T('لسه', 'Left') + ' <b>' + st.filter(function (s) { return !s; }).length + '</b></span></p></section>' +
      '<section class="start">' + (sv ? '<div class="resume"><div><b>' + (sv.mode === 'exam' ? T('امتحان مفتوح', 'Open exam') : T('جولة مفتوحة', 'Open round')) + '</b><small>' + (sv.over ? T('الوقت خلص — شوف النتيجة', 'Time is up — see the result') : T('وقفت عند سؤال ' + (sv.i + 1) + ' من ' + sv.qs.length, 'Question ' + (sv.i + 1) + ' of ' + sv.qs.length)) + '</small></div><button type="button" class="btn" data-act="resume">' + T('كمّل', 'Resume') + '</button></div>' : '') +
      (sizes.length ? '<div class="sizes" role="group" aria-label="' + T('عدد الأسئلة', 'Questions') + '"><span>' + T('أسئلة الجولة', 'Questions') + '</span>' + sizes.concat(['all']).map(function (s) { var on = s === cur || (s === 'all' && cur !== 'all' && +cur >= n); return '<button type="button" data-act="size" data-v="' + esc(s) + '" aria-pressed="' + on + '">' + (s === 'all' ? T('الكل', 'All') : esc(s)) + '</button>'; }).join('') + '</div>' : '') +
      '<button type="button" class="big" data-act="practice"' + (n ? '' : ' disabled') + '><b>' + T('ابدأ التدريب', 'Practice') + '</b><small>' + T('النتيجة بعد كل سؤال، ونقاط ووسائل مساعدة', 'Feedback after each question, points and lifelines') + '</small></button>' +
      '<button type="button" class="big alt" data-act="exam"' + (n ? '' : ' disabled') + '><b>' + T('ادخل الامتحان', 'Exam') + '</b><small>' + (num(S('examPace')) ? T('وقت محدد والنتيجة في الآخر', 'Timed, result at the end') : T('من غير وقت والنتيجة في الآخر', 'Untimed, result at the end')) + '</small></button>' +
      '<div class="lines">' + (S('trackMistakes') && bad ? link('mistakes', T('تدريب على أخطائي', 'Practise my mistakes'), nQ(bad)) : '') +
      (S('bank') ? link('bank', T('بنك الأسئلة', 'Question bank'), nQ(n)) : '') + link('mine', T('أسئلتي والمحرّر', 'My questions & editor'), custom.length ? nQ(custom.length) : T('ضيف، عدّل، استورد', 'Add, edit, import')) +
      link('stats', T('إحصائياتي', 'My stats'), stats.games ? T('أفضل نتيجة ' + stats.bestScore, 'Best ' + stats.bestScore) : T('لسه مفيش', 'None yet')) + link('board', T('قائمة المتصدرين', 'Leaderboard'), C.firebase ? T('عامة', 'Public') : T('على الجهاز ده', 'On this device')) + '</div></section></div>';
  }

  function drawQuiz(same) {
    var x = R.qs[R.i], q = x.q, a = R.ans[R.i], exam = R.mode === 'exam', done = !exam && a !== null, L = letters(q), n = R.qs.length, cut = R.cut[R.i] || [], dead = R.maxLives && R.lives <= 0, lastQ = R.i === n - 1;
    var fb = '';
    if (done) { var ok = a === q.correct; fb = '<div class="fb ' + (ok ? 'ok' : 'bad') + '"><b>' + (ok ? ic('check') + T('إجابة صحيحة', 'Correct') + (R.gain ? ' <span dir="ltr">+' + R.gain + '</span>' : '') : ic('x') + (a === -1 ? T('الوقت خلص', 'Time is up') : T('إجابة غلط', 'Wrong'))) + '</b>' + (ok ? '' : '<span>' + T('الصح: ', 'Answer: ') + '<bdi>' + esc(q.answers[q.correct]) + '</bdi></span>') + (q.explain ? '<p dir="auto">' + esc(q.explain) + '</p>' : '') + (dead ? '<span>' + T('المحاولات خلصت', 'No lives left') + '</span>' : '') + '</div>'; }
    var cols = stripCols(n), hasT = exam ? R.deadline : R.tLeft != null;
    var ll = !exam && S('lifelines') && !done ? '<div class="ll">' + [['fifty', 'half', T('حذف إجابتين', '50:50'), q.answers.length - cut.length > 2], ['skip', 'skip', T('تخطّي', 'Skip'), true], R.tLeft != null ? ['time', 'clock', T('+15 ثانية', '+15 s'), true] : null].filter(Boolean).map(function (l) { return '<button type="button" data-act="ll" data-v="' + l[0] + '"' + (R.left[l[0]] > 0 && l[3] ? '' : ' disabled') + '>' + ic(l[1]) + l[2] + ' <b>' + num(R.left[l[0]]) + '</b></button>'; }).join('') + '</div>' : '';
    app.innerHTML = '<div class="quiz' + (same ? ' still' : '') + '"><div class="bar"><button type="button" class="icon-btn" data-act="quit" aria-label="' + T('خروج — الجولة بتتحفظ', 'Leave — the round is saved') + '">' + ic('x') + '</button><span class="count" dir="ltr"><b>' + (R.i + 1) + '</b> / ' + n + '</span>' +
      (exam ? '<span class="chip">' + T('امتحان', 'Exam') + '</span>' : '<span class="pts">' + T('النقاط', 'Points') + ' <b>' + R.score + '</b></span><span class="pts">' + T('التتابع', 'Streak') + ' <b>' + R.streak + '</b></span>') +
      (R.maxLives ? '<span class="lives" role="img" aria-label="' + T('باقي ' + R.lives + ' محاولات', R.lives + ' lives left') + '">' + Array.apply(null, Array(R.maxLives)).map(function (_, k) { return '<span class="' + (k < R.lives ? 'on' : '') + '">' + ic('heart') + '</span>'; }).join('') + '</span>' : '') +
      (hasT ? '<span class="time" role="timer">' + ic('clock') + '<span id="time" dir="ltr">' + clock(exam ? R.deadline - Date.now() : R.tLeft) + '</span></span>' : '') + '</div>' +
      '<div class="wall strip' + (n > 60 ? ' fine' : '') + '" role="img" aria-label="' + T('سؤال ' + (R.i + 1) + ' من ' + n, 'Question ' + (R.i + 1) + ' of ' + n) + '">' + wall(roundStates(R), cols, R.i) + '</div>' + (hasT ? '<div class="track"><i id="tbar"></i></div>' : '') +
      '<div class="qbox" dir="' + (ltr(q) ? 'ltr' : 'rtl') + '"><h1 class="q">' + esc(q.question) + '</h1><div class="opts" role="group" aria-label="' + T('الإجابات', 'Options') + '">' +
      x.ord.map(function (k, p) {
        var cls = cut.indexOf(k) >= 0 ? 'cut' : done ? (k === q.correct ? 'ok' : k === a ? 'bad' : 'dim') : exam && a === k ? 'set' : '';
        return '<button type="button" class="opt ' + cls + '" data-act="ans" data-k="' + k + '"' + (done || cls === 'cut' ? ' disabled' : '') + (exam ? ' aria-pressed="' + (a === k) + '"' : '') + '><span class="l" aria-hidden="true">' + L[p] + '</span><span class="t">' + esc(q.answers[k]) + '</span>' + (done && k === q.correct ? ic('check') + '<span class="sr">' + T('الإجابة الصحيحة', 'Correct answer') + '</span>' : done && k === a ? ic('x') + '<span class="sr">' + T('إجابتك', 'Your answer') + '</span>' : '') + '</button>';
      }).join('') + '</div></div><div aria-live="polite">' + fb + '</div>' +
      '<div class="foot">' + (exam ? '<button type="button" class="btn ghost" data-act="prev"' + (R.i ? '' : ' disabled') + '>' + T('السابق', 'Back') + '</button><button type="button" class="btn ghost flag" data-act="flag" aria-pressed="' + !!R.flag[R.i] + '">' + ic('flag') + T('راجعه', 'Flag') + '</button><button type="button" class="btn ghost" data-act="map">' + ic('grid') + T('الخريطة', 'Map') + '</button><button type="button" id="next" class="btn grow" data-act="next">' + (lastQ ? T('سلّم', 'Submit') : T('التالي', 'Next')) + '</button>'
        : ll + (done ? '<button type="button" id="next" class="btn grow" data-act="next">' + (lastQ || dead ? T('النتيجة', 'Result') : T('السؤال التالي', 'Next question')) + '</button>' : '')) + '</div></div>';
    if (!same) { var h = $('h1', app); h.tabIndex = -1; h.focus({ preventScroll: true }); }
    else if (exam) { var o = $('.opt[data-k="' + focusK + '"]', app); if (o) o.focus({ preventScroll: true }); }
    startTick();
  }
  var focusK = null;
  function mapDialog() {
    var d = dialog(T('خريطة الأسئلة', 'Question map'), '<div class="map">' + R.qs.map(function (_, i) { var s = R.ans[i] !== null, f = R.flag[i]; return '<button type="button" class="' + (s ? 'set ' : '') + (f ? 'flg ' : '') + (i === R.i ? 'cur' : '') + '" data-j="' + i + '" aria-label="' + esc(T('سؤال ', 'Question ') + (i + 1) + (s ? T('، متجاوب', ', answered') : '') + (f ? T('، عليه علامة', ', flagged') : '')) + '">' + (i + 1) + (f ? ic('flag') : '') + '</button>'; }).join('') + '</div><p class="hint">' + T('المليان = متجاوب. العلم = راجعه قبل التسليم.', 'Filled = answered. Flag = review before submitting.') + '</p><div class="row end"><button type="button" class="btn" data-sub>' + T('سلّم الامتحان', 'Submit exam') + '</button></div>');
    d.addEventListener('click', function (e) { var b = e.target.closest('[data-j]'); if (b) { d.close(); jump(+b.dataset.j); } if (e.target.closest('[data-sub]')) { d.close(); submitExam(); } });
  }

  function card(q, o) {
    o = o || {}; var L = letters(q), ord = o.ord || q.answers.map(function (_, i) { return i; });
    return '<article class="card' + (o.hide ? ' hide' : '') + '"><div dir="' + (ltr(q) ? 'ltr' : 'rtl') + '"><h3>' + (o.n ? '<span class="n">' + o.n + '</span>' : '') + esc(q.question) + '</h3><ol>' + ord.map(function (k, p) {
      var c = k === q.correct ? 'ok' : o.chosen === k ? 'bad' : '';
      return '<li class="' + c + '"><span>' + L[p] + '</span><span class="t">' + esc(q.answers[k]) + '</span>' + (c ? ic(c === 'ok' ? 'check' : 'x') + '<span class="sr">' + (c === 'ok' ? T('الصح', 'Correct') : T('إجابتك', 'Your answer')) + '</span>' : '') + '</li>';
    }).join('') + '</ol>' + (q.explain ? '<p class="why">' + esc(q.explain) + '</p>' : '') + '</div>' + (o.tags || o.btns ? '<div class="card-f">' + (o.tags || '') + (o.btns || '') + '</div>' : '') + '</article>';
  }
  function tag(t, c) { return '<span class="tagx ' + (c || '') + '">' + esc(t) + '</span>'; }

  var revWrong = false;
  function drawResults() {
    var r = last, z = r.res, exam = r.mode === 'exam', pass = z.pct >= num(S('passMark')), wrong = r.qs.filter(function (x, i) { return r.ans[i] !== x.q.correct; }), m = Math.floor(z.secs / 60);
    var say = z.dead ? T('المحاولات خلصت — راجع اللي غلطت فيه وجرّب تاني', 'Out of lives — review and try again') : exam ? (pass ? T('ناجح', 'Passed') : T('محتاج مذاكرة — درجة النجاح ', 'Not yet — pass mark is ') + S('passMark') + '%') : z.pct >= 90 ? T('أداء رائع', 'Excellent') : z.pct >= 70 ? T('عمل جيد، معرفتك قوية', 'Good work') : z.pct >= 50 ? T('مش بطّال، والممارسة هتفرق', 'Not bad, keep practising') : T('حاول تاني، الممارسة بتفرق', 'Try again, practice helps');
    revWrong = false;
    app.innerHTML = '<div class="res">' + head(exam ? T('نتيجة الامتحان', 'Exam result') : T('نتيجة الجولة', 'Round result')) +
      '<section class="score"><div class="pct" dir="ltr">' + z.pct + '<small>%</small></div><div><p class="say">' + esc(say) + '</p><dl><div><dt>' + T('صح', 'Correct') + '</dt><dd dir="ltr">' + z.ok + ' / ' + z.total + '</dd></div><div><dt>' + T('الوقت', 'Time') + '</dt><dd dir="ltr">' + m + ':' + String(z.secs % 60).padStart(2, '0') + '</dd></div>' + (exam ? '' : '<div><dt>' + T('النقاط', 'Points') + '</dt><dd>' + r.score + (z.best && r.score ? ' <em>' + T('رقم قياسي', 'Record') + '</em>' : '') + '</dd></div><div><dt>' + T('أطول تتابع', 'Best streak') + '</dt><dd>' + r.maxStreak + '</dd></div>') + '</dl></div></section>' +
      '<div class="wall strip' + (z.total > 60 ? ' fine' : '') + '" aria-hidden="true">' + wall(roundStates(r), stripCols(z.total)) + '</div>' +
      '<div class="row acts"><button type="button" class="btn" data-act="again">' + (exam ? T('امتحان جديد', 'New exam') : T('جولة جديدة', 'New round')) + '</button>' + (wrong.length ? '<button type="button" class="btn ghost" data-act="redo">' + T('اتدرّب على الغلط', 'Practise these mistakes') + ' (' + wrong.length + ')</button>' : '') +
      '<button type="button" class="btn ghost" data-act="csv">' + T('نزّل النتيجة (CSV)', 'Download CSV') + '</button><button type="button" class="btn ghost" data-act="print">' + T('اطبع أو احفظ PDF', 'Print or save PDF') + '</button><button type="button" class="btn ghost" data-act="share">' + T('شارك', 'Share') + '</button></div>' +
      (r.mode === 'normal' && !z.saved ? '<form class="savef" id="savef"><label for="pname">' + (C.firebase && !r.hasCustom ? T('اسمك في قائمة المتصدرين (بيظهر لكل الناس)', 'Your name on the public leaderboard') : T('اسمك في قائمة المتصدرين', 'Your name on the leaderboard')) + '</label><div class="row"><input id="pname" name="n" maxlength="40" required autocomplete="nickname" value="' + esc(store.raw(NS + 'playerName') || '') + '"><button class="btn">' + T('احفظ النتيجة', 'Save score') + '</button></div></form>' : '') +
      (S('reviewAfter') ? '<section class="review"><div class="page-h"><h2>' + T('مراجعة الإجابات', 'Review') + '</h2><div class="seg"><button type="button" data-act="rev" data-v="all" aria-pressed="true">' + T('الكل', 'All') + ' ' + z.total + '</button><button type="button" data-act="rev" data-v="wrong" aria-pressed="false">' + T('الغلط', 'Wrong') + ' ' + wrong.length + '</button></div></div><div id="rev"></div></section>' : '') + '</div>';
    drawReview();
  }
  function drawReview() {
    var box = $('#rev'); if (!box) return;
    box.innerHTML = last.qs.map(function (x, i) { var a = last.ans[i]; if (revWrong && a === x.q.correct) return ''; return card(x.q, { n: i + 1, ord: x.ord, chosen: a, tags: a === null ? tag(T('من غير إجابة', 'Not answered'), 'bad') : a === -1 ? tag(T('الوقت خلص', 'Time ran out'), 'bad') : a === -2 ? tag(T('اتخطّى', 'Skipped')) : '' }); }).join('') || '<p class="hint">' + T('كله صح، مفيش أخطاء.', 'All correct.') + '</p>';
    $$('[data-act="rev"]').forEach(function (b) { b.setAttribute('aria-pressed', String((b.dataset.v === 'wrong') === revWrong)); });
  }
  // خلية بتبدأ بـ = + - @ ممكن تتنفّذ كمعادلة في إكسل، فبنحط قبلها '
  function csvCell(v) { v = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function csv(rows) { return '\ufeff' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n'); }
  function resultCsv() {
    var r = last, z = r.res; return csv([[T('الموقع', 'Quiz'), C.title], [T('النوع', 'Mode'), r.mode], [T('التاريخ', 'Date'), new Date(z.at).toLocaleString('en-GB')], [T('النتيجة', 'Result'), z.ok + ' of ' + z.total, z.pct + '%'], [T('الوقت (ثانية)', 'Seconds'), z.secs], [], ['#', T('السؤال', 'Question'), T('إجابتك', 'Your answer'), T('الإجابة الصحيحة', 'Correct answer'), T('الحالة', 'Status')]].concat(r.qs.map(function (x, i) { var a = r.ans[i]; return [i + 1, x.q.question, a !== null && a >= 0 ? x.q.answers[a] : '', x.q.answers[x.q.correct], a === x.q.correct ? T('صح', 'correct') : a === null ? T('من غير إجابة', 'blank') : a === -2 ? T('اتخطّى', 'skipped') : a === -1 ? T('الوقت خلص', 'timeout') : T('غلط', 'wrong')]; })));
  }
  function share() {
    var z = last.res, url = location.href.split(/[?#]/)[0], text = T('جبت ' + z.ok + ' من ' + z.total + ' (' + z.pct + '%) في «' + C.title + '». جرّب انت.', 'I got ' + z.ok + ' of ' + z.total + ' (' + z.pct + '%) in “' + C.title + '”. Your turn.');
    if (navigator.share) return navigator.share({ title: C.title, text: text, url: url }).catch(function () {});
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text + ' ' + url).then(function () { toast(T('اتنسخت النتيجة', 'Copied'), 'ok'); }, function () { toast(text); });
    toast(text);
  }

  var bankF = 'all', bankT = '', bankHide = false, bankN = 60;
  function drawBank() {
    var all = pool(), un = all.filter(function (q) { return !(q._id in stats.seen); }).length; bankF = 'all'; bankT = ''; bankN = 60;
    app.innerHTML = '<div class="bank">' + head(T('بنك الأسئلة', 'Question bank')) + '<div class="tools"><input type="search" id="bs" placeholder="' + T('ابحث في الأسئلة والإجابات', 'Search questions and options') + '" aria-label="' + T('بحث', 'Search') + '"><div class="seg">' + [['all', T('الكل', 'All') + ' ' + all.length], ['bad', T('أخطائي', 'Mistakes') + ' ' + mistakeList().length], ['new', T('لسه', 'Unseen') + ' ' + un]].map(function (f) { return '<button type="button" data-act="bf" data-v="' + f[0] + '" aria-pressed="' + (f[0] === 'all') + '">' + f[1] + '</button>'; }).join('') + '</div><label class="tick"><input type="checkbox" id="bh"' + (bankHide ? ' checked' : '') + '><span>' + T('اخفي الإجابات وذاكر', 'Hide answers to self-test') + '</span></label></div><div id="bl"></div></div>';
    $('#bs').oninput = function (e) { bankT = e.target.value; bankN = 60; bankList(); }; $('#bh').onchange = function (e) { bankHide = e.target.checked; bankList(); }; bankList();
  }
  function bankList() {
    var t = bankT.trim().toLowerCase(), rows = pool().filter(function (q) { if (bankF === 'bad' && !mistakes[q._id]) return false; if (bankF === 'new' && q._id in stats.seen) return false; return !t || q.question.toLowerCase().indexOf(t) >= 0 || q.answers.some(function (a) { return a.toLowerCase().indexOf(t) >= 0; }); });
    $('#bl').innerHTML = rows.length ? '<p class="hint" role="status">' + nQ(rows.length) + '</p>' + rows.slice(0, bankN).map(function (q, i) { return card(q, { n: i + 1, hide: bankHide, tags: mistakes[q._id] ? tag(T('غلطت فيه ', 'Missed ') + num(mistakes[q._id]) + (isAr() ? '' : 'x'), 'bad') : stats.seen[q._id] === 1 ? tag(T('اتحلّ صح', 'Solved'), 'ok') : '', btns: (bankHide ? '<button type="button" class="mini" data-act="show">' + T('اظهر الإجابة', 'Show answer') + '</button>' : '') + '<button type="button" class="mini" data-act="edit" data-id="' + q._id + '">' + T('تعديل', 'Edit') + '</button>' }); }).join('') + (rows.length > bankN ? '<button type="button" class="btn ghost wide" data-act="more">' + T('اعرض أكتر', 'Show more') + '</button>' : '') : empty(T('مفيش نتايج', 'No results'));
  }

  /* ---------- أسئلتي والمحرّر ---------- */
  function drawMine() {
    var ed = builtins(true).filter(function (q) { return q._edited || q._off; }), held = builtins(true).filter(function (q) { return q._held; }), cs = customs();
    app.innerHTML = '<div class="mine">' + head(T('أسئلتي والمحرّر', 'My questions & editor')) + '<p class="hint">' + T('كل اللي هنا محفوظ على جهازك بس. علشان ينزل للناس: نزّل questions.js وارفعه مكان القديم في الريبو.', 'Everything here stays on your device. To publish it, download questions.js and replace the file in the repo.') + '</p>' +
      '<div class="row acts"><button type="button" class="btn" data-act="new">' + T('سؤال جديد', 'New question') + '</button><label class="btn ghost file">' + T('استورد ملف', 'Import file') + '<input type="file" id="imp" accept=".json,.csv,application/json,text/csv"></label><button type="button" class="btn ghost" data-act="exp">' + T('صدّر', 'Export') + '</button></div>' +
      (broken.length ? '<div class="note bad"><b>' + T('في questions.js ' + nQ(broken.length) + ' فيها مشكلة ومش بتظهر:', nQ(broken.length) + ' in questions.js have problems and are hidden:') + '</b><ul>' + broken.slice(0, 20).map(function (b) { return '<li>#' + b.n + ' <bdi>' + esc(b.q && b.q.question || '') + '</bdi> — ' + esc(b.p.join('، ')) + '</li>'; }).join('') + '</ul></div>' : '') +
      '<h2>' + T('أسئلة ضفتها', 'Added') + ' (' + cs.length + ')</h2>' + (cs.length ? cs.map(function (q, i) { return card(q, { n: i + 1, btns: '<button type="button" class="mini" data-act="edit" data-id="' + q._id + '">' + T('تعديل', 'Edit') + '</button><button type="button" class="mini danger" data-act="del" data-id="' + q._id + '">' + T('حذف', 'Delete') + '</button>' }); }).join('') : empty(T('لسه مفيش أسئلة من عندك', 'No questions of your own yet'))) +
      (held.length ? '<h2>' + T('متوقفة لحد ما تتصلح', 'On hold until fixed') + ' (' + held.length + ')</h2>' + held.map(function (q, i) { return card(q, { n: i + 1, tags: tag(q._held, 'bad'), btns: '<button type="button" class="mini" data-act="edit" data-id="' + q._id + '">' + T('صلّحه', 'Fix it') + '</button>' }); }).join('') : '') +
      '<h2>' + T('أسئلة أصلية عدّلتها', 'Edited originals') + ' (' + ed.length + ')</h2>' + (ed.length ? ed.map(function (q, i) { return card(q, { n: i + 1, tags: q._off ? tag(T('مخفي', 'Hidden')) : tag(T('معدّل', 'Edited')), btns: '<button type="button" class="mini" data-act="revert" data-id="' + q._id + '">' + T('رجّع الأصل', 'Restore original') + '</button>' }); }).join('') : '<p class="hint">' + T('تقدر تعدّل أي سؤال من «بنك الأسئلة».', 'Edit any question from the bank.') + '</p>') + '</div>';
    $('#imp').onchange = function (e) { var f = e.target.files[0]; readFile(f, 3e6, function (t) { importText(t, /\.csv$/i.test(f.name)); }); };
  }
  function find(id) { return builtins(true).concat(customs()).filter(function (q) { return q._id === id; })[0]; }
  function refresh() { if (view === 'bank') bankList(); else if (view === 'mine') drawMine(); else if (view === 'home') drawHome(); }
  function editDialog(q) {
    var A = q ? q.answers : ['', '', '', ''], rows = function (n) { var h = ''; for (var i = 0; i < n; i++) h += '<div class="arow"><input type="radio" name="c" value="' + i + '"' + ((q ? q.correct : 0) === i ? ' checked' : '') + ' aria-label="' + T('الإجابة ' + (i + 1) + ' هي الصح', 'Option ' + (i + 1) + ' is correct') + '"><input name="a" dir="auto" maxlength="' + MAX.a + '" aria-label="' + T('الإجابة ', 'Option ') + (i + 1) + '" value="' + esc(A[i] || '') + '"></div>'; return h; };
    var d = dialog(q ? T('تعديل سؤال', 'Edit question') : T('سؤال جديد', 'New question'), '<form novalidate><label>' + T('السؤال', 'Question') + '<textarea name="q" rows="3" dir="auto" maxlength="' + MAX.q + '">' + esc(q ? q.question : '') + '</textarea></label><fieldset><legend>' + T('الإجابات — علّم على الصح', 'Options — mark the correct one') + '</legend>' + rows(MAX.n) + '</fieldset><label>' + T('شرح الإجابة (اختياري)', 'Explanation (optional)') + '<textarea name="e" rows="2" dir="auto" maxlength="2000">' + esc(q && q.explain || '') + '</textarea></label><p class="err" role="alert"></p><div class="row end">' + (q && q._c == null ? '<button type="button" class="btn ghost" data-hide>' + T('اخفي السؤال', 'Hide question') + '</button>' : '') + '<button class="btn">' + T('احفظ', 'Save') + '</button></div></form>', 'wide');
    var f = $('form', d);
    f.onsubmit = function (e) {
      e.preventDefault();
      var ans = [], corr = -1; $$('[name=a]', f).forEach(function (i, k) { var v = i.value.trim(); if (v) { if ($$('[name=c]', f)[k].checked) corr = ans.length; ans.push(v); } });
      var o = clean({ question: f.elements.q.value, answers: ans, correct: corr, explain: f.elements.e.value }), p = problems(o), id = hash(o.question);
      if (!p.length && (!q || (q._c != null && id !== q._id)) && (byId[id] || customs().some(function (c) { return c._id === id; }))) p.push(T('السؤال ده موجود قبل كده', 'This question already exists'));
      if (p.length) { $('.err', f).textContent = p.join('، '); return; }
      if (q && q._c == null) overrides[q._id] = o; else if (q) custom[q._c] = o; else custom.push(o);
      if (!store.set(q && q._c == null ? 'overrides' : 'custom', q && q._c == null ? overrides : custom)) return;
      d.close(); toast(T('اتحفظ', 'Saved'), 'ok'); refresh();
    };
    var h = $('[data-hide]', d); if (h) h.onclick = function () { overrides[q._id] = { off: true }; store.set('overrides', overrides); d.close(); toast(T('اتخفى السؤال', 'Question hidden'), '', { label: T('تراجع', 'Undo'), run: function () { delete overrides[q._id]; store.set('overrides', overrides); refresh(); } }); refresh(); };
    f.elements.q.focus();
  }
  function parseCsv(t) {
    var rows = [], row = [], v = '', inQ = false; t = t.replace(/^\ufeff/, ''); var sep = (t.split('\n')[0].match(/;/g) || []).length > (t.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    for (var i = 0; i < t.length; i++) { var c = t[i]; if (inQ) { if (c === '"') { if (t[i + 1] === '"') { v += '"'; i++; } else inQ = false; } else v += c; } else if (c === '"' && v === '') inQ = true; else if (c === sep) { row.push(v); v = ''; } else if (c === '\n') { row.push(v); rows.push(row); row = []; v = ''; } else if (c !== '\r') v += c; }
    row.push(v); rows.push(row); return rows.filter(function (r) { return r.some(function (x) { return x.trim(); }); });
  }
  // correct ممكن يبقى رقم مكان، أو نص الإجابة نفسها (شكل النسخة القديمة)
  function fixCorrect(q) { if (q && Array.isArray(q.answers) && typeof q.correct === 'string') { var i = q.answers.map(function (a) { return String(a).trim(); }).indexOf(q.correct.trim()); return Object.assign({}, q, { correct: i >= 0 ? i : /^\d+$/.test(q.correct.trim()) ? +q.correct : -1 }); } return q; }
  function parseImport(t, isCsv) {
    if (isCsv) {
      var rows = parseCsv(t), un = function (s) { return s.trim().replace(/^'(?=[=+\-@])/, ''); };
      if (rows.length && /^(question|السؤال)$/i.test(rows[0][0].trim())) rows.shift();
      return rows.map(function (r) {
        var cols = r.slice(2).map(un), c = (r[1] || '').trim(), L = 'abcdef'.indexOf(c.toLowerCase()), A = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'].indexOf(c);
        // الرقم أو الحرف بيشاور على مكان العمود في الملف، فبنحدد الإجابة قبل ما نشيل الخانات الفاضية. لو شاور على خانة فاضية السؤال بيترفض
        var at = /^\d+$/.test(c) ? +c - 1 : c.length === 1 && L >= 0 ? L : A >= 0 ? A : c ? cols.indexOf(un(c)) : -1;
        return { question: un(r[0]), answers: cols.filter(Boolean), correct: cols[at] ? cols.slice(0, at).filter(Boolean).length : -1 };
      });
    }
    var j = JSON.parse(t.replace(/^\ufeff/, '')); return arr(Array.isArray(j) ? j : j && j.questions).map(fixCorrect);
  }
  function importText(t, isCsv) {
    var list; try { list = parseImport(t, isCsv); } catch (_) { return toast(T('الملف مش مقروء — لازم JSON أو CSV صحيح', 'Unreadable file — use valid JSON or CSV'), 'bad'); }
    if (!list.length) return toast(T('مفيش أسئلة في الملف', 'No questions in the file'), 'bad');
    var have = {}, add = [], skip = []; BUILTIN.concat(customs()).forEach(function (q) { have[q._id] = 1; });
    list.slice(0, MAX.list).forEach(function (q, i) { var p = problems(q); if (!p.length && have[hash(String(q.question).trim())]) p = [T('مكرر', 'Duplicate')]; if (p.length) return skip.push('#' + (i + 1) + ' — ' + p.join('، ')); var c = clean(q); have[hash(c.question)] = 1; add.push(c); });
    custom = custom.concat(add); if (!store.set('custom', custom)) { custom = custom.slice(0, custom.length - add.length); return; }
    refresh(); dialog(T('نتيجة الاستيراد', 'Import result'), '<p>' + T('اتضاف ', 'Added ') + nQ(add.length) + (skip.length ? T('، واتساب ', ', skipped ') + skip.length : '') + '</p>' + (skip.length ? '<ul class="skip">' + skip.slice(0, 40).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' : ''), 'small');
  }
  function plain(q) { var o = clean(q); return o; }
  function questionsJs() {
    var src = {}; SRC.forEach(function (q) { if (q && q.question) src[qid(q)] = q; });
    return '// بنك أسئلة «' + String(C.title).replace(/[\r\n]/g, ' ') + '» — correct بيبدأ من 0\nconst questions = ' + JSON.stringify(builtins(true).map(function (q) { var o = plain(q), s = src[q._id] || {}; if (q._held || q._off) o.off = q._held || 'مخفي من المحرّر'; if (s.id) o.id = s.id; else if (hash(o.question) !== q._id) o.was = s.was || s.question; return o; }).concat(customs().map(plain)), null, 2) + ';\n';
  }
  function exportDialog() {
    var d = dialog(T('تصدير الأسئلة', 'Export questions'), '<div class="lines"><button type="button" class="line" data-x="js"><span>questions.js</span><small>' + T('البنك كله بتعديلاتك — ترفعه في الريبو', 'Whole bank with your edits, ready for the repo') + '</small></button><button type="button" class="line" data-x="json"><span>JSON</span><small>' + T('البنك كله', 'Whole bank') + '</small></button><button type="button" class="line" data-x="csv"><span>CSV</span><small>' + T('للإكسل: السؤال، رقم الصح، الإجابات', 'For Excel: question, correct number, options') + '</small></button><button type="button" class="line" data-x="mine"' + (custom.length ? '' : ' disabled') + '><span>' + T('أسئلتي بس (JSON)', 'Only mine (JSON)') + '</span><small>' + nQ(custom.length) + '</small></button></div>', 'small');
    d.addEventListener('click', function (e) {
      var b = e.target.closest('[data-x]'); if (!b) return; var k = b.dataset.x, all = builtins().concat(customs()).map(plain);
      if (k === 'js') download('questions.js', questionsJs(), 'text/javascript'); if (k === 'json') download(ID + '-questions.json', JSON.stringify(all, null, 2)); if (k === 'mine') download(ID + '-my-questions.json', JSON.stringify(custom, null, 2));
      if (k === 'csv') download(ID + '-questions.csv', csv([['question', 'correct', 'option1', 'option2', 'option3', 'option4', 'option5', 'option6']].concat(all.map(function (q) { return [q.question, q.correct + 1].concat(q.answers); }))), 'text/csv');
      d.close();
    });
  }

  /* ---------- الإحصائيات ---------- */
  function drawStats() {
    var all = pool(), ok = all.filter(function (q) { return state(q._id) === 'ok'; }).length, acc = stats.answered ? Math.round(stats.correct / stats.answered * 100) : 0, hist = stats.history.slice(-12), y = new Date(); y.setDate(y.getDate() - 1);
    var live = stats.lastDay === dayStr() || stats.lastDay === dayStr(y) ? stats.dayStreak : 0, NAMES = { normal: T('تدريب', 'Practice'), exam: T('امتحان', 'Exam'), mistakes: T('أخطاء', 'Mistakes') };
    var tile = function (l, v) { return '<div><dt>' + l + '</dt><dd>' + v + '</dd></div>'; }, pc = function (h) { return num(h.total) ? Math.min(100, Math.round(num(h.correct) / num(h.total) * 100)) : 0; };
    app.innerHTML = '<div class="stats">' + head(T('إحصائياتي', 'My stats')) + (stats.games ? '<dl class="tiles">' + tile(T('أتقنت', 'Mastered'), '<span dir="ltr">' + ok + ' / ' + all.length + '</span>') + tile(T('دقة الإجابات', 'Accuracy'), acc + '%') + tile(T('جولات', 'Rounds'), stats.games) + tile(T('أفضل نتيجة', 'Best score'), stats.bestScore) + tile(T('أطول تتابع', 'Best streak'), stats.bestStreak) + tile(T('أيام متتالية', 'Day streak'), live + (stats.bestDayStreak > live ? ' <small>' + T('الأعلى ', 'best ') + stats.bestDayStreak + '</small>' : '')) + '</dl>' +
      (hist.length ? '<h2>' + T('آخر الجولات', 'Recent rounds') + '</h2><ul class="hist">' + hist.slice().reverse().map(function (h) { return '<li><span>' + (NAMES[h.mode] || '') + '<small>' + esc(new Date(num(h.at)).toLocaleDateString(isAr() ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short' })) + '</small></span><i class="meter"><i style="width:' + pc(h) + '%"></i></i><b dir="ltr">' + num(h.correct) + '/' + num(h.total) + '</b></li>'; }).join('') + '</ul>' : '') + '<button type="button" class="btn ghost danger-t" data-act="wipe">' + T('امسح الإحصائيات والأخطاء', 'Clear stats and mistakes') + '</button>' : empty(T('العب أول جولة علشان تظهر إحصائياتك', 'Play a round to see your stats'), '<button type="button" class="btn" data-act="practice">' + T('ابدأ التدريب', 'Practice') + '</button>')) + '</div>';
  }

  /* ---------- قائمة المتصدرين ---------- */
  function localBoard() { return arr(store.get('leaderboard', [])).filter(function (e) { return e && typeof e === 'object'; }).sort(function (a, b) { return num(b.score) - num(a.score); }); }
  function entryRow(e, i, btn) { return '<li' + (e.name && e.name === store.raw(NS + 'playerName') ? ' class="me"' : '') + '><b class="rk">' + (i + 1) + '</b><span class="nm"><bdi>' + esc(String(e.name || '').slice(0, 60)) + '</bdi><small><span dir="ltr">' + num(e.correct) + '/' + num(e.total) + '</span> · ' + esc(String(e.date || '').slice(0, 30)) + '</small></span><b class="pt">' + num(e.score) + '</b>' + (btn || '') + '</li>'; }
  var boardTab = C.firebase ? 'pub' : 'loc';
  function drawBoard() {
    app.innerHTML = '<div class="board">' + head(T('قائمة المتصدرين', 'Leaderboard')) + (C.firebase ? '<div class="seg"><button type="button" data-act="bt" data-v="pub" aria-pressed="' + (boardTab === 'pub') + '">' + T('كل الناس', 'Everyone') + '</button><button type="button" data-act="bt" data-v="loc" aria-pressed="' + (boardTab === 'loc') + '">' + T('الجهاز ده', 'This device') + '</button></div>' : '') + '<div id="lb"></div></div>';
    if (boardTab === 'pub') return drawPublic();
    var l = localBoard(); $('#lb').innerHTML = l.length ? '<ol class="lb">' + l.slice(0, 10).map(function (e, i) { return entryRow(e, i, '<button type="button" class="icon-btn" data-act="ldel" data-v="' + i + '" aria-label="' + esc(T('احذف نتيجة ', 'Delete score of ') + (e.name || '')) + '">' + ic('x') + '</button>'); }).join('') + '</ol>' : empty(T('لسه مفيش نتايج. خلّص جولة تدريب واحفظ اسمك.', 'No scores yet. Finish a practice round and save your name.'));
  }
  // القائمة العامة (Firestore): المكتبة بتتحمّل عند الحاجة بس، والنتيجة بتتحفظ دقيقة علشان عدد القراءات
  var fdb = null, pubCache = null, pubAt = 0;
  function script(u) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = function () { s.remove(); no(new Error('offline')); }; document.head.appendChild(s); }); }
  function limit(p, ms) { return Promise.race([p, new Promise(function (_, no) { setTimeout(function () { no(new Error('timeout')); }, ms || 10000); })]); }
  function fire() {
    if (fdb) return Promise.resolve(fdb);
    return (window.firebase ? Promise.resolve() : script(C.firebaseSdk + 'firebase-app-compat.js').then(function () { return script(C.firebaseSdk + 'firebase-firestore-compat.js'); })).then(function () { if (!firebase.apps || !firebase.apps.length) firebase.initializeApp(C.firebase); return (fdb = firebase.firestore()); });
  }
  function drawPublic() {
    var box = $('#lb'), show = function () {
      var own = arr(store.get('myScores', []));
      box.innerHTML = pubCache.length ? '<ol class="lb">' + pubCache.map(function (e, i) { return entryRow(e, i, '<button type="button" class="icon-btn" data-act="pdel" data-v="' + i + '" aria-label="' + esc(T('احذف نتيجة ', 'Delete score of ') + (e.name || '')) + (own.indexOf(e.id) >= 0 ? T(' (نتيجتك)', ' (yours)') : '') + '">' + ic('x') + '</button>'); }).join('') + '</ol>' : empty(T('لسه محدش سجّل. كن الأول.', 'No scores yet. Be the first.'));
    };
    if (pubCache && Date.now() - pubAt < 60000) return show();
    box.innerHTML = '<div class="load" role="status">' + T('جاري تحميل النتايج', 'Loading scores') + '<div class="wall mini" aria-hidden="true">' + wall(['', '', '', '', ''], 3) + '</div></div>';
    limit(fire().then(function (d) { return d.collection('leaderboard').orderBy('score', 'desc').limit(10).get({ source: 'server' }); })).then(function (s) { pubCache = s.docs.map(function (x) { return Object.assign({}, x.data(), { id: x.id }); }); pubAt = Date.now(); if (view === 'board' && boardTab === 'pub') show(); })
      .catch(function () { if (view === 'board' && boardTab === 'pub') box.innerHTML = empty(T('مقدرناش نوصل للقائمة العامة. اتأكد من النت وجرّب تاني.', 'Could not reach the public leaderboard. Check your connection.'), '<button type="button" class="btn" data-act="reload">' + T('جرّب تاني', 'Try again') + '</button>'); });
  }
  function publicDelete(i) {
    var e = pubCache && pubCache[i]; if (!e) return; var own = arr(store.get('myScores', [])).indexOf(e.id) >= 0;
    var run = function () { limit(fire().then(function (d) { return d.collection('leaderboard').doc(e.id).delete(); })).then(function () { pubCache = null; toast(T('اتحذفت النتيجة', 'Score deleted'), 'ok'); if (view === 'board') drawBoard(); }).catch(function (x) { toast(x && x.code === 'permission-denied' ? T('الحذف مقفول من قواعد الأمان', 'Deleting is blocked by the security rules') : T('الحذف ماتمش — جرّب تاني', 'Delete failed — try again'), 'bad'); }); };
    if (own) return ask(T('تحذف نتيجتك من القائمة العامة؟', 'Delete your score from the public board?'), T('احذف', 'Delete'), true).then(function (y) { if (y) run(); });
    var d = dialog(T('حذف نتيجة حد تاني', 'Delete someone’s score'), '<form><label>' + T('كلمة المرور', 'Password') + '<input type="password" name="p" autocomplete="off" required></label><p class="err" role="alert"></p><div class="row end"><button class="btn danger">' + T('احذف', 'Delete') + '</button></div></form>', 'small');
    $('form', d).onsubmit = function (ev) { ev.preventDefault(); if (ev.target.elements.p.value !== C.deleteCode) { $('.err', d).textContent = T('كلمة المرور غلط', 'Wrong password'); return; } d.close(); run(); };
  }
  function saveScore(name) {
    if (!last || last.res.saved || last.mode !== 'normal') return; name = name.trim().slice(0, 40); if (!name) return;
    last.res.saved = true; store.setRaw(NS + 'playerName', name);
    var e = { name: name, score: last.score, correct: last.res.ok, total: last.res.total, date: new Date().toLocaleDateString() };
    store.set('leaderboard', localBoard().concat([e]).sort(function (a, b) { return num(b.score) - num(a.score); }).slice(0, 50));
    var f = $('#savef'); if (f) f.remove();
    if (!C.firebase || last.hasCustom) { boardTab = 'loc'; toast(C.firebase ? T('اتحفظت على جهازك بس، علشان الجولة فيها أسئلة من عندك', 'Saved on this device only: the round had your own questions') : T('اتحفظت النتيجة', 'Score saved'), 'ok'); return go('board'); }
    toast(T('اتحفظت على جهازك — بننشرها', 'Saved on your device — publishing'));
    limit(fire().then(function (d) { return d.collection('leaderboard').add(Object.assign({}, e, { timestamp: new Date() })); })).then(function (r) { if (r && r.id) store.set('myScores', arr(store.get('myScores', [])).concat([r.id]).slice(-50)); pubCache = null; toast(T('اتنشرت في القائمة العامة', 'Published'), 'ok'); boardTab = 'pub'; if (view === 'results') go('board'); else if (view === 'board') drawBoard(); })
      .catch(function () { toast(T('النشر ما اتأكدش (مفيش نت أو مرفوض). النتيجة محفوظة على جهازك.', 'Publishing not confirmed. The score is saved on your device.'), 'bad'); });
  }

  /* ---------- نافذة الإعدادات ---------- */
  var installEvt = null; window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; });
  function settings() {
    var body = function () {
      return schema().map(function (g) {
        return '<fieldset><legend>' + g.t + '</legend>' + g.items.map(function (it) {
          var k = it[0], v = S(k), id = 's-' + k, dis = it[5] && !S(it[5]) ? ' disabled' : '', lab = '<label for="' + id + '">' + it[2] + (it[3] ? '<small>' + it[3] + '</small>' : '') + '</label>';
          if (it[1] === 'toggle') return '<div class="sett">' + lab + '<input type="checkbox" class="sw" role="switch" id="' + id + '" data-k="' + k + '"' + (v ? ' checked' : '') + dis + '></div>';
          if (it[1] === 'range') return '<div class="sett">' + lab + '<span class="rng"><input type="range" id="' + id + '" data-k="' + k + '" min="' + it[4][0] + '" max="' + it[4][1] + '" step="' + it[4][2] + '" value="' + num(v) + '"' + dis + '><output>' + num(v) + (it[6] || '') + '</output></span></div>';
          if (it[1] === 'colors') return '<div class="sett col"><span id="' + id + '">' + it[2] + '</span><div class="cols" role="radiogroup" aria-labelledby="' + id + '">' + COLORS.map(function (c) { return '<label data-color="' + c[0] + '"><input type="radio" name="color" data-k="color" value="' + c[0] + '"' + (v === c[0] ? ' checked' : '') + '><i></i>' + T(c[1], c[2]) + '</label>'; }).join('') + '</div></div>';
          return '<div class="sett">' + lab + '<select id="' + id + '" data-k="' + k + '"' + dis + '>' + it[4].map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(v) === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></div>';
        }).join('') + '</fieldset>';
      }).join('') + '<fieldset><legend>' + T('البيانات والتطبيق', 'Data and app') + '</legend><div class="row wrap"><button type="button" class="btn ghost" data-s="bk">' + T('نزّل نسخة احتياطية', 'Download backup') + '</button><label class="btn ghost file">' + T('استرجع نسخة', 'Restore backup') + '<input type="file" accept=".json,application/json" data-restore></label>' + (installEvt ? '<button type="button" class="btn ghost" data-s="inst">' + T('ثبّت كتطبيق', 'Install app') + '</button>' : '') + '<button type="button" class="btn ghost" data-s="keys">' + ic('keys') + T('اختصارات الكيبورد', 'Shortcuts') + '</button><button type="button" class="btn ghost danger-t" data-s="reset">' + T('امسح كل حاجة', 'Erase everything') + '</button></div></fieldset>';
    };
    pause(); if (R && view === 'quiz') saveRound();
    var d = dialog(T('الإعدادات', 'Settings'), body(), 'wide set-d'), B = $('.dlg-b', d);
    d.addEventListener('input', function (e) { if (e.target.type === 'range') e.target.nextSibling.textContent = e.target.value + (e.target.dataset.k === 'scale' ? '%' : ''); });
    d.addEventListener('change', function (e) {
      var t = e.target, k = t.dataset.k; if (t.hasAttribute('data-restore')) return readFile(t.files[0], 5e6, restore);
      if (!k) return; setS(k, t.type === 'checkbox' ? t.checked : t.type === 'range' ? +t.value : t.value);
      if (k === 'lang' || t.type === 'checkbox') { var top = B.scrollTop; B.innerHTML = body(); B.scrollTop = top; if (k === 'lang') $('h2', d).textContent = T('الإعدادات', 'Settings'); var f = $('[data-k="' + k + '"]', d); if (f) f.focus({ preventScroll: true }); }
    });
    d.addEventListener('click', function (e) {
      var b = e.target.closest('[data-s]'); if (!b) return;
      if (b.dataset.s === 'bk') backup(); if (b.dataset.s === 'keys') { d.close(); keysDialog(); } if (b.dataset.s === 'inst' && installEvt) { installEvt.prompt(); installEvt = null; }
      if (b.dataset.s === 'reset') ask(T('هيتمسح كل اللي متسجّل على الجهاز ده: النتايج والإحصائيات وأسئلتك والإعدادات. مش هيرجع.', 'Scores, stats, your questions and settings on this device will be erased for good.'), T('امسح', 'Erase'), true).then(function (y) { if (!y) return; ownKeys().forEach(store.del); location.reload(); });
    });
    d.addEventListener('close', function () { if (view === 'quiz') drawQuiz(true); else if (view === 'results' && last) drawResults(); else if (view === 'bank' && !S('bank')) go('home'); else render(view); });
  }
  function keysDialog() { var k = function (a, b) { return '<div><dt>' + a + '</dt><dd>' + b + '</dd></div>'; }; dialog(T('اختصارات الكيبورد', 'Keyboard shortcuts'), '<dl class="keys">' + k('<kbd>1</kbd>–<kbd>6</kbd> ' + T('أو', 'or') + ' <kbd>A</kbd>–<kbd>D</kbd>', T('اختيار الإجابة', 'Choose an option')) + k('<kbd>Enter</kbd>', T('السؤال التالي', 'Next question')) + k('<kbd>←</kbd> <kbd>→</kbd>', T('التنقل في الامتحان', 'Move in an exam')) + k('<kbd>F</kbd>', T('علامة للمراجعة (امتحان)', 'Flag (exam)')) + k('<kbd>M</kbd>', T('خريطة الأسئلة (امتحان)', 'Question map (exam)')) + k('<kbd>H</kbd> <kbd>S</kbd> <kbd>T</kbd>', T('حذف إجابتين، تخطّي، وقت زيادة', '50:50, skip, extra time')) + k('<kbd>Esc</kbd>', T('قفل النافذة', 'Close the dialog')) + k('<kbd>?</kbd>', T('القائمة دي', 'This list')) + '</dl>', 'small'); }
  function ownKeys() { var o = []; try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k.indexOf(NS) === 0 || k === KKEY || k.indexOf(KKEY + ':') === 0) o.push(k); } } catch (_) {} return o; }
  function backup() { var data = {}; ownKeys().forEach(function (k) { data[k] = store.raw(k); }); download(ID + '-backup-' + dayStr() + '.json', JSON.stringify({ app: ID, at: new Date().toISOString(), data: data }, null, 2)); toast(T('اتنزّلت النسخة', 'Backup downloaded'), 'ok'); }
  function restore(text) {
    var j; try { j = JSON.parse(text); } catch (_) {} if (!j || !j.data || typeof j.data !== 'object') return toast(T('الملف ده مش نسخة احتياطية', 'Not a backup file'), 'bad');
    if (j.app && j.app !== ID) return toast(T('النسخة دي من موقع تاني (' + String(j.app).slice(0, 40) + ')', 'This backup belongs to another site'), 'bad');
    var ks = Object.keys(j.data).filter(function (k) { return (k.indexOf(NS) === 0 || k === KKEY) && typeof j.data[k] === 'string'; }); if (!ks.length) return toast(T('النسخة فاضية', 'The backup is empty'), 'bad');
    ask(T('بياناتك الحالية هتتبدّل بالنسخة دي.', 'Your current data will be replaced.'), T('استرجع', 'Restore'), true).then(function (y) { if (!y) return; ownKeys().forEach(store.del); ks.forEach(function (k) { store.setRaw(k, j.data[k]); }); R = null; location.reload(); });
  }

  /* ================= الأحداث ================= */
  var ACT = {
    home: function () { go('home'); }, quit: function () { saveRound(); go('home'); toast(T('الجولة محفوظة — كمّلها وقت ما تحب', 'Round saved — resume any time')); },
    practice: function () { fresh('normal'); }, exam: function () { fresh('exam'); }, mistakes: function () { fresh('mistakes'); }, resume: resume,
    size: function (b) { setS('roundSize', b.dataset.v); drawHome(); var f = $('[data-act="size"][data-v="' + b.dataset.v + '"]'); if (f) f.focus(); },
    ans: function (b) { focusK = b.dataset.k; answer(+b.dataset.k); }, next: next, prev: function () { jump(R.i - 1); }, ll: function (b) { lifeline(b.dataset.v); }, map: mapDialog,
    flag: function () { if (R.flag[R.i]) delete R.flag[R.i]; else R.flag[R.i] = 1; saveRound(); drawQuiz(true); $('.flag', app).focus(); },
    bank: function () { go('bank'); }, mine: function () { go('mine'); }, stats: function () { go('stats'); }, board: function () { go('board'); },
    again: function () { start(last.mode === 'exam' ? 'exam' : last.mode === 'mistakes' && mistakeList().length ? 'mistakes' : 'normal'); }, redo: function () { start('mistakes', last.qs.filter(function (x, i) { return last.ans[i] !== x.q.correct; }).map(function (x) { return x.id; })); },
    csv: function () { download(ID + '-' + dayStr() + '.csv', resultCsv(), 'text/csv'); }, print: function () { window.print(); }, share: share, rev: function (b) { revWrong = b.dataset.v === 'wrong'; drawReview(); },
    bf: function (b) { bankF = b.dataset.v; bankN = 60; $$('[data-act="bf"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); bankList(); }, more: function () { bankN += 100; bankList(); }, show: function (b) { b.closest('.card').classList.remove('hide'); b.remove(); },
    edit: function (b) { var q = find(b.dataset.id); if (q) editDialog(q); }, 'new': function () { editDialog(null); }, exp: exportDialog, revert: function (b) { delete overrides[b.dataset.id]; store.set('overrides', overrides); drawMine(); },
    del: function (b) { var q = find(b.dataset.id); if (!q || q._c == null) return; var x = custom.splice(q._c, 1)[0]; store.set('custom', custom); drawMine(); toast(T('اتحذف السؤال', 'Question deleted'), '', { label: T('تراجع', 'Undo'), run: function () { custom.splice(q._c, 0, x); store.set('custom', custom); refresh(); } }); },
    wipe: function () { ask(T('تمسح الإحصائيات وقائمة الأخطاء؟ قائمة المتصدرين مش هتتأثر.', 'Clear stats and mistakes? The leaderboard stays.'), T('امسح', 'Clear'), true).then(function (y) { if (y) { stats = EMPTY(); mistakes = {}; savePlayer(); drawStats(); } }); },
    bt: function (b) { boardTab = b.dataset.v; drawBoard(); }, reload: function () { drawBoard(); }, pdel: function (b) { publicDelete(+b.dataset.v); },
    ldel: function (b) { var l = localBoard(), x = l.splice(+b.dataset.v, 1)[0]; store.set('leaderboard', l); drawBoard(); toast(T('اتحذفت النتيجة', 'Score deleted'), '', { label: T('تراجع', 'Undo'), run: function () { store.set('leaderboard', localBoard().concat([x])); if (view === 'board') drawBoard(); } }); }
  };
  function fresh(mode) { if (!loadRound()) return start(mode); ask(T('عندك جولة مفتوحة. لو بدأت جديدة القديمة هتتمسح.', 'You have an open round. Starting a new one discards it.'), T('ابدأ جديدة', 'Start new'), true).then(function (y) { if (y) start(mode); }); }
  app.addEventListener('click', function (e) { var b = e.target.closest('[data-act]'); if (b && !b.disabled && ACT[b.dataset.act]) ACT[b.dataset.act](b); });
  app.addEventListener('submit', function (e) { e.preventDefault(); if (e.target.id === 'savef') saveScore(e.target.elements.n.value); });
  document.addEventListener('keydown', function (e) {
    if ($('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey || e.repeat || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.key === '?' || e.key === '؟') return keysDialog();
    if (view !== 'quiz' || !R) return;
    // e.code علشان الاختصارات تشتغل والكيبورد على العربي كمان
    var k = e.key, map = { '١': 0, '٢': 1, '٣': 2, '٤': 3, '٥': 4, '٦': 5 }, code = e.code || '', p = /^[1-6]$/.test(k) ? k - 1 : k in map ? map[k] : /^Key[A-D]$/.test(code) ? code.charCodeAt(3) - 65 : -1, exam = R.mode === 'exam';
    if (p >= 0) { var x = R.qs[R.i]; if (p < x.ord.length) { e.preventDefault(); focusK = x.ord[p]; answer(x.ord[p]); } return; }
    if (k === 'Enter') { if (e.target.closest && e.target.closest('button,a,summary')) return; e.preventDefault(); return next(); }
    if (exam && (k === 'ArrowLeft' || k === 'ArrowRight')) { e.preventDefault(); return jump(R.i + ((k === 'ArrowLeft') === isAr() ? 1 : -1)); }
    if (exam && code === 'KeyF') return ACT.flag(); if (exam && code === 'KeyM') return mapDialog();
    if (!exam && code === 'KeyH') lifeline('fifty'); if (!exam && code === 'KeyS') lifeline('skip'); if (!exam && code === 'KeyT') lifeline('time');
  });
  document.addEventListener('visibilitychange', function () { if (!R || view !== 'quiz') return music(); if (document.hidden) { saveRound(); pause(); } else if (!$('dialog[open]')) { startTick(); if (R && R.mode !== 'exam' && R.ans[R.i] !== null && num(S('autoNext'))) autoId = setTimeout(next, num(S('autoNext'))); } music(); });
  window.addEventListener('pagehide', function () { if (R) saveRound(); });
  // نفس الموقع مفتوح في تابين: التاب التاني ياخد آخر بيانات
  window.addEventListener('storage', function (e) { if (!e.key || e.key.indexOf(NS) !== 0) return; if (e.key === NS + 'stats' || e.key === NS + 'mistakes') loadPlayer(); if (e.key === NS + 'custom') custom = arr(store.get('custom', [])).filter(function (q) { return !problems(q).length; }).map(clean); if (e.key === NS + 'overrides') overrides = obj(store.get('overrides', {})); });

  /* ================= البداية ================= */
  $('#btn-settings').onclick = settings; $('#btn-home').onclick = function (e) { e.preventDefault(); if (view === 'quiz' && R) return ACT.quit(); go('home'); };
  $('#btn-sound').onclick = function () { soundOn = !soundOn; store.setRaw(NS + 'soundEnabled', String(soundOn)); paintHeader(); music(); toast(soundOn ? T('الصوت شغال', 'Sound on') : T('الصوت مقفول', 'Sound off')); };
  applyLook(); go('home', 1);
  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  window.addEventListener('offline', function () { toast(T('مفيش نت — الأسئلة شغالة عادي', 'Offline — the quiz still works')); });
  // للاختبار الآلي
  window.Quiz = { pool: pool, problems: problems, order: order, broken: broken, round: function () { return R; }, last: function () { return last; }, start: start, answer: answer, next: next, S: S, set: setS, parseImport: parseImport, questionsJs: questionsJs, resultCsv: resultCsv, importText: importText, finish: finish };
})();
