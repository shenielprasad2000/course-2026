import * as SecureStore from 'expo-secure-store';
import type { SessionStorage } from '../../../application';
import type { Session } from '../../../domain';

const KEY = 'axs.inventory.session';

/** Keeps the JWT in the platform keychain / keystore so it survives restarts. */
export class SecureStoreSessionStorage implements SessionStorage {
  async load(): Promise<Session | null> {
    try {
      const text = await SecureStore.getItemAsync(KEY);
      return text ? (JSON.parse(text) as Session) : null;
    } catch {
      return null;
    }
  }

  async save(session: Session): Promise<void> {
    await SecureStore.setItemAsync(KEY, JSON.stringify(session));
  }

  async clear(): Promise<void> {
    await SecureStore.deleteItemAsync(KEY);
  }
}
