import { Capacitor } from '@capacitor/core'

export const native = Capacitor.isNativePlatform()
/** Alamat server. Website memakai alamatnya sendiri; aplikasi Android memakai VITE_SERVER_URL saat dibangun. */
export const serverUrl: string = import.meta.env.VITE_OFFLINE ? '' : (import.meta.env.VITE_SERVER_URL || (native ? '' : location.origin)).replace(/\/$/, '')

/** crypto.randomUUID hanya ada di halaman HTTPS; ini juga jalan saat server dibuka lewat alamat LAN. */
export const uuid = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
