import { tr } from './lang'
import { useEffect, useState, type CSSProperties } from 'react'
import { ACHIEVEMENTS, levelProgress, TIERS, type EndReason } from '../shared/progress'
import { MiniBoard } from './Board'
import type { Over } from './Game'
import { Jaka } from './Jaka'
import { ReportButton } from './Report'
import { RankUp } from './RankUp'
import { update, useStore } from './store'
import { Bar, Emblem, Icon, Modal, Rank } from './ui'

export const REASONS: Record<EndReason, string> = {
  checkmate: tr`skakmat`, resign: tr`menyerah`, timeout: tr`waktu habis`, abandon: tr`pemain meninggalkan permainan`, stalemate: tr`raja buntu (stalemate)`,
  agreement: tr`sepakat seri`, repetition: tr`posisi berulang tiga kali`, fifty: tr`aturan 50 langkah`, material: tr`bidak tidak cukup untuk skakmat`,
}

type Props = { over: Over; onClose: () => void; onHome: () => void; again: { label: string; run: () => void; disabled?: boolean }; /** Lawan online yang bisa dilaporkan. */ foe?: { game: string; name: string } }
/** Pertandingan yang transisi naik tingkatnya sudah ditonton, supaya membuka hasil lagi tidak mengulangnya. */
const seen = new Set<string>()
/** Hasil pertandingan. Bila naik tingkat, pergantian lambangnya tampil lebih dulu. */
export function ResultCard(props: Props) {
  const { gain, replay } = props.over, [, done] = useState(0), id = replay ?? ''
  if (gain && !gain.void && gain.tierAfter > gain.tierBefore && !seen.has(id)) return <RankUp from={gain.tierBefore} to={gain.tierAfter} onDone={() => { seen.add(id); done(1) }} />
  return <Card {...props} />
}
function Card({ over, onClose, onHome, again, foe }: Props) {
  const p = useStore().profile!
  const { gain, result } = over
  const after = levelProgress(p.xp), before = levelProgress(p.xp - (gain?.xp ?? 0))
  const [ratio, setRatio] = useState(gain && gain.levelAfter > gain.levelBefore ? 0 : before.ratio)
  useEffect(() => { const t = setTimeout(() => setRatio(after.ratio), 350); return () => clearTimeout(t) }, [after.ratio])
  const title = result === 'win' ? tr`Kamu menang` : result === 'loss' ? tr`Kamu kalah` : result === 'draw' ? tr`Seri` : over.winner ? tr`${over.winner === 'w' ? tr`Putih` : tr`Hitam`} menang` : tr`Seri`
  const skins = TIERS.filter((t) => gain?.skins.includes(t.skin.id))
  return (
    <Modal title={title} onClose={onClose} className={`result ${result ?? 'win'}`}>
      <div className="result-top"><i className="rays" aria-hidden />{result === 'win' && Array.from({ length: 14 }, (_, i) => <i key={i} className="spark" style={{ '--i': i, '--j': (i * 5) % 7 } as CSSProperties} aria-hidden />)}<Jaka say={title} mood={result === 'loss' ? 'sedih' : 'senang'} /><p>{tr`Berakhir karena ${REASONS[over.reason]}.`}</p></div>
      {gain?.void && <p className="note">{tr`Pertandingan terlalu singkat, jadi tidak dihitung.`}</p>}
      {gain && !gain.void && <>
        {gain.tierAfter !== gain.tierBefore && <div className={`naik-tingkat ${gain.tierAfter > gain.tierBefore ? 'up' : ''}`}><Rank tier={gain.tierAfter} live /><p>{tr`${gain.tierAfter > gain.tierBefore ? tr`Naik` : tr`Turun`} ke tingkat ${TIERS[gain.tierAfter].name}.`}</p></div>}
        <div className="gains">
          <span className="xp"><b>+{gain.xp}</b>{' '}{tr`XP`}</span>
          {over.mode === 'ranked' && <span className={`cp ${gain.cp < 0 ? 'minus' : ''}`}><b>{gain.cp >= 0 ? '+' : '−'}{Math.abs(gain.cp)}</b>{' '}{tr`CP`}</span>}
        </div>
        <div className="levelup"><b>{tr`Level ${after.level}`}{gain.levelAfter > gain.levelBefore && <em>{tr`Naik level!`}</em>}</b><Bar v={ratio} /><small>{tr`${after.into} dari ${after.need} XP`}</small></div>
        {skins.map((t) => (
          <div key={t.skin.id} className="unlock"><MiniBoard skin={t.skin.id} /><div><b>{tr`Papan baru: ${t.skin.name}`}</b><button type="button" className="btn gold" disabled={p.board === t.skin.id} onClick={() => update({ board: t.skin.id })}>{p.board === t.skin.id ? tr`Terpasang` : tr`Pasang`}</button></div></div>
        ))}
        {gain.achievements.length > 0 && <ul className="won">{ACHIEVEMENTS.filter((a) => gain.achievements.includes(a.id)).map((a) => <li key={a.id}><span className="badge on"><Emblem n={a.icon} /></span><div><b>{a.name}</b><small>{a.blurb}</small></div></li>)}</ul>}
      </>}
      {over.replay && <button type="button" className="btn ghost wide" onClick={() => { onHome(); location.hash = `putar=${over.replay}` }}><Icon n="chart" />{tr`Putar ulang dan analisis`}</button>}
      <div className="row"><button type="button" className="btn plain" onClick={onHome}><Icon n="home" />{tr`Beranda`}</button><button type="button" className="btn gold" disabled={again.disabled} onClick={again.run}>{again.label}</button></div>
      {foe && <ReportButton who={{ game: foe.game }} name={foe.name} />}
    </Modal>
  )
}
