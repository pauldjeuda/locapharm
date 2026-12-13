import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'cm.locapharm.app',
  appName: 'Locapharm',
  webDir: 'dist/locapharm/browser',
  backgroundColor: '#3F5A36',
  android: { allowMixedContent: false },
  ios: { contentInset: 'never' },
  plugins: {
    SplashScreen: { launchShowDuration: 0, backgroundColor: '#3F5A36', showSpinner: false },
    Keyboard: { resize: 'native' },
    // Marges système (barre de navigation Android) exposées en CSS : --safe-area-inset-*.
    SystemBars: { insetsHandling: 'css' },
  },
};

export default config;
