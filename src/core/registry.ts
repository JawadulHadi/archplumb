import type { Config } from './config.js';
import type { ArchModel } from './types.js';

export interface ExtractContext {
  config: Config;
  /** All repository files (relative, POSIX) after ignore rules. */
  files: string[];
  model: ArchModel;
}

/** A pluggable extraction backend. Extractors run in registration order and append to the model. */
export interface Extractor {
  name: string;
  extract(context: ExtractContext): void;
}

export class Registry {
  readonly #extractors = new Map<string, Extractor>();

  register(extractor: Extractor): this {
    this.#extractors.set(extractor.name, extractor);
    return this;
  }

  list(): Extractor[] {
    return [...this.#extractors.values()];
  }
}

export const emptyModel = (): ArchModel => ({
  schemaVersion: 1,
  modules: [],
  dependencies: [],
  files: [],
  nestModules: [],
  endpoints: [],
  tables: [],
  unverified: [],
});
