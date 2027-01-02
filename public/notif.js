/* Bagian service worker untuk notifikasi; dimuat oleh sw.js lewat importScripts di vite.config.ts. */
self.addEventListener('push', (e) => {
  let m = {}
  try { m = e.data.json() } catch { /* pesan kosong */ }
  const url = typeof m.url === 'string' && m.url.startsWith('/#') ? m.url : '/#main'
  e.waitUntil((async () => {
    // Pemain yang sedang melihat ChessOne sudah mendapat kabarnya di layar. Safari mencabut izin bila ada kiriman yang tidak ditampilkan, jadi di sana selalu ditampilkan.
    const safari = /AppleWebKit/.test(navigator.userAgent) && !/Chrom(e|ium)|Android/.test(navigator.userAgent)
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    if (!safari && m.tag !== 'uji' && open.some((c) => c.visibilityState === 'visible')) return
    await self.registration.showNotification(m.title || 'ChessOne', { body: m.body || '', tag: m.tag || 'chessone', renotify: true, icon: '/icon-192.png', badge: '/badge.png', data: { url } })
  })())
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = new URL((e.notification.data && e.notification.data.url) || '/#main', self.location.origin).href
  e.waitUntil((async () => {
    const [tab] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    if (!tab) return self.clients.openWindow(url)
    await tab.focus().catch(() => {})
    await tab.navigate(url).catch(() => self.clients.openWindow(url))
  })())
})
