import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'id.chessone.app',
  appName: 'ChessOne',
  webDir: 'dist/web',
  backgroundColor: '#0f1012',
  plugins: {
    LocalNotifications: { smallIcon: 'ic_notif', iconColor: '#E2B45F' },
    // Saat aplikasi sedang dibuka, kabarnya sudah tampil di dalam game.
    PushNotifications: { presentationOptions: [] },
  },
}
export default config
