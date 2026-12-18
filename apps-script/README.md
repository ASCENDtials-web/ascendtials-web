# Course completions → Course Tracker (Google Apps Script)

`Code.gs` is a small Google Apps Script web app. When a learner presses **Report completion** on the website, their report is sent here and saved as one new row in a tab called **Web Completions** in the ASCENDtials Course Tracker spreadsheet. It never changes any other tab.

Nothing secret is in this file or in the website: the spreadsheet ID is kept in the script's settings (a "Script Property"), and the web app runs as the ASCENDtials account.

## What gets saved

One row per report, with these columns:

| Submitted at | Name | Email | Course ID | Course title | Completed at | Overall score | Passed | Per-quiz scores | Completion assignment response | Page URL |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

The tab and its header row are created automatically the first time a report arrives.

Protections built in:

- Every field is checked (required fields, maximum lengths, the course ID must look like `course-name-here`).
- A hidden "honeypot" field on the website catches simple spam bots: reports that fill it in are thrown away.
- At most 5 reports per email address per hour.
- Text starting with `=`, `+`, `-` or `@` is saved as plain text, never as a spreadsheet formula.

## Set it up (one time, about 10 minutes)

Do this signed in as the **ASCENDtials organization Google account** (the one that owns the Course Tracker), not a personal account. The web app runs as whoever deploys it.

1. **Find the spreadsheet ID.** Open the Course Tracker in Google Sheets. Look at the address bar:
   `https://docs.google.com/spreadsheets/d/`**`1AbC…xyz`**`/edit#gid=0`
   The long part between `/d/` and `/edit` is the ID. Copy it.
2. **Open Apps Script.** In the Course Tracker, click **Extensions → Apps Script**. A new tab opens with a file called `Code.gs`.
3. **Paste the code.** Select everything in the editor and delete it. Open [`Code.gs`](Code.gs) from this folder, copy all of it, and paste it in. Click the **Save** icon (💾). At the top left, click **Untitled project** and rename it to `Course completions`.
4. **Set the Script Property.** In the left sidebar, click the **gear icon (Project Settings)**. Scroll to **Script Properties** → **Add script property**.
   - Property: `SPREADSHEET_ID`
   - Value: the ID you copied in step 1

   Click **Save script properties**.
5. **Deploy.** Top right: **Deploy → New deployment**. Click the gear next to "Select type" and choose **Web app**.
   - Description: `Course completions`
   - Execute as: **Me (your ASCENDtials account)**
   - Who has access: **Anyone**

   Click **Deploy**.
6. **Allow access.** Google asks you to authorize. Click **Authorize access**, choose the ASCENDtials account, and allow it to see and edit spreadsheets and connect to an external service. (If you see "Google hasn't verified this app", click **Advanced → Go to Course completions (unsafe)**: it is your own script.)
7. **Copy the URL.** Copy the **Web app URL** (it ends in `/exec`).
8. **Put the URL in the website.** In the website repo, open `src/data/site.json` and paste it between the quotes of `"completionEndpoint": ""`. Commit and push (or ask whoever maintains the site). After the next deploy, **Report completion** sends reports straight to the tracker.

"Anyone" access means anyone with the URL can send a report, which is what the website needs. It does **not** let anyone read the spreadsheet: the script only ever adds rows to Web Completions.

## Test it

1. **Is it live?** Open the Web app URL in a browser. You should see `{"ok":true,"service":"ascendtials-course-completions"}`.
2. **Send a test report from the site.** Finish any short course (or use one where you've already finished every lesson and quiz), type a name and email in the completion box and press **Report completion**. You should see a "sent" message, and a new row in the **Web Completions** tab within a few seconds. Delete the test row afterwards.
3. **Or send one from a terminal** (Mac/Linux), replacing the URL:

   ```bash
   curl -L -H 'Content-Type: text/plain' \
     -d '{"name":"Test","email":"test@example.org","courseId":"test-course","courseTitle":"Test","completedAt":"2026-12-17T12:00:00Z","overallScore":90,"passed":true,"quizzes":[{"label":"Final quiz","best":90}],"assignment":"","pageUrl":"https://example.org/courses/test-course/"}' \
     'https://script.google.com/macros/s/YOUR-DEPLOYMENT-ID/exec'
   ```

   It should print `{"ok":true}`.

If something goes wrong, open Apps Script → **Executions** (left sidebar, the list icon) to see each request and any error. "Script Property SPREADSHEET_ID is not set" means step 4 was missed.

## Change the code later (redeploy)

Editing `Code.gs` does **not** change the live web app until you redeploy. To keep the same URL (so the website doesn't need changing):

1. Paste the new code into the Apps Script editor and **Save**.
2. **Deploy → Manage deployments**. Select the existing deployment, click the **pencil (Edit)** icon.
3. Under **Version**, choose **New version**. Click **Deploy**.

Using **Deploy → New deployment** instead creates a *new* URL, which you would then have to put in `site.json` again.

## Who owns what

The script belongs to the Google account that created it in step 2, and it runs as that account. If that person leaves, the reports stop being saved when their account is closed. That is why it must be the **ASCENDtials organization account**, the same one that owns the Course Tracker.
