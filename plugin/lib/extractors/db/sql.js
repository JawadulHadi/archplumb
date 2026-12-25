import { identifiesOneRow } from './keys.js';
/** Split on `;` or `GO` outside quotes and dollar-quoted blocks, dropping comments. */
export function statements(sql) {
    const out = [];
    let text = '';
    let line = 1;
    let start = 1;
    const token = /(--[^\n]*)|(\/\*[\s\S]*?\*\/)|('(?:[^']|'')*')|("(?:[^"]|"")*"|`[^`]*`|\[[A-Za-z_][^\]\n]*\])|(\$(\w*)\$[\s\S]*?\$\6\$)|(;|^[ \t]*GO[ \t]*$)|([\s\S])/gim;
    for (let m = token.exec(sql); m; m = token.exec(sql)) {
        const [raw, lineComment, blockComment, literal, quoted, dollar, , end] = m;
        if (!text.trim())
            start = line;
        if (end) {
            if (text.trim())
                out.push({ text: text.trim(), line: start });
            text = '';
        }
        else if (literal || dollar)
            text += "''"; // literal values are never kept
        else if (!lineComment && !blockComment)
            text += quoted ?? raw;
        else
            text += ' ';
        line += raw.split('\n').length - 1;
    }
    if (text.trim())
        out.push({ text: text.trim(), line: start });
    return out;
}
const IDENT = String.raw `(?:"[^"]+"|\`[^\`]+\`|\[[^\]]+\]|[\w$]+)`;
const NAME = String.raw `${IDENT}(?:\s*\.\s*${IDENT})*`;
const ident = (raw) => raw
    .split('.')
    .map((p) => p.trim().replace(/^["`[]|["`\]]$/g, ''))
    .join('.')
    .replace(/^(public|dbo)\./i, '');
const names = (raw) => splitTop(raw).map((c) => ident(c
    .trim()
    .replace(/\s+(asc|desc)$/i, '')
    .replace(/\(\d+\)$/, '')));
/** Split on commas that are not inside parentheses. */
function splitTop(body) {
    const out = [];
    let depth = 0;
    let part = '';
    for (const c of body) {
        if (c === '(')
            depth++;
        if (c === ')')
            depth--;
        if (c === ',' && depth === 0) {
            out.push(part.trim());
            part = '';
        }
        else
            part += c;
    }
    if (part.trim())
        out.push(part.trim());
    return out;
}
const REFERENCES = String.raw `references\s+(${NAME})\s*(?:\([^)]*\))?(?:[\s\S]*?on\s+delete\s+(cascade|restrict|set\s+null|set\s+default|no\s+action))?`;
function constraint(table, part) {
    const body = part.replace(new RegExp(String.raw `^constraint\s+${IDENT}\s+`, 'i'), '');
    let m;
    if ((m = /^primary\s+key[^(]*\(([\s\S]*)\)/i.exec(body))) {
        const cols = names(m[1]);
        for (const c of table.columns)
            if (cols.includes(c.name))
                Object.assign(c, { pk: true, nullable: false });
    }
    else if ((m = new RegExp(String.raw `^foreign\s+key[^(]*\(([^)]*)\)\s*${REFERENCES}`, 'i').exec(body))) {
        const cols = names(m[1]);
        for (const c of table.columns)
            c.fk ||= cols.includes(c.name);
        addRelation(table, ident(m[2]), cols.join(','), m[3]);
    }
    else if ((m = /^unique(?:\s+(?:key|index))?[^(]*\(([\s\S]*)\)/i.exec(body)))
        addIndex(table, names(m[1]), true);
    else if ((m = /^(?:key|index)\b[^(]*\(([\s\S]*)\)/i.exec(body)))
        addIndex(table, names(m[1]), false);
    else
        return /^(check|exclude|like|fulltext|spatial)\b/i.test(body);
    return true;
}
function addIndex(table, columns, unique) {
    table.indexes.push({ columns, unique });
    if (unique && columns.length === 1)
        for (const c of table.columns)
            c.unique ||= c.name === columns[0];
}
function addRelation(table, to, column, onDelete) {
    table.relations.push({ to, kind: 'many-to-one', column, onDelete: onDelete?.replace(/\s+/g, ' ').toUpperCase() });
}
function addColumn(table, part) {
    const m = new RegExp(String.raw `^(${IDENT})\s+([\s\S]+)$`).exec(part);
    if (!m)
        return;
    const rest = m[2];
    const type = /^[\w ]+?(?:\([^)]*\))?(?:\[\])?(?=\s+(?:not|null|primary|unique|references|default|check|constraint|collate|generated|auto_increment|identity|on|comment)\b|\s*$)/i.exec(rest)?.[0];
    const column = {
        name: ident(m[1]),
        type: (type ?? rest.split(/\s+/)[0] ?? 'unknown').trim().toLowerCase(),
        pk: /\bprimary\s+key\b/i.test(rest),
        fk: false,
        unique: /\bunique\b|\bprimary\s+key\b/i.test(rest),
        nullable: !/\bnot\s+null\b|\bprimary\s+key\b/i.test(rest),
    };
    table.columns = [...table.columns.filter((c) => c.name !== column.name), column];
    const ref = new RegExp(REFERENCES, 'i').exec(rest);
    if (ref) {
        column.fk = true;
        addRelation(table, ident(ref[1]), column.name, ref[2]);
    }
}
/** Foreign keys declared on a partition belong to the partitioned table. */
function inherit(parent, partition) {
    for (const r of partition.relations) {
        if (parent.relations.some((x) => x.to === r.to && x.column === r.column))
            continue;
        parent.relations.push(r);
        for (const c of parent.columns)
            c.fk ||= !!r.column?.split(',').includes(c.name);
    }
    partition.relations = [];
}
function alter(tables, partitions, table, action) {
    let m;
    if ((m = new RegExp(String.raw `^attach\s+partition\s+(${NAME})`, 'i').exec(action))) {
        // A partition is storage for its parent, not another table in the schema.
        const name = ident(m[1]);
        const partition = tables.get(name);
        if (partition)
            inherit(table, partition);
        tables.delete(name);
        partitions.set(name, table);
    }
    else if ((m = new RegExp(String.raw `^rename\s+(?:to|as)\s+(${NAME})`, 'i').exec(action))) {
        const next = ident(m[1]);
        tables.delete(table.name);
        for (const t of tables.values())
            for (const r of t.relations)
                if (r.to === table.name)
                    r.to = next;
        Object.assign(table, { name: next, id: `sql:${next}` });
        tables.set(next, table);
    }
    else if ((m = new RegExp(String.raw `^rename\s+(?:column\s+)?(${IDENT})\s+to\s+(${IDENT})`, 'i').exec(action))) {
        const [from, to] = [ident(m[1]), ident(m[2])];
        for (const c of table.columns)
            if (c.name === from)
                c.name = to;
        for (const r of table.relations)
            if (r.column === from)
                r.column = to;
        for (const i of table.indexes)
            i.columns = i.columns.map((c) => (c === from ? to : c));
    }
    else if ((m = new RegExp(String.raw `^drop\s+(?:column\s+)?(?:if\s+exists\s+)?(?!constraint|index|key|primary|foreign)(${IDENT})`, 'i').exec(action))) {
        const name = ident(m[1]);
        table.columns = table.columns.filter((c) => c.name !== name);
        table.relations = table.relations.filter((r) => r.column !== name);
        table.indexes = table.indexes.filter((i) => !i.columns.includes(name));
    }
    else if ((m = new RegExp(String.raw `^alter\s+(?:column\s+)?(${IDENT})\s+([\s\S]+)$`, 'i').exec(action))) {
        const column = table.columns.find((c) => c.name === ident(m?.[1]));
        const change = m[2];
        if (!column)
            return;
        if (/^set\s+not\s+null/i.test(change))
            column.nullable = false;
        else if (/^drop\s+not\s+null/i.test(change))
            column.nullable = true;
        else
            column.type = (/^(?:set\s+data\s+)?type\s+([\w ]+(?:\([^)]*\))?)/i.exec(change)?.[1] ?? column.type)
                .trim()
                .toLowerCase();
    }
    else if ((m = /^add\s+([\s\S]+)$/i.exec(action))) {
        const body = m[1].replace(/^column\s+/i, '').replace(/^if\s+not\s+exists\s+/i, '');
        if (!constraint(table, body))
            addColumn(table, body);
    }
}
export function extractSql(sources, model) {
    const tables = new Map();
    const partitions = new Map();
    for (const { path, text } of sources) {
        // Down/rollback scripts would undo the schema being reconstructed.
        if (/(^|[./_-])(down|rollback|undo)\.sql$/i.test(path))
            continue;
        for (const { text: sql, line } of statements(text)) {
            let m;
            if ((m = new RegExp(String.raw `^create\s+(?:(?:global|local)\s+)?(?:(?:temp|temporary)\s+|unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?(${NAME})\s*\(([\s\S]*)\)`, 'i').exec(sql))) {
                const name = ident(m[1]);
                const table = {
                    id: `sql:${name}`,
                    name,
                    source: 'sql',
                    kind: 'table',
                    file: path,
                    line,
                    columns: [],
                    indexes: [],
                    relations: [],
                };
                const parts = splitTop(m[2]);
                const isConstraint = (p) => /^(constraint|primary\s+key|foreign\s+key|unique|key|index|check|exclude|like|fulltext|spatial)\b/i.test(p);
                for (const p of parts)
                    if (!isConstraint(p))
                        addColumn(table, p);
                for (const p of parts)
                    if (isConstraint(p))
                        constraint(table, p);
                tables.set(name, table);
            }
            else if ((m = new RegExp(String.raw `^alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?(${NAME})\s+([\s\S]+)$`, 'i').exec(sql))) {
                const table = tables.get(ident(m[1]));
                const actions = splitTop(m[2]);
                // Ownership and storage settings are also written as ALTER TABLE, on views and sequences too.
                if (!actions.some((a) => /^(add|drop|alter|rename|attach)\b/i.test(a)))
                    continue;
                const parent = partitions.get(ident(m[1]));
                if (table)
                    for (const action of actions)
                        alter(tables, partitions, table, action);
                else if (parent) {
                    const scratch = {
                        ...parent,
                        columns: parent.columns.map((c) => ({ ...c })),
                        indexes: [],
                        relations: [],
                    };
                    for (const action of actions)
                        if (/^add\b/i.test(action))
                            alter(tables, partitions, scratch, action);
                    inherit(parent, scratch);
                }
                else
                    model.unverified.push(`${path}:${line} alters a table with no CREATE TABLE`);
            }
            else if ((m = /^drop\s+table\s+(?:if\s+exists\s+)?([\s\S]+?)(?:\s+(?:cascade|restrict))?$/i.exec(sql))) {
                for (const name of names(m[1]))
                    tables.delete(name);
            }
            else if ((m = new RegExp(String.raw `^create\s+(unique\s+)?index\s+[\s\S]*?\bon\s+(?:only\s+)?(${NAME})\s*(?:using\s+\w+\s*)?\(([\s\S]*)\)`, 'i').exec(sql))) {
                const table = tables.get(ident(m[2]));
                if (table)
                    addIndex(table, names(m[3]), !!m[1]);
            }
        }
    }
    // Keys and unique indexes may be declared after the foreign key, so decide at the end.
    for (const table of tables.values())
        for (const r of table.relations)
            if (r.column && identifiesOneRow(table, r.column.split(',')))
                r.kind = 'one-to-one';
    model.tables.push(...tables.values());
}
