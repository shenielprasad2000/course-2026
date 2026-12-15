import type { NavigatorScreenParams } from '@react-navigation/native';
import type { EntityName, ListQuery, MovementType } from '../../../../domain';

export interface MovementPrefill {
  readonly movementType?: MovementType;
  readonly itemId?: number;
  readonly fromLocationId?: number;
  readonly toLocationId?: number;
}

export type TabParamList = {
  Home: undefined;
  Scan: undefined;
  Stock: undefined;
  /** `kind` opens a segment: the bell on Home opens the notifications. */
  Alerts: { kind?: 'alerts' | 'notifications' } | undefined;
  More: undefined;
};

export type RootStackParamList = {
  Login: undefined;
  Main: NavigatorScreenParams<TabParamList> | undefined;
  EntityList: { entity: EntityName; filters?: ListQuery['filters']; title?: string };
  EntityDetail: { entity: EntityName; key: string };
  EntityForm: { entity: EntityName; key?: string; defaults?: Record<string, string> };
  MovementForm: { prefill?: MovementPrefill } | undefined;
};
