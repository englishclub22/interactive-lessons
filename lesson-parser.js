/* LessonSpark — parser: raw lesson text -> structured lesson -> interactive page.
   Runs in the browser (window.LessonParser) and in Node (module.exports). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LessonParser = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ---------------- text helpers ---------------- */

  var AR_DIGITS = { '\u0660': '0', '\u0661': '1', '\u0662': '2', '\u0663': '3', '\u0664': '4', '\u0665': '5', '\u0666': '6', '\u0667': '7', '\u0668': '8', '\u0669': '9', '\u06F0': '0', '\u06F1': '1', '\u06F2': '2', '\u06F3': '3', '\u06F4': '4', '\u06F5': '5', '\u06F6': '6', '\u06F7': '7', '\u06F8': '8', '\u06F9': '9' };

  function latinDigits(s) {
    return String(s == null ? '' : s).replace(/[\u0660-\u0669\u06F0-\u06F9]/g, function (d) { return AR_DIGITS[d] || d; });
  }

  var AR_DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;

  function normalize(s) {
    return latinDigits(String(s == null ? '' : s))
      .replace(AR_DIACRITICS, '')
      .replace(/[\u0623\u0625\u0622]/g, '\u0627')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      .replace(/[\u2018\u2019\u201B\u00B4\u0060]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\s\u00A0]+/g, ' ')
      .trim()
      .toLowerCase()
      .replace(/^[\s.,;:!?\-\u061F\u060C\u061B\u066A-\u066D"']+|[\s.,;:!?\-\u061F\u060C\u061B\u066A-\u066D"']+$/g, '')
      .trim();
  }

  function arabicRatio(s) {
    var ar = 0, total = 0, i, c;
    s = String(s || '');
    for (i = 0; i < s.length; i++) {
      c = s.charCodeAt(i);
      if (c >= 0x0600 && c <= 0x06FF) { ar++; total++; }
      else if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 0x00C0 && c <= 0x024F)) total++;
    }
    return total ? ar / total : 0;
  }

  function dirOf(text) {
    return arabicRatio(text) > 0.3 ? 'rtl' : 'ltr';
  }

  function words(s) {
    return String(s || '').split(/\s+/).filter(function (w) { return w.length; });
  }

  function wordCount(s) { return words(s).length; }

  function tidy(s) {
    return String(s == null ? '' : s)
      .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '')
      .replace(/\s+/g, ' ')
      .replace(/^[\s\-–—•*.,;:]+/, '')
      .replace(/[\s]+$/, '')
      .trim();
  }

  function endsSentence(s) {
    return /[.!?\u061F\u3002]$/.test(String(s || '').trim());
  }

  function splitSentences(text) {
    var out = [], buf = '', s = String(text || '');
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      buf += ch;
      if (ch === '.' || ch === '!' || ch === '?' || ch === '\u061F' || ch === '\u06D4' || ch === '\u3002') {
        var prev = s[i - 1] || '', next = s[i + 1] || '';
        if (/\d/.test(prev) && /\d/.test(next)) continue;           // 3.5
        if (next && !/[\s"'”’)\]]/.test(next)) continue;            // inside a token
        out.push(tidy(buf)); buf = '';
      }
    }
    if (tidy(buf)) out.push(tidy(buf));
    return out.filter(function (x) { return x.length > 1; });
  }

  /* ---------------- stop words ---------------- */

  var STOP = {};
  ('a an the and or but if of to in on at for with from by as is are was were be been being am it its this that these those ' +
   'he she they we you i his her their our your my me him them us not no do does did doing have has had having will would can could ' +
   'should may might must shall there here what which who whom whose when where why how all any some more most other into over under ' +
   'than then so such only own same too very just about above after again against because before below between both during each few ' +
   'further off once out up down while also another many much like get gets got make makes made use used using one two first ' +
   'ثم بل لكن لا لم لن ما ماذا كيف لماذا متى أين كل بعض غير بين عند منذ حتى إذا اذا كما أيضا أيضاً هناك هنالك به بها له لها لهم منه ' +
   'منها عليه عليها وهو وهي وكان وقد كذلك حيث أي اي أن ان إن قد لقد وهو فيها فيه منها الي الى علي عن مع هذا هذه ذلك تلك التي الذي ' +
   'الذين هو هي هم هن أنا أنت نحن كان كانت يكون تكون اكثر أكثر يمكن جدا جداً').split(/\s+/).forEach(function (w) { if (w) STOP[w] = 1; });

  function isStop(w) { return !!STOP[normalize(w)]; }

  /* ---------------- line classification ---------------- */

  function isPageNumber(s) {
    var t = latinDigits(s).trim();
    if (/^[-–—(\[]?\s*(page|صفحة|صفحه)?\s*\d{1,4}\s*([-–—)\]]|\s*(of|من|\/)\s*\d{1,4})?\s*$/i.test(t)) return true;
    if (/^\d{1,4}\s*\/\s*\d{1,4}$/.test(t)) return true;
    return false;
  }

  var RE_MD = /^#{1,6}\s+(.+)$/;
  var RE_BOLD_LINE = /^\*\*(.+)\*\*$/;
  var RE_LABEL = /^(section|part|unit|chapter|lesson|topic|activity|reading|vocabulary|grammar|exercise|الدرس|الوحدة|الفصل|الموضوع|النشاط|المحور|القواعد|المفردات|القراءة|التدريب)\b\s*([\dIVXivx\u0660-\u0669]{0,4})\s*[:：.\-–—]?\s*(.*)$/i;
  var RE_AR_ORD = /^(أولاً|أولا|ثانياً|ثانيا|ثالثاً|ثالثا|رابعاً|رابعا|خامساً|خامسا|سادساً|سادسا|سابعاً|سابعا|ثامناً|تاسعاً|عاشراً|أخيراً|اخيرا|المقدمة|مقدمة|الخاتمة|خاتمة|التعريف|تعريف|الأنواع|أنواع|الأهمية|أهمية|الخصائص|خصائص|الأمثلة|أمثلة|ملاحظات|نشاط|تقويم|أهداف|عناصر|مكونات|خطوات|الخطوات|النتائج|الخلاصة|خلاصة)\s*[:：\-–—.]?\s*(.*)$/;
  var RE_NUM = /^(\d{1,2})\s*[.)\-–:]\s+(.+)$/;
  var RE_BULLET = /^([-•*–—◦▪·●○]|\u2022)\s+(.+)$/;
  var RE_SHORT_COLON = /^(.{2,70})[:：]$/;
  var RE_CAPS = /^[A-Z\u0621-\u064A][A-Z0-9\u0621-\u064A \-'&,.\/()]{2,68}$/;

  function capsHeading(s) {
    if (/[\u0621-\u064A]/.test(s)) return null;
    if (!RE_CAPS.test(s)) return null;
    var letters = s.replace(/[^A-Za-z\u0621-\u064A]/g, '');
    if (letters.length < 3) return null;
    var upper = s.replace(/[^A-Za-z]/g, '');
    var isUpper = !upper || upper === upper.toUpperCase();
    if (!isUpper) return null;
    if (wordCount(s) > 9) return null;
    return tidy(s);
  }

  function headingOf(s, ctx) {
    var m;
    if (/^[-•*–—◦▪·●○]\s+/.test(s)) return null;   // a bullet is never a heading
    if ((m = RE_MD.exec(s))) return tidy(m[1]);
    if ((m = RE_BOLD_LINE.exec(s))) { var b = tidy(m[1]); if (b && b.length <= 80) return b; }
    if ((m = RE_AR_ORD.exec(s))) {
      var whole = tidy(s.replace(/[:：\-–—.]\s*$/, ''));
      if (whole && wordCount(whole) <= 12) return whole;
    }
    if ((m = RE_LABEL.exec(s))) {
      var lw = tidy(s.replace(/[:：\-–—.]\s*$/, ''));
      if (lw && wordCount(lw) <= 12 && !endsSentence(lw)) return lw;
    }
    if ((m = RE_SHORT_COLON.exec(s))) {
      var h = tidy(m[1]);
      if (h && wordCount(h) <= 10 && !/^https?$/i.test(h)) return h;
    }
    if ((m = RE_NUM.exec(s))) {
      var num = parseInt(m[1], 10), body = tidy(m[2]);
      if (num === ctx.nextNum && wordCount(body) <= 10 && body.length <= 70 && !endsSentence(body) && !/[?؟]/.test(body)) {
        ctx.nextNum = num + 1;
        return body;
      }
      return null;
    }
    // a short question line opens a section: "Why do we save water?"
    if (/[?\u061F]$/.test(s) && s.length <= 70 && wordCount(s) <= 11) return tidy(s);
    var caps = capsHeading(s);
    if (caps) return caps;
    // short title-like line that opens a block and is followed by longer prose
    if ((ctx.blankBefore || ctx.prevEnds || ctx.prevStructural) && !endsSentence(s) && s.length <= 70 && wordCount(s) <= 8 && !/[?؟]/.test(s)) {
      var nxt = ctx.next;
      if (nxt && (nxt.length > s.length + 25 || /^([-•*]|\d{1,2}[.)])\s+/.test(nxt))) return tidy(s);
    }
    return null;
  }

  /* ---------------- term detection ---------------- */

  var DEF_RE = [
    /^(.{2,60}?)\s*[:：]\s+(.{12,})$/,
    /^(.{2,60}?)\s*[=–—]\s+(.{12,})$/,
    /^(.{2,60}?)\s+(?:is|are)\s+((?:the|a|an|one of)\s+.{12,})$/i,
    /^(.{2,60}?)\s+(?:means|refers to|is defined as|stands for|is called)\s+(.{12,})$/i,
    /^(.{2,60}?)\s+(?:هو|هي|هما|تعني|يعني|عبارة عن|هي عبارة عن|هي عملية|هو عملية)\s+(.{12,})$/
  ];
  var BAD_TERM_START = /^(it|this|that|these|those|there|they|he|she|we|you|i|the|a|an|his|her|its|their|our|my|هو|هي|هذا|هذه|ذلك|تلك|هناك|هم|هن|هما|أن|ان|إن)(?=\s|$)/i;

  function termFromLine(s) {
    for (var i = 0; i < DEF_RE.length; i++) {
      var m = DEF_RE[i].exec(s);
      if (!m) continue;
      var term = tidy(m[1]).replace(/^[-–—•*]\s*/, '');
      var def = tidy(m[2]);
      if (!term || !def) continue;
      if (term.length > 48 || wordCount(term) > 5) continue;
      if (/[.!?؟]$/.test(term)) continue;
      if (BAD_TERM_START.test(term) && i >= 2) continue;
      if (/^(http|www)/i.test(term)) continue;
      if (def.length < 10) continue;
      // a "Term: value" line where the value is a whole sentence is still a definition;
      // a line that reads like a heading was already handled above.
      return { term: cleanTerm(term), def: def };
    }
    return null;
  }

  function cleanTerm(t) {
    var s = tidy(t);
    var m = /^(?:the|a|an)\s+(.{2,})$/i.exec(s);
    if (m) s = m[1];
    return s.replace(/^["'«(\[]+|["'»)\]]+$/g, '').trim();
  }

  /* ---------------- raw text -> lesson ---------------- */

  function normalizeRaw(raw) {
    var t = String(raw == null ? '' : raw)
      .replace(/\r\n?/g, '\n')
      .replace(/\u00A0/g, ' ')
      .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '')
      .replace(/[ \t]+$/gm, '');
    // join a word broken across a line by a hyphen
    t = t.replace(/([A-Za-z\u0600-\u06FF])-\n([a-z\u0600-\u06FF])/g, '$1$2');
    // join wrapped lines: previous line has no sentence end and the next starts lower-case
    var lines = t.split('\n'), out = [];
    for (var i = 0; i < lines.length; i++) {
      var cur = lines[i];
      var prevOut = out.length ? out[out.length - 1] : null;
      var trimmed = cur.trim();
      var isStruct = !trimmed || /^#{1,6}\s/.test(trimmed) || /^([-•*–—◦]|\d{1,2}[.)])\s+/.test(trimmed) || /^\*\*/.test(trimmed) ||
        /^.{2,60}?\s*[=–—]\s+/.test(trimmed) || /^.{2,40}?[:：]\s+/.test(trimmed) ||
        /^(grade|class|year|level|stage|subject|الصف|المرحلة|المستوى|المادة)\b/i.test(trimmed);
      if (prevOut != null && prevOut.trim() && trimmed && !isStruct) {
        var p = prevOut.trim();
        var startsLower = /^[a-z\u0600-\u06FF]/.test(trimmed);
        if (!endsSentence(p) && startsLower && p.length >= 55 && !/:$/.test(p)) {
          out[out.length - 1] = p + ' ' + trimmed;
          continue;
        }
      }
      out.push(cur);
    }
    return out.join('\n');
  }

  function parse(raw) {
    var text = normalizeRaw(raw);
    var rawLines = text.split('\n');
    var items = [], sawBlank = true;
    for (var i = 0; i < rawLines.length; i++) {
      var t = rawLines[i].trim();
      if (!t) { sawBlank = true; continue; }
      if (isPageNumber(t)) continue;
      items.push({ text: t, blankBefore: sawBlank });
      sawBlank = false;
    }

    var lesson = { title: '', subject: '', grade: '', sections: [], issues: [] };
    var ctx = { nextNum: 1 };
    var cur = null;
    var started = false;

    function ensure(issue) {
      if (cur) return cur;
      cur = { heading: '', points: [], terms: [], body: [] };
      lesson.sections.push(cur);
      return cur;
    }

    for (var k = 0; k < items.length; k++) {
      var s = items[k].text;
      ctx.blankBefore = items[k].blankBefore;
      ctx.prevEnds = k > 0 ? endsSentence(items[k - 1].text) : true;
      ctx.prevStructural = k > 0 ? !!ctx.markStructural : true;
      ctx.markStructural = false;
      ctx.next = items[k + 1] ? items[k + 1].text : '';

      if (!started && !RE_NUM.test(s) && !RE_BULLET.test(s) && s.length <= 110 && wordCount(s) <= 14) {
        lesson.title = tidy(s).replace(/[:：]\s*$/, '');
        started = true;
        ctx.markStructural = true;
        continue;
      }
      started = true;

      var gm = /^(grade|class|year|level|stage|الصف|المرحلة|المستوى)(?=\s|[:：\-]|$)\s*[:：\-]?\s*(.{0,24})$/i.exec(s);
      if (gm && wordCount(s) <= 5 && !lesson.grade) {
        lesson.grade = tidy(s.replace(/[:：]\s*$/, ''));
        ctx.markStructural = true;
        continue;
      }
      var sm = /^(subject|المادة|الماده)\s*[:：]\s*(.+)$/i.exec(s);
      if (sm) { lesson.subject = tidy(sm[2]); ctx.markStructural = true; continue; }

      var head = headingOf(s, ctx);
      if (head) {
        cur = { heading: head, points: [], terms: [], body: [] };
        lesson.sections.push(cur);
        ctx.markStructural = true;
        continue;
      }

      var bm = RE_BULLET.exec(s);
      if (bm) {
        ensure().body.push({ type: 'point', text: tidy(bm[2]) });
        continue;
      }
      var nm = RE_NUM.exec(s);
      if (nm) {
        // a numbered line that is not a heading is a list item
        ensure().body.push({ type: 'point', text: tidy(nm[2]) });
        continue;
      }
      ensure().body.push({ type: 'para', text: tidy(s) });
    }

    // post-process: terms, points, headings
    var ar = dirOf(text) === 'rtl';
    lesson.sections.forEach(function (sec) {
      var points = [], terms = [], seenTerm = {};
      sec.body.forEach(function (b) {
        var d = termFromLine(b.text);
        if (d) {
          var sents = splitSentences(d.def);
          if (sents.length > 1) {
            d.def = sents[0];
            sents.slice(1).forEach(function (sn) { if (sn.length >= 18) points.push(sn); });
          }
          pushTerm(terms, seenTerm, d);
          return;
        }
        if (b.type === 'point') { points.push(b.text); return; }
        splitSentences(b.text).forEach(function (sn) {
          if (sn.length >= 18) points.push(sn);
        });
      });
      // merge duplicate / near-duplicate points
      var seen = {};
      sec.points = points.filter(function (p) {
        var key = normalize(p);
        if (!key || seen[key]) return false;
        seen[key] = 1;
        return true;
      }).slice(0, 12);
      sec.terms = terms.slice(0, 8);
      delete sec.body;
      if (!sec.heading) sec.heading = ar ? 'نظرة عامة' : 'Overview';
    });

    lesson.sections = lesson.sections.filter(function (sec) {
      if (!sec.points.length && !sec.terms.length) {
        lesson.issues.push((ar ? 'القسم «' : 'The section "') + sec.heading + (ar ? '» مفيش تحته نص.' : '" has no text under it.'));
        return false;
      }
      return true;
    });

    if (!lesson.sections.length) {
      lesson.issues.push(ar
        ? 'مفيش نص مفهوم في اللي اتلزق. الصق نص الدرس كامل.'
        : 'No readable lesson text was found. Paste the whole lesson.');
    }
    if (!lesson.title) {
      lesson.title = ar ? 'درس بدون عنوان' : 'Untitled lesson';
      lesson.issues.push(ar ? 'مفيش عنوان واضح، حطّيت عنوان مبدئي — تقدر تغيّره.' : 'No clear title was found, so a placeholder title was added. Change it if you like.');
    }
    var sectionless = lesson.sections.length === 1 && !lesson.sections[0].heading;
    if (sectionless) lesson.sections[0].heading = ar ? 'المحتوى' : 'Content';
    lesson.dir = dirOf(text);
    return lesson;
  }

  function pushTerm(terms, seen, t) {
    var key = normalize(t.term);
    if (!key || seen[key]) return;
    seen[key] = 1;
    terms.push({ term: t.term, def: t.def });
  }

  /* ---------------- editor text <-> lesson ---------------- */

  function toEditor(lesson) {
    var out = [];
    if (lesson.title) out.push('TITLE: ' + lesson.title);
    if (lesson.subject) out.push('SUBJECT: ' + lesson.subject);
    if (lesson.grade) out.push('GRADE: ' + lesson.grade);
    out.push('');
    lesson.sections.forEach(function (sec) {
      out.push('# ' + sec.heading);
      (sec.terms || []).forEach(function (t) {
        out.push('TERM: ' + t.term + ' = ' + t.def);
      });
      (sec.points || []).forEach(function (p) { out.push('- ' + p); });
      out.push('');
    });
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  function parseEditor(text) {
    var lesson = { title: '', subject: '', grade: '', sections: [], issues: [], dir: dirOf(text) };
    var cur = null;
    var lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n');
    var ar = lesson.dir === 'rtl';

    for (var i = 0; i < lines.length; i++) {
      var s = lines[i].replace(/\s+$/, '');
      var t = s.trim();
      if (!t) continue;
      var m;
      if ((m = /^(TITLE|SUBJECT|GRADE)\s*[:：]\s*(.*)$/i.exec(t))) {
        var key = m[1].toLowerCase();
        lesson[key] = tidy(m[2]);
        continue;
      }
      if ((m = /^(?:#+|SECTION|HEADING|قسم)\s*[:：]?\s*(.*)$/i.exec(t))) {
        cur = { heading: tidy(m[1]) || (ar ? 'قسم' : 'Section'), points: [], terms: [] };
        lesson.sections.push(cur);
        continue;
      }
      if (!cur) { cur = { heading: '', points: [], terms: [] }; lesson.sections.push(cur); }
      if ((m = /^TERM\s*[:：]\s*(.+)$/i.exec(t))) {
        var body = m[1];
        var sep = body.indexOf('=');
        if (sep < 0) sep = body.search(/[–—]/);
        if (sep < 0) sep = body.indexOf(':');
        if (sep < 0) sep = body.indexOf('：');
        if (sep > 0) {
          var term = tidy(body.slice(0, sep));
          var def = tidy(body.slice(sep + 1));
          if (term && def) { cur.terms.push({ term: term, def: def }); continue; }
        }
        lesson.issues.push((ar ? 'سطر TERM من غير تعريف: ' : 'A TERM line has no definition: ') + t.slice(0, 60));
        continue;
      }
      if ((m = /^[-•*–—◦▪·]\s*(.+)$/.exec(t))) {
        cur.points.push(tidy(m[1]));
        continue;
      }
      splitSentences(t).forEach(function (sn) { if (sn.length > 1) cur.points.push(sn); });
    }

    lesson.sections.forEach(function (sec) {
      if (!sec.heading) sec.heading = lesson.title || (ar ? 'المحتوى' : 'Content');
      var seen = {};
      sec.points = sec.points.filter(function (p) {
        var k = normalize(p);
        if (!k || seen[k]) return false;
        seen[k] = 1;
        return true;
      }).slice(0, 16);
      sec.terms = sec.terms.slice(0, 10);
    });
    lesson.sections = lesson.sections.filter(function (sec) { return sec.points.length || sec.terms.length; });
    if (!lesson.title) lesson.title = ar ? 'درس' : 'Lesson';
    return lesson;
  }

  /* ---------------- quiz generation ---------------- */

  function hashSeed(str) {
    var h = 2166136261, i;
    str = String(str || '');
    for (i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function rngFrom(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, rnd) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  function blankableWords(sentence, topicWords) {
    var ws = words(sentence), out = [];
    for (var i = 0; i < ws.length; i++) {
      var raw = ws[i];
      var w = raw.replace(/^[^A-Za-z\u0621-\u064A0-9]+|[^A-Za-z\u0621-\u064A0-9]+$/g, '');
      if (w.length < 4) continue;
      if (/^\d+$/.test(w)) continue;
      if (isStop(w)) continue;
      if (i === 0) continue;
      if (/ly$/i.test(w) && w.length < 9) continue;      // adverbs make weak blanks
      var score = Math.min(w.length, 12);
      if (topicWords) {
        var n = topicWords[normalize(w)] || 0;
        if (n >= 2) score += 6;      // a word the lesson keeps using is worth asking about
      }
      out.push({ word: w, index: i, score: score });
    }
    return out.sort(function (a, b) { return b.score - a.score; });
  }

  function buildQuiz(lesson, seed) {
    var rnd = rngFrom(seed || 1);
    var ar = dirOf(JSON.stringify(lesson.sections) + lesson.title) === 'rtl';
    var sents = [];
    var PRONOUN_START = /^(it|this|that|these|those|they|he|she|we|you|there|هو|هي|هذا|هذه|ذلك|تلك|هم|هن|هما)(?=\s|$)/i;
    lesson.sections.forEach(function (sec, si) {
      (sec.points || []).forEach(function (p) {
        splitSentences(p).forEach(function (sn) {
          if (wordCount(sn) < 7 || wordCount(sn) > 34) return;
          if (PRONOUN_START.test(sn)) return;      // "It takes place…" means nothing on its own
          sents.push({ text: sn, sec: si, heading: sec.heading });
        });
      });
    });
    var terms = [];
    lesson.sections.forEach(function (sec) {
      (sec.terms || []).forEach(function (t) {
        if (t.term && t.def) terms.push({ term: t.term, def: t.def, sec: sec.heading });
      });
    });

    var topicWords = {};
    terms.forEach(function (t) { words(t.term).forEach(function (w) { topicWords[normalize(w)] = 1; }); });
    sents.forEach(function (s) {
      words(s.text).forEach(function (w) {
        if (w.length > 3) topicWords[normalize(w)] = (topicWords[normalize(w)] || 0) + 1;
      });
    });

    var questions = [];
    var usedTerm = {};
    var usedSent = {};
    var usedSec = {};

    function pickSentence(needBlank) {
      var pool = sents.filter(function (s) {
        if (usedSent[normalize(s.text)]) return false;
        if (needBlank && !blankableWords(s.text, topicWords).length) return false;
        return true;
      });
      if (!pool.length) return null;
      var fresh = pool.filter(function (s) { return !usedSec[s.sec]; });
      var list = fresh.length ? fresh : pool;
      var pick = list[Math.floor(rnd() * list.length)];
      usedSent[normalize(pick.text)] = 1;
      usedSec[pick.sec] = 1;
      return pick;
    }

    function blankQ(topicWords) {
      var s = pickSentence(true);
      if (!s) return null;
      var cands = blankableWords(s.text, topicWords);
      if (!cands.length) return null;
      var top = cands.slice(0, Math.min(3, cands.length));
      var pick = top[Math.floor(rnd() * top.length)];
      var idx = 0, count = 0, target = s.text;
      // replace the n-th occurrence of the word
      var ws = s.text.split(/(\s+)/);
      for (var i = 0; i < ws.length; i++) {
        if (!/\S/.test(ws[i])) continue;
        var bare = ws[i].replace(/^[^A-Za-z\u0621-\u064A0-9]+|[^A-Za-z\u0621-\u064A0-9]+$/g, '');
        if (bare === pick.word && idx === 0) { ws[i] = ws[i].replace(bare, '_____'); break; }
      }
      target = ws.join('');
      return {
        type: 'blank',
        prompt: target,
        answer: pick.word,
        accept: [pick.word],
        explain: s.text,
        heading: s.heading
      };
    }

    var tfCount = 0;
    function tfQ() {
      tfCount++;
      var wantFalse = tfCount === 1;
      // a definition swapped with the wrong one makes a fair false statement
      if (terms.length >= 2 && (wantFalse || rnd() < 0.55)) {
        var ci = Math.floor(rnd() * terms.length);
        var right = terms[ci];
        var wrongPool = terms.filter(function (t) {
          var a = normalize(t.def), b = normalize(right.def);
          return a !== b && a.indexOf(normalize(right.term)) < 0;
        });
        var useWrong = wrongPool.length && (wantFalse || rnd() < 0.5);
        var def = useWrong ? wrongPool[Math.floor(rnd() * wrongPool.length)].def : right.def;
        var stmt = ar ? (right.term + ' هو ' + def) : (right.term + ' means ' + def);
        stmt = stmt.replace(/[.\s]+$/, '') + '.';
        return {
          type: 'tf',
          prompt: stmt,
          answer: !useWrong,
          explain: right.term + ' = ' + right.def,
          heading: right.sec
        };
      }
      var s = pickSentence(false);
      if (!s) return null;
      var text = s.text;
      var numRe = /\d+(?:[.,]\d+)?/g;
      var nums = text.match(numRe) || [];
      var otherNums = [];
      sents.forEach(function (o) {
        (o.text.match(numRe) || []).forEach(function (n) { if (nums.indexOf(n) < 0) otherNums.push(n); });
      });
      var makeFalse = rnd() < 0.5;
      var changed = null;
      if (makeFalse && nums.length && otherNums.length) {
        var from = nums[0];
        var to = otherNums[Math.floor(rnd() * otherNums.length)];
        changed = text.replace(from, to);
      } else if (makeFalse && terms.length >= 3) {
        var here = terms.filter(function (t) { return normalize(text).indexOf(normalize(t.term)) > -1; });
        if (here.length) {
          var t0 = here[0];
          var n0 = normalize(t0.term);
          var others = terms.filter(function (t) {
            var n1 = normalize(t.term);
            return n1 !== n0 && n1.indexOf(n0) < 0 && n0.indexOf(n1) < 0;
          });
          var t1 = others.length ? others[Math.floor(rnd() * others.length)] : null;
          if (!t1) return null;
          var re = new RegExp(t0.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
          if (re.test(text)) changed = text.replace(re, t1.term);
        } else {
          // nothing to change in this sentence; try another one
          return null;
        }
      }
      if (makeFalse && !changed) {
        // a plain negation is still a fair true/false statement
        var neg = /\b(is|are|was|were|can|will|does|do|has|have|must|should)\b/i;
        var nm2 = neg.exec(text);
        if (nm2) changed = text.slice(0, nm2.index) + nm2[1] + ' not ' + text.slice(nm2.index + nm2[1].length).replace(/^\s+/, '');
        else {
          var arNeg = /\b(يحتاج|تحتاج|يستطيع|تستطيع|يوجد|توجد|يمكن|يكون|تكون|يعيش|تعيش)\b/.exec(text);
          if (arNeg) changed = text.slice(0, arNeg.index) + 'لا ' + text.slice(arNeg.index);
        }
      }
      var statement = changed || text;
      return {
        type: 'tf',
        prompt: statement,
        answer: !changed,
        explain: s.text,
        heading: s.heading
      };
    }

    function mcqQ() {
      if (terms.length < 3) return null;
      var fresh = terms.filter(function (t) { return !usedTerm[normalize(t.term)]; });
      if (!fresh.length) return null;
      var order = shuffle(fresh.map(function (t, i) { return i; }), rnd);
      var correct = fresh[order[0]];
      usedTerm[normalize(correct.term)] = 1;
      var others = shuffle(terms.filter(function (t) {
        return normalize(t.def) !== normalize(correct.def) &&
          normalize(t.def).indexOf(normalize(correct.term)) < 0 &&
          normalize(t.term) !== normalize(correct.term);
      }), rnd).slice(0, 3);
      if (others.length < 2) return null;
      var opts = shuffle([correct.def].concat(others.map(function (o) { return o.def; })), rnd);
      return {
        type: 'mcq',
        prompt: ar ? ('ما معنى «' + correct.term + '»؟') : ('What does "' + correct.term + '" mean?'),
        options: opts,
        answer: opts.indexOf(correct.def),
        explain: correct.term + ' = ' + correct.def,
        heading: correct.sec
      };
    }

    function add(q) { if (q) { q.id = 'q' + (questions.length + 1); questions.push(q); } }

    add(blankQ(topicWords));
    if (terms.length >= 3) add(mcqQ());
    add(tfQ());
    add(blankQ(topicWords));
    if (terms.length >= 4) add(mcqQ());
    add(tfQ());
    add(blankQ(topicWords));

    // keep the mix readable: at most five, at least three
    if (questions.length > 5) questions = questions.slice(0, 5);
    var guard2 = 0;
    while (questions.length < 3 && guard2 < 10) {
      guard2++;
      add(blankQ(topicWords));
      if (questions.length < 3) add(tfQ());
    }
    questions.forEach(function (q, i) { q.id = 'q' + (i + 1); });
    return questions;
  }

  /* ---------------- summary helpers ---------------- */

  function stats(lesson) {
    var points = 0, terms = 0;
    lesson.sections.forEach(function (s) {
      points += (s.points || []).length;
      terms += (s.terms || []).length;
    });
    return { sections: lesson.sections.length, points: points, terms: terms };
  }

  return {
    parse: parse,
    parseEditor: parseEditor,
    toEditor: toEditor,
    buildQuiz: buildQuiz,
    normalize: normalize,
    dirOf: dirOf,
    arabicRatio: arabicRatio,
    splitSentences: splitSentences,
    hashSeed: hashSeed,
    stats: stats,
    tidy: tidy
  };
});
