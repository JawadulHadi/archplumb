/** Intermediate representation (IR) and the other types that cross module boundaries. */

export interface SymbolInfo {
  name: string;
  kind: 'class' | 'function' | 'interface' | 'type' | 'const' | 'enum';
  signature: string;
  line?: number;
}

export interface SourceFileInfo {
  path: string;
  module: string;
  imports: string[];
  externals: string[];
  symbols: SymbolInfo[];
}

export interface ModuleNode {
  id: string;
  files: string[];
}

export interface Dependency {
  from: string;
  to: string;
  kind: 'import' | 'type-import';
}

export interface NestModuleNode {
  name: string;
  file: string;
  global: boolean;
  imports: string[];
  forwardRefs: string[];
  providers: string[];
  controllers: string[];
  exports: string[];
}

export interface FlowStep {
  from: string;
  to: string;
  label: string;
  kind: 'call' | 'db' | 'external' | 'async';
}

export interface Endpoint {
  id: string;
  method: string;
  path: string;
  framework: 'nestjs' | 'express';
  controller: string;
  handler: string;
  file: string;
  line?: number;
  middleware: string[];
  guards: string[];
  interceptors: string[];
  pipes: string[];
  steps: FlowStep[];
}

export type TableSource = 'sql' | 'prisma' | 'typeorm' | 'mongoose';

export interface Column {
  name: string;
  type: string;
  pk: boolean;
  fk: boolean;
  unique: boolean;
  nullable: boolean;
}

export interface Relation {
  to: string;
  kind: 'one-to-one' | 'many-to-one' | 'many-to-many' | 'reference' | 'embedded';
  column?: string;
  onDelete?: string;
}

export interface Index {
  columns: string[];
  unique: boolean;
}

export interface Table {
  id: string;
  name: string;
  source: TableSource;
  kind: 'table' | 'collection';
  file: string;
  line?: number;
  columns: Column[];
  indexes: Index[];
  relations: Relation[];
}

export interface ArchModel {
  schemaVersion: 1;
  modules: ModuleNode[];
  dependencies: Dependency[];
  files: SourceFileInfo[];
  nestModules: NestModuleNode[];
  endpoints: Endpoint[];
  tables: Table[];
  /** Things the extractor saw but could not confirm. */
  unverified: string[];
}

export type DeltaType =
  | 'added'
  | 'removed'
  | 'renamed'
  | 'moved'
  | 'signature-changed'
  | 'dep-added'
  | 'dep-removed'
  | 'table-changed'
  | 'stale';

export interface Delta {
  id: string;
  type: DeltaType;
  kind: 'module' | 'symbol' | 'dependency' | 'table' | 'endpoint' | 'diagram';
  subject: string;
  detail: string;
  file?: string;
  line?: number;
}

export interface DriftReport {
  documented: boolean;
  deltas: Delta[];
  accepted: Delta[];
  threshold: number;
  passed: boolean;
}

export type DiagramType = 'arch' | 'deps' | 'er' | 'flow' | 'drift';
export type Backend = 'mermaid' | 'd2' | 'dot';

/** A diagram described as data, so it can be drawn without any external tool. */
export interface GraphPicture {
  kind: 'graph';
  /** Named regions, drawn in the order given. */
  groups?: { id: string; label: string }[];
  nodes: {
    id: string;
    label: string;
    group?: string;
    shape?: 'box' | 'actor' | 'store' | 'queue' | 'external';
    /** Lines listed under the title, e.g. table columns. */
    rows?: string[];
  }[];
  edges: {
    from: string;
    to: string;
    label?: string;
    dashed?: boolean;
    highlight?: boolean;
    /** Row of `from` the edge starts at. */
    row?: number;
  }[];
}

export interface SequencePicture {
  kind: 'sequence';
  participants: string[];
  messages: { from: string; to: string; label: string; kind: 'call' | 'async' | 'return' }[];
  notes: string[];
}

export type Picture = GraphPicture | SequencePicture;

export interface Diagram {
  picture: Picture;
  type: DiagramType;
  title: string;
  /** Path relative to the output directory, POSIX separators. */
  path: string;
  content: string;
  /** Content left out or simplified to keep the diagram readable. */
  notes: string[];
}

export interface Findings {
  cycles: string[][];
  fanIn: { module: string; dependents: number }[];
  /** Mutating endpoints with no guard or auth-looking middleware found. */
  unguarded: Endpoint[];
  schemaMismatches: string[];
}
