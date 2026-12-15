/** Runs `work` atomically: either every repository change inside it is kept, or none is. */
export interface UnitOfWork {
  run<T>(work: () => Promise<T>): Promise<T>;
}
