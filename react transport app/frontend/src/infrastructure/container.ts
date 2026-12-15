import { Platform } from 'react-native';
import { type AppUseCases, SessionStore, createUseCases } from '../application';
import { HttpClient } from '../adapters/outbound/http/http-client';
import { RestAuthGateway } from '../adapters/outbound/http/rest-auth-gateway';
import { RestEntityRepository } from '../adapters/outbound/http/rest-entity-repository';
import { RestNotificationGateway } from '../adapters/outbound/http/rest-notification-gateway';
import { RestScanGateway } from '../adapters/outbound/http/rest-scan-gateway';
import { MemorySessionStorage } from '../adapters/outbound/storage/memory-session-storage';
import { SecureStoreSessionStorage } from '../adapters/outbound/storage/secure-store-session-storage';
import type { AppConfig } from './config';

export interface AppContainer {
  readonly useCases: AppUseCases;
  /** Identifies this device in scan events. */
  readonly deviceId: string;
}

/**
 * Composition root: the only place that knows which adapter plugs into which port.
 * Swap `RestEntityRepository` here (e.g. for an offline cache) and nothing else changes.
 */
export function createContainer(config: AppConfig): AppContainer {
  const sessionStore = new SessionStore();
  const sessionStorage = Platform.OS === 'web' ? new MemorySessionStorage() : new SecureStoreSessionStorage();

  const http = new HttpClient({
    baseUrl: config.apiUrl,
    timeoutMs: config.apiTimeoutMs,
    getToken: () => sessionStore.current()?.token ?? null,
    onUnauthorized: () => {
      sessionStore.set(null);
      void sessionStorage.clear();
    },
  });

  const useCases = createUseCases({
    entities: new RestEntityRepository(http),
    auth: new RestAuthGateway(http),
    scans: new RestScanGateway(http),
    notifications: new RestNotificationGateway(http),
    sessionStorage,
    sessionStore,
  });
  return { useCases, deviceId: `${Platform.OS}-app` };
}
