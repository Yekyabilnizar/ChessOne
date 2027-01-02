import { tr } from './lang'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { KEEPS } from '../shared/economy'
import { LOGO } from '../shared/logo'
import { TIERS, tierIndex } from '../shared/progress'
import { artUrl, hdPiece } from './art'

const ICONS: Record<string, string> = {
  home: 'M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z',
  board: 'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm2 3v6h6V6Zm6 6v6h6v-6Z',
  cup: 'M7 3h10v2h4v3a5 5 0 0 1-4.6 5A5.5 5.5 0 0 1 13.5 15.3V18H17v3H7v-3h3.5v-2.7A5.5 5.5 0 0 1 7.6 13 5 5 0 0 1 3 8V5h4Zm0 4H5v1a3 3 0 0 0 2 2.8Zm10 0v3.8A3 3 0 0 0 19 8V7Z',
  user: 'M12 3a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9ZM4 21c0-5 3.5-7.5 8-7.5s8 2.5 8 7.5Z',
  bolt: 'M13.5 2 4 13.5h6.5L9 22l10-12h-6.5Z',
  star: 'm12 2.5 2.9 6.1 6.6.9-4.8 4.6 1.2 6.7L12 17.6l-5.9 3.2 1.2-6.7L2.5 9.5l6.6-.9Z',
  flame: 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-2.5 1-4 2.5-5.5 0 2 .8 3 1.8 3.2C10 8 10 5 12 2Z',
  crown: 'M3 7l5 4 4-7 4 7 5-4-2 11H5Zm2 12.5h14V22H5Z',
  mail: 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm8 7.2L4.6 7.4v2.4L12 14.6l7.4-4.8V7.4L12 12.2Z',
  globe: 'M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19Zm6.9 8.5h-3a14 14 0 0 0-1.5-5.3A7.5 7.5 0 0 1 18.9 11ZM12 4.8c.9 1.2 1.7 3.3 1.9 6.2h-3.8c.2-2.9 1-5 1.9-6.2ZM5.1 13h3a14 14 0 0 0 1.5 5.3A7.5 7.5 0 0 1 5.1 13Zm3-2h-3a7.5 7.5 0 0 1 4.5-5.3A14 14 0 0 0 8.1 11Zm3.9 8.2c-.9-1.2-1.7-3.3-1.9-6.2h3.8c-.2 2.9-1 5-1.9 6.2Zm2.4-.9a14 14 0 0 0 1.5-5.3h3a7.5 7.5 0 0 1-4.5 5.3Z',
  sound: 'M4 9v6h4l5 4.5v-15L8 9Zm12-1.5v9a5 5 0 0 0 0-9Z',
  music: 'M9 3.5 20 2v14.200a3.3 3.3 0 1 1-2.500-3.200V7.200l-6 .8v10.200A3.3 3.3 0 1 1 9 15Z',
  bell: 'M12 2a2 2 0 0 1 2 2v.400a6.500 6.500 0 0 1 4.500 6.200V15l2 2.500V19h-17v-1.500l2-2.500v-4.400A6.500 6.500 0 0 1 10 4.400V4a2 2 0 0 1 2-2ZM9.500 20h5a2.500 2.500 0 0 1-5 0Z',
  gear: 'M10.2 2h3.6l.6 2.7 1.9.8 2.4-1.5 2.5 2.5-1.5 2.4.8 1.9 2.7.6v3.6l-2.7.6-.8 1.9 1.5 2.4-2.5 2.5-2.4-1.5-1.9.8-.6 2.7h-3.6l-.6-2.7-1.9-.8-2.4 1.5-2.5-2.5 1.5-2.4-.8-1.9-2.7-.6v-3.6l2.7-.6.8-1.9-1.5-2.4 2.5-2.5 2.4 1.5 1.9-.8ZM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z',
  mute: 'M4 9v6h4l5 4.5v-15L8 9Zm11.5.400L17 8l2 2 2-2 1.4 1.4L20.4 11.5l2 2L21 15l-2-2-2 2-1.5-1.5 2-2Z',
  flag: 'M5 2.5h2V4h12l-3 5 3 5H7v7.5H5Z',
  undo: 'M9 4v4h5.5a6 6 0 0 1 0 12H7v-3h7.5a3 3 0 0 0 0-6H9v4L2.5 9.5Z',
  bulb: 'M12 2a7 7 0 0 1 4 12.7V17H8v-2.3A7 7 0 0 1 12 2ZM8.5 18.5h7V20l-1.5 2h-4l-1.5-2Z',
  flip: 'M8 3 3 8h3.5v9h3V8H13Zm8 18 5-5h-3.5V7h-3v9H11Z',
  shake: 'M2 7l5-2 5 2 5-2 5 2v9h-3l-5 4.5a1.5 1.5 0 0 1-2 0L5 16H2Zm7 3 3 2 3-1 3 3V8l-1.5-.6L12 9Z',
  info: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16Zm-1.200 2.700h2.400v2.400h-2.400Zm0 4h2.400v6.600h-2.400Z',
  tasks: 'm3 6 1.600-1.600L6.200 6l3-3 1.600 1.600-4.600 4.600Zm0 9 1.600-1.600L6.200 15l3-3 1.600 1.600-4.600 4.600ZM13 5h8v2.600h-8Zm0 9h8v2.600h-8Z',
  close: 'm6.5 4 5.5 5.5L17.5 4 20 6.5 14.5 12l5.5 5.5-2.5 2.5-5.5-5.5L6.5 20 4 17.5 9.5 12 4 6.5Z',
  edit: 'm15 3 6 6L9 21H3v-6Zm0 3.5L6 15.5V18h2.5l9-9Z',
  lock: 'M12 2a5 5 0 0 1 5 5v3h2v11H5V10h2V7a5 5 0 0 1 5-5Zm0 3a2 2 0 0 0-2 2v3h4V7a2 2 0 0 0-2-2Z',
  check: 'm4 12.5 3-3 3.5 3.5L18 5.5l3 3L10.5 19Z',
  left: 'M15.5 4 18 6.5 12.5 12l5.5 5.5-2.5 2.5-8-8Z',
  right: 'M8.5 4 6 6.5 11.5 12 6 17.5 8.5 20l8-8Z',
  copy: 'M8 2h12v14h-3v5H4V7h4Zm2.5 2.5V7H17v6.5h.5v-9Z',
  chat: 'M3 3h18v13h-9l-5 5v-5H3Zm4 5v2.5h10V8Z',
  puzzle: 'M9 3a2.5 2.5 0 0 1 5 0v2h5a1 1 0 0 1 1 1v4h-1.500a2.5 2.5 0 0 0 0 5H20v5a1 1 0 0 1-1 1h-5v-1.500a2.5 2.500 0 0 0-5 0V21H4a1 1 0 0 1-1-1v-5h1.500a2.500 2.500 0 0 0 0-5H3V6a1 1 0 0 1 1-1h5Z',
  hanger: 'M12 3a3.500 3.500 0 0 1 1.500 6.660V11l8 5.800A2 2 0 0 1 20.300 20.500H3.700A2 2 0 0 1 2.500 16.800l8-5.800V7.900H12A1.500 1.500 0 1 0 10.500 6.400h-2A3.500 3.500 0 0 1 12 3Zm0 9.900L5.700 17.500h12.600Z',
  users: 'M8.500 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8Zm7.500 1a3.500 3.500 0 1 1-1.300 6.700 6 6 0 0 0 .2-6.600A3.500 3.500 0 0 1 16 5ZM1.500 20c0-4.300 3-6.500 7-6.500s7 2.200 7 6.500Zm16 0c0-2.600-.8-4.700-2.200-6.200 3.900-.3 7.200 1.800 7.200 6.200Z',
  plus: 'M10.300 4h3.400v6.300H20v3.400h-6.300V20h-3.400v-6.300H4v-3.400h6.300Z',
  share: 'M17 2.500a3.500 3.500 0 1 1-2.600 5.800l-5 2.800a3.500 3.500 0 0 1 0 1.800l5 2.800a3.500 3.500 0 1 1-1.100 2l-5.100-2.900a3.500 3.500 0 1 1 0-5.600l5.100-2.900A3.500 3.500 0 0 1 17 2.500Z',
  chart: 'M3 3h3v15h15v3H3Zm5 11 4-5 3.500 3L20 5.500l2 1.500-6 9-4-3-2.500 3Z',
  start: 'm6 3.500 14 8.500-14 8.500Z',
  shop: 'M4 3h16l2 6a3.300 3.300 0 0 1-2 3v9h-7v-6H9v6H4v-9a3.300 3.300 0 0 1-2-3Zm2.200 2.500L5 9.200a1.200 1.200 0 0 0 2.200 0 2.500 2.500 0 0 0 .2-.7l.5-3Zm4 0-.4 3.200a2.200 2.200 0 0 0 4.400 0l-.4-3.200Zm6 0 .5 3c0 .2.1.5.200.7a1.200 1.200 0 0 0 2.200 0l-1.200-3.700Z',
  gift: 'M8.500 2A3.500 3.500 0 0 1 12 4.200 3.500 3.500 0 1 1 18 7h4v5h-1v10H3V12H2V7h4a3.500 3.500 0 0 1 2.500-5Zm0 2.500a1 1 0 0 0 0 2.300h1.800c0-1.400-.8-2.300-1.800-2.300Zm7 0c-1 0-1.800.9-1.800 2.300h1.800a1 1 0 0 0 0-2.300ZM10.500 12h-5v7.500h5Zm3 0v7.500h5V12Z',
  clock: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14Zm-1.300 2.500v5.300l4 2.600 1.300-2.100-2.700-1.800v-4Z',
  exit: 'M4 3h10v3H7v12h7v3H4Zm12 4 5 5-5 5v-3.5h-6v-3h6Z',
}
/** Lambang ChessOne; kotaknya pas di tepi gambar. */
export const LogoMark = () => <svg className="logo-mark" viewBox="23 8 55 79" aria-hidden><path d={LOGO} /></svg>
export const Icon = ({ n }: { n: string }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden><path d={ICONS[n]} fill="currentColor" fillRule="evenodd" /></svg>

const PIECE_ICON: Record<string, string> = { pawn: 'p', knight: 'n', rook: 'r', queen: 'q', king: 'k' }
export const Emblem = ({ n, skin }: { n: string; skin?: string }) => PIECE_ICON[n] ? <img src={hdPiece(PIECE_ICON[n], 'w', skin)} alt="" /> : <Icon n={n} />

export const GoogleG = () => (
  <svg className="icon" viewBox="0 0 48 48" aria-hidden>
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.760-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.920 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
)

export function Modal({ title, onClose, children, className = '' }: { title: string; onClose?: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close() }, [])
  return (
    <dialog ref={ref} className={`modal ${className}`} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose?.() }} onClick={(e) => { if (e.target === ref.current) onClose?.() }}>
      <div className="modal-in">
        <header><h2>{title}</h2>{onClose && <button type="button" className="x" aria-label={tr`Tutup`} onClick={onClose}><Icon n="close" /></button>}</header>
        {children}
      </div>
    </dialog>
  )
}

export function Confirm({ title, text, yes, onYes, onNo }: { title: string; text: string; yes: string; onYes: () => void; onNo: () => void }) {
  return (
    <Modal title={title} onClose={onNo} className="small">
      <p>{text}</p>
      <div className="row"><button type="button" className="btn plain" onClick={onNo}>{tr`Batal`}</button><button type="button" className="btn red" onClick={onYes}>{yes}</button></div>
    </Modal>
  )
}

/** Bidak 3D besar untuk judul dan kartu utama, misalnya `jati-wn`. */
export const Big = ({ n }: { n: string }) => <img className="big" src={artUrl(`besar-${n}`)} alt="" draggable={false} />
export const bigTier = (cp: number) => { const i = tierIndex(cp); return `${TIERS[i].skin.id}-w${MEDAL[i]}` }
/** Penjelasan yang disimpan di balik ikon, muncul saat diketuk. */
export function Info({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return <><button type="button" className="info" aria-expanded={open} aria-label={tr`Penjelasan`} title={tr`Penjelasan`} onClick={() => setOpen(!open)}><Icon n="info" /></button>{open && <p className="info-isi">{children}</p>}</>
}
/** Judul halaman: bidang warna selebar layar dengan bidak besar yang keluar dari tepinya. */
export const Hero = ({ title, text, look, piece, children }: { title: string; text: string; look: string; piece: string; children?: ReactNode }) => (
  <header className={`hero of-${look}`}><div><div className="judul"><h1>{title}</h1><Info>{text}</Info></div>{children}</div><Big n={piece} /></header>
)

const MEDAL = ['p', 'p', 'n', 'b', 'r', 'q', 'k', 'k']
/** Foto profil pemain: perisai tingkatnya di dalam bingkai pilihan. */
export function Medal({ cp, frame }: { cp: number; frame?: string | null }) {
  const i = tierIndex(cp), t = TIERS[i]
  return <span className={`medal ${frame ? `f-${frame}` : ''}`} title={t.name}><img src={artUrl(`pangkat-${i}-kecil`)} alt={tr`Tingkat ${t.name}`} /></span>
}
/** Letak permata pada gambar lambang (persen), tempat kilau muncul. */
const GLINTS: Record<number, number[][]> = { 3: [[50, 83]], 4: [[50, 86], [24, 25], [76, 25]], 5: [[50, 87], [25, 28], [75, 28]], 6: [[50, 88], [27, 32], [73, 32], [50, 24]], 7: [[50, 85], [50, 11], [25, 28], [75, 28], [29, 58], [73, 46]] }
/** Lambang tingkat lengkap dengan sayap dan mahkotanya. `live` menambahkan kilau. */
export const Rank = ({ tier, live = false }: { tier: number; live?: boolean }) => {
  const src = artUrl(`pangkat-${tier}`)
  return <span className="lambang"><img src={src} alt="" draggable={false} />{live && tier > 2 && <><i className="sapu" style={{ '--bentuk': `url("${src}")` } as CSSProperties} />{GLINTS[tier].map(([x, y], i) => <i key={i} className="kerlip" style={{ left: `${x}%`, top: `${y}%`, '--i': i } as CSSProperties} />)}</>}</span>
}
/** Lambang tingkat koleksi, 1 sampai 8. */
export const Grade = ({ n }: { n?: number }) => n ? <img className="grade" src={artUrl(`koleksi-${n}-kecil`)} alt={tr`Tingkat koleksi ${KEEPS[n - 1].name}`} title={tr`Tingkat koleksi ${KEEPS[n - 1].name}`} /> : null
/** Nama pemain dengan keistimewaan koleksinya: emas, berkilau, lalu bermahkota. */
export const Nama = ({ h = 0, children }: { h?: number; children: string }) => h < 4 ? <>{children}</> : <span className={`nama-emas ${h >= 6 ? 'kilau' : ''}`}>{h >= 8 && <Icon n="crown" />}<i>{children}</i></span>
export const Bar = ({ v, className = '' }: { v: number; className?: string }) => <span className={`bar ${className}`}><i style={{ width: `${Math.max(0, Math.min(1, v)) * 100}%` }} /></span>
export const Segments = <T extends string | number>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) => (
  <div className="segments" role="group" aria-label={label}>
    {options.map(([v, text]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>)}
  </div>
)
