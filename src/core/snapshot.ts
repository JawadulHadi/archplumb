import type { ArchModel } from './types.js';
import { hash, stableStringify } from './util.js';

/** The documented form of a model: no line numbers, so unrelated edits do not churn it. */
export const snapshot = (model: ArchModel): string =>
  stableStringify(JSON.parse(JSON.stringify(model, (key, value: unknown) => (key === 'line' ? undefined : value))));

export const modelHash = (model: ArchModel): string => hash(snapshot(model));
