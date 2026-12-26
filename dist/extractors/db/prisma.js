/** `schema.prisma` models and relations. */
import { compare } from '../../core/index.js';
import { identifiesOneRow } from './keys.js';
const list = (text) => text
    ? text
        .split(',')
        .map((s) => s.trim().replace(/\(.*\)$/, ''))
        .filter(Boolean)
    : [];
function models(source) {
    const out = [];
    let current;
    source.split('\n').forEach((raw, i) => {
        const text = raw.replace(/\/\/.*$/, '').trim();
        const start = /^model\s+(\w+)\s*\{/.exec(text);
        if (start)
            current = { name: start[1], line: i + 1, body: [] };
        else if (text === '}' && current) {
            out.push(current);
            current = undefined;
        }
        else if (text && current)
            current.body.push({ text, line: i + 1 });
    });
    return out;
}
export function extractPrisma(sources, model) {
    const all = sources.flatMap((s) => models(s.text).map((m) => ({ ...m, file: s.path })));
    const tableName = new Map(all.map((m) => [m.name, m.body.map((l) => /^@@map\(\s*"([^"]+)"/.exec(l.text)?.[1]).find(Boolean) ?? m.name]));
    for (const m of all) {
        const name = tableName.get(m.name);
        const table = {
            id: `prisma:${name}`,
            name,
            source: 'prisma',
            kind: 'table',
            file: m.file,
            line: m.line,
            columns: [],
            indexes: [],
            relations: [],
        };
        const columnName = new Map();
        const relations = [];
        for (const { text } of m.body) {
            if (text.startsWith('@@'))
                continue;
            const field = /^(\w+)\s+(\w+)(\[\])?(\?)?\s*(.*)$/.exec(text);
            if (!field)
                continue;
            const [, fieldName = '', type = '', many, optional, attrs = ''] = field;
            if (tableName.has(type)) {
                relations.push({ target: type, many: !!many, optional: !!optional, attrs });
                continue;
            }
            const mapped = /@map\(\s*"([^"]+)"/.exec(attrs)?.[1] ?? fieldName;
            columnName.set(fieldName, mapped);
            table.columns.push({
                name: mapped,
                type: `${type}${many ? '[]' : ''}`,
                pk: /@id\b/.test(attrs),
                fk: false,
                unique: /@unique\b/.test(attrs),
                nullable: !!optional,
            });
        }
        const resolve = (fields) => fields.map((f) => columnName.get(f) ?? f);
        for (const { text } of m.body) {
            const block = /^@@(id|unique|index)\(\s*(?:fields:\s*)?\[([^\]]*)\]/.exec(text);
            if (!block)
                continue;
            const columns = resolve(list(block[2]));
            if (block[1] === 'id')
                for (const c of table.columns)
                    c.pk ||= columns.includes(c.name);
            else
                table.indexes.push({ columns, unique: block[1] === 'unique' });
        }
        for (const r of relations) {
            const to = tableName.get(r.target);
            const fields = resolve(list(/fields:\s*\[([^\]]*)\]/.exec(r.attrs)?.[1]));
            if (fields.length) {
                for (const c of table.columns)
                    c.fk ||= fields.includes(c.name);
                table.relations.push({
                    to,
                    kind: identifiesOneRow(table, fields) ? 'one-to-one' : 'many-to-one',
                    column: fields.join(','),
                    onDelete: /onDelete:\s*(\w+)/.exec(r.attrs)?.[1],
                });
            }
            else if (r.many) {
                // Implicit many-to-many: both sides are lists; record it once.
                const back = all
                    .find((x) => x.name === r.target)
                    ?.body.some((l) => new RegExp(`^\\w+\\s+${m.name}\\[\\]`).test(l.text));
                if (back && compare(m.name, r.target) <= 0)
                    table.relations.push({ to, kind: 'many-to-many' });
            }
        }
        model.tables.push(table);
    }
}
