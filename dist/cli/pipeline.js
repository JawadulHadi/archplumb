/** The library API behind each subcommand. */
import { analyze } from '../analyzers/graph/index.js';
import { detectDrift } from '../analyzers/drift/index.js';
import { resolveInside, } from '../core/index.js';
import { draw } from '../diagrammers/index.js';
import { extract } from '../extractors/index.js';
import { readBaseline, readDocumented, staleDiagrams } from '../integrations/index.js';
export function runPipeline(config, options = {}) {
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
