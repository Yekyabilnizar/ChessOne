import { useEffect, useState, type CSSProperties } from 'react'
import { ACHIEVEMENTS, levelProgress, TIERS, type EndReason } from '../shared/progress'
import { MiniBoard } from './Board'
import type { Over } from './Game'
import { Jaka } from './Jaka'
import { update, useStore } from './store'
import { Bar, Emblem, Icon, Modal } from './ui'

export const REASONS: Record<EndReason, string> = {
  checkmate: 'skakmat', resign: 'menyerah', timeout: 'waktu habis', abandon: 'pemain meninggalkan permainan', stalemate: 'raja buntu (stalemate)',
  agreement: 'sepakat seri', repetition: 'posisi berulang tiga kali', fifty: 'aturan 50 langkah', material: 'bidak tidak cukup untuk skakmat',
}

export function ResultCard({ over, onClose, onHome, again }: { over: Over; onClose: () => void; onHome: () => void; again: { label: string; run: () => void; disabled?: boolean } }) {
  const p = useStore().profile!
  const { gain, result } = over
  const after = levelProgress(p.xp), before = levelProgress(p.xp - (gain?.xp ?? 0))
  const [ratio, setRatio] = useState(gain && gain.levelAfter > gain.levelBefore ? 0 : before.ratio)
  useEffect(() => { const t = setTimeout(() => setRatio(after.ratio), 350); return () => clearTimeout(t) }, [after.ratio])
  const title = result === 'win' ? 'Kamu menang' : result === 'loss' ? 'Kamu kalah' : result === 'draw' ? 'Seri' : over.winner ? `${over.winner === 'w' ? 'Putih' : 'Hitam'} menang` : 'Seri'
  const skins = TIERS.filter((t) => gain?.skins.includes(t.skin.id))
  return (
    <Modal title={title} onClose={onClose} className={`result ${result ?? 'win'}`}>
      <div className="result-top"><i className="rays" aria-hidden />{result === 'win' && Array.from({ length: 14 }, (_, i) => <i key={i} className="spark" style={{ '--i': i, '--j': (i * 5) % 7 } as CSSProperties} aria-hidden />)}<Jaka say={title} mood={result === 'loss' ? 'sedih' : 'senang'} /><p>Berakhir karena {REASONS[over.reason]}.</p></div>
      {gain?.void && <p className="note">Pertandingan terlalu singkat, jadi tidak dihitung.</p>}
      {gain && !gain.void && <>
        <div className="gains">
          <span className="xp"><b>+{gain.xp}</b> XP</span>
          {over.mode === 'ranked' && <span className={`cp ${gain.cp < 0 ? 'minus' : ''}`}><b>{gain.cp >= 0 ? '+' : '−'}{Math.abs(gain.cp)}</b> CP</span>}
        </div>
        <div className="levelup"><b>Level {after.level}{gain.levelAfter > gain.levelBefore && <em>Naik level!</em>}</b><Bar v={ratio} /><small>{after.into} dari {after.need} XP</small></div>
        {gain.tierAfter !== gain.tierBefore && <p className="note">{gain.tierAfter > gain.tierBefore ? 'Naik' : 'Turun'} ke tingkat {TIERS[gain.tierAfter].name}.</p>}
        {skins.map((t) => (
          <div key={t.skin.id} className="unlock"><MiniBoard skin={t.skin.id} /><div><b>Papan baru: {t.skin.name}</b><button type="button" className="btn gold" disabled={p.board === t.skin.id} onClick={() => update({ board: t.skin.id })}>{p.board === t.skin.id ? 'Terpasang' : 'Pasang'}</button></div></div>
        ))}
        {gain.achievements.length > 0 && <ul className="won">{ACHIEVEMENTS.filter((a) => gain.achievements.includes(a.id)).map((a) => <li key={a.id}><span className="badge on"><Emblem n={a.icon} /></span><div><b>{a.name}</b><small>{a.blurb}</small></div></li>)}</ul>}
      </>}
      {over.replay && <button type="button" className="btn ghost wide" onClick={() => { onHome(); location.hash = `putar=${over.replay}` }}><Icon n="chart" />Putar ulang dan analisis</button>}
      <div className="row"><button type="button" className="btn plain" onClick={onHome}><Icon n="home" />Beranda</button><button type="button" className="btn gold" disabled={again.disabled} onClick={again.run}>{again.label}</button></div>
    </Modal>
  )
}
