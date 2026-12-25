import { stableStringify, type ArchModel, type Diagram, type DriftReport, type Findings } from '../core/index.js';
import { toSvg } from '../diagrammers/index.js';

export interface ReportInput {
  model: ArchModel;
  findings: Findings;
  drift: DriftReport;
  diagrams: Diagram[];
  version: string;
  commit?: string;
}

export type ReportFormat = 'md' | 'html' | 'json' | 'sarif';

interface Section {
  title: string;
  items: string[];
}

function summary({ model, drift, commit }: ReportInput): string[] {
  const state = !drift.documented ? 'not documented yet' : drift.passed ? 'pass' : 'FAIL';
  return [
    ...(commit ? [`Commit: ${commit}`] : []),
    `Modules: ${model.modules.length}, files: ${model.files.length}, endpoints: ${model.endpoints.length}, tables/collections: ${model.tables.length}`,
    `Drift: ${state} (${drift.deltas.length} unaccepted, ${drift.accepted.length} accepted, threshold ${drift.threshold})`,
  ];
}

function sections({ model, findings, drift, diagrams }: ReportInput): Section[] {
  return [
    { title: 'Drift', items: drift.deltas.map((d) => `${d.type} ${d.kind} ${d.subject}: ${d.detail}`) },
    { title: 'Dependency cycles', items: findings.cycles.map((c) => c.join(', ')) },
    {
      title: 'Most depended-on modules',
      items: findings.fanIn.map((f) => `${f.module} (${f.dependents})`),
    },
    {
      title: 'Mutating endpoints with no guard found',
      items: findings.unguarded.map((e) => `${e.id} (${e.file}:${e.line})`),
    },
    { title: 'ORM and SQL mismatches', items: findings.schemaMismatches },
    { title: 'Unverified', items: model.unverified },
    { title: 'Omitted from diagrams', items: diagrams.flatMap((d) => d.notes) },
  ].filter((s) => s.items.length);
}

/** Repository-derived text must not become markup or links in the rendered report. */
const md = (text: string): string => text.replace(/[\\`*_[\]<>|#]/g, '\\$&').replace(/\n/g, ' ');

function markdown(input: ReportInput): string {
  const out = ['# Architecture report', '', ...summary(input).map((l) => `- ${md(l)}`)];
  for (const s of sections(input)) out.push('', `## ${s.title}`, '', ...s.items.map((i) => `- ${md(i)}`));
  if (input.diagrams.length) out.push('', '## Diagrams');
  for (const d of input.diagrams) {
    const fence = d.path.slice(d.path.lastIndexOf('.') + 1).replace('mmd', 'mermaid');
    out.push('', `### ${md(d.title)}`, '', `\`\`\`${fence}`, d.content.trimEnd(), '```');
  }
  return out.join('\n') + '\n';
}

const escape = (text: string): string =>
  text.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
  );

function html(input: ReportInput): string {
  const list = (items: string[]): string => `<ul>${items.map((i) => `<li>${escape(i)}</li>`).join('')}</ul>`;
  const figures = input.diagrams.map((d) => {
    const svg = toSvg(d.picture, d.title);
    // Data URI keeps renderer output from running script or colliding between diagrams.
    const body = `<img alt="${escape(d.title)}" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}">`;
    return `<h3>${escape(d.title)}</h3>${body}`;
  });
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Architecture report</title>
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:60rem;margin:2rem auto;padding:0 1rem}pre{background:#f5f5f5;padding:1rem;overflow:auto}img{max-width:100%}</style>
</head><body><h1>Architecture report</h1>
${list(summary(input))}
${sections(input)
  .map((s) => `<h2>${escape(s.title)}</h2>${list(s.items)}`)
  .join('\n')}
<h2>Diagrams</h2>
${figures.join('\n')}
</body></html>
`;
}

const json = (input: ReportInput): string =>
  stableStringify({
    version: input.version,
    commit: input.commit,
    model: input.model,
    findings: input.findings,
    drift: input.drift,
    diagrams: input.diagrams.map(({ type, title, path, notes }) => ({ type, title, path, notes })),
  });

const RULES = {
  drift: 'Code differs from the documented architecture',
  'unguarded-endpoint': 'Mutating endpoint with no guard found',
  'dependency-cycle': 'Modules depend on each other',
  'schema-mismatch': 'ORM model and SQL disagree',
};

function sarif(input: ReportInput): string {
  const result = (
    ruleId: keyof typeof RULES,
    level: 'error' | 'warning' | 'note',
    text: string,
    file?: string,
    line?: number,
  ) => ({
    ruleId,
    level,
    message: { text },
    ...(file
      ? {
          locations: [
            { physicalLocation: { artifactLocation: { uri: encodeURI(file) }, region: { startLine: line ?? 1 } } },
          ],
        }
      : {}),
  });
  const level = input.drift.passed ? 'note' : 'error';
  return stableStringify({
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: 'archplumb',
            version: input.version,
            rules: Object.entries(RULES).map(([id, text]) => ({ id, shortDescription: { text } })),
          },
        },
        results: [
          ...input.drift.deltas.map((d) =>
            result('drift', level, `${d.type} ${d.kind} ${d.subject}: ${d.detail}`, d.file, d.line),
          ),
          ...input.findings.unguarded.map((e) =>
            result('unguarded-endpoint', 'warning', `${e.id} has no guard`, e.file, e.line),
          ),
          ...input.findings.cycles.map((c) => result('dependency-cycle', 'warning', `Cycle: ${c.join(', ')}`)),
          ...input.findings.schemaMismatches.map((m) => result('schema-mismatch', 'warning', m)),
        ],
      },
    ],
  });
}

const REPORTERS: Record<ReportFormat, (input: ReportInput) => string> = { md: markdown, html, json, sarif };

export const REPORT_FORMATS = Object.keys(REPORTERS) as ReportFormat[];

export const report = (format: ReportFormat, input: ReportInput): string => REPORTERS[format](input);
