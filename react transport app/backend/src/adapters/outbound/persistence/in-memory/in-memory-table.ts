/** Raw storage for one table: rows by primary key plus the auto-increment counter. */
export class InMemoryTable<E extends object> {
  rows = new Map<string, E>();
  sequence = 0;

  snapshot(): { rows: Map<string, E>; sequence: number } {
    return { rows: new Map([...this.rows].map(([key, row]) => [key, structuredClone(row)])), sequence: this.sequence };
  }

  restore(snapshot: { rows: Map<string, E>; sequence: number }): void {
    this.rows = snapshot.rows;
    this.sequence = snapshot.sequence;
  }
}

export type AnyTable = InMemoryTable<object>;
