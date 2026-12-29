/** Papan didahulukan: selama bidak diseret atau bergeser, Jaka tidak digambar ulang. */
let until = 0
export const hush = (ms: number) => { until = Math.max(until, performance.now() + ms) }
export const hushed = (now: number) => now < until
