import { tr } from './lang'
import { useEffect, useState } from 'react'
import { cleanName } from '../shared/progress'
import { ApiError, enter, sendCode, toast, verifyCode, type Session } from './store'

const say = (e: unknown) => (e instanceof ApiError ? e.message : tr`Tidak bisa menghubungi server. Periksa internetmu.`)

/** Masuk dengan email: alamat, lalu kode 6 angka, lalu nama untuk pemain baru. */
export function EmailLogin({ onDone, onStep }: { onDone?: () => void; onStep?: (step: 'email' | 'code' | 'name') => void }) {
  const [email, setEmail] = useState(''), [code, setCode] = useState(''), [name, setName] = useState('')
  const [step, setStep] = useState<'email' | 'code' | 'name'>('email'), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [got, setGot] = useState<Session | null>(null), [wait, setWait] = useState(0)
  useEffect(() => { onStep?.(step) }, [step])
  useEffect(() => { if (!wait) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t) }, [wait])
  const run = async (f: () => Promise<void>) => { setBusy(true); setError(''); try { await f() } catch (e) { setError(say(e)) } finally { setBusy(false) } }
  const ask = () => run(async () => { await sendCode(email); setCode(''); setStep('code'); setWait(45) })
  const check = (v: string) => run(async () => {
    const r = await verifyCode(email, v).catch((e) => { setCode(''); throw e })
    if (r.fresh) { setGot(r); setStep('name'); return }
    enter(r); toast(tr`Selamat datang, ${r.profile.name}!`); onDone?.()
  })
  const type = (v: string) => { const d = v.replace(/\D/g, '').slice(0, 6); setCode(d); setError(''); if (d.length === 6 && !busy) void check(d) }
  const note = error && <p className="formerr" role="alert">{error}</p>

  if (step === 'name') return (
    <form className="mailform" onSubmit={(e) => { e.preventDefault(); const ok = cleanName(name); if (ok && got) { enter(got, ok); toast(tr`Selamat datang, ${ok}!`); onDone?.() } }}>
      <label htmlFor="nick">{tr`Emailmu sudah benar. Mau dipanggil siapa?`}</label>
      <input id="nick" placeholder={tr`Nama panggilanmu`} value={name} maxLength={16} autoFocus autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
      <button type="submit" className="btn gold wide" disabled={!cleanName(name)}>{tr`Mulai main`}</button>
    </form>
  )
  if (step === 'code') return (
    <form className="mailform" onSubmit={(e) => { e.preventDefault(); if (code.length === 6) void check(code) }}>
      <label htmlFor="otp">{tr`Masukkan 6 angka yang kami kirim ke`}{' '}<b>{email.trim()}</b></label>
      <input id="otp" className="code" inputMode="numeric" autoComplete="one-time-code" placeholder="000000" value={code} autoFocus onChange={(e) => type(e.target.value)} />
      {note || <p className="fine">{tr`Belum ada? Lihat juga folder Spam. Pengirimnya ChessOne atau Neon Auth.`}</p>}
      <button type="submit" className="btn gold wide" disabled={busy || code.length !== 6}>{busy ? tr`Memeriksa…` : tr`Masuk`}</button>
      <div className="row"><button type="button" className="btn plain" onClick={() => { setStep('email'); setError('') }}>{tr`Ganti email`}</button><button type="button" className="btn plain" disabled={busy || wait > 0} onClick={() => void ask()}>{wait ? tr`Kirim ulang (${wait})` : tr`Kirim ulang`}</button></div>
    </form>
  )
  return (
    <form className="mailform" onSubmit={(e) => { e.preventDefault(); void ask() }}>
      <label htmlFor="email">{tr`Masuk atau daftar dengan email`}</label>
      <input id="email" type="email" required maxLength={120} placeholder="nama@gmail.com" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setError('') }} />
      {note}
      <button type="submit" className="btn gold wide" disabled={busy || !/\S+@\S+\.\S+/.test(email)}>{busy ? tr`Mengirim…` : tr`Kirim kode masuk`}</button>
    </form>
  )
}
