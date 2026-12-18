/// <reference lib="webworker" />
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'
import { db, dayKey, kvGet, kvSet } from './core/db'

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (string | { url: string; revision: string | null })[] }

cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)
self.addEventListener('install', () => { self.skipWaiting() })
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

type Reminder = { on: boolean; hour: number; minute: number }

/** Shows the daily study reminder once, after the chosen time, only if cards are due and you haven't studied yet. */
async function remind(force = false) {
  const r = await kvGet<Reminder | null>('reminder', null)
  const now = new Date()
  if (!force) {
    if (!r?.on) return
    if (now.getHours() * 60 + now.getMinutes() < r.hour * 60 + r.minute) return
    if (await kvGet(`reminded:${dayKey(now)}`, false)) return
    if ((await kvGet(`day:${dayKey(now)}`, 0)) > 0) return
  }
  const due = await db.cards.where('due').between(1, now.getTime(), true, true).count()
  if (!due && !force) return
  await self.registration.showNotification('Memora', {
    body: due ? `${due} ${due === 1 ? 'card' : 'cards'} due · about ${Math.max(1, Math.round((due * 8) / 60))} min` : 'Nothing due right now. Nice work.',
    icon: 'icon-192.png', badge: 'icon-192.png', tag: 'study',
  })
  await kvSet(`reminded:${dayKey(now)}`, true)
}

self.addEventListener('periodicsync', (e: Event) => {
  const ev = e as ExtendableEvent & { tag: string }
  if (ev.tag === 'study-reminder') ev.waitUntil(remind())
})
self.addEventListener('message', (e) => { if (e.data === 'test-reminder') e.waitUntil(remind(true)) })
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => (cs[0] ? cs[0].focus() : self.clients.openWindow('./'))))
})
