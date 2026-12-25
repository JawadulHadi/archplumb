import { join } from 'node:path';
import {
  compare,
  emptyModel,
  ExtractError,
  globToRegExp,
  listFiles,
  readText,
  Registry,
  sortBy,
  toPosix,
  unique,
  type ArchModel,
  type Config,
  type ExtractContext,
  type Extractor,
} from '../core/index.js';
import { extractMongoose } from './db/mongoose.js';
import { extractPrisma } from './db/prisma.js';
import { extractSql } from './db/sql.js';
import { extractTypeOrm } from './db/typeorm.js';
import { parseSource, type ParsedFile } from './languages/ast.js';
import { indexClasses } from './languages/classes.js';
import { extractExpress } from './languages/express.js';
import { extractNest } from './languages/nest.js';
import { extractTypeScript, SOURCE_EXT } from './languages/typescript.js';

const read = (context: ExtractContext, path: string): string => readText(join(context.config.root, path));

const typescript: Extractor = {
  name: 'typescript',
  extract(context) {
    const roots = context.config.sourceRoots.map((r) => (r === '.' ? '' : `${toPosix(r).replace(/\/$/, '')}/`));
    const parsed: ParsedFile[] = context.files
      .filter((f) => SOURCE_EXT.test(f) && roots.some((r) => f.startsWith(r)))
      .map((f) => parseSource(f, read(context, f)));
    extractTypeScript(context, parsed);
    const index = indexClasses(parsed);
    const imports = new Map(context.model.files.map((f) => [f.path, f.imports]));
    extractNest(parsed, context.model, { index, importsOf: (f) => imports.get(f) ?? [], tokens: new Map() });
    extractExpress(parsed, context.model);
    extractTypeOrm(parsed, context.model, index);
    extractMongoose(parsed, context.model);
  },
};

const prisma: Extractor = {
  name: 'prisma',
  extract(context) {
    const paths = context.files.filter((f) => f.endsWith('.prisma'));
    extractPrisma(
      paths.map((path) => ({ path, text: read(context, path) })),
      context.model,
    );
  },
};

const sql: Extractor = {
  name: 'sql',
  extract(context) {
    const patterns = context.config.sql.map(globToRegExp);
    const paths = context.files.filter((f) => patterns.some((p) => p.test(f)));
    // Numeric-aware order so V2 runs before V10.
    paths.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }) || compare(a, b));
    extractSql(
      paths.map((path) => ({ path, text: read(context, path) })),
      context.model,
    );
  },
};

export const defaultRegistry = (): Registry => new Registry().register(typescript).register(prisma).register(sql);

function normalise(model: ArchModel): ArchModel {
  const seen = new Map<string, number>();
  model.endpoints = sortBy(model.endpoints, (e) => `${e.path}\0${e.method}\0${e.file}`).map((e) => {
    const n = (seen.get(e.id) ?? 0) + 1;
    seen.set(e.id, n);
    return n > 1 ? { ...e, id: `${e.id} #${n}` } : e;
  });
  model.tables = sortBy(model.tables, (t) => `${t.id}\0${t.file}`);
  for (const table of model.tables) {
    table.indexes = sortBy(table.indexes, (i) => `${i.columns.join()}\0${i.unique}`);
    table.relations = sortBy(table.relations, (r) => `${r.to}\0${r.column ?? ''}\0${r.kind}`);
  }
  model.unverified = unique(model.unverified);
  return model;
}

export function extract(config: Config, registry: Registry = defaultRegistry()): ArchModel {
  const ignore = config.ignore.map(globToRegExp);
  const outputs = [config.outDir, config.reportDir].map((d) => `${toPosix(d).replace(/\/$/, '')}/`);
  const files = listFiles(config.root).filter(
    (f) => !ignore.some((p) => p.test(f)) && !outputs.some((d) => f.startsWith(d)),
  );
  const context: ExtractContext = { config, files, model: emptyModel() };
  for (const extractor of registry.list()) {
    try {
      extractor.extract(context);
    } catch (error) {
      throw new ExtractError(`${extractor.name} extractor failed: ${(error as Error).message}`);
    }
  }
  return normalise(context.model);
}
