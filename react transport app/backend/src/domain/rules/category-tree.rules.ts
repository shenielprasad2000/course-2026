/** True when making `newParentId` the parent of `categoryId` would create a cycle. */
export function wouldCreateCycle(
  categoryId: number,
  newParentId: number | null,
  parentOf: ReadonlyMap<number, number | null>,
): boolean {
  let cursor: number | null | undefined = newParentId;
  const seen = new Set<number>();
  while (cursor !== null && cursor !== undefined) {
    if (cursor === categoryId) return true;
    if (seen.has(cursor)) return true; // pre-existing loop: refuse to extend it
    seen.add(cursor);
    cursor = parentOf.get(cursor);
  }
  return false;
}

/** All ids below `rootId` (excluding the root itself). */
export function descendantIds(rootId: number, parentOf: ReadonlyMap<number, number | null>): number[] {
  const children = new Map<number, number[]>();
  for (const [id, parent] of parentOf) {
    if (parent === null) continue;
    children.set(parent, [...(children.get(parent) ?? []), id]);
  }
  const result: number[] = [];
  const queue = [...(children.get(rootId) ?? [])];
  while (queue.length > 0) {
    const next = queue.shift() as number;
    result.push(next);
    queue.push(...(children.get(next) ?? []));
  }
  return result;
}
