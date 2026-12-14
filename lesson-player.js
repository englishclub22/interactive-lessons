/* LessonSpark — the student page.
   Used by the site preview and inlined into the offline HTML file. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LessonPlayer = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function normalize(s) {
    return String(s == null ? '' : s)
      .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
      .replace(/[\u0623\u0625\u0622]/g, '\u0627')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
      .replace(/[\s\u00A0]+/g, ' ')
      .trim()
      .toLowerCase()
      .replace(/^[\s.,;:!?\-\u061F\u060C\u061B"']+|[\s.,;:!?\-\u061F\u060C\u061B"']+$/g, '');
  }

  var STR = {
    ltr: {
      section: 'Section', of: 'of', next: 'Next', back: 'Back', start: 'Test yourself',
      terms: 'Key terms', flip: 'Tap a card to see the meaning',
      quizKicker: 'Test yourself', question: 'Question', check: 'Check', cont: 'Next question',
      finish: 'See my score', right: 'Correct', wrong: 'Not quite',
      answerWas: 'The right answer is', yourAnswer: 'Your answer', blankHint: 'Type the missing word',
      score: 'Your score', review: 'Every question', retry: 'Try again', top: 'Back to the start',
      done: 'Lesson finished', tf: ['True', 'False'], points: 'Key points', empty: 'Nothing here yet.'
    },
    rtl: {
      section: 'القسم', of: 'من', next: 'التالي', back: 'السابق', start: 'اختبر نفسك',
      terms: 'مصطلحات مهمة', flip: 'دوس على أي كارت تشوف معناه',
      quizKicker: 'اختبر نفسك', question: 'سؤال', check: 'تحقق', cont: 'السؤال اللي بعده',
      finish: 'شوف نتيجتي', right: 'إجابة صح', wrong: 'مش صح',
      answerWas: 'الإجابة الصح هي', yourAnswer: 'إجابتك', blankHint: 'اكتب الكلمة الناقصة',
      score: 'نتيجتك', review: 'كل الأسئلة', retry: 'جرّب تاني', top: 'ارجع من الأول',
      done: 'خلص الدرس', tf: ['صح', 'خطأ'], points: 'النقاط الأساسية', empty: 'مفيش محتوى هنا.'
    }
  };

  function mount(container, lesson, opts) {
    opts = opts || {};
    var parser = root.LessonParser || (typeof require === 'function' ? require('./lesson-parser.js') : null);
    var dir = lesson.dir === 'rtl' ? 'rtl' : 'ltr';
    var t = STR[dir];
    var sections = lesson.sections || [];
    var quiz = lesson.quiz && lesson.quiz.length ? lesson.quiz : (parser ? parser.buildQuiz(lesson, lesson.seed || 1) : []);
    var total = sections.length + 1;

    var state = { step: 0, qi: 0, checked: false, done: false, picks: [], flipped: {} };

    container.setAttribute('dir', dir);
    container.classList.add('lp-root');

    function percent() {
      var p;
      if (state.done) p = 100;
      else if (state.step < sections.length) p = ((state.step + 1) / total) * 100;
      else p = ((sections.length + (quiz.length ? state.qi / quiz.length : 1)) / total) * 100;
      return Math.max(4, Math.min(100, Math.round(p)));
    }

    function head(kicker, title) {
      return '' +
        '<div class="lp-bar"><div class="lp-bar-fill" style="width:' + percent() + '%"></div></div>' +
        '<p class="lp-kicker">' + esc(kicker) + '</p>' +
        '<h2 class="lp-h2" tabindex="-1">' + esc(title) + '</h2>';
    }

    function renderSection(i) {
      var sec = sections[i];
      var html = '<section class="lp-screen">' +
        head(t.section + ' ' + (i + 1) + ' ' + t.of + ' ' + sections.length, sec.heading);

      if (sec.points && sec.points.length) {
        html += '<ul class="lp-points">' + sec.points.map(function (p) {
          return '<li><span class="lp-dot" aria-hidden="true"></span><span>' + esc(p) + '</span></li>';
        }).join('') + '</ul>';
      }

      if (sec.terms && sec.terms.length) {
        html += '<h3 class="lp-h3">' + esc(t.terms) + '</h3><p class="lp-hint">' + esc(t.flip) + '</p>' +
          '<div class="lp-cards">' + sec.terms.map(function (term, k) {
            var id = i + '-' + k;
            var on = state.flipped[id] ? ' is-flipped' : '';
            return '<button type="button" class="lp-card' + on + '" data-act="flip" data-id="' + id + '" aria-pressed="' + (state.flipped[id] ? 'true' : 'false') + '">' +
              '<span class="lp-card-in">' +
              '<span class="lp-face lp-front"><span class="lp-term">' + esc(term.term) + '</span><span class="lp-flip-hint" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16"><path d="M20 11a8 8 0 1 0-2.3 6.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M20 4.5V11h-6.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span></span>' +
              '<span class="lp-face lp-back"><span class="lp-back-term">' + esc(term.term) + '</span><span class="lp-def">' + esc(term.def) + '</span></span>' +
              '</span></button>';
          }).join('') + '</div>';
      }

      if (!sec.points.length && !sec.terms.length) html += '<p class="lp-hint">' + esc(t.empty) + '</p>';

      var last = i === sections.length - 1;
      html += '<div class="lp-nav">' +
        '<button type="button" class="lp-btn lp-btn-quiet" data-act="prev"' + (i === 0 ? ' disabled' : '') + '>' + esc(t.back) + '</button>' +
        '<button type="button" class="lp-btn lp-btn-primary" data-act="next">' + esc(last && quiz.length ? t.start : (last ? t.finish : t.next)) + '</button>' +
        '</div></section>';
      return html;
    }

    function renderQuestion() {
      var q = quiz[state.qi];
      if (!q) return renderResult();
      var pick = state.picks[state.qi];
      var html = '<section class="lp-screen">' +
        head(t.quizKicker + ' · ' + t.question + ' ' + (state.qi + 1) + ' ' + t.of + ' ' + quiz.length, '');

      html += '<div class="lp-qbox">';
      if (q.type === 'blank') {
        html += '<p class="lp-prompt">' + esc(q.prompt).replace(/_____+/g, '<span class="lp-gap">_____</span>') + '</p>' +
          '<label class="lp-field"><span class="lp-label">' + esc(t.blankHint) + '</span>' +
          '<input type="text" class="lp-input" id="lp-answer" autocomplete="off" autocapitalize="off" spellcheck="false"' +
          (state.checked ? ' disabled' : '') + ' value="' + esc(pick && pick.value != null ? pick.value : '') + '"></label>';
      } else if (q.type === 'tf') {
        html += '<p class="lp-prompt">' + esc(q.prompt) + '</p><div class="lp-choices">' +
          t.tf.map(function (label, k) {
            var on = state.checked && pick && pick.value === k ? ' is-picked' : '';
            var ok = state.checked && k === (q.answer ? 0 : 1) ? ' is-right' : '';
            return '<button type="button" class="lp-choice' + on + ok + '" data-act="pick" data-value="' + k + '"' + (state.checked ? ' disabled' : '') + '>' +
              '<span class="lp-badge">' + (k === 0 ? '✓' : '✕') + '</span><span>' + esc(label) + '</span></button>';
          }).join('') + '</div>';
      } else {
        html += '<p class="lp-prompt">' + esc(q.prompt) + '</p><div class="lp-choices">' +
          (q.options || []).map(function (opt, k) {
            var on = state.checked && pick && pick.value === k ? ' is-picked' : '';
            var ok = state.checked && k === q.answer ? ' is-right' : '';
            var bad = state.checked && pick && pick.value === k && k !== q.answer ? ' is-wrong' : '';
            return '<button type="button" class="lp-choice' + on + ok + bad + '" data-act="pick" data-value="' + k + '"' + (state.checked ? ' disabled' : '') + '>' +
              '<span class="lp-badge">' + 'ABCDEF'[k] + '</span><span>' + esc(opt) + '</span></button>';
          }).join('') + '</div>';
      }
      html += '</div>';

      if (state.checked) {
        var good = grade(q, pick);
        html += '<div class="lp-feedback ' + (good ? 'is-good' : 'is-bad') + '" role="status">' +
          '<p class="lp-fb-title">' + (good ? '✓ ' + esc(t.right) : '✕ ' + esc(t.wrong)) + '</p>' +
          (good ? '' : '<p class="lp-fb-line"><b>' + esc(t.answerWas) + ':</b> ' + esc(rightAnswerText(q)) + '</p>') +
          (q.explain ? '<p class="lp-fb-line lp-explain">' + esc(q.explain) + '</p>' : '') +
          '</div>';
      }

      var lastQ = state.qi === quiz.length - 1;
      html += '<div class="lp-nav">' +
        (state.qi > 0 ? '<button type="button" class="lp-btn lp-btn-quiet" data-act="qprev">' + esc(t.back) + '</button>' : '<span></span>') +
        (state.checked
          ? '<button type="button" class="lp-btn lp-btn-primary" data-act="' + (lastQ ? 'finish' : 'qnext') + '">' + esc(lastQ ? t.finish : t.cont) + '</button>'
          : '<button type="button" class="lp-btn lp-btn-primary" data-act="check">' + esc(t.check) + '</button>') +
        '</div></section>';
      return html;
    }

    function rightAnswerText(q) {
      if (q.type === 'blank') return q.answer;
      if (q.type === 'tf') return q.answer ? t.tf[0] : t.tf[1];
      return (q.options || [])[q.answer] || '';
    }

    function grade(q, pick) {
      if (!pick) return false;
      if (q.type === 'blank') {
        var given = normalize(pick.value);
        if (!given) return false;
        var accept = [q.answer].concat(q.accept || []);
        for (var i = 0; i < accept.length; i++) {
          if (normalize(accept[i]) === given) return true;
        }
        return false;
      }
      if (q.type === 'tf') return pick.value === (q.answer ? 0 : 1);
      return pick.value === q.answer;
    }

    function renderResult() {
      var score = 0;
      quiz.forEach(function (q, i) { if (grade(q, state.picks[i])) score++; });
      var pct = quiz.length ? Math.round((score / quiz.length) * 100) : 0;
      var r = 42, c = 2 * Math.PI * r;
      var html = '<section class="lp-screen lp-result">' +
        '<div class="lp-bar"><div class="lp-bar-fill" style="width:100%"></div></div>' +
        '<div class="lp-scorecard">' +
        '<p class="lp-kicker">' + esc(t.done) + '</p>' +
        '<div class="lp-score">' +
        '<svg viewBox="0 0 100 100" class="lp-ring" aria-hidden="true">' +
        '<circle cx="50" cy="50" r="' + r + '" class="lp-ring-bg"></circle>' +
        '<circle cx="50" cy="50" r="' + r + '" class="lp-ring-fg" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + (c * (1 - pct / 100)).toFixed(1) + '"></circle>' +
        '</svg>' +
        '<div class="lp-score-text"><b>' + score + '/' + quiz.length + '</b><span>' + pct + '%</span></div>' +
        '</div>' +
        '<p class="lp-score-line">' + esc(t.score) + '</p>' +
        '</div>' +
        '<h3 class="lp-h3">' + esc(t.review) + '</h3><ol class="lp-review">' +
        quiz.map(function (q, i) {
          var good = grade(q, state.picks[i]);
          var given = state.picks[i] ? (q.type === 'blank' ? state.picks[i].value : (q.type === 'tf' ? t.tf[state.picks[i].value] : (q.options || [])[state.picks[i].value])) : '—';
          return '<li class="' + (good ? 'is-good' : 'is-bad') + '">' +
            '<p class="lp-rev-q">' + esc(q.prompt) + '</p>' +
            '<p class="lp-rev-a"><b>' + esc(t.yourAnswer) + ':</b> ' + esc(given || '—') + '</p>' +
            (good ? '' : '<p class="lp-rev-a"><b>' + esc(t.answerWas) + ':</b> ' + esc(rightAnswerText(q)) + '</p>') +
            '</li>';
        }).join('') + '</ol>' +
        '<div class="lp-nav"><button type="button" class="lp-btn lp-btn-quiet" data-act="top">' + esc(t.top) + '</button>' +
        '<button type="button" class="lp-btn lp-btn-primary" data-act="retry">' + esc(t.retry) + '</button></div>' +
        '</section>';
      return html;
    }

    function render() {
      var html;
      if (state.done) html = renderResult();
      else if (state.step < sections.length) html = renderSection(state.step);
      else html = renderQuestion();
      container.innerHTML = html;
      var h = container.querySelector('.lp-h2');
      if (h) h.focus({ preventScroll: true });
      if (opts.onStep) opts.onStep(state.step, total);
    }

    function currentPickValue() {
      var input = container.querySelector('#lp-answer');
      return input ? input.value : null;
    }

    container.addEventListener('click', function (ev) {
      var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
      if (!el || !container.contains(el)) return;
      var act = el.getAttribute('data-act');
      if (act === 'flip') {
        var id = el.getAttribute('data-id');
        state.flipped[id] = !state.flipped[id];
        el.classList.toggle('is-flipped', !!state.flipped[id]);
        el.setAttribute('aria-pressed', state.flipped[id] ? 'true' : 'false');
        return;
      }
      if (act === 'next') { state.step = Math.min(sections.length, state.step + 1); render(); return; }
      if (act === 'prev') { state.step = Math.max(0, state.step - 1); render(); return; }
      if (act === 'pick') {
        if (state.checked) return;
        state.picks[state.qi] = { value: parseInt(el.getAttribute('data-value'), 10) };
        container.querySelectorAll('.lp-choice').forEach(function (c) { c.classList.remove('is-picked'); });
        el.classList.add('is-picked');
        return;
      }
      if (act === 'check') {
        var q = quiz[state.qi];
        if (q.type === 'blank') {
          var v = currentPickValue();
          if (!v || !v.trim()) { flashInput(); return; }
          state.picks[state.qi] = { value: v };
        } else if (!state.picks[state.qi]) {
          flashChoices();
          return;
        }
        state.checked = true;
        render();
        return;
      }
      if (act === 'qnext') { state.qi++; state.checked = false; render(); return; }
      if (act === 'qprev') { state.qi = Math.max(0, state.qi - 1); state.checked = false; render(); return; }
      if (act === 'finish') { state.done = true; render(); return; }
      if (act === 'retry') {
        state = { step: sections.length, qi: 0, checked: false, done: false, picks: [], flipped: state.flipped };
        render();
        return;
      }
      if (act === 'top') {
        state = { step: 0, qi: 0, checked: false, done: false, picks: [], flipped: state.flipped };
        render();
        return;
      }
    });

    container.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') {
        var q = quiz[state.qi];
        if (state.done) return;
        if (state.step < sections.length) return;
        if (!state.checked && q && q.type === 'blank') {
          ev.preventDefault();
          var btn = container.querySelector('[data-act=check]');
          if (btn) btn.click();
        }
      }
    });

    function flashInput() {
      var input = container.querySelector('#lp-answer');
      if (!input) return;
      input.classList.add('is-shake');
      input.focus();
      setTimeout(function () { input.classList.remove('is-shake'); }, 600);
    }

    function flashChoices() {
      var box = container.querySelector('.lp-choices');
      if (!box) return;
      box.classList.add('is-shake');
      setTimeout(function () { box.classList.remove('is-shake'); }, 600);
    }

    render();
    return { state: state, render: render };
  }

  return { mount: mount, esc: esc, normalize: normalize };
});
