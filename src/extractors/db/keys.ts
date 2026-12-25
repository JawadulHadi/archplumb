import type { Table } from '../../core/index.js';

/**
 * Whether these columns identify at most one row: the whole primary key, a whole unique
 * index, or a single unique column. Part of a composite key identifies nothing by itself.
 */
export function identifiesOneRow(table: Table, columns: string[]): boolean {
  const same = (other: string[]): boolean => other.length === columns.length && columns.every((c) => other.includes(c));
  return (
    same(table.columns.filter((c) => c.pk).map((c) => c.name)) ||
    table.indexes.some((i) => i.unique && same(i.columns)) ||
    table.columns.some((c) => c.unique && same([c.name]))
  );
}
