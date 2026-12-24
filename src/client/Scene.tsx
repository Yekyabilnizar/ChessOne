import { pieceUri } from './art'
import { Jaka, type Mood } from './Jaka'

/** Titik pada papan yang digambar dengan perspektif: u ke kanan, v ke arah penonton (0..8). */
const project = (u: number, v: number): [number, number] => {
  const t = v / 8, w = 250 + 130 * t
  return [600 + (u / 8 - 0.5) * w, 556 + 96 * (t * 0.82 + 0.18 * t * t)]
}
const PIECES: [string, 'w' | 'b', number, number][] = [
  ['r', 'b', 0, 0], ['k', 'b', 4, 0], ['r', 'b', 7, 0], ['p', 'b', 1, 1], ['p', 'b', 5, 1], ['p', 'b', 6, 1], ['n', 'b', 2, 2], ['p', 'b', 3, 3],
  ['p', 'w', 4, 4], ['b', 'w', 2, 4], ['n', 'w', 5, 5], ['p', 'w', 0, 6], ['p', 'w', 1, 6], ['p', 'w', 6, 6], ['r', 'w', 5, 7], ['k', 'w', 6, 7], ['q', 'w', 3, 7],
]
const Lamp = ({ x, y }: { x: number; y: number }) => (
  <g><path d={`M${x} ${y - 40}V${y}`} stroke="#3a1026" strokeWidth="3" /><circle cx={x} cy={y + 16} r="34" fill="#ffd76a" opacity=".25" /><path d={`M${x - 13} ${y}h26l6 24q-19 12-38 0Z`} fill="#ffd44d" /><path d={`M${x + 4} ${y}h9l6 24q-7 5-14 6Z`} fill="#f5a02c" /><path d={`M${x - 15} ${y - 5}h30v8h-30Z`} fill="#7a1f2e" /></g>
)

/** Beranda: Jaka menunggu lawan di pendopo saat matahari terbenam di Bromo. */
export function Scene({ mood }: { mood: Mood }) {
  return (
    <div className="scene" aria-hidden>
      <svg viewBox="0 0 1200 700" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="sky" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#f0533c" /><stop offset=".45" stopColor="#ff9148" /><stop offset=".8" stopColor="#ffcf74" /></linearGradient>
          <linearGradient id="floor" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#8a2c3a" /><stop offset="1" stopColor="#4a1530" /></linearGradient>
        </defs>
        <path d="M-1200-700H2400V0H-1200Z" fill="#f0533c" /><path d="M-1200 0H2400V700H-1200Z" fill="url(#sky)" />
        <circle cx="600" cy="300" r="190" fill="#ffe08a" opacity=".5" /><circle cx="600" cy="300" r="140" fill="#fff1b5" />
        <g fill="#ffb765" opacity=".8"><path d="M120 150q40-34 84-14 40-30 84 6 44-4 50 22H90q0-14 30-14Z" /><path d="M900 110q30-26 66-10 40-26 72 8 40 0 44 20H872q0-16 28-18Z" /><path d="M1380 190q30-26 66-10 40-26 72 8 40 0 44 20h-210q0-16 28-18Z" /></g>
        <path d="M-600 470L-300 330-120 420 60 300l150 110 120-60 190 120H-600Z" fill="#f07a50" /><path d="M620 470l180-130 90 50 130-110 180 130 200-110 420 170Z" fill="#f07a50" />
        <path d="M-600 520L-200 400 40 470 220 330q22 12 40-2 24 14 46 0L470 500l110-40 140 60 170-90 130 60 170-100 610 130v60H-600Z" fill="#c94a55" />
        <path d="M262 326q-20-40 10-66t-6-70q50 20 34 66t-6 72Z" fill="#ffd9a8" opacity=".75" />
        <path d="M-600 560Q0 480 600 540T1800 520V700H-600Z" fill="#8d2f4c" />
        {/* pendopo */}
        <path d="M600-150L960 60 1290 150H-90L240 60Z" fill="#4a1530" /><path d="M-90 150H1290l-24 34H-66Z" fill="#7a1f2e" />
        {Array.from({ length: 23 }, (_, i) => <path key={i} d={`M${-60 + i * 58} 184l29 26 29-26Z`} fill={i % 2 ? '#e9a93a' : '#d8402f'} />)}
        {[60, 1100].map((x) => <g key={x}><path d={`M${x} 184h40v420h-40Z`} fill="#5d1a30" /><path d={`M${x + 26} 184h14v420h-14Z`} fill="#3a1026" /><path d={`M${x - 14} 184h68l-14 34h-40Z`} fill="#e9a93a" /><path d={`M${x - 10} 580h60v30h-60Z`} fill="#3a1026" /></g>)}
        <Lamp x={300} y={240} /><Lamp x={900} y={240} />
        <path d="M-1200 604H2400V700H-1200Z" fill="url(#floor)" />
        {/* daun pisang */}
        <g><path d="M-40 700C-60 560 0 430 120 380 130 500 80 620 10 700Z" fill="#1c8f86" /><path d="M-20 700C0 590 50 470 120 380" stroke="#0f6b66" strokeWidth="6" fill="none" /><path d="M-60 700C40 600 130 570 230 590 190 660 110 700 20 720Z" fill="#0f6b66" />
          <path d="M1240 700c20-140-40-270-160-320-10 120 40 240 110 320Z" fill="#1c8f86" /><path d="M1220 700c-20-110-70-230-140-320" stroke="#0f6b66" strokeWidth="6" fill="none" /><path d="M1260 700c-100-100-190-130-290-110 40 70 120 110 210 130Z" fill="#0f6b66" /></g>
        <foreignObject x="450" y="232" width="300" height="350"><Jaka mood={mood} /></foreignObject>
        {/* meja */}
        <path d="M372 548H828L886 672H314Z" fill="#a4562c" /><path d="M314 672H886V716H314Z" fill="#6d3518" />
        <path d={`M${project(0, 0).map((v, i) => v - [8, 7][i])}L${project(8, 0).map((v, i) => v + [8, -7][i])}L${project(8, 8).map((v, i) => v + [12, 8][i])}L${project(0, 8).map((v, i) => v + [-12, 8][i])}Z`} fill="#4a200d" />
        {Array.from({ length: 64 }, (_, i) => {
          const u = i % 8, v = i >> 3
          return <path key={i} d={`M${[project(u, v), project(u + 1, v), project(u + 1, v + 1), project(u, v + 1)].join('L')}Z`} fill={(u + v) % 2 ? '#b06a35' : '#f4d39d'} />
        })}
        {PIECES.map(([t, c, u, v]) => {
          const [x, y] = project(u + 0.5, v + 0.62), s = 43 + v * 2.2
          return <image key={`${u}${v}`} href={pieceUri(t, c)} x={x - s / 2} y={y - s * 0.9} width={s} height={s} />
        })}
      </svg>
    </div>
  )
}
