// My writing: one section with two parts, Novel writing (long stories, chapter by chapter) and the Short stories collection.
import { useState } from 'react'
import { Library } from './Library'
import { Records } from './Records'
import { Shorts } from './Shorts'
import { StoryTodo } from './StoryTodo'
import { useLife } from './store'
import { SectionHead } from './ui'
import { total } from './Writing'

type Part = 'novel' | 'shorts' | 'todo' | 'library'

export function MyWriting() {
  const life = useLife()
  const [part, setPart] = useState<Part>(() => location.hash === '#shorts' ? 'shorts' : location.hash === '#story-todo' ? 'todo' : location.hash === '#story-library' ? 'library' : 'novel')
  const all = (life.records ?? []).filter(r => r.kind === 'writing')
  const novels = all.filter(r => !r.short), shorts = all.filter(r => r.short)
  const libCount = all.filter(r => r.summary || r.drive).length
  const left = all.reduce((a, r) => a + (r.queue ?? []).filter(q => !q.done).length, 0)
  const pick = (p: Part) => { setPart(p); history.replaceState(null, '', p === 'shorts' ? '#shorts' : p === 'todo' ? '#story-todo' : p === 'library' ? '#story-library' : '#writing') }
  return (
    <section className="band" id="writing">
      <div className="wrap">
        <SectionHead title="My writing" sub="Novel writing chapter by chapter, your short stories collection, and the story to-do that takes each novel to a finished draft."
          figs={[{ label: 'novels and long stories', n: novels.length }, { label: 'short stories', n: shorts.length }, { label: 'words written', n: all.reduce((a, r) => a + total(r), 0) }]} />
        <div className="tabs" role="tablist" aria-label="My writing">
          <button role="tab" aria-selected={part === 'novel'} className={part === 'novel' ? 'on' : ''} onClick={() => pick('novel')}>Novel writing <span>{novels.length}</span></button>
          <button role="tab" aria-selected={part === 'shorts'} className={part === 'shorts' ? 'on' : ''} onClick={() => pick('shorts')}>Short stories collection <span>{shorts.length}</span></button>
          <button role="tab" aria-selected={part === 'todo'} className={part === 'todo' ? 'on' : ''} onClick={() => pick('todo')}>Story to-do <span>{left}</span></button>
          <button role="tab" aria-selected={part === 'library'} className={part === 'library' ? 'on' : ''} onClick={() => pick('library')}>Story library <span>{libCount}</span></button>
        </div>
        <h3 className="subh">{part === 'novel' ? 'Novel writing' : part === 'todo' ? 'Story to-do' : part === 'library' ? 'Story library' : 'Short stories collection'}</h3>
        {part === 'novel' ? <Records kind="writing" setKind={() => {}} embed /> : part === 'todo' ? <StoryTodo /> : part === 'library' ? <Library /> : <Shorts embed />}
      </div>
    </section>
  )
}
