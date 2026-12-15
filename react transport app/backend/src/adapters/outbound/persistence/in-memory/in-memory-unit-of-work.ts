import { AsyncLocalStorage } from 'node:async_hooks';
import type { UnitOfWork } from '../../../../application/ports/outbound/unit-of-work.port';
import type { AnyTable } from './in-memory-table';

/**
 * Atomic work for the in-memory store: units of work run one at a time, and when one throws,
 * every table is restored to the snapshot taken before it started. (A SQL adapter would use a
 * real transaction instead.) Nested calls join the surrounding unit of work.
 */
export class InMemoryUnitOfWork implements UnitOfWork {
  private queue: Promise<unknown> = Promise.resolve();
  private readonly inside = new AsyncLocalStorage<true>();

  constructor(private readonly tables: ReadonlyArray<AnyTable>) {}

  run<T>(work: () => Promise<T>): Promise<T> {
    if (this.inside.getStore()) return work();
    const result = this.queue.then(() =>
      this.inside.run(true, async () => {
        const snapshots = this.tables.map((table) => table.snapshot());
        try {
          return await work();
        } catch (error) {
          this.tables.forEach((table, index) => table.restore(snapshots[index] as ReturnType<AnyTable['snapshot']>));
          throw error;
        }
      }),
    );
    this.queue = result.catch(() => undefined);
    return result;
  }
}
