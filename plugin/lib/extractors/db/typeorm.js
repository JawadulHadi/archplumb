/** TypeORM `@Entity` classes, following the default naming strategy. */
import ts from '../../core/typescript-loader.js';
import { arrayItems, classes, decorator, decorators, lineOf, property, refName, stringValue, } from '../languages/ast.js';
import { findClass } from '../languages/classes.js';
export const snakeCase = (name) => name
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .toLowerCase();
const COLUMN_DECORATORS = [
    'Column',
    'PrimaryColumn',
    'PrimaryGeneratedColumn',
    'CreateDateColumn',
    'UpdateDateColumn',
    'DeleteDateColumn',
    'VersionColumn',
    'ObjectIdColumn',
];
const RELATIONS = ['ManyToOne', 'OneToOne', 'ManyToMany'];
const isTrue = (node) => node?.kind === ts.SyntaxKind.TrueKeyword;
const options = (args) => args.find(ts.isObjectLiteralExpression);
const entityName = (info) => {
    const [first] = decorator(info.node, 'Entity')?.args ?? [];
    return stringValue(first) ?? stringValue(property(first, 'name')) ?? snakeCase(info.name);
};
/** Members of the class and everything it extends, base class first. */
function members(index, info, seen = new Set()) {
    seen.add(info);
    const base = info.node.heritageClauses?.find((h) => h.token === ts.SyntaxKind.ExtendsKeyword)?.types[0];
    const parent = base && findClass(index, base.expression.getText());
    return [
        ...(parent && !seen.has(parent) ? members(index, parent, seen) : []),
        ...info.node.members.filter(ts.isPropertyDeclaration),
    ];
}
function column(member) {
    const found = decorators(member).find((d) => COLUMN_DECORATORS.includes(d.name));
    if (!found)
        return undefined;
    const opts = options(found.args);
    const generated = found.name === 'PrimaryGeneratedColumn';
    const declared = stringValue(found.args[0]) ?? stringValue(property(opts, 'type'));
    const inferred = generated
        ? stringValue(found.args[0]) === 'uuid'
            ? 'uuid'
            : 'integer'
        : /Date/.test(found.name)
            ? 'timestamp'
            : (member.type?.getText() ?? 'unknown');
    return {
        name: stringValue(property(opts, 'name')) ?? member.name.getText(),
        type: declared && !(generated && declared === 'increment') ? declared : inferred,
        pk: found.name.startsWith('Primary') || found.name === 'ObjectIdColumn' || isTrue(property(opts, 'primary')),
        fk: false,
        unique: isTrue(property(opts, 'unique')),
        nullable: isTrue(property(opts, 'nullable')) || found.name === 'DeleteDateColumn',
    };
}
export function extractTypeOrm(files, model, index) {
    const entities = [];
    for (const file of files)
        for (const node of classes(file)) {
            const info = index.get(node.name.text)?.find((c) => c.node === node);
            if (info && decorator(node, 'Entity'))
                entities.push(info);
        }
    const tableFor = new Map(entities.map((e) => [e.name, entityName(e)]));
    for (const info of entities) {
        const table = {
            id: `typeorm:${entityName(info)}`,
            name: entityName(info),
            source: 'typeorm',
            kind: 'table',
            file: info.file,
            line: lineOf(info.node),
            columns: [],
            indexes: [],
            relations: [],
        };
        for (const d of decorators(info.node).filter((x) => x.name === 'Index' || x.name === 'Unique')) {
            const columns = d.args.flatMap((a) => arrayItems(a).map((x) => stringValue(x) ?? x.getText()));
            const uniq = d.name === 'Unique' || isTrue(property(options(d.args), 'unique'));
            if (columns.length)
                table.indexes.push({ columns, unique: uniq });
        }
        for (const member of members(index, info)) {
            const name = member.name.getText();
            const col = column(member);
            if (col)
                table.columns.push(col);
            const single = decorator(member, 'Index');
            if (single)
                table.indexes.push({ columns: [col?.name ?? name], unique: isTrue(property(options(single.args), 'unique')) });
            const relation = decorators(member).find((d) => RELATIONS.includes(d.name));
            const [targetArg] = relation?.args ?? [];
            if (!relation || !targetArg)
                continue;
            const target = stringValue(targetArg) ?? refName(targetArg);
            const to = tableFor.get(target);
            if (!to) {
                model.unverified.push(`${info.file}: relation ${info.name}.${name} points to unknown entity ${target}`);
                continue;
            }
            const join = decorator(member, 'JoinColumn');
            // Only the owning side is recorded, so each relation appears once.
            if (relation.name === 'ManyToMany' && !decorator(member, 'JoinTable'))
                continue;
            if (relation.name === 'OneToOne' && !join)
                continue;
            const opts = relation.args.slice(1).find(ts.isObjectLiteralExpression);
            const kind = relation.name === 'ManyToMany' ? 'many-to-many' : relation.name === 'OneToOne' ? 'one-to-one' : 'many-to-one';
            const fk = kind === 'many-to-many'
                ? undefined
                : (stringValue(property(join && options(join.args), 'name')) ?? `${name}Id`);
            table.relations.push({ to, kind, column: fk, onDelete: stringValue(property(opts, 'onDelete')) });
            if (!fk)
                continue;
            const existing = table.columns.find((c) => c.name === fk);
            if (existing)
                existing.fk = true;
            else
                table.columns.push({
                    name: fk,
                    type: 'unknown',
                    pk: false,
                    fk: true,
                    unique: kind === 'one-to-one',
                    nullable: !(property(opts, 'nullable')?.kind === ts.SyntaxKind.FalseKeyword),
                });
        }
        model.tables.push(table);
    }
    adoptKeyTypes(model.tables.filter((t) => t.source === 'typeorm'));
}
/** A join column has the type of the primary key it references. */
function adoptKeyTypes(tables) {
    const keyType = new Map(tables.map((t) => [t.name, t.columns.find((c) => c.pk)?.type]));
    for (const table of tables)
        for (const r of table.relations) {
            const column = table.columns.find((c) => c.name === r.column && c.type === 'unknown');
            if (column)
                column.type = keyType.get(r.to) ?? 'unknown';
        }
}
