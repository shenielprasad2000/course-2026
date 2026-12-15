import { type ReactNode, createContext, useContext } from 'react';
import type { AppUseCases } from '../../../application';

export interface UiServices {
  readonly useCases: AppUseCases;
  readonly deviceId: string;
}

const Context = createContext<UiServices | null>(null);

/** Hands the use cases to the screens. Screens only ever see `AppUseCases`, never an adapter. */
export function UiServicesProvider({ services, children }: { services: UiServices; children: ReactNode }) {
  return <Context.Provider value={services}>{children}</Context.Provider>;
}

export function useServices(): UiServices {
  const value = useContext(Context);
  if (!value) throw new Error('UiServicesProvider is missing');
  return value;
}

export function useUseCases(): AppUseCases {
  return useServices().useCases;
}
