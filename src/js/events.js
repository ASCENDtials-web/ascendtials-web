/**
 * Event data helpers shared by the Home page ("This month") and, later, the
 * Event Calendar. Data comes from src/data/events.json (bundled at build time).
 *
 * Dates and times in events.json are San Diego local time and are read in the
 * visitor's local time zone, so "past" detection is exact for local visitors.
 */
import data from '../data/events.json';
import { escapeHtml as esc } from './include.js';

export const PROGRAM_LABELS = {
  markets: 'Farmers Markets',
  cleanups: 'Environmental Clean-ups',
  garden: 'Garden Program',
  wellness: 'Community Wellness',
  youth: 'Youth Programs',
};

export const volunteerLink = data.volunteerLink;

export function toDate(date, time) {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = (time ?? '00:00').split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm);
}
export const startOf = (e) => toDate(e.date, e.start);
export const endOf = (e) => toDate(e.endDate ?? e.date, e.end ?? '23:59');

export const events = [...data.events].sort((a, b) => startOf(a) - startOf(b));

/** Events that have not finished yet, soonest first. */
export const upcomingEvents = (list = events, now = new Date()) => list.filter((e) => endOf(e) >= now);

const dayFmt = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });

export function formatDateRange(e) {
  const start = dayFmt.format(startOf(e));
  return e.endDate ? `${start} – ${dayFmt.format(toDate(e.endDate))}` : start;
}

/** "3:00–7:00 PM", "10:00 AM–2:00 PM", or "5:30 PM" when there is no end time. */
export function formatTimeRange(e) {
  if (!e.start) return null;
  const parts = (time) => timeFmt.format(toDate(e.date, time)).match(/^(.+?)\s(AM|PM)$/);
  const [, sTime, sMer] = parts(e.start);
  if (!e.end) return `${sTime} ${sMer}`;
  const [, eTime, eMer] = parts(e.end);
  return sMer === eMer ? `${sTime}–${eTime} ${eMer}` : `${sTime} ${sMer}–${eTime} ${eMer}`;
}

export function renderEventCard(e, { headingLevel = 3, anchor = false, ics = false } = {}) {
  const postponed = e.status === 'postponed';
  const time = formatTimeRange(e);
  const where = [e.location, e.address].filter(Boolean).map(esc);
  const h = `h${headingLevel}`;
  const datetime = e.start ? `${e.date}T${e.start}` : e.date;
  const actions = postponed ? [] : [
    e.link && `<a class="text-link" href="${esc(e.link)}" target="_blank" rel="noopener">Event details<span class="visually-hidden">: ${esc(e.title)} (opens in a new tab)</span></a>`,
    ics && `<button class="button button--outline button--small" type="button" data-ics="${esc(e.id)}">Add to calendar<span class="visually-hidden">: ${esc(e.title)}, ${esc(formatDateRange(e))}</span></button>`,
  ].filter(Boolean);

  return `<article class="event-card${postponed ? ' is-postponed' : ''}" data-program="${esc(e.program)}"${anchor ? ` id="event-${esc(e.id)}" tabindex="-1"` : ''}>
  <p class="event-card__date"><time datetime="${datetime}">${esc(formatDateRange(e))}</time> · ${esc(PROGRAM_LABELS[e.program] ?? e.program)}</p>
  <${h} class="event-card__title">${esc(e.title)}</${h}>
  ${postponed ? '<p><span class="badge badge--postponed">Postponed</span></p>' : ''}
  <dl class="event-card__meta">
    ${time ? `<div><dt>Time</dt><dd>${esc(time)}</dd></div>` : ''}
    ${where.length ? `<div><dt>Where</dt><dd>${where.join('<br>')}</dd></div>` : ''}
  </dl>
  ${e.notes ? `<p class="event-card__notes">${esc(e.notes)}</p>` : ''}
  ${e.instagram ? `<p class="event-card__social">Instagram ${esc(e.instagram)}</p>` : ''}
  ${actions.length ? `<p class="event-card__actions cluster">${actions.join('')}</p>` : ''}
</article>`;
}

/**
 * Fills a [data-upcoming-events] container with the next N events
 * (data-limit, default 3), optionally only one program (data-program).
 */
export function mountUpcoming(el) {
  const limit = Number(el.dataset.limit) || 3;
  const { program } = el.dataset;
  const list = upcomingEvents()
    .filter((e) => !program || e.program === program)
    .slice(0, limit);
  el.innerHTML = list.length
    ? `<ul class="event-list">${list.map((e) => `<li>${renderEventCard(e)}</li>`).join('')}</ul>`
    : '<p class="events-empty">No upcoming events are listed right now. Check the <a href="/event-calendar">Event Calendar</a> for the full schedule.</p>';
  el.setAttribute('aria-busy', 'false');
}
