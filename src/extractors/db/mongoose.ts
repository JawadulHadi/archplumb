/** Mongoose `@Schema` classes and `new Schema({...})` definitions. */
import ts from 'typescript';
import type { ArchModel, Column, Table } from '../../core/index.js';
import { classes, decorator, lineOf, property, refName, stringValue, walk, type ParsedFile } from '../languages/ast.js';

interface Field {
  name: string;
  options?: ts.Expression;
  declared?: string;
}

const isTrue = (node: ts.Expression | undefined): boolean =>
  !!node &&
  (node.kind === ts.SyntaxKind.TrueKeyword ||
    (ts.isArrayLiteralExpression(node) && node.elements[0]?.kind === ts.SyntaxKind.TrueKeyword));

const clean = (name: string): string => name.replace(/^(\w+\.)*Types\./, '').replace(/\.name$/, '');

const unwrap = (node: ts.Expression): ts.Expression =>
  ts.isArrayLiteralExpression(node) && node.elements[0] ? node.elements[0] : node;

function addField(table: Table, field: Field, schemas: Map<string, string>): void {
  const raw = field.options && unwrap(field.options);
  const isObject = raw && ts.isObjectLiteralExpression(raw);
  const typeNode = isObject ? property(raw, 'type') : raw;
  const array =
    (field.options && ts.isArrayLiteralExpression(field.options)) ||
    (typeNode && ts.isArrayLiteralExpression(typeNode)) ||
    /\[\]$|^Array</.test(field.declared ?? '');
  const typeText = typeNode ? clean(refName(unwrap(typeNode))) : (field.declared?.replace(/\[\]$/, '') ?? 'Mixed');
  const ref = isObject ? property(raw, 'ref') : undefined;
  const column: Column = {
    name: field.name,
    type: `${typeText}${array ? '[]' : ''}`,
    pk: false,
    fk: !!ref,
    unique: isTrue(isObject ? property(raw, 'unique') : undefined),
    nullable: !isTrue(isObject ? property(raw, 'required') : undefined),
  };
  table.columns.push(column);
  if (ref) {
    table.relations.push({ to: stringValue(ref) ?? clean(refName(ref)), kind: 'reference', column: field.name });
    return;
  }
  const embedded = schemas.get(typeText) ?? schemas.get(field.declared?.replace(/\[\]$/, '') ?? '');
  if (embedded) table.relations.push({ to: embedded, kind: 'embedded', column: field.name });
  if (isObject && isTrue(property(raw, 'index'))) table.indexes.push({ columns: [field.name], unique: false });
}

const collection = (name: string, file: string, node: ts.Node): Table => ({
  id: `mongoose:${name}`,
  name,
  source: 'mongoose',
  kind: 'collection',
  file,
  line: lineOf(node),
  columns: [{ name: '_id', type: 'ObjectId', pk: true, fk: false, unique: true, nullable: false }],
  indexes: [],
  relations: [],
});

export function extractMongoose(files: ParsedFile[], model: ArchModel): void {
  const found: { table: Table; fields: Field[] }[] = [];
  const schemas = new Map<string, string>();

  for (const file of files) {
    for (const node of classes(file)) {
      if (!decorator(node, 'Schema')) continue;
      const name = (node.name as ts.Identifier).text;
      schemas.set(name, name);
      schemas.set(`${name}Schema`, name);
      const fields = node.members.filter(ts.isPropertyDeclaration).flatMap((member) => {
        const prop = decorator(member, 'Prop');
        return prop ? [{ name: member.name.getText(), options: prop.args[0], declared: member.type?.getText() }] : [];
      });
      found.push({ table: collection(name, file.path, node), fields });
    }
    const fromMongoose = /from\s+['"]mongoose['"]|require\(['"]mongoose['"]\)/.test(file.source.text);
    walk(file.source, (node) => {
      // Aliased imports such as `Schema as MongooseSchema` still end in "Schema".
      if (!fromMongoose || !ts.isNewExpression(node) || !/^(mongoose\.)?\w*Schema$/.test(node.expression.getText()))
        return;
      const [definition] = node.arguments ?? [];
      const parent = node.parent;
      if (!definition || !ts.isObjectLiteralExpression(definition) || !ts.isVariableDeclaration(parent)) return;
      const variable = parent.name.getText();
      const name = variable.replace(/Schema$/, '') || variable;
      const title = name.charAt(0).toUpperCase() + name.slice(1);
      schemas.set(variable, title);
      const fields = definition.properties.flatMap((p) =>
        ts.isPropertyAssignment(p) ? [{ name: p.name.getText().replace(/['"]/g, ''), options: p.initializer }] : [],
      );
      found.push({ table: collection(title, file.path, node), fields });
    });
  }

  for (const { table, fields } of found) {
    for (const field of fields) addField(table, field, schemas);
    model.tables.push(table);
  }

  // Schema.index({ a: 1, b: -1 }, { unique: true })
  for (const file of files)
    walk(file.source, (node) => {
      if (
        !ts.isCallExpression(node) ||
        !ts.isPropertyAccessExpression(node.expression) ||
        node.expression.name.text !== 'index'
      )
        return;
      const target = model.tables.find(
        (t) => t.source === 'mongoose' && t.name === schemas.get(node.expression.getText().replace(/\.index$/, '')),
      );
      const [keys, opts] = node.arguments;
      if (!target || !keys || !ts.isObjectLiteralExpression(keys)) return;
      target.indexes.push({
        columns: keys.properties.map((p) => p.name?.getText().replace(/['"]/g, '') ?? '?'),
        unique: isTrue(property(opts, 'unique')),
      });
    });
}
