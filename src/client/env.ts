import { Capacitor } from '@capacitor/core'

export const native = Capacitor.isNativePlatform()
/** Alamat server. Website memakai alamatnya sendiri; aplikasi Android memakai VITE_SERVER_URL saat dibangun. */
export const serverUrl: string = import.meta.env.VITE_OFFLINE ? '' : (import.meta.env.VITE_SERVER_URL || (native ? '' : location.origin)).replace(/\/$/, '')
