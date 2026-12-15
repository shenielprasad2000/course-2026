/** Inbound port: one application use case. */
export interface UseCase<Input, Output> {
  execute(input: Input): Promise<Output>;
}

export interface Page<T> {
  readonly items: T[];
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
}
