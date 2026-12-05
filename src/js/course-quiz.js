/**
 * Quiz engine for module quizzes and final quizzes.
 *
 *   mountQuiz(root, quiz, { passingScore, best, onFinish })
 *
 * quiz = { id, questions: [Question] } (see README "Quiz format").
 * - One question at a time; an answer is required (inline error otherwise).
 * - multiple_choice / true_false are graded, with feedback after each answer.
 * - short_answer is not graded: after submitting, the expected answer is shown
 *   when there is one, otherwise "Thanks for your reflection."
 * - Score = graded correct ÷ graded total. Unlimited retakes.
 * - Question order and answer options are shuffled on every attempt, except
 *   that options stay in written order when any option contains "of the above"
 *   or "Both" (and True/False always stays True, False).
 *
 * All text is set with textContent; nothing from the course JSON is parsed as HTML.
 */
let quizUid = 0;

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const keepOptionOrder = (q) => q.type === 'true_false' || q.options.some((o) => /of the above|\bBoth\b/i.test(o));

/** One attempt: shuffled questions, each with its options as [{ text, correct }]. */
function buildAttempt(quiz) {
  return shuffle(quiz.questions).map((q) => {
    if (q.type === 'short_answer') return { ...q };
    const options = q.options.map((text, i) => ({ text, correct: i === q.answerIndex }));
    return { ...q, options: keepOptionOrder(q) ? options : shuffle(options) };
  });
}

/** Small element helper: h('p', { className: 'x' }, 'text', child). Strings become text nodes. */
function h(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  for (const child of children.flat()) if (child != null && child !== false) el.append(child);
  return el;
}

export function mountQuiz(root, quiz, { passingScore = 80, best = null, onFinish } = {}) {
  quizUid += 1;
  const uid = `quiz-${quizUid}`;
  const graded = quiz.questions.filter((q) => q.type !== 'short_answer').length;
  let attempt = [];
  let index = 0;
  let correct = 0;

  root.classList.add('quiz');

  const focus = (el) => el?.focus({ preventScroll: false });

  function renderIntro() {
    const facts = [
      `${quiz.questions.length} ${quiz.questions.length === 1 ? 'question' : 'questions'}`,
      graded ? `pass with ${passingScore}% or higher` : null,
      'unlimited retakes',
    ].filter(Boolean).join(' · ');
    const start = h('button', { className: 'button', type: 'button', textContent: 'Start quiz' });
    start.addEventListener('click', () => {
      attempt = buildAttempt(quiz);
      index = 0;
      correct = 0;
      renderQuestion();
    });
    root.replaceChildren(
      h('p', { className: 'quiz__intro' }, facts),
      best ? h('p', { className: `quiz__best${best.passed ? ' is-passed' : ''}` },
        best.passed ? `Passed. Your best score: ${best.best}%.` : `Your best score so far: ${best.best}%.`) : null,
      h('p', { className: 'quiz__actions' }, start),
    );
  }

  function renderQuestion() {
    const q = attempt[index];
    const name = `${uid}-q${index}`;
    const errorId = `${uid}-error`;
    const count = h('p', { className: 'quiz__count', tabIndex: -1 }, `Question ${index + 1} of ${attempt.length}`);
    const error = h('p', { className: 'quiz__error', id: errorId, hidden: true });
    const feedback = h('div', { className: 'quiz__feedback' });
    feedback.setAttribute('aria-live', 'polite');
    const submit = h('button', { className: 'button', type: 'submit', textContent: q.type === 'short_answer' ? 'Submit answer' : 'Check answer' });
    const actions = h('p', { className: 'quiz__actions' }, submit);

    let field;
    let body;
    let inputs = [];
    if (q.type === 'short_answer') {
      const id = `${uid}-text${index}`;
      field = h('textarea', { id, name, rows: 4, className: 'quiz__text' });
      field.setAttribute('aria-describedby', errorId);
      inputs = [field];
      body = h('div', { className: 'quiz__short' },
        h('label', { className: 'quiz__prompt', htmlFor: id }, q.prompt),
        field);
    } else {
      inputs = q.options.map((opt, i) => {
        const input = h('input', { type: 'radio', name, value: String(i) });
        input.setAttribute('aria-describedby', errorId);
        return input;
      });
      body = h('fieldset', {},
        h('legend', { className: 'quiz__prompt' }, q.prompt),
        h('div', { className: 'quiz__options' },
          q.options.map((opt, i) => h('label', { className: 'quiz__option' }, inputs[i], h('span', {}, opt.text)))));
    }

    const form = h('form', { className: 'quiz__form', noValidate: true }, body, error, feedback, actions);
    root.replaceChildren(count, form);

    const clearError = () => {
      error.hidden = true;
      error.textContent = '';
      inputs.forEach((i) => i.removeAttribute('aria-invalid'));
    };
    form.addEventListener('input', clearError);
    form.addEventListener('change', clearError);

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!submit.isConnected) return;
      const answer = q.type === 'short_answer' ? field.value.trim() : form.querySelector('input:checked');
      if (!answer) {
        error.textContent = q.type === 'short_answer' ? 'Write an answer to continue.' : 'Choose an answer to continue.';
        error.hidden = false;
        inputs.forEach((i) => i.setAttribute('aria-invalid', 'true'));
        focus(inputs[0]);
        return;
      }

      if (q.type === 'short_answer') {
        field.readOnly = true;
        feedback.className = 'quiz__feedback is-neutral';
        feedback.append(q.expected
          ? h('p', {}, h('strong', {}, 'Compare with the expected answer: '), q.expected)
          : h('p', {}, 'Thanks for your reflection.'));
      } else {
        const chosen = q.options[Number(answer.value)];
        const right = chosen.correct;
        if (right) correct += 1;
        inputs.forEach((input, i) => {
          input.disabled = true;
          const label = input.closest('.quiz__option');
          if (q.options[i].correct) label.classList.add('is-correct');
          else if (input === answer) label.classList.add('is-wrong');
        });
        feedback.className = `quiz__feedback ${right ? 'is-correct' : 'is-wrong'}`;
        feedback.append(right
          ? h('p', {}, h('strong', {}, 'Correct.'))
          : h('p', {}, h('strong', {}, 'Incorrect. '), 'The correct answer is: ', q.options.find((o) => o.correct).text));
      }

      const last = index === attempt.length - 1;
      const next = h('button', { className: 'button', type: 'button', textContent: last ? 'See your score' : 'Next question' });
      next.addEventListener('click', () => {
        index += 1;
        if (last) renderResult();
        else {
          renderQuestion();
          focus(root.querySelector('.quiz__count'));
        }
      });
      submit.replaceWith(next);
      focus(next);
    });
  }

  function renderResult() {
    const percent = graded ? Math.round((correct / graded) * 100) : 100;
    const passed = percent >= passingScore;
    best = { best: Math.max(best?.best ?? 0, percent), passed: Boolean(best?.passed) || passed };

    const heading = h('h3', { tabIndex: -1 }, graded
      ? `You scored ${correct} of ${graded} (${percent}%)`
      : 'Quiz complete');
    const retry = h('button', { className: 'button button--outline', type: 'button', textContent: 'Retake quiz' });
    retry.addEventListener('click', () => {
      attempt = buildAttempt(quiz);
      index = 0;
      correct = 0;
      renderQuestion();
      focus(root.querySelector('.quiz__count'));
    });
    const actions = h('p', { className: 'quiz__actions cluster' }, retry);
    root.replaceChildren(h('div', { className: `quiz__result ${passed ? 'is-passed' : 'is-failed'}` },
      heading,
      h('p', {}, passed
        ? (graded ? 'You passed this quiz.' : 'Thank you for your answers.')
        : `You need ${passingScore}% or higher to pass. Review the lessons and try again.`),
      actions));
    focus(heading);
    onFinish?.({ percent, passed, best, actions });
  }

  renderIntro();
  return { reset: renderIntro };
}
