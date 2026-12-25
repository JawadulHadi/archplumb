import { hash, stableStringify } from './util.js';
/** The documented form of a model: no line numbers, so unrelated edits do not churn it. */
export const snapshot = (model) => stableStringify(JSON.parse(JSON.stringify(model, (key, value) => (key === 'line' ? undefined : value))));
export const modelHash = (model) => hash(snapshot(model));
