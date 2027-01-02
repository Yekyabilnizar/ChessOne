/* Dimuat paling awal dan ditulis untuk browser lama, supaya error saat game gagal terbuka pun tercatat. Pengirimannya diteruskan src/client/Lapor.tsx. */
(function () {
  var list = (window.__galat = [])
  function put(message, error) {
    if (list.length < 20) list.push({ message: String(message), error: error })
    if (window.__lapor) window.__lapor()
  }
  window.addEventListener('error', function (e) {
    var t = e.target
    if (t && t.tagName) { if (t.tagName === 'SCRIPT') put('Kode gagal dimuat: ' + t.src) } else put(e.message, e.error)
  }, true)
  window.addEventListener('unhandledrejection', function (e) { var r = e.reason; put(r && r.message ? (r.name || 'Error') + ': ' + r.message : r, r) })
  setTimeout(function () {
    if (window.__lapor || !list.length || navigator.onLine === false) return
    var g = list[0], x = new XMLHttpRequest()
    x.open('POST', '/api/error')
    x.send(JSON.stringify({ source: 'web', message: 'Game gagal terbuka: ' + g.message, stack: (g.error && g.error.stack) || '' }))
  }, 15000)
})()
