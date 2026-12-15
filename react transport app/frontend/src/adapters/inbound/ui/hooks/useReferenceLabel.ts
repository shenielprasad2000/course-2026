import { useEffect, useState } from 'react';
import { ENTITIES, type EntityName, describeRecord } from '../../../../domain';
import { useUseCases } from '../AppContext';

const cache = new Map<string, string>();

/** "Brake pad (BRK-001)" for a foreign-key value, fetched once and remembered. */
export function useReferenceLabel(entity: EntityName | undefined, id: unknown): string {
  const { getEntity } = useUseCases();
  const key = entity && id !== null && id !== undefined ? `${entity}/${String(id)}` : null;
  const [label, setLabel] = useState<string>(() => (key ? cache.get(key) ?? `#${String(id)}` : '-'));

  useEffect(() => {
    if (!entity || !key) return;
    const cached = cache.get(key);
    if (cached) {
      setLabel(cached);
      return;
    }
    let live = true;
    getEntity.execute({ entity, key: String(id) }).then(
      (record) => {
        const text = describeRecord(ENTITIES[entity], record);
        cache.set(key, text);
        if (live) setLabel(text);
      },
      () => undefined, // keep the "#id" fallback (e.g. the role may not read that table)
    );
    return () => {
      live = false;
    };
  }, [entity, key, id, getEntity]);

  return label;
}
