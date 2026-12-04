/**
 * Quiz engine. Renders src/data/quizzes/<id>.json:
 *   { id, title, passingScore, questions: [{ id, prompt, options, answerIndex, explanation }] }
 * passingScore is a percentage (0–100).
 *
 * One question at a time. "Check answer" stays disabled until an option is
 * chosen; feedback is announced to screen readers; a final score is shown.
 */
import { escapeHtml as esc } from './include.js';

let quizCount = 0;

export function mountQuiz(root, quiz, { onComplete } = {}) {
  quizCount += 1;
  const uid = `quiz-${quizCount}`;
  let index = 0;
  let correct = 0;

  root.classList.add('quiz');

  function renderQuestion() {
    const q = quiz.questions[index];
    root.innerHTML = `
      <p class="quiz__count">Question ${index + 1} of ${quiz.questions.length}</p>
      <form class="quiz__form" novalidate>
        <fieldset>
          <legend class="quiz__prompt">${esc(q.prompt)}</legend>
          <div class="quiz__options">
            ${q.options.map((option, i) => `
              <label class="quiz__option">
                <input type="radio" name="${uid}-q" value="${i}">
                <span>${esc(option)}</span>
              </label>`).join('')}
          </div>
        </fieldset>
        <div class="quiz__feedback" aria-live="polite"></div>
        <p class="quiz__actions">
          <button class="button" type="submit" disabled>Check answer</button>
        </p>
      </form>`;

    const form = root.querySelector('form');
    const submit = form.querySelector('[type="submit"]');
    const feedback = form.querySelector('.quiz__feedback');
    form.addEventListener('change', () => { submit.disabled = !form.querySelector('input:checked'); });

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const chosen = form.querySelector('input:checked');
      if (!chosen) return; // Can't advance without choosing an answer.
      const isRight = Number(chosen.value) === q.answerIndex;
      if (isRight) correct += 1;

      form.querySelectorAll('input').forEach((input) => {
        input.disabled = true;
        const label = input.closest('.quiz__option');
        if (Number(input.value) === q.answerIndex) label.classList.add('is-correct');
        else if (input === chosen) label.classList.add('is-wrong');
      });
      feedback.className = `quiz__feedback ${isRight ? 'is-correct' : 'is-wrong'}`;
      feedback.innerHTML = `<p><strong>${isRight ? 'Correct.' : `Not quite. The answer is: ${esc(q.options[q.answerIndex])}.`}</strong></p>`
        + (q.explanation ? `<p>${esc(q.explanation)}</p>` : '');

      const last = index === quiz.questions.length - 1;
      submit.remove();
      const next = document.createElement('button');
      next.type = 'button';
      next.className = 'button';
      next.textContent = last ? 'See your score' : 'Next question';
      next.addEventListener('click', () => {
        index += 1;
        if (last) renderResult(); else renderQuestion();
        root.querySelector('.quiz__count, .quiz__result h3')?.focus();
      });
      form.querySelector('.quiz__actions').append(next);
      next.focus();
    });

    root.querySelector('.quiz__count').tabIndex = -1;
  }

  function renderResult() {
    const total = quiz.questions.length;
    const percent = Math.round((correct / total) * 100);
    const passed = percent >= (quiz.passingScore ?? 0);
    root.innerHTML = `
      <div class="quiz__result ${passed ? 'is-passed' : 'is-failed'}">
        <h3 tabindex="-1">You scored ${correct} of ${total} (${percent}%)</h3>
        <p>${passed ? 'You passed this quiz.' : `A score of ${quiz.passingScore}% is needed to pass. Review the lessons and try again.`}</p>
        <p><button class="button button--outline" type="button" data-retry>Try again</button></p>
      </div>`;
    root.querySelector('[data-retry]').addEventListener('click', () => {
      index = 0;
      correct = 0;
      renderQuestion();
      root.querySelector('.quiz__count').focus();
    });
    onComplete?.({ score: correct, total, percent, passed });
  }

  renderQuestion();
}
