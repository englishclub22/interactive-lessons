/* LessonSpark — the builder page: convert, edit, share, and the student view. */
(function () {
  'use strict';

  var P = window.LessonParser;
  var PL = window.LessonPlayer;

  var PDFJS_URL = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js';
  var PDFJS_WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
  var TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

  var els = {};
  var state = { seed: 1, busy: false, assets: null, lesson: null, quiz: [] };

  function $(id) { return document.getElementById(id); }

  function init() {
    els = {
      paste: $('paste-area'), text: $('lesson-text'), status: $('convert-status'),
      pill: $('status-pill'), issues: $('issues'), preview: $('preview-list'), quizList: $('quiz-list'),
      file: $('file-input'), ocrLang: $('ocr-lang'), toast: $('toast'),
      share: $('share-url'), shareResult: $('share-result'), shareHint: $('share-hint'),
      downloadHint: $('download-hint'), modal: $('player-modal'), playerRoot: $('player-root'),
      studentRoot: $('student-root'), playerName: $('player-name')
    };

    $('btn-convert').addEventListener('click', convert);
    $('btn-share').addEventListener('click', share);
    $('btn-download').addEventListener('click', download);
    $('btn-preview').addEventListener('click', preview);
    $('btn-news').addEventListener('click', function () {
      state.seed += 1;
      updatePreview();
      toast('New questions built from the same lesson.');
    });
    $('btn-clear').addEventListener('click', function () {
      els.paste.value = '';
      els.text.value = '';
      els.paste.focus();
      updatePreview();
    });
    $('btn-format').addEventListener('click', function () {
      var box = $('format-help');
      var open = box.hasAttribute('hidden');
      if (open) box.removeAttribute('hidden'); else box.setAttribute('hidden', '');
      this.setAttribute('aria-expanded', open ? 'true' : 'false');
      this.textContent = open ? 'Hide the format' : 'Show the format';
    });
    $('btn-close-player').addEventListener('click', closePreview);

    Array.prototype.forEach.call(document.querySelectorAll('[data-sample]'), function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-sample');
        var sample = window.LESSON_SAMPLES && window.LESSON_SAMPLES[key];
        if (!sample) return;
        els.paste.value = sample.text;
        convert();
      });
    });

    els.text.addEventListener('input', debounce(updatePreview, 220));
    els.file.addEventListener('change', function () {
      var f = els.file.files && els.file.files[0];
      handleFile(f);
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !els.modal.hasAttribute('hidden')) closePreview();
    });

    boot();
  }

  function debounce(fn, ms) {
    var t = 0;
    return function () {
      clearTimeout(t);
      t = setTimeout(fn, ms);
    };
  }

  function toast(msg) {
    var el = els.toast;
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('is-on'); }, 2600);
  }

  function setStatus(msg, kind) {
    els.status.textContent = msg;
    els.status.className = 'hint' + (kind ? ' is-' + kind : '');
  }

  /* ---------------- convert ---------------- */

  function convert() {
    var raw = els.paste.value;
    if (!raw.trim()) {
      setStatus('Paste the lesson first, or open one of the samples.', 'error');
      els.paste.focus();
      return;
    }
    setStatus('Reading the lesson…');
    var lesson = P.parse(raw);
    els.text.value = P.toEditor(lesson);
    state.seed = 1;
    updatePreview();
    var st = P.stats(lesson);
    setStatus('Built ' + st.sections + (st.sections === 1 ? ' section, ' : ' sections, ') + st.points +
      (st.points === 1 ? ' key point and ' : ' key points and ') + st.terms +
      (st.terms === 1 ? ' key term.' : ' key terms.') + ' Check them below.', 'ok');
    var target = $('edit');
    if (target && target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---------------- preview ---------------- */

  function updatePreview() {
    var text = els.text.value;
    els.issues.innerHTML = '';
    els.preview.innerHTML = '';
    els.quizList.innerHTML = '';
    if (!text.trim()) {
      els.pill.textContent = 'Waiting for a lesson';
      els.pill.className = 'pill';
      state.lesson = null;
      return;
    }
    var lesson = P.parseEditor(text);
    var quiz = P.buildQuiz(lesson, (P.hashSeed(text) ^ (state.seed * 2654435761)) >>> 0);
    lesson.quiz = quiz;
    state.lesson = lesson;
    state.quiz = quiz;

    var st = P.stats(lesson);
    els.pill.textContent = st.sections + ' sections · ' + st.terms + ' terms · ' + quiz.length + ' questions';
    els.pill.className = 'pill' + (st.sections === 0 ? ' is-warn' : '');

    (lesson.issues || []).forEach(function (msg) {
      var div = document.createElement('div');
      div.className = 'issue';
      div.textContent = msg;
      els.issues.appendChild(div);
    });

    if (!st.sections) {
      var empty = document.createElement('div');
      empty.className = 'issue';
      empty.textContent = 'No sections yet. Start a section with a line that begins with # .';
      els.issues.appendChild(empty);
    }

    lesson.sections.forEach(function (sec, i) {
      var li = document.createElement('li');
      li.className = 'preview-sec';
      var html = '<h4>' + PL.esc((i + 1) + '. ' + sec.heading) + '</h4>';
      if (sec.points.length) {
        html += '<ul>' + sec.points.slice(0, 6).map(function (p) {
          return '<li>' + PL.esc(p.length > 160 ? p.slice(0, 157) + '…' : p) + '</li>';
        }).join('') + (sec.points.length > 6 ? '<li>…</li>' : '') + '</ul>';
      }
      if (sec.terms.length) {
        html += '<div class="pv-terms">' + sec.terms.map(function (t) {
          return '<span class="pv-term">' + PL.esc(t.term) + '</span>';
        }).join('') + '</div>';
      }
      li.innerHTML = html;
      els.preview.appendChild(li);
    });

    quiz.forEach(function (q, i) {
      var li = document.createElement('li');
      li.className = 'preview-sec';
      var label = q.type === 'blank' ? 'Fill in the blank' : (q.type === 'tf' ? 'True or false' : 'Multiple choice');
      var answer = q.type === 'blank' ? q.answer : (q.type === 'tf' ? (q.answer ? 'True' : 'False') : (q.options[q.answer] || ''));
      li.innerHTML = '<h4>' + PL.esc((i + 1) + '. ' + label) + '</h4>' +
        '<ul><li>' + PL.esc(q.prompt) + '</li><li style="color:var(--muted)">Answer: ' + PL.esc(answer) + '</li></ul>';
      els.quizList.appendChild(li);
    });
  }

  /* ---------------- link packing ---------------- */

  function b64url(bytes) {
    var bin = '', chunk = 0x8000, i;
    for (i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function unb64url(str) {
    var s = String(str).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s), out = new Uint8Array(bin.length), i;
    for (i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function pack(lesson) {
    var bytes = new TextEncoder().encode(JSON.stringify(lesson));
    if (typeof CompressionStream === 'function') {
      try {
        var stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
        var buf = await new Response(stream).arrayBuffer();
        return '1' + b64url(new Uint8Array(buf));
      } catch (e) { /* fall back to plain */ }
    }
    return '0' + b64url(bytes);
  }

  async function unpack(payload) {
    payload = String(payload || '').split('&')[0];
    var kind = payload.charAt(0);
    var bytes = unb64url(payload.slice(1));
    if (kind === '1') {
      var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      var buf = await new Response(stream).arrayBuffer();
      return JSON.parse(new TextDecoder().decode(new Uint8Array(buf)));
    }
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function requireLesson() {
    if (!state.lesson || !state.lesson.sections.length) {
      toast('Build a lesson first: paste the text and press “Build the lesson”.');
      var t = $('build');
      if (t && t.scrollIntoView) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return null;
    }
    return state.lesson;
  }

  async function share() {
    var lesson = requireLesson();
    if (!lesson) return;
    var payload = await pack(lesson);
    var url = location.origin + location.pathname + '#l=' + payload;
    els.shareResult.removeAttribute('hidden');
    els.share.value = url;
    els.share.focus();
    els.share.select();
    var copied = false;
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
    } catch (e) {
      try { document.execCommand('copy'); copied = true; } catch (e2) { copied = false; }
    }
    var long = url.length > 1900;
    els.shareHint.textContent = (copied ? 'Copied. ' : 'Select the link above and copy it. ') +
      (long
        ? 'This link is long (' + url.length + ' characters), so some apps may cut it. The offline file is safer for WhatsApp.'
        : 'Anyone with the link opens the lesson straight away. Nothing is stored on a server.');
  }

  async function assets() {
    if (state.assets) return state.assets;
    var res = await Promise.all([
      fetch('styles.css').then(function (r) { if (!r.ok) throw new Error('stylesheet'); return r.text(); }),
      fetch('lesson-player.js').then(function (r) { if (!r.ok) throw new Error('player'); return r.text(); })
    ]);
    state.assets = { css: res[0], js: res[1] };
    return state.assets;
  }

  async function download() {
    var lesson = requireLesson();
    if (!lesson) return;
    els.downloadHint.textContent = 'Packing the file…';
    try {
      var a = await assets();
      var data = JSON.stringify(lesson).replace(/</g, '\\u003c');
      var title = lesson.title || 'Lesson';
      var html = '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' +
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
        '<title>' + PL.esc(title) + '</title>\n<style>\n' + a.css +
        '\nbody{padding:20px 16px 44px;background:var(--bg)}\n</style>\n</head>\n<body>\n' +
        '<div id="app"></div>\n<script>\n' + a.js + '\n</script>\n' +
        '<script>var LESSON=' + data + ';window.__lesson=LESSON;LessonPlayer.mount(document.getElementById("app"),LESSON);</script>\n' +
        '</body>\n</html>\n';
      var blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      var a2 = document.createElement('a');
      var safe = title.replace(/[^\w\u0621-\u064A\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 50) || 'lesson';
      a2.href = URL.createObjectURL(blob);
      a2.download = safe + '.html';
      document.body.appendChild(a2);
      a2.click();
      setTimeout(function () { URL.revokeObjectURL(a2.href); a2.remove(); }, 4000);
      els.downloadHint.textContent = 'Saved: ' + a2.download + '. It opens with no internet.';
    } catch (e) {
      els.downloadHint.textContent = 'The file could not be built (' + (e && e.message || e) + '). Check your connection and try again.';
    }
  }

  /* ---------------- student view ---------------- */

  function preview() {
    var lesson = requireLesson();
    if (!lesson) return;
    els.modal.removeAttribute('hidden');
    window.__lesson = lesson;
    els.playerName.textContent = lesson.title || 'Preview';
    els.playerRoot.innerHTML = '';
    PL.mount(els.playerRoot, lesson);
    document.body.style.overflow = 'hidden';
  }

  function closePreview() {
    els.modal.setAttribute('hidden', '');
    els.playerRoot.innerHTML = '';
    document.body.style.overflow = '';
  }

  async function boot() {
    var hash = location.hash || '';
    if (hash.indexOf('#l=') === 0) {
      var payload = hash.slice(3);
      try {
        var lesson = await unpack(payload);
        showStudent(lesson);
        return;
      } catch (e) {
        // a broken link still opens the builder
        toast('This lesson link could not be read. Build the lesson again from the text.');
        history.replaceState(null, '', location.pathname);
      }
    }
    updatePreview();
  }

  function showStudent(lesson) {
    ['site-header', 'site-main'].forEach(function (id) {
      var el = $(id);
      if (el) el.setAttribute('hidden', '');
    });
    var footer = document.querySelector('.site-footer');
    if (footer) footer.setAttribute('hidden', '');
    var root = els.studentRoot;
    root.removeAttribute('hidden');
    root.innerHTML = '<div class="wrap" style="max-width:760px;padding-top:18px">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px;flex-wrap:wrap">' +
      '<span class="brand" style="font-size:.95rem"><span class="brand-mark" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24"><path d="M5 4.5h7a3 3 0 0 1 3 3v12a2.6 2.6 0 0 0-2.6-2.6H5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M19 4.5h-4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
      '</span>LessonSpark</span>' +
      '<a href="' + location.pathname + '" style="font-size:.86rem">Make your own lesson</a></div>' +
      '<div id="student-app"></div></div>';
    var title = lesson.title || 'Lesson';
    document.title = title + ' — LessonSpark';
    var meta = [lesson.subject, lesson.grade].filter(Boolean).join(' · ');
    var app = document.getElementById('student-app');
    window.__lesson = lesson;
    if (meta) {
      var m = document.createElement('p');
      m.className = 'lp-kicker';
      m.textContent = meta;
      app.parentNode.insertBefore(m, app);
    }
    PL.mount(app, lesson);
  }

  /* ---------------- files: PDF, photo, OCR ---------------- */

  function loadScript(url) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = url;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('could not load ' + url)); };
      document.head.appendChild(s);
    });
  }

  var AR_PRESENTATION = /[\uFB50-\uFDFF\uFE70-\uFEFF]/;
  var lastVisualArabic = 0;

  // Some PDFs (Chrome's own print, and many scanned files) store Arabic glyph by
  // glyph in visual order. NFKC turns the glyph forms back into letters; reversing
  // the line puts the words back in reading order.
  function repairArabicLine(line) {
    if (!AR_PRESENTATION.test(line)) return line;
    var s = line.normalize ? line.normalize('NFKC') : line;
    s = Array.from(s).reverse().join('');
    s = s.replace(/[A-Za-z0-9][A-Za-z0-9.,:;%+\-\/]*/g, function (m) { return Array.from(m).reverse().join(''); });
    return s.replace(/\s+/g, ' ').trim();
  }

  function itemsToLines(items) {
    var lines = [], cur = null;
    items.forEach(function (it) {
      if (!it.str || !it.str.trim()) {
        if (cur) cur.parts.push({ x: it.transform[4], w: it.width || 0, str: ' ' });
        return;
      }
      var y = it.transform[5];
      if (!cur || Math.abs(cur.y - y) > 3.2) {
        cur = { y: y, parts: [] };
        lines.push(cur);
      }
      cur.parts.push({ x: it.transform[4], w: it.width || 0, str: it.str });
    });
    return lines.sort(function (a, b) { return b.y - a.y; }).map(function (l) {
      l.parts.sort(function (a, b) { return a.x - b.x; });
      var out = '';
      l.parts.forEach(function (p, i) {
        if (i > 0) {
          var prev = l.parts[i - 1];
          var gap = p.x - (prev.x + prev.w);
          out += gap > 14 ? '      ' : (gap > 1.2 ? ' ' : '');
        }
        out += p.str;
      });
      var raw = out.replace(/\s+$/, '');
      var glyphs = raw.match(/[\uFB50-\uFDFF\uFE70-\uFEFF]/g);
      if (glyphs) lastVisualArabic += glyphs.length;
      return repairArabicLine(raw);
    }).filter(function (s) { return s.trim().length; }).join('\n');
  }

  async function pdfDoc(file) {
    if (!window.pdfjsLib) await loadScript(PDFJS_URL);
    if (!window.pdfjsLib) throw new Error('the PDF reader could not be loaded');
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
    var buffer = await file.arrayBuffer();
    return window.pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
  }

  async function pdfText(doc) {
    lastVisualArabic = 0;
    var pages = [];
    for (var p = 1; p <= doc.numPages; p++) {
      var page = await doc.getPage(p);
      var content = await page.getTextContent();
      pages.push(itemsToLines(content.items));
    }
    return pages.join('\n\n');
  }

  async function pageToCanvas(doc, pageNum, scale) {
    var page = await doc.getPage(pageNum);
    var viewport = page.getViewport({ scale: scale || 2 });
    var canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: viewport }).promise;
    return canvas;
  }

  // OCR of Arabic often leaves a lone alef or lam on its own, and reads a bullet as a zero.
  function tidyArabicOcr(text) {
    return String(text || '').split('\n').map(function (line) {
      var l = line.replace(/^[\u0660\u06F0\u2022\u00B7\u25CF\u25AA\u2023\u2043]\s+/, '');
      l = l.replace(/(^|\s)([\u0627\u0623\u0625\u0622\u0644])\s+(?=[\u0621-\u064A])/g, '$1$2');
      return l;
    }).join('\n');
  }

  async function ocr(source, langs) {
    if (!window.Tesseract) {
      setStatus('Loading the text reader (OCR) — this happens once…');
      await loadScript(TESSERACT_URL);
    }
    if (!window.Tesseract) throw new Error('the OCR reader could not be loaded');
    var worker = await window.Tesseract.createWorker(langs, 1, {
      logger: function (m) {
        if (!m || !m.status) return;
        var pct = m.progress ? Math.round(m.progress * 100) : 0;
        var label = m.status.indexOf('recognizing') > -1
          ? 'Reading the text… ' + pct + '%'
          : (m.status.indexOf('language') > -1 ? 'Loading the language data…' : 'Starting the text reader…');
        setStatus(label);
      }
    });
    try {
      var res = await worker.recognize(source);
      return tidyArabicOcr((res && res.data && res.data.text) || '');
    } finally {
      try { await worker.terminate(); } catch (e) { /* ignore */ }
    }
  }

  async function ocrPages(doc, langs, maxPages) {
    var pages = Math.min(doc.numPages, maxPages || 6);
    var parts = [];
    for (var p = 1; p <= pages; p++) {
      setStatus('Page ' + p + ' of ' + pages + ': reading the text with OCR…');
      var canvas = await pageToCanvas(doc, p, 2);
      parts.push(await ocr(canvas, langs));
    }
    return { text: parts.join('\n\n'), pages: pages, total: doc.numPages };
  }

  async function handleFile(file) {
    if (!file) return;
    els.file.value = '';
    if (state.busy) return;
    if (file.size > 25 * 1024 * 1024) {
      setStatus('That file is bigger than 25 MB. Try a smaller one, or paste the text.', 'error');
      return;
    }
    var name = (file.name || '').toLowerCase();
    var isPdf = file.type === 'application/pdf' || /\.pdf$/.test(name);
    var isImage = /^image\//.test(file.type) || /\.(png|jpe?g|webp|bmp|tiff?)$/.test(name);
    var langs = els.ocrLang.value || 'eng';

    state.busy = true;
    try {
      var text = '';
      if (isPdf) {
        setStatus('Reading the PDF in your browser…');
        var doc = await pdfDoc(file);
        text = await pdfText(doc);
        if (lastVisualArabic > 20) {
          // the PDF stores Arabic glyph by glyph in visual order; OCR reads the page properly
          setStatus('This PDF stores Arabic letters in a scrambled order, so copying the text out gives broken words. Reading the pages with OCR instead…');
          var res1 = await ocrPages(doc, langs === 'eng' ? 'ara' : langs, 6);
          text = res1.text;
          if (res1.total > res1.pages) setStatus('Read the first ' + res1.pages + ' pages only. Paste the rest if you need it.', '');
        } else if (text.replace(/\s+/g, '').length < 40) {
          setStatus('This PDF is a scan, so there is no text inside it. Reading the pages with OCR…');
          var res2 = await ocrPages(doc, langs, 6);
          text = res2.text;
          if (res2.total > res2.pages) setStatus('Read the first ' + res2.pages + ' pages only. Paste the rest if you need it.', '');
        }
      } else if (isImage) {
        setStatus('Reading the photo with OCR in your browser…');
        text = await ocr(file, langs);
      } else {
        text = await file.text();
      }

      if (!text || !text.trim()) {
        setStatus('No text was found in that file. Try a clearer photo, or paste the text.', 'error');
        return;
      }
      els.paste.value = text;
      convert();
      if (text.replace(/\s+/g, '').length < 120) {
        setStatus('Very little text came out. If the photo is blurry, retake it closer and straighter, or fix the text in the editor.', 'error');
      }
    } catch (e) {
      setStatus('That file could not be read: ' + (e && e.message || e) + '. You can still paste the text.', 'error');
    } finally {
      state.busy = false;
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
