# Journal file format

One JSON file named `Life Quest journal` in Google Drive. Claude rewrites it once a day, adding the new day at the top and keeping earlier days.

```json
{
  "v": 1,
  "days": [
    {
      "date": "2026-12-16",
      "summary": "An interview done, first gym day.",
      "items": [
        { "area": "Job search", "text": "Technical round at Acme" },
        { "area": "Gym", "text": "Day 1: legs" }
      ],
      "points": [
        { "stat": "proficiency", "n": 2, "why": "Interview at Acme" },
        { "stat": "guts", "n": 1, "why": "Gym day 1" }
      ],
      "confidants": [
        { "id": "job", "step": 1, "why": "Round cleared" }
      ],
      "records": [
        { "kind": "interview", "title": "Acme", "sub": "Developer · Technical", "status": "awaiting result", "date": "2026-12-16" },
        { "kind": "book", "title": "A novel", "status": "reading", "progress": 320, "chapter": { "title": "Chapter 40", "note": "What stayed with me" } },
        { "kind": "watch", "title": "A series", "sub": "Anime", "status": "watched", "rating": 4.5, "review": "Short review" }
      ]
    }
  ]
}
```

- `stat`: one of `knowledge`, `guts`, `proficiency`, `kindness`, `charm`. `n` is 1 to 3.
- `confidants[].id`: one of `job`, `work`, `prep`, `scaler`, `gym`, `run`, `lit`, `write`, `contest`, `bed`, `self`, `social`, `money`, `anime`, `game`. `step` is 1 or -1.
- The app applies each `date` once, so rewriting a day does not double its points.
- `items[].area`: a channel name or confidant id. Each item lands in that channel's activity on the master dashboard.
- `todo`: to-do items done that day, by id or title (like `"Bedtime story"`). Each is ticked once for that date.
- `records`: tracker records to add or update, matched by `kind` and `title` (and `date` for interviews and events).
  - `kind`: `writing`, `book`, `watch`, `game`, `workout`, `interview`, `event`, `project` or `cert`. Gym sessions are best logged in the app, against the plan.
  - `status` must be one the app knows for that kind (see `KINDS` in `src/data.ts`). A record that becomes done (finished, watched, attended, earned, shipped) adds +1 to its stat.
  - Optional: `sub`, `date`, `start`, `rating` (0 to 5), `review`, `notes`, `progress`, `total`, `tags`, and `chapter` (one chapter or episode note to append).

## Books from Bookmory

Bookmory stays the source for books. It has no API, so new data arrives when you export a CSV from it to Drive (file name `Bookmory_<number>.csv`).

- **In the app:** Trackers → Import, pick the newest export. Books match by title and author; no duplicates, and your reviews and chapter notes stay.
- **In the nightly journal:** the job reads the newest Bookmory export and adds a `records` entry only for books whose status, dates or rating changed since the last export (`kind: "book"`, `title`, `sub` = author, `status`, `start`, `date`, `rating`, `total`).
