# Life Quest

A Persona-style life tracker: a to-do list of recurring goals and one-time tasks, a master dashboard across every area and channel, trackers (my writing, with every chapter in full; books with chapter notes and reviews, movies and anime, games, gym sessions, interviews, events, projects, certifications), five social stats, fifteen life areas (the Persona confidants, renamed), the job switch as the main story, a weekly calendar, a daily log and a full history of every change. Each area is its own section, switched from the top bar or the home deck (the address keeps your place, like #todo or #gym); the home page has a turning 3D cube of your stats, and cards tilt in 3D under the mouse. Motion turns off when your device asks for reduced motion. React + Vite, no backend.

- **Sign-in:** Google, the same way as Interview Quest (Google Identity Services token flow, `drive.file` scope only).
- **Records:** saved to a **Life Quest** folder in your Google Drive:
  - `life.json`: the whole record (stats, confidants, trackers, story, calendar, every log entry).
  - `activity-log.csv`: every change and log entry, one row each; opens in Google Sheets.
  - `Backups/life-YYYY-MM-DD.json`: one copy per day, never deleted.
- **Import:** Trackers → Import takes a Bookmory CSV export, a Netflix viewing activity CSV (Title, Date; episodes of a show become one record), any watch or game list with a Title column plus any of Type (movie, anime, series, game), Status, Date, Rating (out of 5 or 10), Platform, Review, an interview sheet saved as CSV (Company, Role, Date and time, Round, Mode, Status, Next step) or a Life Quest starter JSON (`{ records, story, agenda, gym, routines }`). Importing again updates records and keeps your reviews and notes.
- **To-do:** recurring goals, each a number per day, week or month (`routines[]` with `title`, `conf`, `stat`, `per`, `target`, optional `time`; `auto: "workout"` counts gym sessions, `auto: "event"` counts attended events). Tick today with one tap, or any day this week. Meeting a target earns +1 to its stat, and each tick shows in that channel's activity. Import links: opening `…/life-quest/#import=<base64url of a gzipped file>` asks once, then imports that file exactly as Trackers → Import would; the data stays in the # part, which browsers never send to a server, and the app clears it from the address bar on load. **Skip today** on a recurring to-do skips it with no penalty; for gym, the same workout moves to the next day (the calendar shows the split in order from today). **Tomorrow** moves a one-time to-do on a day. **I'm up** and **Going to bed** record your wake-up and bedtime (`sleep` by date; a bedtime after midnight counts for the evening before), with last night's sleep shown, and **Fix a time** corrects either. One-time to-dos use `per: "once"` with an optional `due` date (YYYY-MM-DD); they list by due date, show as overdue once the date passes, and earn +1 when ticked.
- **Gym:** your split (`gym.days[]` with `name`, `focus` and `exercises[]` of `name`, `sets`, `reps`) comes from the starter file. Each day has "Log this session": tick what you did, change sets or reps, add a weight (it starts from last time). Sessions show this week's count, a streak of weeks with 3 or more, and what's next.
- **My writing:** each story keeps every chapter's full text, word counts and status. Add chapters in the app, pick chapter files (.md or .txt), pack a folder of drafts with `node scripts/pack-writing.mjs <stories-folder> <out.json>`, or import a story library JSON (`{ stories: [{ title, slug, status, status_note, chapters: [{ number, title, text }] }] }`). Chapter text comes in exactly as written; importing again updates it. Story text stays in your browser and Drive, never in this repo.
- **Daily journal:** Claude writes a `Life Quest journal` JSON file to your Drive each night from your Claude Duet chats. Link it once in the app (Google's file picker); each new day's stat points and confidant steps are applied once and recorded in the history. Format: [JOURNAL_FORMAT.md](JOURNAL_FORMAT.md).

## Run it

```bash
npm install
npm run dev      # http://localhost:5173/life-quest/
```

## Deploy

`.github/workflows/deploy.yml` builds and deploys to GitHub Pages on every push to `main`. It reads two repository variables (Settings → Secrets and variables → Actions → Variables):

- `GOOGLE_CLIENT_ID`: the same OAuth client ID as Interview Quest. Its authorised JavaScript origin `https://shanmugamr021.github.io` already covers this site.
- `GOOGLE_API_KEY`: a browser API key from the same Google Cloud project with the **Google Picker API** enabled (only needed to link the journal). Restrict it to `https://shanmugamr021.github.io/*`.

Both are public by design. If they are missing, the app asks for them once and keeps them in the browser.

## Privacy

No personal data lives in this repo: everything you record stays in your own browser and your own Google Drive.
