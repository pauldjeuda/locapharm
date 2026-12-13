import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface ApkInstallerPlugin {
  canInstall(): Promise<{ allowed: boolean }>;
  openInstallSettings(): Promise<void>;
  download(o: { url: string; fileName: string; sha256?: string }): Promise<{ sha256: string }>;
  install(o: { fileName: string }): Promise<void>;
  cancel(): Promise<void>;
  addListener(event: 'progress', cb: (p: { received: number; total: number }) => void): Promise<PluginListenerHandle>;
}

/** Plugin natif Android (`ApkInstallerPlugin.java`) ; absent sur le web et sur iOS. */
export const ApkInstaller = registerPlugin<ApkInstallerPlugin>('ApkInstaller');
