/**
 * Main navigation behaviour (markup comes from include.js at build time).
 * - Dropdowns are disclosure buttons (aria-expanded + hidden panels).
 * - Desktop: one dropdown open at a time; Escape, outside click or focus
 *   leaving the item closes it.
 * - Mobile: slide-out drawer with collapsible sections, focus kept inside
 *   the header while open, the rest of the page made inert, Escape closes.
 */
const DESKTOP = window.matchMedia('(min-width: 70em)');

export function initNav() {
  const header = document.querySelector('[data-site-header]');
  if (!header) return;
  const nav = header.querySelector('[data-site-nav]');
  const toggle = header.querySelector('[data-nav-toggle]');
  const toggleLabel = header.querySelector('[data-nav-toggle-label]');
  const backdrop = header.querySelector('[data-nav-backdrop]');
  const root = document.documentElement;
  const disclosures = [...nav.querySelectorAll('.nav-disclosure')];
  const isOpen = (btn) => btn.getAttribute('aria-expanded') === 'true';
  const drawerOpen = () => root.classList.contains('nav-open');

  const setPanel = (btn, open) => {
    btn.setAttribute('aria-expanded', String(open));
    document.getElementById(btn.getAttribute('aria-controls')).hidden = !open;
  };
  const closeAll = (except) => disclosures.forEach((b) => b !== except && setPanel(b, false));

  // Collapse all panels; on mobile, pre-open the section holding the current page.
  closeAll();
  const current = nav.querySelector('.nav-item.is-current > .nav-disclosure');
  if (current && !DESKTOP.matches) setPanel(current, true);

  disclosures.forEach((btn) => btn.addEventListener('click', () => {
    const open = !isOpen(btn);
    if (DESKTOP.matches) closeAll(btn);
    setPanel(btn, open);
  }));

  nav.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !DESKTOP.matches) return;
    const btn = disclosures.find((b) => isOpen(b) && b.parentElement.contains(document.activeElement));
    if (btn) { setPanel(btn, false); btn.focus(); }
  });

  nav.addEventListener('focusout', (event) => {
    if (!DESKTOP.matches) return;
    const item = event.target.closest('.nav-item');
    const btn = item?.querySelector(':scope > .nav-disclosure');
    if (btn && !item.contains(event.relatedTarget)) setPanel(btn, false);
  });

  document.addEventListener('click', (event) => {
    if (DESKTOP.matches && !nav.contains(event.target)) closeAll();
  });

  // Mobile drawer
  const outside = () => [document.querySelector('.skip-link'), document.querySelector('main'), document.querySelector('footer')]
    .filter(Boolean);

  function setDrawer(open, { restoreFocus = true } = {}) {
    root.classList.toggle('nav-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggleLabel.textContent = open ? 'Close' : 'Menu';
    backdrop.hidden = !open;
    outside().forEach((el) => { el.inert = open; });
    if (open) nav.querySelector('a[href], button')?.focus();
    else if (restoreFocus) toggle.focus();
  }

  toggle.addEventListener('click', () => setDrawer(!drawerOpen()));
  backdrop.addEventListener('click', () => setDrawer(false));

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && drawerOpen()) setDrawer(false);
  });

  // Keep Tab focus cycling between the menu button and the visible drawer links.
  header.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab' || !drawerOpen()) return;
    const focusables = [toggle, ...nav.querySelectorAll('a[href], button')]
      .filter((el) => el === toggle || el.offsetParent !== null);
    const first = focusables[0];
    const last = focusables.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });

  DESKTOP.addEventListener('change', () => {
    if (drawerOpen()) setDrawer(false, { restoreFocus: false });
    closeAll();
  });
}
