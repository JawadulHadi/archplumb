/** ER diagrams for relational sources; class diagrams for document collections. */
import { sortBy, } from '../core/index.js';
import { EXTENSION } from './graph.js';
import { entity, label, nodeId, word } from './text.js';
const CARDINALITY = {
    'one-to-one': '|o--||',
    'many-to-one': '}o--||',
    'many-to-many': '}o--o{',
    reference: '}o..||',
    embedded: '||--o{',
};
const names = (tables) => [
    ...new Set([...tables.map((t) => t.name), ...tables.flatMap((t) => t.relations.map((r) => r.to))]),
];
function erMermaid(tables) {
    const lines = ['erDiagram'];
    for (const t of tables) {
        if (!t.columns.length) {
            lines.push(`  ${entity(t.name)}`);
            continue;
        }
        lines.push(`  ${entity(t.name)} {`);
        for (const c of t.columns) {
            const keys = [c.pk && 'PK', c.fk && 'FK', c.unique && !c.pk && 'UK'].filter(Boolean).join(', ');
            const index = t.indexes.some((i) => i.columns.includes(c.name)) ? ' "indexed"' : '';
            // A type spelled like a key marker is a Mermaid parse error.
            const type = word(c.type).replace(/^(pk|fk|uk)$/i, '$1_type');
            lines.push(`    ${type} ${word(c.name).replace(/^(pk|fk|uk)$/i, '$1_column')}${keys ? ` ${keys}` : ''}${index}`);
        }
        lines.push('  }');
    }
    for (const t of tables)
        for (const r of t.relations) {
            const text = [r.column, r.onDelete && `on delete ${r.onDelete}`].filter(Boolean).join(', ');
            lines.push(`  ${nodeId(t.name)} ${CARDINALITY[r.kind]} ${nodeId(r.to)} : "${label(text || r.kind)}"`);
        }
    return lines.join('\n');
}
function classMermaid(tables) {
    const lines = ['classDiagram'];
    for (const name of names(tables)) {
        const t = tables.find((x) => x.name === name);
        lines.push(`  class ${entity(name)}`);
        for (const c of t?.columns ?? [])
            lines.push(`  ${nodeId(name)} : ${word(c.type)} ${word(c.name)}`);
    }
    for (const t of tables)
        for (const r of t.relations) {
            const arrow = r.kind === 'embedded' ? '*--' : '..>';
            lines.push(`  ${nodeId(t.name)} ${arrow} ${nodeId(r.to)} : ${word(r.column ?? r.kind)}`);
        }
    return lines.join('\n');
}
function d2(tables) {
    const lines = ['direction: right'];
    for (const t of tables) {
        lines.push(`${word(t.name)}: {`, '  shape: sql_table');
        for (const c of t.columns) {
            const key = c.pk ? 'primary_key' : c.fk ? 'foreign_key' : c.unique ? 'unique' : '';
            lines.push(`  "${label(c.name)}": "${label(c.type)}"${key ? ` {constraint: ${key}}` : ''}`);
        }
        lines.push('}');
    }
    for (const t of tables)
        for (const r of t.relations)
            lines.push(`${word(t.name)} -> ${word(r.to)}: "${label(r.kind)}"`);
    return lines.join('\n');
}
function dot(tables) {
    const lines = ['digraph er {', '  rankdir=LR;', '  node [shape=record];'];
    for (const t of tables) {
        const cols = t.columns
            .map((c) => `${label(c.name)}: ${label(c.type)}${c.pk ? ' PK' : c.fk ? ' FK' : ''}\\l`)
            .join('');
        lines.push(`  "${word(t.name)}" [label="{${label(t.name)}${cols ? `|${cols}` : ''}}"];`);
    }
    for (const t of tables)
        for (const r of t.relations)
            lines.push(`  "${word(t.name)}" -> "${word(r.to)}" [label="${label(r.kind)}"];`);
    return [...lines, '}'].join('\n');
}
/** Tables as cards; each relation starts at its foreign key row. */
function picture(tables) {
    const known = new Set(tables.map((t) => t.name));
    const missing = names(tables).filter((n) => !known.has(n));
    return {
        kind: 'graph',
        nodes: [
            ...tables.map((t) => ({
                id: t.name,
                label: t.name,
                rows: t.columns.map((c) => {
                    const keys = [c.pk && 'PK', c.fk && 'FK', c.unique && !c.pk && 'UK'].filter(Boolean).join(' ');
                    return `${c.name}: ${c.type}${c.nullable ? '?' : ''}${keys ? `  ${keys}` : ''}`;
                }),
            })),
            // Referenced but not defined in the sources that were read.
            ...missing.map((name) => ({ id: name, label: name, shape: 'external' })),
        ],
        edges: tables.flatMap((t) => t.relations.map((r) => {
            const row = t.columns.findIndex((c) => c.name === r.column?.split(',')[0]);
            return {
                from: t.name,
                to: r.to,
                dashed: r.kind === 'reference',
                label: r.kind === 'many-to-many' || r.kind === 'embedded' || r.kind === 'one-to-one' ? r.kind : undefined,
                row: row < 0 ? undefined : row,
            };
        })),
    };
}
export function erDiagrams(model, backend) {
    const bySource = new Map();
    for (const t of model.tables)
        bySource.set(t.source, [...(bySource.get(t.source) ?? []), t]);
    return sortBy([...bySource], ([source]) => source).map(([source, list]) => {
        const tables = sortBy(list, (t) => t.name);
        const mermaid = source === 'mongoose' ? classMermaid : erMermaid;
        const render = { mermaid, d2, dot }[backend];
        return {
            type: 'er',
            title: `${source === 'mongoose' ? 'Collections' : 'Tables'} (${source})`,
            path: `er-${source}.${EXTENSION[backend]}`,
            content: render(tables),
            notes: [],
            picture: picture(tables),
        };
    });
}
