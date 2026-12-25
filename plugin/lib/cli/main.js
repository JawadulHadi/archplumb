import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { diffModels } from '../analyzers/drift/index.js';
import { analyze } from '../analyzers/graph/index.js';
import { ArchplumbError, EXIT, loadConfig, resolveInside, snapshot, stableStringify, toPosix, UsageError, writeText, } from '../core/index.js';
import { draw, driftDiagram, toSvg } from '../diagrammers/index.js';
import { extract } from '../extractors/index.js';
import { annotations, headCommit, updateDocs, writeBaseline } from '../integrations/index.js';
import { report, REPORT_FORMATS } from '../reporters/index.js';
import { runPipeline } from './pipeline.js';
export const VERSION = '1.0.0';
export const HELP = `archplumb ${VERSION}

Usage: archplumb <command> [options]

Commands:
  extract   Write the normalised model (model.json)
  drift     Compare the code with the documented architecture
  draw      Generate diagrams into the documentation directory
  compare   Show architecture changes between another checkout (--base) and this one
  map       Shorthand for "draw --type arch"
  report    Write Markdown, HTML, JSON and SARIF reports
  all       extract, drift and report; the default for CI

Options:
  --root <dir>        Repository to analyse (default: current directory)
  --config <file>     Config file (default: archplumb.config.json)
  --out <path>        Output file or directory, inside the repository
  --base <dir>        Earlier checkout to compare with (compare)
  --type <list>       arch,deps,er,flow (draw)
  --backend <name>    mermaid (default), d2 or dot (draw)
  --format <list>     mermaid|d2|dot|svg (draw; svg needs no other tool) or md,html,json,sarif (report)
  --threshold <n>     Unaccepted drift items allowed (drift, all)
  --baseline <file>   Accepted-drift file (drift, all)
  --accept            Record current drift as accepted (drift)
  --update            Refresh the documented model and diagrams (all)
  -h, --help          Show this help
  -v, --version       Show the version

Exit codes: 0 ok, 1 drift over threshold, 2 usage, 3 config, 4 extraction`;
const TYPES = ['arch', 'deps', 'er', 'flow'];
const BACKENDS = ['mermaid', 'd2', 'dot'];
function choose(value, allowed, name) {
    if (value === undefined)
        return undefined;
    return value.split(',').map((item) => {
        if (!allowed.includes(item))
            throw new UsageError(`Unknown ${name} "${item}". Use: ${allowed.join(', ')}`);
        return item;
    });
}
function threshold(value) {
    if (value === undefined)
        return undefined;
    if (!/^\d+$/.test(value))
        throw new UsageError('--threshold must be a non-negative integer');
    return Number(value);
}
/** Write inside the repository and return the relative path for display. */
function write(config, path, content) {
    const target = resolveInside(config.root, path);
    writeText(target, content);
    return toPosix(relative(config.root, target));
}
function runDraw(config, flags, io) {
    const types = choose(flags.type, TYPES, 'type');
    const formats = choose(flags.format, [...BACKENDS, 'svg'], 'format');
    const backend = choose(flags.backend, BACKENDS, 'backend')?.[0] ?? formats?.find((f) => f !== 'svg') ?? 'mermaid';
    const model = extract(config);
    const diagrams = draw(model, { types, backend: backend, cycles: analyze(model).cycles });
    if (!diagrams.length)
        io.err('Nothing to draw for the requested types.');
    if (flags.out && /\.(mmd|d2|dot|svg)$/.test(flags.out)) {
        const [diagram] = diagrams;
        if (!diagram)
            return;
        const content = flags.out.endsWith('.svg') ? toSvg(diagram.picture, diagram.title) : diagram.content;
        io.out(write(config, flags.out, content));
        return;
    }
    const full = !flags.out && !types && backend === 'mermaid' && !formats?.includes('svg');
    if (full) {
        for (const path of updateDocs(config, model, diagrams))
            io.out(path);
        return;
    }
    const dir = flags.out ?? config.outDir;
    for (const d of diagrams) {
        io.out(write(config, join(dir, d.path), d.content));
        if (formats?.includes('svg'))
            io.out(write(config, join(dir, d.path.replace(/\.\w+$/, '.svg')), toSvg(d.picture, d.title)));
    }
}
function summarise(result, io) {
    const { drift } = result;
    if (!drift.documented) {
        io.err('Nothing is documented yet. Run "archplumb draw" (or "all --update") and commit the result.');
        return;
    }
    for (const d of drift.deltas)
        io.out(`${d.type.padEnd(17)} ${d.kind.padEnd(10)} ${d.subject}  ${d.detail}`);
    io.out(`Drift: ${drift.deltas.length} unaccepted, ${drift.accepted.length} accepted, threshold ${drift.threshold}`);
    if (io.env['GITHUB_ACTIONS'] && !drift.passed)
        for (const line of annotations(drift.deltas))
            io.out(line);
}
function writeReports(config, flags, result, io) {
    const formats = choose(flags.format, REPORT_FORMATS, 'format') ?? REPORT_FORMATS;
    const change = driftDiagram(result.model, result.drift.deltas);
    const diagrams = change ? [change, ...result.diagrams] : result.diagrams;
    const input = { ...result, diagrams, version: VERSION, commit: headCommit(config.root) };
    const dir = flags.out ?? config.reportDir;
    io.out(write(config, join(dir, 'model.json'), stableStringify(result.model)));
    io.out(write(config, join(dir, 'drift-report.json'), stableStringify(result.drift)));
    for (const format of formats)
        io.out(write(config, join(dir, `report.${format}`), report(format, input)));
}
function execute(command, flags, io) {
    const config = loadConfig(resolve(flags.root ?? '.'), flags.config);
    const options = { threshold: threshold(flags.threshold), baseline: flags.baseline };
    switch (command) {
        case 'extract': {
            const model = extract(config);
            io.out(write(config, flags.out ?? join(config.reportDir, 'model.json'), snapshot(model)));
            for (const note of model.unverified)
                io.err(`unverified: ${note}`);
            return EXIT.ok;
        }
        case 'compare': {
            if (!flags.base)
                throw new UsageError('compare needs --base <dir>');
            const after = extract(config);
            const deltas = diffModels(extract(loadConfig(resolve(flags.base))), after);
            for (const d of deltas)
                io.out(`${d.type.padEnd(17)} ${d.kind.padEnd(10)} ${d.subject}  ${d.detail}`);
            io.out(`${deltas.length} change(s).`);
            const change = driftDiagram(after, deltas);
            if (change) {
                const dir = flags.out ?? config.reportDir;
                io.out(write(config, join(dir, 'changes.svg'), toSvg(change.picture, change.title)));
            }
            return EXIT.ok;
        }
        case 'draw':
            runDraw(config, flags, io);
            return EXIT.ok;
        case 'map':
            runDraw(config, { ...flags, type: 'arch' }, io);
            return EXIT.ok;
        case 'drift': {
            const result = runPipeline(config, options);
            if (flags.accept) {
                const path = resolveInside(config.root, flags.baseline ?? config.drift.baseline);
                writeBaseline(path, [...result.drift.accepted, ...result.drift.deltas]);
                io.out(`Accepted ${result.drift.deltas.length} item(s).`);
                return EXIT.ok;
            }
            io.out(write(config, flags.out ?? join(config.reportDir, 'drift-report.json'), stableStringify(result.drift)));
            summarise(result, io);
            return result.drift.passed ? EXIT.ok : EXIT.drift;
        }
        case 'report':
            writeReports(config, flags, runPipeline(config, options), io);
            return EXIT.ok;
        case 'all': {
            const result = runPipeline(config, options);
            writeReports(config, flags, result, io);
            if (flags.update) {
                for (const path of updateDocs(config, result.model, result.diagrams))
                    io.out(path);
                return EXIT.ok;
            }
            summarise(result, io);
            return result.drift.passed ? EXIT.ok : EXIT.drift;
        }
        default:
            throw new UsageError(`Unknown command "${command}"`);
    }
}
export function main(argv, io) {
    try {
        let parsed;
        try {
            parsed = parseArgs({
                args: argv,
                allowPositionals: true,
                options: {
                    root: { type: 'string' },
                    base: { type: 'string' },
                    config: { type: 'string' },
                    out: { type: 'string' },
                    type: { type: 'string' },
                    backend: { type: 'string' },
                    format: { type: 'string' },
                    threshold: { type: 'string' },
                    baseline: { type: 'string' },
                    accept: { type: 'boolean' },
                    update: { type: 'boolean' },
                    help: { type: 'boolean', short: 'h' },
                    version: { type: 'boolean', short: 'v' },
                },
            });
        }
        catch (error) {
            throw new UsageError(error.message);
        }
        const { values, positionals } = parsed;
        if (values.version) {
            io.out(VERSION);
            return EXIT.ok;
        }
        const [command, ...extra] = positionals;
        if (values.help || !command) {
            io.out(HELP);
            return command || values.help ? EXIT.ok : EXIT.usage;
        }
        if (extra.length)
            throw new UsageError(`Unexpected argument "${extra[0]}"`);
        return execute(command, values, io);
    }
    catch (error) {
        if (!(error instanceof ArchplumbError))
            throw error;
        io.err(`${error.name}: ${error.message}`);
        return error.exitCode;
    }
}
