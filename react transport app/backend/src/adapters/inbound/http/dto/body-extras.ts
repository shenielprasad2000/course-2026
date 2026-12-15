import { z } from 'zod';
import type { EntityName } from '../../../../domain/shared/entity';
import type { CrudRouteOptions } from '../routes/crud.routes';

/** Request-DTO tweaks for the few entities whose body is not just their columns. */
export const bodyExtras: Partial<Record<EntityName, CrudRouteOptions>> = {
  // A user is created with a plain-text password; only its hash is stored.
  users: {
    create: { extra: { password: z.string() } },
    update: { extra: { password: z.string().optional() } },
  },
  // qty_expected defaults to the current stock level when it is not supplied.
  'stock-count-lines': { create: { optional: ['qty_expected'] } },
};
