import { tr } from './lang'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { chapterDone, CHAPTERS, LESSON_XP, learned, LESSONS, lessonOf, nextLesson, ripeChapters, stepDone, stepHint, stepMove, walk, type Chapter, type Lesson } from '../shared/lessons'
import { hdPiece } from './art'
import { Board } from './Board'
import { useMoveSound } from './Game'
import { num, Price } from './Goods'
import { Jaka, type Mood } from './Jaka'
import { trade } from './purse'
import { MODE } from './Puzzle'
import { play } from './sound'
import { finishLesson, setOf, toast, useStore } from './store'
import { Bar, Hero, Icon, Segments } from './ui'

/** Kelas catur: daftar babnya, atau satu pelajaran bila `id` dikenal. */
export function LearnPage({ id }: { id: string }) {
  const l = lessonOf(id)
  return l ? <LessonView key={l.id} l={l} /> : <Chapters />
}

function Chapters() {
  const p = useStore().profile!, next = nextLesson(p), n = LESSONS.filter((l) => learned(p, l.id)).length
  const leave = (m: 'daily' | 'train') => { try { sessionStorage.setItem(MODE, m) } catch { /* penyimpanan diblokir */ } location.hash = 'tekateki' }
  return (
    <div className="page puzzles kelas">
      <Hero title={tr`Belajar catur`} text={tr`Dari cara jalan bidak sampai taktik dasar, langsung di papan.`} look="teka" piece="jati-wn">
        <Segments<'daily' | 'train' | 'learn'> label={tr`Jenis teka-teki`} value="learn" options={[['daily', tr`Hari ini`], ['train', tr`Latihan`], ['learn', tr`Belajar`]]} onChange={(m) => { if (m !== 'learn') leave(m) }} />
      </Hero>
      <section className="task kelas-guru">
        <Jaka mood={next ? 'halo' : 'senang'} />
        <div>
          <h2>{next ? n ? tr`Pelajaran berikutnya sudah siap. Mau lanjut?` : tr`Baru kenal catur? Ayo belajar bersamaku.` : tr`Semua pelajaran selesai. Kamu boleh mengulang kapan saja.`}</h2>
          <Bar v={n / LESSONS.length} className="big" />
          <small>{tr`${n} dari ${LESSONS.length} pelajaran selesai`}</small>
          {next && <a className="btn gold" href={`#belajar=${next.id}`}><Icon n="start" />{n ? tr`Lanjut: ${tr(next.name)}` : tr`Mulai belajar`}</a>}
        </div>
      </section>
      {CHAPTERS.map((c, i) => <ChapterView key={c.id} c={c} no={i + 1} next={next?.id} />)}
    </div>
  )
}

function ChapterView({ c, no, next }: { c: Chapter; no: number; next?: string }) {
  const { profile, net, lessons } = useStore(), p = profile!, [busy, setBusy] = useState(false)
  const got = !!p.kelas?.gifts.includes(c.id), ripe = !got && chapterDone(p, c)
  const claim = () => { setBusy(true); void trade('lesson/claim', { chapter: c.id }).then((d) => { setBusy(false); if (d) { play('promote'); toast(tr`${num(c.token)} Token One masuk ke saldomu`) } }) }
  return (
    <section className={`slab bab ${got ? 'got' : ''}`}>
      <header>
        <div><small>{tr`Bab ${no}`}</small><h2>{tr(c.name)}</h2><p>{tr(c.blurb)}</p></div>
        {ripe ? <button type="button" className="btn gold" disabled={busy || net !== 'online' || lessons.length > 0} title={net !== 'online' ? tr`Sambungkan ke internet untuk mengambil hadiah.` : undefined} onClick={claim}><Icon n="gift" />{tr`Ambil hadiah`}<Price kind="token" n={c.token} /></button>
          : <span className="bab-hadiah" title={got ? tr`Hadiah bab ini sudah diambil` : tr`Hadiah bab`}>{got ? <Icon n="check" /> : <Icon n="gift" />}<Price kind="token" n={c.token} /></span>}
      </header>
      {ripe && net !== 'online' && <p className="fine">{tr`Sambungkan ke internet untuk mengambil hadiah.`}</p>}
      <ol className="jalur">{c.lessons.map((l) => {
        const done = learned(p, l.id)
        return <li key={l.id} className={done ? 'done' : l.id === next ? 'next' : ''}><a className="pelajaran" href={`#belajar=${l.id}`} aria-label={`${tr(l.name)}${done ? `, ${tr`Selesai`}` : ''}`}><span className="medali"><img src={hdPiece(l.piece, 'w', setOf(p))} alt="" draggable={false} />{done && <i><Icon n="check" /></i>}</span><b>{tr(l.name)}</b></a></li>
      })}</ol>
    </section>
  )
}

function LessonView({ l }: { l: Lesson }) {
  const me = useStore().profile!
  const [before] = useState(() => learned(me, l.id))
  const [at, setAt] = useState(0), [answers, setAnswers] = useState<string[][]>([]), [played, setPlayed] = useState<string[]>([])
  const [wrong, setWrong] = useState<string | null>(null), [help, setHelp] = useState(0)
  const s = l.steps[at], { chess, moves, stars } = useMemo(() => walk(s, played)!, [s, played])
  const done = stepDone(s, played), last = at === l.steps.length - 1, mine = !done && (!!s.stars || played.length % 2 === 0), stuck = mine && !chess.moves().length
  useMoveSound(moves)
  useEffect(() => { scrollTo(0, 0) }, [])
  // Balasan lawan.
  useEffect(() => {
    if (mine || done) return
    const t = setTimeout(() => setPlayed([...played, s.line![played.length]]), 560)
    return () => clearTimeout(t)
  }, [played, mine, done])
  const again = () => { setPlayed([]); setWrong(null); setHelp(0) }
  const move = (uci: string) => {
    const all = [...played, uci]
    if (!stepMove(s, played, uci)) { setWrong(walk(s, all)?.chess.isStalemate() ? tr`Itu remis. Lawan tidak diskak, tetapi tidak punya langkah.` : s.miss ? tr(s.miss) : tr`Belum tepat. Coba langkah lain.`); play('lose'); return }
    setPlayed(all); setWrong(null); setHelp(0)
    if (!stepDone(s, all)) return
    const list = [...answers.slice(0, at), all]
    setAnswers(list); play(last ? 'win' : 'promote')
    if (last) finishLesson(l.id, list)
  }
  const onward = () => { setAt(at + 1); again() }
  const hint = useMemo(() => (help && mine ? stepHint(s, played) : null), [help, mine, s, played])
  const say = done ? tr(s.done) : stuck ? tr`Jalannya sudah buntu. Ulangi tugas ini.` : wrong ?? (at === 0 && !played.length ? tr(l.intro) : '')
  const mood: Mood = done ? 'senang' : wrong || stuck ? 'kaget' : at === 0 && !played.length ? 'halo' : 'pikir'
  const over = done && last, chapter = CHAPTERS.find((c) => c.lessons.includes(l))!, next = LESSONS[LESSONS.indexOf(l) + 1]
  return (
    <div className="page inside puzzles kelas-satu">
      <header className="kelas-top">
        <a className="back" href="#belajar" aria-label={tr`Semua pelajaran`} title={tr`Semua pelajaran`}><Icon n="left" /></a>
        <h1>{tr(l.name)}</h1>
        <ol aria-label={tr`Tugas ${at + 1} dari ${l.steps.length}`}>{l.steps.map((_, i) => <li key={i} className={i < at || (i === at && done) ? 'done' : i === at ? 'now' : ''} style={{ '--i': i } as CSSProperties} />)}</ol>
      </header>
      <div className="solver">
        <div className={`solver-board ${done ? 'done' : wrong ? 'wrong' : ''}`}><Board key={at} chess={chess} moves={moves} start={s.fen} skin={me.board} pieces={setOf(me)} fx={{ w: me.fx }} movable={mine ? 'w' : null} stars={stars}
          hint={hint ? { from: hint.slice(0, 2), to: help > 1 ? hint.slice(2, 4) : hint.slice(0, 2) } : null} onMove={move} /></div>
        <aside>
          <div className="task"><Jaka mood={mood} say={say || undefined} /><div aria-live="polite">{say && <p className={done ? 'benar' : wrong || stuck ? 'salah' : ''}>{say}</p>}{!done && <h2>{tr(s.ask)}</h2>}{mine && !!s.stars && <small>{tr`${stars.length} bintang lagi`}</small>}</div></div>
          {over && <div className="lulus">
            <b>{tr`Pelajaran selesai`}</b>
            <p>{before ? tr`Kamu sudah pernah menyelesaikan pelajaran ini.` : tr`+${LESSON_XP} XP untuk pelajaran ini`}</p>
            {ripeChapters(me).includes(chapter) && <p>{tr`Bab selesai. Hadiahnya menunggu di daftar pelajaran.`}</p>}
          </div>}
          <div className="row">
            {done ? <><button type="button" className="btn plain" onClick={again}><Icon n="undo" />{tr`Ulangi tugas`}</button>
              {!last ? <button type="button" className="btn gold" onClick={onward}>{tr`Tugas berikutnya`}<Icon n="right" /></button>
                : ripeChapters(me).includes(chapter) ? <a className="btn gold" href="#belajar"><Icon n="gift" />{tr`Ambil hadiah`}</a>
                  : next ? <a className="btn gold" href={`#belajar=${next.id}`}>{tr`Pelajaran berikutnya`}<Icon n="right" /></a> : <a className="btn gold" href="#belajar">{tr`Semua pelajaran`}</a>}</>
              : <><button type="button" className="btn plain" disabled={!played.length} onClick={again}><Icon n="undo" />{tr`Ulangi tugas`}</button>
                <button type="button" className={`btn ${stuck ? 'plain' : 'gold'}`} disabled={!mine || help > 1 || stuck} onClick={() => setHelp(help + 1)}><Icon n="bulb" />{help ? tr`Tunjukkan tujuannya` : tr`Petunjuk`}</button></>}
          </div>
        </aside>
      </div>
    </div>
  )
}
