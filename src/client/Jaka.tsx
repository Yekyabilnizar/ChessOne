import { useId } from 'react'

export type Mood = 'santai' | 'pikir' | 'senang' | 'sedih' | 'kaget'

/** Jaka, si kuda catur berblangkon. */
export function Jaka({ mood = 'santai', className = '' }: { mood?: Mood; className?: string }) {
  const id = useId()
  const shut = mood === 'senang'
  const look = mood === 'pikir' ? [5, -5] : mood === 'sedih' ? [0, 5] : [0, 1]
  const line = '#4a1d1a'
  return (
    <svg className={`jaka ${mood} ${className}`} viewBox="0 0 240 280" role="img" aria-label="Jaka, maskot kuda ChessOne">
      <defs>
        <clipPath id={`${id}h`}><path d="M62 104C62 70 88 54 120 54s58 16 58 50c0 24-8 40-12 56 6 34-16 52-46 52s-52-18-46-52c-4-16-12-32-12-56Z" /></clipPath>
        <clipPath id={`${id}b`}><path d="M70 278c-6-44 12-76 50-76s56 32 50 76Z" /></clipPath>
        <clipPath id={`${id}k`}><path d="M58 92C56 44 86 22 122 22s64 22 60 70c-20-18-102-18-124 0Z" /></clipPath>
      </defs>
      <g strokeLinejoin="round" strokeLinecap="round">
        {/* badan dan surjan lurik */}
        <g className="jaka-body">
          <path d="M70 278c-6-44 12-76 50-76s56 32 50 76Z" fill="#1c8f86" stroke={line} strokeWidth="6" />
          <g clipPath={`url(#${id}b)`}>
            {[74, 88, 102, 138, 152, 166].map((x) => <path key={x} d={`M${x} 200V280`} stroke="#0f6b66" strokeWidth="5" />)}
            <path d="M110 200h20v80h-20Z" fill="#fff0d2" />
            <path d="M144 200h40v80h-40Z" fill="#0b4f4d" opacity=".35" />
          </g>
          <circle cx="120" cy="246" r="3.5" fill={line} /><circle cx="120" cy="264" r="3.5" fill={line} />
        </g>
        <g className="jaka-head">
          {/* telinga */}
          <g className="jaka-ears">
            <path d="M72 74C54 62 46 40 50 22c18 4 34 18 40 38Z" fill="#fff3dc" stroke={line} strokeWidth="6" />
            <path d="M70 62C61 54 57 44 57 34c9 5 17 13 21 22Z" fill="#f59a86" />
            <path d="M168 74c18-12 26-34 22-52-18 4-34 18-40 38Z" fill="#fff3dc" stroke={line} strokeWidth="6" />
            <path d="M170 62c9-8 13-18 13-28-9 5-17 13-21 22Z" fill="#f59a86" />
          </g>
          {/* surai */}
          <path d="M62 92c-24 16-34 46-26 82 8-4 13-9 16-15 0 14 5 27 14 37 6-8 8-16 8-24l4-60Z" fill="#8a2f2a" stroke={line} strokeWidth="6" />
          {/* kepala */}
          <path d="M62 104C62 70 88 54 120 54s58 16 58 50c0 24-8 40-12 56 6 34-16 52-46 52s-52-18-46-52c-4-16-12-32-12-56Z" fill="#fff3dc" stroke={line} strokeWidth="6" />
          <g clipPath={`url(#${id}h)`}>
            <path d="M150 50c20 40 14 120-20 170h60V50Z" fill="#edcfa3" />
            <path d="M66 176c14-20 94-20 108 0v50H66Z" fill="#e6b48f" />
            <path d="M146 166c18 4 28 10 28 10v50h-46c16-16 22-38 18-60Z" fill="#c98d68" />
            <ellipse cx="76" cy="146" rx="9" ry="6" fill="#ff8f7a" opacity=".6" /><ellipse cx="164" cy="146" rx="9" ry="6" fill="#ee7a66" opacity=".6" />
          </g>
          <ellipse cx="103" cy="184" rx="5" ry="6.5" fill={line} /><ellipse cx="137" cy="184" rx="5" ry="6.5" fill={line} />
          {/* mata */}
          {shut ? (
            <g fill="none" stroke={line} strokeWidth="7"><path d="M80 126q12-15 24 0" /><path d="M136 126q12-15 24 0" /></g>
          ) : (
            <g className="jaka-eyes">
              {[92, 148].map((x) => (
                <g key={x}>
                  <ellipse cx={x} cy="122" rx={mood === 'kaget' ? 17 : 15} ry={mood === 'kaget' ? 20 : 17} fill="#fff" stroke={line} strokeWidth="5" />
                  <circle cx={x + look[0]} cy={122 + look[1]} r={mood === 'kaget' ? 6 : 9} fill={line} />
                  <circle cx={x + look[0] + 3} cy={118 + look[1]} r="3" fill="#fff" />
                </g>
              ))}
            </g>
          )}
          {/* alis */}
          <g fill="none" stroke={line} strokeWidth="6">
            {mood === 'pikir' && <><path d="M78 99l24 5" /><path d="M138 97q10-8 22 0" /></>}
            {mood === 'sedih' && <><path d="M78 103l22-9" /><path d="M162 103l-22-9" /></>}
          </g>
          {/* mulut */}
          {mood === 'senang' ? <path d="M104 196q16 4 32 0c0 20-32 20-32 0Z" fill="#8a2f2a" stroke={line} strokeWidth="4" />
            : mood === 'kaget' ? <ellipse cx="120" cy="201" rx="7" ry="6" fill="#8a2f2a" stroke={line} strokeWidth="4" />
            : <path d={mood === 'sedih' ? 'M108 205q12-10 24 0' : mood === 'pikir' ? 'M110 201q8-3 18-1' : 'M106 197q14 11 28 0'} fill="none" stroke={line} strokeWidth="5" />}
          {mood === 'sedih' && <path className="jaka-tear" d="M78 146c-6 9-6 14 0 14s6-5 0-14Z" fill="#6fd0e8" stroke={line} strokeWidth="3" />}
          {/* blangkon */}
          <path d="M58 92C56 44 86 22 122 22s64 22 60 70c-20-18-102-18-124 0Z" fill="#33265e" stroke={line} strokeWidth="6" />
          <g clipPath={`url(#${id}k)`}>
            {[0, 1, 2, 3, 4].map((i) => [0, 1, 2].map((j) => (
              <path key={`${i}${j}`} d={`M${66 + i * 26 + (j % 2) * 13} ${36 + j * 20}l6 6-6 6-6-6Z`} fill="#e9a93a" />
            )))}
            <path d="M150 14c20 20 24 50 20 80h20V14Z" fill="#1c143a" opacity=".45" />
          </g>
          <path d="M57 94C70 66 100 56 122 56s50 8 61 38c-20-20-104-20-126 0Z" fill="#e9a93a" stroke={line} strokeWidth="6" />
          <path d="M120 58l9 10-9 11-9-11Z" fill="#d8402f" stroke={line} strokeWidth="4" />
        </g>
        {/* tangan */}
        {mood === 'pikir' ? (
          <path d="M168 262c18-10 14-36-6-48l-16-6c-8 0-10 10-2 13l8 4c4 12-4 18-8 24Z" fill="#fff3dc" stroke={line} strokeWidth="6" />
        ) : mood === 'senang' ? (
          <g><path d="M74 250c-26-4-42-26-46-46-1-9 12-12 16-3 6 13 16 22 34 26Z" fill="#fff3dc" stroke={line} strokeWidth="6" /><path d="M166 250c26-4 42-26 46-46 1-9-12-12-16-3-6 13-16 22-34 26Z" fill="#fff3dc" stroke={line} strokeWidth="6" /></g>
        ) : null}
      </g>
    </svg>
  )
}
