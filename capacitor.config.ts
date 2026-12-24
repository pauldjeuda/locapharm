import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'cm.locapharm.app',
  appName: 'Locapharm',
  webDir: 'dist/locapharm/browser',
  backgroundColor: '#3F5A36',
  // Pont classique : avec le nouveau, les positions cessent d'arriver après 5 min d'écran verrouillé.
  android: { allowMixedContent: false, useLegacyBridge: true, flavor: 'github' },
  ios: { contentInset: 'never' },
  plugins: {
    LocalNotifications: { smallIcon: 'ic_stat_locapharm', iconColor: '#3F5A36' },
    SplashScreen: { launchShowDuration: 0, backgroundColor: '#3F5A36', showSpinner: false },
    Keyboard: { resize: 'native' },
    // Marges système (barre de navigation Android) exposées en CSS : --safe-area-inset-*.
    SystemBars: { insetsHandling: 'css' },
  },
};

export default config;
