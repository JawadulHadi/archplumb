import { compare, hash, sortBy, stableStringify, } from '../../core/index.js';
const delta = (type, kind, subject, detail, item) => ({
    id: `${type}:${kind}:${subject}:${hash(detail)}`,
    type,
    kind,
    subject,
    detail,
    file: item?.file,
    line: item?.line,
});
function diffItems(before, after, how) {
    const old = new Map(before.map((i) => [i.subject, i]));
    const now = new Map(after.map((i) => [i.subject, i]));
    const out = [];
    const removed = before.filter((i) => !now.has(i.subject));
    for (const item of after) {
        const previous = old.get(item.subject);
        if (previous) {
            if (previous.body !== item.body)
                out.push(delta(how.changed, how.kind, item.subject, how.describe(previous, item), item));
            continue;
        }
        const match = item.fingerprint ? removed.findIndex((r) => r.fingerprint === item.fingerprint) : -1;
        if (match < 0)
            out.push(delta('added', how.kind, item.subject, `${how.kind} added`, item));
        else {
            const [from] = removed.splice(match, 1);
            out.push(delta(how.relocated, how.kind, item.subject, `was ${from.subject}`, item));
        }
    }
    for (const item of removed)
        out.push(delta('removed', how.kind, item.subject, `${how.kind} removed`, item));
    return out;
}
const basename = (path) => path.slice(path.lastIndexOf('/') + 1);
const modules = (model) => {
    const files = new Map(model.files.map((f) => [f.path, f]));
    return model.modules.map((m) => ({
        subject: m.id,
        fingerprint: m.files
            .map((f) => `${basename(f)}:${files
            .get(f)
            ?.symbols.map((s) => s.name)
            .join()}`)
            .sort(compare)
            .join('|'),
        body: '',
    }));
};
const symbols = (model) => model.files.flatMap((f) => f.symbols.map((s) => ({
    subject: `${f.path}#${s.name}`,
    fingerprint: `${s.kind} ${s.name} ${s.signature}`,
    body: `${s.kind} ${s.signature}`,
    file: f.path,
    line: s.line,
})));
const endpoints = (model) => model.endpoints.map((e) => ({
    subject: e.id,
    fingerprint: e.handler === '(inline)' ? '' : `${e.controller}.${e.handler}`,
    body: stableStringify([e.handler, e.middleware, e.guards, e.interceptors, e.pipes, e.steps]),
    file: e.file,
    line: e.line,
}));
const tables = (model) => model.tables.map((t) => ({
    subject: t.id,
    fingerprint: `${t.source} ${t.columns.map((c) => `${c.name}:${c.type}`).join()}`,
    body: stableStringify([t.columns, t.indexes, t.relations]),
    file: t.file,
    line: t.line,
}));
function describeColumns(before, after) {
    const [a] = JSON.parse(before.body);
    const [b] = JSON.parse(after.body);
    const old = new Map(a.map((c) => [c.name, JSON.stringify(c)]));
    const now = new Map(b.map((c) => [c.name, JSON.stringify(c)]));
    const parts = [
        ...[...now.keys()].filter((n) => !old.has(n)).map((n) => `+${n}`),
        ...[...old.keys()].filter((n) => !now.has(n)).map((n) => `-${n}`),
        ...[...now.keys()].filter((n) => old.has(n) && old.get(n) !== now.get(n)).map((n) => `~${n}`),
    ];
    const detail = parts.join(' ') || 'indexes or relations changed';
    return `${detail} [${hash(after.body)}]`;
}
export function diffModels(before, after) {
    const dependencies = (model) => new Set(model.dependencies.map((d) => `${d.from} -> ${d.to}`));
    const old = dependencies(before);
    const now = dependencies(after);
    return sortBy([
        ...diffItems(modules(before), modules(after), {
            kind: 'module',
            changed: 'signature-changed',
            relocated: 'renamed',
            describe: () => '',
        }),
        ...diffItems(symbols(before), symbols(after), {
            kind: 'symbol',
            changed: 'signature-changed',
            relocated: 'moved',
            describe: (a, b) => `${a.body} => ${b.body}`,
        }),
        ...diffItems(endpoints(before), endpoints(after), {
            kind: 'endpoint',
            changed: 'signature-changed',
            relocated: 'renamed',
            describe: (_, b) => `handler pipeline or call flow changed [${hash(b.body)}]`,
        }),
        ...diffItems(tables(before), tables(after), {
            kind: 'table',
            changed: 'table-changed',
            relocated: 'renamed',
            describe: describeColumns,
        }),
        ...[...now].filter((d) => !old.has(d)).map((d) => delta('dep-added', 'dependency', d, 'new dependency')),
        ...[...old].filter((d) => !now.has(d)).map((d) => delta('dep-removed', 'dependency', d, 'dependency removed')),
    ], (d) => d.id);
}
export function detectDrift(input) {
    const all = [
        ...(input.documented ? diffModels(input.documented, input.current) : []),
        ...(input.staleDiagrams ?? []).map((path) => delta('stale', 'diagram', path, 'committed diagram is out of date')),
    ];
    const allowed = new Set(input.accepted ?? []);
    const deltas = all.filter((d) => !allowed.has(d.id));
    return {
        documented: !!input.documented,
        deltas,
        accepted: all.filter((d) => allowed.has(d.id)),
        threshold: input.threshold,
        passed: !!input.documented && deltas.length <= input.threshold,
    };
}
