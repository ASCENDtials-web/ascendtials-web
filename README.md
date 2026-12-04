# ASCENDtials website prototype

A fast, static prototype of [ascendtials.org](https://ascendtials.org) for ASCENDtials, a San Diego 501(c)(3) nonprofit (“Building Critical Consciousness”). It is meant to be compared side by side with the live WordPress site. **It does not touch the live site.**

- Plain HTML, CSS and vanilla JavaScript (ES modules). No framework.
- [Vite](https://vite.dev) is used only as the dev server and build tool.
- No backend or database: everything is static files, hosted on Vercel.
- No credentials or API keys are in this repo, and none are needed.

## Content sources

Every word on the site is copied **word for word** from one of these sources:

1. The live site, https://ascendtials.org (copied December 3, 2026). Each page names its source URL in an HTML comment at the top of `<main>`.
2. The official flyers in `public/flyers`.
3. The course files in `public/courses` (slides, PDFs, `lesson-text.txt`).

Nothing was invented or rewritten: no mission text, bios, program descriptions, testimonials or quiz questions. Where a page has no source text, it carries a `<!-- TODO(content): … -->` comment and a visible **“Content coming soon”** box ([list below](#todocontent-list)).

The only words not copied from a source are short interface labels such as “Upcoming cleanups”, “Download PDF”, “Next”, “Mark complete”, “Volunteer sign-up times” and “Date to be confirmed”.

**Photos:** every person shown on the site appears in a real ASCENDtials event photo from `public/images`. There are no stock photos, placeholder people, avatars or illustrations of people. Where the live site uses a stock photo, this prototype shows a real event photo or no photo.

## Run, build, deploy

Requires Node 20 or newer.

```bash
npm install          # once
npm run dev          # dev server at http://localhost:5173 (picks the next free port if taken)
npm run build        # production build into dist/
npm run preview      # serve dist/ at http://localhost:4173
npm run check-links  # after a build: every internal link, image, anchor, slide and PDF
npm run check-links:external   # also requests every external URL (slower)
```

`npm run dev` and `npm run build` first run `scripts/build-images.js`, which makes the WebP sizes of photos, flyers and course slides with sharp. Those generated files are git-ignored and rebuilt on Vercel.

**Deploy (Vercel):** import the GitHub repo (`ASCENDtials-web` org) into Vercel. `vercel.json` already sets the build command (`npm run build`), output folder (`dist`), clean URLs (`/about-us` instead of `/about-us/index.html`), cache headers and basic security headers. No environment variables are needed. Every push to a branch or pull request gets its own preview URL; the default branch deploys to production.

## How the site is put together

```
index.html, about-us/index.html, …   one folder per page (folder name = URL)
src/partials/        head.html, header.html, footer.html (shared on every page)
src/data/            nav.json, events.json, flyers.json, images.json, courses/, quizzes/
src/styles/          tokens.css (colors, type, spacing), base.css, components/*.css
src/js/              main.js loads only the features a page uses
scripts/             build-images, check-links, csv-to-quiz, add-course
public/              images/, flyers/, logos/, courses/ (copied as-is into the site)
```

Pages use a few markers that Vite replaces at build time (see `src/js/include.js`):

| Marker | Becomes |
| --- | --- |
| `<!-- @include head -->`, `header`, `footer` | the shared partials |
| `<!-- @nav -->` (inside the header) | the menu, from `src/data/nav.json` |
| `<!-- @photo name [eager] [sizes="…"] -->` | a responsive photo, from `src/data/images.json` |
| `<!-- @flyers id1, id2 -->` | a grid of flyers that open in a viewer, from `src/data/flyers.json` |

## How staff update content

Every edit is to a plain text file. After editing, run `npm run build && npm run check-links`, or push to GitHub and check the Vercel preview.

**Add or change an event:** edit `src/data/events.json`. Each event looks like this:

```json
{
  "id": "city-heights-market-2026-12-05",
  "title": "City Heights Farmers' Market",
  "program": "markets",
  "date": "2026-12-05",
  "start": "10:00",
  "end": "14:00",
  "location": "City Heights Farmers' Market",
  "address": "4325 Wightman St., San Diego, CA 92105",
  "notes": null,
  "flyer": null,
  "link": "https://tinyurl.com/city-heights-market",
  "instagram": "@cityheightsfarmersmarket",
  "status": "scheduled"
}
```

- `program` is one of `markets`, `cleanups`, `garden`, `wellness` or `youth`. It sets the event's color and calendar filter.
- Times are 24-hour, Pacific Time. Set `end` to `null` if there is no end time; "Add to calendar" then uses one hour.
- `status` is `scheduled` or `postponed`. Postponed events show a badge and no buttons.
- `notes`, `flyer` (a file in `public/flyers/`) and `link` can be `null`. Optional fields: `endDate` (multi-day events) and `instagram`.
- Past events disappear from the calendar and the "Upcoming" lists by themselves.

**Add a flyer:** put the PNG in `public/flyers/`. Add an entry to `src/data/flyers.json` with `file`, `title`, `width`, `height` and `alt`. Write the alt text as a transcription of the flyer's date, time, place and cost, exactly as printed. Then show it on a page with `<!-- @flyers your-id -->`.

**Add a photo:** only use photos taken at real ASCENDtials events. Put the JPG in `public/images/`. Add an entry to `src/data/images.json` with `width`, `height` and `alt`, describing only what is visible. Use it with `<!-- @photo your-name -->`.

**Change the menu:** edit `src/data/nav.json`.

**Change footer contact details:** edit `src/partials/footer.html`.

**Change page text:** edit that page's `index.html`. Keep copy word for word from an approved source.

## Courses

There are five courses, all playable in the browser:

| Course | Page | Slides |
| --- | --- | --- |
| ASCENDtials Vendor Onboarding | `/vendor-course` | 18 |
| Operational Ecosystem Foundations (with lesson text) | `/curriculum-courses/operational-ecosystem-foundations` | 35 |
| Nature-Based Consciousness & Ecological Literacy | `/curriculum-courses/nature-based-consciousness-ecological-literacy` | 10 |
| Cultural Identity, Liberation & Community Power | `/curriculum-courses/cultural-identity-liberation-community-power` | 5 |
| Wellness, Ritual & Embodied Practice | `/curriculum-courses/wellness-ritual-embodied-practice` | 6 |

The player has:

- Prev/Next buttons and the ← → arrow keys.
- A progress bar.
- A lesson list that collapses on phones.
- "Mark complete" for each lesson.
- Large 3:2 slides that open full screen when clicked.
- The next slide loaded in advance.
- A link to every lesson (`#lesson-s05`).
- "Download PDF" and "Reset progress" buttons.

**Progress is saved in this browser only** (localStorage, key `ascendtials:progress:v1`). It doesn't carry over to another browser or device, and clearing browser data erases it. If storage is blocked (some private-browsing modes), progress lasts only until the page is closed.

### Add a course

You need [poppler](https://poppler.freedesktop.org) for `pdftoppm` (macOS: `brew install poppler`).

```bash
# 1. Render every page of the PDF as a 2047-px-wide image
mkdir -p public/courses/my-course/slides
pdftoppm -png -scale-to 2047 path/to/My-Course.pdf public/courses/my-course/slides/page

# 2. Copy the PDF for the "Download PDF" link
cp path/to/My-Course.pdf public/courses/my-course/my-course.pdf

# 3. Convert to WebP slides (slide-01.webp …) and write src/data/courses/my-course.json
node scripts/add-course.js my-course "My Course Title"
```

Then:

1. In `src/data/courses/my-course.json`, replace each `"Slide N"` title and alt with the slide's real title. To group lessons, split `modules` into several `{ "id", "title", "slides" }` entries.
2. Create `curriculum-courses/my-course/index.html` by copying one of the existing course pages and changing `data-course="my-course"` and the intro text.
3. Add a card to `curriculum-courses/index.html`, with `data-course-progress="my-course"` and `data-total` set to the number of lessons.
4. Optional: to show text under each slide, add `lesson-text.txt` next to the PDF and add `data-lesson-text="/courses/my-course/lesson-text.txt"` to the player. Lessons start at lines beginning with `Lesson N:`.
5. Run `npm run build && npm run check-links`.

### Quizzes (CSV from the LMS tracker)

```bash
node scripts/csv-to-quiz.js path/to/export.csv        # writes src/data/quizzes/<quiz_id>.json
```

The CSV needs a header row, with one row per question. The column order doesn't matter.

| Column | Required | Meaning |
| --- | --- | --- |
| `quiz_id` | yes | Lowercase slug (letters, numbers, hyphens). Becomes the file name. |
| `quiz_title` | | Shown above the quiz (read from the quiz's first row) |
| `passing_score` | | Percent needed to pass, 0–100 (first row; default 70) |
| `question_id` | | Defaults to q1, q2, … |
| `prompt` | yes | The question |
| `option_a` … `option_f` | a and b | Answer choices; leave unused ones blank |
| `correct` | yes | Letter of the right answer (a–f) |
| `explanation` | | Shown after the learner checks their answer |

If any row is invalid, the script lists every problem and writes nothing. To place a quiz in a course, add a slide `{ "id": "q1", "type": "quiz", "title": "Module 1 quiz", "quiz": "<quiz_id>" }` to the course JSON. Learners answer one question at a time, can't continue without choosing an answer, see instant feedback and get a final score. Passing marks the lesson complete.

`scripts/fixtures/sample-quiz.csv` is a test file with placeholder text only. It is not used on the site. **No real quizzes exist yet:** see the open questions.

## Accessibility and performance

- Every color pairing meets WCAG AA contrast.
- There is a skip link, visible focus styles and keyboard-operable menus.
- The phone menu keeps keyboard focus inside it and makes the rest of the page inert while open.
- The calendar's month view is a real table.
- Flyers open in a native `<dialog>` and focus returns to the opening link when it closes.
- Course and quiz updates are announced to screen readers.
- Photos, flyers and slides are served as responsive WebP and lazy-loaded below the fold.
- Fonts are self-hosted.
- Page scripts load only the features a page uses.

## TODO(content) list

22 places need copy or a link from ASCENDtials staff. Each one shows a "Content coming soon" box or keeps a link out until fixed. To regenerate this list:

```bash
grep -rn "TODO(content)" --include=index.html . --exclude-dir=node_modules --exclude-dir=dist
```

| Page | What's needed |
| --- | --- |
| `our-team` | Board member and director names, roles and short bios (photos only if taken at ASCENDtials events) |
| `contact-us` | A short introduction for the Contact page |
| `volunteer` | The Calendly link (the live page shows the line without a link) |
| `donation` | The correct one-time Stripe "Donate Once" link (the live one is malformed; PayPal is used meanwhile) |
| `farmers-market` | Whether the November SNAP PSA is still current |
| `farmers-market` | A working e-Gift card link (the live link returns 404) |
| `curriculum-courses` | The Systems Literacy course registration link (the live page shows "[Insert LifterLMS course link]") |
| `literacy-workshops` | The five workshop types (the live page says "below" but lists none) |
| `environmental-programs` | Short descriptions of each activity (the live "Our activities" section is empty) |
| `highway-cleanups` | The waiver form link (mentioned but not linked on the live page) |
| `beach-cleanups` | The waiver form link (the live button links to `#`) |
| `food-distribution` | The name of the partner that "Supplies water straight to us!" (labeled "Activist San Diego (SD)" twice on the live page) |
| `food-distribution` | 2027 distribution dates |
| `internship-fellowship` | A current-intern roster with roles (the live list leaves some names without a role) |
| `internship-fellowship` | An answer to the FAQ "I don't know what to do or how to do this type of task?" |
| `internship-fellowship` | Whether to carry over the 2022–2026 alumni roster (it links to the live page for now) |
| `service-learning` | The team demographics chart and map as image files |
| `service-learning` | The Calendly link |
| `fall-equinox-camp` | The next camp date (see open questions) |
| `divine-femininity-retreat` | The right registration form (the live page embeds a market sponsor form) |
| `clubs` | The Book Club sign-up link |
| `clubs` | The club Interest Form link |

Placeholders that aren't page text:

- **Logos:** `public/logos/*.png` are temporary crops from screenshots of the live site. Replace them with the real Canva exports, keeping the same file names.
- **Quizzes:** `src/data/quizzes/` is empty until the LMS CSV export is converted.

## Open questions for staff

**Conflicting facts**

1. **Phone number:** the live site shows 619-608-1470; the project brief gives 619-894-6972. The prototype uses the brief's number. Which is right?
2. **Marina District market hours:** 3–7 PM on the flyers, 5–7 PM on the calendar. The Youth Programs page also says Marina runs Fridays 3–7 PM and City Heights Saturdays 10 AM–2 PM.
3. **Garden workshop date:** "4th Sunday" vs. the calendar's Tuesday, Dec 22. The garden flyer also prints "10:00–12:00 AM".
4. **Fall Equinox Night Sky Camp:** the live page says November 21–22, 2026 (past); the calendar lists it on Dec 12. What's the next date?
5. **Divine Femininity Youth Retreat** (Dec 11–13) is not on the event calendar. Should it be?
6. **Garden membership:** "2026 Membership Requirements" says "during the 2024 season".
7. **Vendor course:** the live page says "7 modules, 22 lessons" for $49, but the course file has 18 slides. The prototype plays the whole course free, below an "Enroll for $49" button. What should the prototype show?

**Typos printed on flyers or the calendar**

8. The Mission Bay ZIP code is printed as "921099".
9. December events say "PDT" (should be PST).
10. The Instagram handle is spelled "@acsendtials_marinamarket".

**Asset files**

11. **Flyer bundle:** `flyer-garden-workshop.png` was blank and `flyer-rummage-sale.png` actually contained the garden flyer (swapped here). There is no rummage sale flyer.
12. **Silver Strand flyer:** it uses a stock photo of people. Is a version with a real event photo available?
13. **Kemetic Yoga:** the live page shows the October 2026 flyer. Is there a December flyer?
14. **Youth photos:** there are none in the asset folder, so the youth, camp and workforce pages have no photos. Many live pages use stock photos instead.

**Broken or placeholder links on the live site**

15. **Dead links (404):**
    - `/volunteer/volunteer-memberships/`, linked from 5 pages; the prototype links `/volunteer` instead.
    - `/our-vendors-2024/`; the prototype links the Farmers Market vendors section.
    - `/e-gift-cards/`
16. **Stripe "Donate Once"** link is malformed.
17. **Calendly** link is missing on the Volunteer and Service Learning pages.
18. **Draft-looking URLs:**
    - Mini Earthkeepers "Sign Up" and "Partner with Us" go to `/elementor-32086/`.
    - Yacht Club's "Explore the Creative Economy" goes to an unpublished Elementor preview (the prototype links `/workforce-program`).
19. **"Explore Sponsorships"** on the live site goes to a membership checkout; the prototype links `/sponsor`.

**Content and next steps**

20. **Quizzes:** the Ecosystem course mentions short quizzes, but no quiz questions were supplied. Please send the LMS tracker CSV export.
21. **Volunteer page:** sections are duplicated on the live page. The prototype shows them once.
22. **SNAP PSA:** is the November notice on the Farmers Market page still current?
23. **Sign-up and payment links:** member checkout, course registration and donation links still point to the live WordPress site (Paid Memberships Pro, LifterLMS) and to Eventbrite and Google Forms. Which of these should the new site keep?
