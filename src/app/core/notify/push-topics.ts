import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export type PushKind = 'version' | 'info';

export interface PushTopicsPlugin {
  available(): Promise<{ available: boolean }>;
  setTopics(o: { topics: string[]; remove: string[]; infoName: string; versionName: string }): Promise<void>;
  addListener(event: 'opened', cb: (e: { kind: PushKind }) => void): Promise<PluginListenerHandle>;
}

/** Plugin natif Android (`PushTopicsPlugin.java`). Absent sur iPhone : Apple exige un compte développeur payant (D-031). */
export const PushTopics = registerPlugin<PushTopicsPlugin>('PushTopics');
