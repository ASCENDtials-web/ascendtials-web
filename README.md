# ASCENDtials website prototype

A fast, static prototype of [ascendtials.org](https://ascendtials.org) for ASCENDtials, a San Diego 501(c)(3) nonprofit (“Building Critical Consciousness”). It is meant to be compared side by side with the live WordPress site. **It does not touch the live site.**

- Plain HTML, CSS and vanilla JavaScript (ES modules). No framework.
- [Vite](https://vite.dev) is used only as the dev server and build tool.
- No backend of its own: everything is static files, hosted on Vercel and ready for Cloudflare Pages ([Hosting and domain](#hosting-and-domain)).
- Course completion reports are saved to the Course Tracker spreadsheet by a small Google Apps Script ([`apps-script/`](apps-script/README.md)).
- No credentials or API keys are in this repo, and none are needed.

## Content sources

Every word on the site is copied **word for word** from one of these sources:

1. The live site, https://ascendtials.org (copied December 3, 2026). Each page names its source URL in an HTML comment at the top of `<main>`.
2. The official flyers in `public/flyers`.
3. The course files: `src/data/courses/*.json` (lesson text and quizzes, from the ASCENDtials course documents) and `public/courses` (slides and PDFs).

Nothing was invented or rewritten: no mission text, bios, program descriptions, testimonials, lessons or quiz questions (some quizzes were drafted from the course text for staff review; they are marked `"draft": true`). Where a page has no source text, it carries a `<!-- TODO(content): … -->` comment and a visible **“Content coming soon”** box ([list below](#todocontent-list)).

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

`npm run dev` and `npm run build` first run `scripts/build-course-pages.js` (course page stubs and `robots.txt`) and `scripts/build-images.js` (WebP sizes of photos, flyers and course slides, made with sharp). `npm run build` also runs `scripts/validate-courses.js` first. The generated stubs and images are git-ignored and rebuilt on Vercel.

**Deploy (Vercel):** import the GitHub repo (`ASCENDtials-web/ascendtials-web`) into Vercel. `vercel.json` already sets the build command (`npm run build`), output folder (`dist`), clean URLs (`/about-us` instead of `/about-us/index.html`), cache headers and basic security headers. No environment variables are needed. Every push to a branch or pull request gets its own preview URL; the default branch deploys to production.

**Deploy (Cloudflare Pages):** the same build works on Pages: `public/_redirects` and `public/_headers` copy the redirects and headers from `vercel.json` (keep the three files in step), and `404.html` is the not-found page on both hosts. See [Hosting and domain](#hosting-and-domain) for setting it up under an ASCENDtials-owned account.

## How the site is put together

```
index.html, about-us/index.html, …   one folder per page (folder name = URL)
courses/index.html   the course library (courses/<slug>/ pages are generated, see Courses)
src/partials/        head.html, header.html, footer.html (shared on every page)
src/data/            nav.json, events.json, flyers.json, images.json, site.json, catalog.json, courses/
src/styles/          tokens.css (colors, type, spacing), base.css, components/*.css
src/js/              main.js loads only the features a page uses
scripts/             build-images, build-course-pages, validate-courses, check-links
public/              images/, flyers/, logos/, courses/ (copied as-is into the site), _redirects and _headers (Cloudflare Pages)
404.html             the not-found page (both hosts)
apps-script/         the Google Apps Script that saves completion reports to the Course Tracker (not part of the site build)
```

Pages use a few markers that Vite replaces at build time (see `src/js/include.js`):

| Marker | Becomes |
| --- | --- |
| `<!-- @include head -->`, `header`, `footer` | the shared partials |
| `<!-- @nav -->` (inside the header) | the menu, from `src/data/nav.json` |
| `<!-- @photo name [eager] [sizes="…"] -->` | a responsive photo, from `src/data/images.json` |
| `<!-- @flyers id1, id2 -->` | a grid of flyers that open in a viewer, from `src/data/flyers.json` |
| `<!-- @course-library -->`, `@course-head`, `@course-page`, `@course-certificate` | the course library and course pages, from `src/data/catalog.json` and `src/data/courses/` (see `vite.config.js`) |

## How staff update content

Every edit is to a plain text file. After editing, run `npm run build && npm run check-links`, or push to GitHub and check the preview deployment.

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

The course library is at **`/courses`**: 23 courses for team members, volunteers, vendors, sponsors and the public, replacing the LifterLMS courses on the WordPress site. Everything is static: no logins and no database of its own. The only thing sent anywhere is a learner's completion report (see [Course Tracker](#course-tracker-enrollments-and-completions)).

| What | Where |
| --- | --- |
| Course library (search, track filters, progress) | `/courses` |
| Course home + lesson player | `/courses/<slug>` (lessons at `#m2l3`, quizzes at `#m2-quiz` and `#final-quiz`) |
| Printable certificate | `/courses/<slug>/certificate` |
| Course content | `src/data/courses/<slug>.json` (one file per course) |
| Library entry for each course | `src/data/catalog.json` |
| Slides and PDFs | `public/courses/<slug>/slides/slide-NN.webp`, `public/courses/<slug>/<slug>.pdf` |
| Where "Report completion" sends reports | `src/data/site.json` → `completionEndpoint`, the Apps Script web app URL (**TODO: staff to fill in**, see [`apps-script/README.md`](apps-script/README.md)) |
| Fallback email address for reports | `src/data/site.json` → `completionEmail` (**TODO: staff to fill in**) |

Course text is shown exactly as written in the JSON. Course pages are generated at build time (`scripts/build-course-pages.js` writes git-ignored stubs in `courses/<slug>/`, and `src/js/course-page.js` fills them from the JSON), so every course URL works directly and is shareable. The old `/curriculum-courses/<slug>` URLs redirect to `/courses/<slug>`.

**How a course works for a learner**

- Lessons with a slide show it large (click for full screen) with the lesson text underneath. Modules with only an overview show it as one page.
- "Mark complete" on each lesson. After a module's last lesson, the player opens that module's quiz.
- A course is complete when every lesson is marked complete and every quiz (including the final quiz) is passed. Learners then get a certificate (they type their name, then **Print / Save as PDF**; it prints on one letter landscape page) and a **Report completion** button (they type their name and email first; both are remembered in this browser).
- **Progress is saved in this browser only** (localStorage, one key per course: `ascendtials:course:<slug>`). It doesn't carry over to another browser or device. Learners can **Export my progress** (a JSON file) or **Reset course** on the course home.

**Staff mode:** add `?staff=1` to any course URL (for example `/courses?staff=1`). It shows each course's status, lists courses whose status is "Needs content" (hidden from everyone else), and lists the quizzes that were drafted for this site and need review. Learners never see the status or the word "draft".

### Add or edit a course

1. Edit `src/data/courses/<slug>.json` (the format is below). For a new course, copy an existing file; the file name must match `id`.
2. Add or update its entry in `src/data/catalog.json`. Its `title`, `track`, `audience`, `visibility`, `status` and other shared fields must match the course file, and `modules`, `lessons` (an overview-only module counts as one lesson) and `questions` must match the counts in it.
3. If the course has slides, put them in `public/courses/<slug>/slides/` as `slide-01.webp`, `slide-02.webp`, … (2047 px wide, 3:2), and the PDF at `public/courses/<slug>/<slug>.pdf`. Reference them as `"slide": "/courses/<slug>/slides/slide-02.webp"` and `"slidesPdf"`. The 640 and 1024 px sizes are made automatically.
4. Run `npm run build`. It starts with `scripts/validate-courses.js` (also `npm run validate`), which stops the build if a course is missing a required field, a quiz answer points at an option that doesn't exist, a lesson id is used twice, a slide or PDF file is missing, or the catalog doesn't match the course file. Then run `npm run check-links`.

`status` controls visibility: `Ready` and `Ready (draft quizzes)` are listed normally; `Needs content` is listed only in staff mode. `visibility: "team"` puts the course under **Team Training** and marks it `noindex` (see access below).

### Course file format

```jsonc
{
  "id": "my-course",                 // = file name
  "title": "…", "description": "…", "audience": "…", "track": "Volunteers",
  "visibility": "public",            // or "team"
  "requiredForAllTeam": false,
  "secondaryCourse": "operational-ecosystem-foundations",   // optional: "Before you start" link
  "estimatedTime": "40 minutes", "certificate": "…", "price": null,          // optional
  "passingScore": 80,                // percent needed to pass each quiz
  "status": "Ready",                 // "Ready" | "Ready (draft quizzes)" | "Needs content"
  "slidesPdf": "/courses/my-course/my-course.pdf",                          // optional
  "overviewSlide": "/courses/my-course/slides/slide-01.webp",              // optional: first screen
  "completionAssignment": "…",       // optional: text box on the last lesson
  "overview": "markdown",
  "modules": [
    {
      "id": "m1", "title": "…", "overview": "markdown (optional)",
      "lessons": [{ "id": "m1l1", "title": "…", "body": "markdown", "slide": "/courses/…/slide-02.webp" }],
      "quiz": { "id": "q1", "draft": true, "questions": [ … ] }            // optional
    }
  ],
  "finalQuiz": { "id": "final", "questions": [ … ] }                        // optional
}
```

Text fields use simple markdown: a blank line starts a new paragraph (single line breaks are joined, because the text came from PDFs), `- ` starts a bullet, `1. ` a numbered item, a line ending in `:` is a small label, a short line on its own is a heading, and `**bold**` works. Everything else is shown as plain text (HTML is never interpreted).

### Quiz format

One example of each question type:

```json
{ "type": "multiple_choice", "prompt": "Cultural identity includes:",
  "options": ["Soil nutrients", "Traditions and ancestry", "Weather patterns", "Consumption habits"],
  "answerIndex": 1 }

{ "type": "true_false", "prompt": "Cultural disconnection can impact wellness.",
  "options": ["True", "False"], "answerIndex": 0 }

{ "type": "short_answer", "prompt": "Name one element of cultural identity.",
  "expected": "Ancestry, traditions, values, language or community" }
```

- `answerIndex` counts from 0 (the first option is 0).
- Short answers aren't graded. After submitting, learners see "Compare with the expected answer: …" when `expected` is set, otherwise "Thanks for your reflection."
- Score = graded questions answered correctly ÷ graded questions. Learners pass at the course's `passingScore` and can retake as often as they like.
- Questions and options are shuffled on every attempt, except that options stay in written order when any option contains "of the above" or "Both" (and True/False stays True, False).
- `"draft": true` marks a quiz that was written for this site rather than taken from the source document. It works normally for learners and is listed for review in staff mode. `"source"` (optional) notes where the questions came from.

### Course Tracker (enrollments and completions)

Progress lives only in each learner's browser, so the staff record is the **ASCENDtials Course Tracker** spreadsheet (kept by staff, not in this repo).

- **Enrollments:** when someone is assigned or starts a course, add a row with their name, the course (use the title from the library) and the date.
- **Completions (saved automatically):** when a learner finishes, they type their name and email and press **Report completion**. The site sends the report to a Google Apps Script web app ([`apps-script/Code.gs`](apps-script/Code.gs)), which adds one row to the tracker's **Web Completions** tab: submitted at, name, email, course ID and title, completion date, overall score (average of the best quiz scores), passed (yes/no), each quiz's best score, the completion-assignment response and the page URL. The learner sees "Report sent" or an error. Staff copy or link rows from Web Completions into their own tabs as they like; the script never touches any other tab.
- **Set up:** follow [`apps-script/README.md`](apps-script/README.md) (about 10 minutes, no code), then put the web app URL in `completionEndpoint` in `src/data/site.json`. The build shows a warning while it is empty.
- **Email fallback:** while `completionEndpoint` is empty, **Report completion** opens an email to `completionEmail` instead, with the same details, and staff copy them into the tracker by hand. If a report can't be sent (offline, rate limit, the script is down), the learner gets a **Report by email instead** link. Until `completionEmail` is filled in, that email opens with no recipient and the learner types one in.
- **Spam:** the script checks every field, ignores reports from a hidden "honeypot" field that only bots fill in, and accepts at most 5 reports per email address per hour. The URL is public (it is in the site's code), so anyone could send a fake report; treat Web Completions as reports to check, not proof.
- Learners can also send the file from **Export my progress** if staff need the details.
- The certificate page also has **Report completion**: it sends the report if the learner already typed their email in the course's completion box, and opens the email otherwise.

### Access to team courses

Team courses (`visibility: "team"`) are not hidden from people who have the link: this is a static site, and a password check written in JavaScript can be bypassed by anyone, so there isn't one (and no passwords are kept in this repo). What the site does:

- Every team course page has `<meta name="robots" content="noindex">`, and `public/robots.txt` (generated from `catalog.json` on each build) asks search engines not to crawl team courses or certificates.

If staff want team courses truly locked, there are two options:

1. **Vercel Password Protection / Deployment Protection.** Create a second Vercel project from this repo for the team (for example `team.ascendtials…`), and turn on Password Protection (or Vercel Authentication) for it under *Settings → Deployment Protection*. Teammates use that deployment; the public site stays open. This needs no code changes. (Password Protection is a paid Vercel feature.) On Cloudflare Pages the equivalent is **Cloudflare Access** (Zero Trust), which can require a sign-in by email for `/courses/<team course>` paths.
2. **Real logins later.** Add an auth service such as Supabase Auth or Clerk, with a small server-side check (for example Vercel middleware) in front of `/courses/<team course>`. That also makes it possible to save progress per person instead of per browser.

## Hosting and domain

Today the prototype runs on one intern's personal Vercel account. If that account is closed, the site goes down. These steps move it to an account **ASCENDtials owns**, on a subdomain of ascendtials.org. They don't change the live WordPress site at `ascendtials.org` or `www.ascendtials.org`.

The site works on **Cloudflare Pages** (recommended: free for this use, including for organizations) and on **Vercel** (an organization should use a Vercel team; Vercel's free Hobby plan is meant for personal projects). Pick one. Both read the same repo.

### 1. Create the hosting account (with the ASCENDtials org Gmail)

Use the **ASCENDtials organization Google account**, not a personal email, so the account stays with ASCENDtials when people leave.

- **Cloudflare Pages:** go to https://dash.cloudflare.com/sign-up and sign up with the org Gmail. Turn on two-factor authentication (*My Profile → Authentication*). Then add other staff as members (*Manage Account → Members*) so more than one person can get in.
- **Or Vercel:** sign up at https://vercel.com/signup with the org Gmail, then create a **team** (*Add New… → Team*) named ASCENDtials and add staff as members.

### 2. Connect the GitHub repo

The repo is `ASCENDtials-web/ascendtials-web`. The person connecting it must be an owner of the **ASCENDtials-web** GitHub organization.

**Cloudflare Pages**

1. In the Cloudflare dashboard: **Workers & Pages → Create → Pages → Connect to Git**.
2. Choose **GitHub**, sign in, and when GitHub asks where to install the Cloudflare app, choose the **ASCENDtials-web** organization and the `ascendtials-web` repository.
3. Settings:
   - Project name: `ascendtials` (the site will also be at `https://ascendtials.pages.dev`)
   - Production branch: `main`
   - Framework preset: `None`
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Root directory: leave empty
   - Node version: the repo's `.node-version` file asks for Node 22. If the build log shows an older Node, add the environment variable `NODE_VERSION` = `22` under *Settings → Variables and Secrets* and retry.
4. **Save and Deploy.** The first build takes a few minutes. Open `https://ascendtials.pages.dev` and check a few pages and a course.

No other environment variables or secrets are needed. Each later push to `main` redeploys; other branches and pull requests get preview URLs.

**Or Vercel (team)**

1. In the ASCENDtials team: **Add New… → Project → Import Git Repository**, and give Vercel access to the **ASCENDtials-web** GitHub organization.
2. Pick `ascendtials-web`. `vercel.json` already sets the build command (`npm run build`), output (`dist`) and everything else. Under *Settings → General*, set **Node.js Version** to 22.x.
3. **Deploy.**

**Differences between the two hosts** (both are fine):

- Page addresses: Vercel uses `/about-us`; Pages uses `/about-us/`. Links written either way work on both (Pages redirects `/about-us` to `/about-us/` once).
- Redirects and headers: Vercel reads `vercel.json`; Pages reads `public/_redirects` and `public/_headers`. If you change one, change the other.

### 3. Add a subdomain such as `courses.ascendtials.org`

First find out **who runs DNS for ascendtials.org**: the company where the domain was bought or where the WordPress site is hosted (for example GoDaddy, Namecheap, Bluehost, Squarespace, or Cloudflare). Log in there. Add only the one new record below. Don't change the existing records for `ascendtials.org` or `www`, or email (`MX`) records.

**Cloudflare Pages**

1. In the Pages project: **Custom domains → Set up a custom domain**, enter `courses.ascendtials.org`, **Continue**. Do this **before** adding the DNS record. Without it, the record shows an error page.
2. If ascendtials.org's DNS is already on Cloudflare, Cloudflare adds the record for you. Skip to step 4.
3. Otherwise, at the DNS provider, add:

   | Type | Name / Host | Value / Target / Points to | TTL |
   | --- | --- | --- | --- |
   | `CNAME` | `courses` | `ascendtials.pages.dev` | Automatic (or 1 hour) |

   Use the project's real `*.pages.dev` address shown in the Pages dashboard if it differs. Type only `courses` as the name (most providers add `.ascendtials.org` themselves).
4. Back in **Custom domains**, wait for the status to say **Active** (usually minutes, up to 24 hours). Cloudflare issues the HTTPS certificate itself.

**Or Vercel**

1. In the project: **Settings → Domains → Add**, enter `courses.ascendtials.org`.
2. At the DNS provider, add:

   | Type | Name / Host | Value / Target / Points to | TTL |
   | --- | --- | --- | --- |
   | `CNAME` | `courses` | `cname.vercel-dns.com` | Automatic (or 1 hour) |

   (If Vercel's Domains page shows a different value, use that one.)
3. Wait for the domain to show **Valid Configuration**.

**Confirm it worked**

- On a Mac or Linux terminal, `dig +short courses.ascendtials.org CNAME` should print `ascendtials.pages.dev.` (or `cname.vercel-dns.com.`). Or check it at https://dnschecker.org (type `courses.ascendtials.org`, record type `CNAME`).
- Open `https://courses.ascendtials.org` in a private window. It should show the prototype's home page with a padlock (valid HTTPS). Also try `https://courses.ascendtials.org/courses/` and one course.
- Open `https://ascendtials.org`: the live WordPress site should be unchanged.
- If you put the Apps Script live already, nothing changes for it: reports work from any domain.

### 4. Hand-off checklist

Fill this in and keep it somewhere staff can find it (not in this repo). Each item should be owned by the **ASCENDtials organization account** with at least one other staff member as a second admin.

| What | Where | Owner (org account) | Second admin | Done |
| --- | --- | --- | --- | --- |
| GitHub organization `ASCENDtials-web` (the code) | github.com/ASCENDtials-web → *Settings → Member privileges / People* | | | ☐ |
| Hosting account (Cloudflare or Vercel team) | dash.cloudflare.com or vercel.com | | | ☐ |
| Apps Script "Course completions" (saves reports) | Course Tracker → *Extensions → Apps Script*; it runs as whoever deployed it | | | ☐ |
| Course Tracker spreadsheet | Google Drive (*Share* settings) | | | ☐ |
| DNS for ascendtials.org (the `courses` record) | the domain's DNS provider | | | ☐ |
| `completionEndpoint` and `completionEmail` filled in | `src/data/site.json` | | | ☐ |

When an intern leaves: remove them from the GitHub organization, the hosting account and the spreadsheet; check that the Apps Script was deployed by the org account (if not, redeploy it from the org account and update `completionEndpoint`); and delete any old copy of the site on their personal Vercel account so there is only one.

## Accessibility and performance

- Every color pairing meets WCAG AA contrast.
- There is a skip link, visible focus styles and keyboard-operable menus.
- The phone menu keeps keyboard focus inside it and makes the rest of the page inert while open.
- The calendar's month view is a real table.
- Flyers open in a native `<dialog>` and focus returns to the opening link when it closes.
- Course and quiz updates are announced to screen readers; quiz errors are shown inline next to the question.
- Photos, flyers and slides are served as responsive WebP and lazy-loaded below the fold.
- Fonts are self-hosted.
- Page scripts load only the features a page uses.
- The hero photo and the two above-the-fold fonts are preloaded. Fallback fonts are size-matched to the web fonts so text doesn't jump when they load.
- Logos are served as small WebP files (`npm run build` makes them from the PNGs in `public/logos`).

**Lighthouse (mobile, Dec 5, 2026, all 81 pages of a production build):** performance 94–100, accessibility 96–100, best practices 100. SEO is 100 except on pages that are deliberately `noindex` (team-only courses, certificate pages and the MDBA portal link page), which score 66 for that reason alone. To re-check, build, run `npm run preview`, and run Lighthouse against `http://localhost:4173/<page>`. Don't rebuild while it's running, because the preview server would serve mismatched files.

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
- **Course completion endpoint:** `completionEndpoint` in `src/data/site.json` is empty until staff deploy the Apps Script ([`apps-script/README.md`](apps-script/README.md)). Until then, reports go by email.
- **Course completion email:** `completionEmail` in `src/data/site.json` is empty until staff choose the address.
- **Draft quizzes:** open `/courses?staff=1` and each course with status "Ready (draft quizzes)" to review the quizzes written for this site.

## Open questions for staff

**Conflicting facts**

1. **Phone number:** the live site shows 619-608-1470; the project brief gives 619-894-6972. The prototype uses the brief's number. Which is right?
2. **Marina District market hours:** 3–7 PM on the flyers, 5–7 PM on the calendar. The Youth Programs page also says Marina runs Fridays 3–7 PM and City Heights Saturdays 10 AM–2 PM.
3. **Garden workshop date:** "4th Sunday" vs. the calendar's Tuesday, Dec 22. The garden flyer also prints "10:00–12:00 AM".
4. **Fall Equinox Night Sky Camp:** the live page says November 21–22, 2026 (past); the calendar lists it on Dec 12. What's the next date?
5. **Divine Femininity Youth Retreat** (Dec 11–13) is not on the event calendar. Should it be?
6. **Garden membership:** "2026 Membership Requirements" says "during the 2024 season".
7. **Vendor course:** the live page says "7 modules, 22 lessons" for $49, but the course file has 5 modules and 18 lessons. The prototype's course library plays the whole course free, and `/vendor-course` still shows an "Enroll for $49" button. What should the prototype show?
8. **Course text from PDFs:** some module titles were split in two when the text was extracted (the rest of the title is in the module overview, e.g. Wellness module 1 "Foundations of Embodied" + "Wellness"; also Cultural Identity m1, Data & Systems m2, Foundations of Maat m5, Programs Team m1). Some lessons also include the PDF footer "© 2026 ASCENDtials All rights reserved.". Should these be cleaned up in the JSON?

**Typos printed on flyers or the calendar**

9. The Mission Bay ZIP code is printed as "921099".
10. December events say "PDT" (should be PST).
11. The Instagram handle is spelled "@acsendtials_marinamarket".

**Asset files**

12. **Flyer bundle:** `flyer-garden-workshop.png` was blank and `flyer-rummage-sale.png` actually contained the garden flyer (swapped here). There is no rummage sale flyer.
13. **Silver Strand flyer:** it uses a stock photo of people. Is a version with a real event photo available?
14. **Kemetic Yoga:** the live page shows the October 2026 flyer. Is there a December flyer?
15. **Youth photos:** there are none in the asset folder, so the youth, camp and workforce pages have no photos. Many live pages use stock photos instead.

**Broken or placeholder links on the live site**

16. **Dead links (404):**
    - `/volunteer/volunteer-memberships/`, linked from 5 pages; the prototype links `/volunteer` instead.
    - `/our-vendors-2024/`; the prototype links the Farmers Market vendors section.
    - `/e-gift-cards/`
17. **Stripe "Donate Once"** link is malformed.
18. **Calendly** link is missing on the Volunteer and Service Learning pages.
19. **Draft-looking URLs:**
    - Mini Earthkeepers "Sign Up" and "Partner with Us" go to `/elementor-32086/`.
    - Yacht Club's "Explore the Creative Economy" goes to an unpublished Elementor preview (the prototype links `/workforce-program`).
20. **"Explore Sponsorships"** on the live site goes to a membership checkout; the prototype links `/sponsor`.

**Content and next steps**

21. **Quizzes:** the Operational Ecosystem Foundations source describes module quizzes but doesn't write them; the course has a 20-question final quiz drafted for review instead. Several other courses also have drafted quizzes (see staff mode). Please review them.
22. **Volunteer page:** sections are duplicated on the live page. The prototype shows them once.
23. **SNAP PSA:** is the November notice on the Farmers Market page still current?
24. **Sign-up and payment links:** member checkout, course registration and donation links still point to the live WordPress site (Paid Memberships Pro, LifterLMS) and to Eventbrite and Google Forms. Which of these should the new site keep?
