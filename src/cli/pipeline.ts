/** The library API behind each subcommand. */
import { analyze } from '../analyzers/graph/index.js';
import { detectDrift } from '../analyzers/drift/index.js';
import {
  resolveInside,
  type ArchModel,
  type Config,
  type Diagram,
  type DriftReport,
  type Findings,
} from '../core/index.js';
import { draw } from '../diagrammers/index.js';
import { extract } from '../extractors/index.js';
import { readBaseline, readDocumented, staleDiagrams } from '../integrations/index.js';

export interface PipelineResult {
  model: ArchModel;
  findings: Findings;
  diagrams: Diagram[];
  drift: DriftReport;
}

export interface PipelineOptions {
  threshold?: number;
  baseline?: string;
}

export function runPipeline(config: Config, options: PipelineOptions = {}): PipelineResult {
  const model = extract(config);
  const findings = analyze(model);
  const diagrams = draw(model, { cycles: findings.cycles });
  const documented = readDocumented(config);
  const drift = detectDrift({
    documented,
    current: model,
    threshold: options.threshold ?? config.drift.threshold,
    accepted: readBaseline(resolveInside(config.root, options.baseline ?? config.drift.baseline)),
    staleDiagrams: documented ? staleDiagrams(config, diagrams) : [],
  });
  return { model, findings, diagrams, drift };
}
