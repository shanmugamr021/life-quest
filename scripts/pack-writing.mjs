#!/usr/bin/env node
// Packs story drafts into a Life Quest import file, copying every chapter's text as it is.
// Usage: node pack-writing.mjs <stories-folder> <out.json>
// Each subfolder is one story. Chapter files are the .md/.txt files, in natural order, except
// status, tracker, master, brainstorm, extra and deleted files. The status file's first heading
// (before any colon) is the story's title; it and the tracker go into the story's notes.
import fs from 'node:fs'
import path from 'node:path'

const [dir, out] = process.argv.slice(2)
if (!dir || !out) { console.error('Usage: node pack-writing.mjs <stories-folder> <out.json>'); process.exit(1) }
const skip = /status|tracker|master|brainstorm|extra|deleted/i
const natural = (a, b) => a.localeCompare(b, undefined, { numeric: true })
const read = f => fs.readFileSync(f, 'utf8')
const records = []
for (const slug of fs.readdirSync(dir).sort(natural)) {
  const sd = path.join(dir, slug)
  if (!fs.statSync(sd).isDirectory()) continue
  const files = fs.readdirSync(sd).filter(f => /\.(md|txt)$/i.test(f)).sort(natural)
  const statusFile = files.find(f => /status/i.test(f))
  const status = statusFile ? read(path.join(sd, statusFile)) : ''
  const title = status.match(/^#\s+(.+)$/m)?.[1].split(':')[0].trim() || slug.replace(/-/g, ' ')
  const notes = [status, ...files.filter(f => /tracker/i.test(f)).map(f => read(path.join(sd, f)))].filter(Boolean).join('\n\n---\n\n')
  const chapters = files.filter(f => !skip.test(f)).map(f => {
    const text = read(path.join(sd, f))
    return { title: text.match(/^#\s+(.+)$/m)?.[1].trim() || f.replace(/\.(md|txt)$/i, '').replace(/-/g, ' '), text, at: fs.statSync(path.join(sd, f)).mtime.toISOString().slice(0, 10) }
  })
  records.push({ id: 'wr-' + slug, kind: 'writing', title, status: /submitted/i.test(status) ? 'submitted' : 'drafting', notes, chapters })
}
fs.writeFileSync(out, JSON.stringify({ about: 'Life Quest: My writing. Import from Trackers > Import.', records }, null, 1))
console.log(records.map(r => `${r.title}: ${r.chapters.length} chapters`).join('\n'))
