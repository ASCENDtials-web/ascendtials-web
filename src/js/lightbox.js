/**
 * Accessible flyer lightbox.
 * Any <a data-lightbox="group" href="full.png" data-full="large.webp" data-title="..."> opens it.
 * Links sharing a data-lightbox value form one group (arrow keys / Prev / Next).
 *
 * Built on <dialog>.showModal(): the rest of the page becomes inert and focus
 * stays in the dialog; Escape closes it and focus returns to the thumbnail.
 */
let dialog;
let els;
let group = [];
let index = 0;
let opener = null;

function build() {
  dialog = document.createElement('dialog');
  dialog.className = 'lightbox';
  dialog.setAttribute('aria-labelledby', 'lightbox-title');
  dialog.innerHTML = `
    <div class="lightbox__bar">
      <h2 class="lightbox__title" id="lightbox-title"></h2>
      <p class="lightbox__count" aria-live="polite"></p>
      <button class="lightbox__close" type="button" data-close>
        <span aria-hidden="true">&times;</span><span class="visually-hidden">Close flyer</span>
      </button>
    </div>
    <figure class="lightbox__figure"><img class="lightbox__img" alt=""></figure>
    <div class="lightbox__controls">
      <button class="button button--outline" type="button" data-prev><span aria-hidden="true">&larr;</span> Previous</button>
      <a class="button button--gold" data-download download>Download flyer</a>
      <button class="button button--outline" type="button" data-next>Next <span aria-hidden="true">&rarr;</span></button>
    </div>`;
  document.body.append(dialog);
  els = {
    title: dialog.querySelector('.lightbox__title'),
    count: dialog.querySelector('.lightbox__count'),
    img: dialog.querySelector('.lightbox__img'),
    download: dialog.querySelector('[data-download]'),
    prev: dialog.querySelector('[data-prev]'),
    next: dialog.querySelector('[data-next]'),
  };

  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
  els.prev.addEventListener('click', () => show(index - 1));
  els.next.addEventListener('click', () => show(index + 1));
  // Click on the dimmed backdrop (outside the dialog box) closes it.
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('keydown', (event) => {
    if (group.length < 2) return;
    if (event.key === 'ArrowRight') { event.preventDefault(); show(index + 1); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); show(index - 1); }
  });
  dialog.addEventListener('close', () => {
    document.documentElement.classList.remove('lightbox-open');
    opener?.focus();
  });
}

function show(i) {
  index = (i + group.length) % group.length;
  const link = group[index];
  const thumb = link.querySelector('img');
  els.title.textContent = link.dataset.title || 'Flyer';
  els.count.textContent = group.length > 1 ? `${index + 1} of ${group.length}` : '';
  els.img.src = link.dataset.full || link.href;
  els.img.alt = thumb?.alt ?? '';
  if (thumb) { els.img.width = thumb.width; els.img.height = thumb.height; }
  els.download.href = link.href;
  els.download.querySelector('.visually-hidden')?.remove();
  els.download.insertAdjacentHTML('beforeend', '<span class="visually-hidden"></span>');
  els.download.lastChild.textContent = `: ${els.title.textContent}`;
  els.prev.hidden = els.next.hidden = group.length < 2;
}

function open(link) {
  if (!dialog) build();
  opener = link;
  // One entry per flyer: a thumbnail and a text link to the same file count once.
  const links = [...document.querySelectorAll(`a[data-lightbox="${CSS.escape(link.dataset.lightbox)}"]`)];
  group = links.filter((a, i) => links.findIndex((b) => b.href === a.href) === i);
  show(group.findIndex((a) => a.href === link.href));
  document.documentElement.classList.add('lightbox-open');
  dialog.showModal();
}

export function initLightbox() {
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-lightbox]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    open(link);
  });
}
