/** Index of classes and their injected dependencies, used to trace request flows. */
import ts from 'typescript';
import { classes, decorator, refName, stringValue, typeName, type ParsedFile } from './ast.js';

export interface Injected {
  type?: string;
  token?: string;
  /** Entity or model name for `@InjectRepository` / `@InjectModel`. */
  data?: string;
  queue?: string;
}

export interface ClassInfo {
  name: string;
  file: string;
  node: ts.ClassDeclaration;
  injected: Map<string, Injected>;
}

export type ClassIndex = Map<string, ClassInfo[]>;

const dataName = (node: ts.Expression | undefined): string | undefined =>
  node ? (stringValue(node) ?? refName(node).replace(/\.name$/, '')) : undefined;

function injected(node: ts.ClassDeclaration): Map<string, Injected> {
  const out = new Map<string, Injected>();
  const add = (name: string, member: ts.ParameterDeclaration | ts.PropertyDeclaration): void => {
    const repo = decorator(member, 'InjectRepository') ?? decorator(member, 'InjectModel');
    const queue = decorator(member, 'InjectQueue');
    const token = decorator(member, 'Inject')?.args[0];
    out.set(name, {
      type: typeName(member.type),
      token: token && (stringValue(token) ?? refName(token)),
      data: dataName(repo?.args[0]),
      queue: queue && (stringValue(queue.args[0]) ?? name),
    });
  };
  for (const member of node.members) {
    if (ts.isConstructorDeclaration(member)) {
      for (const p of member.parameters) if (ts.getModifiers(p)?.length) add(p.name.getText(), p);
    } else if (ts.isPropertyDeclaration(member) && (member.type || decorator(member, 'Inject'))) {
      add(member.name.getText(), member);
    }
  }
  return out;
}

export function indexClasses(files: ParsedFile[]): ClassIndex {
  const index: ClassIndex = new Map();
  for (const file of files)
    for (const node of classes(file)) {
      const name = (node.name as ts.Identifier).text;
      index.set(name, [...(index.get(name) ?? []), { name, file: file.path, node, injected: injected(node) }]);
    }
  return index;
}

/** Prefer a class from a file that `from` imports, so same-named classes do not cross wires. */
export function findClass(index: ClassIndex, name: string, imports: string[] = []): ClassInfo | undefined {
  const all = index.get(name);
  return all?.find((c) => imports.includes(c.file)) ?? all?.[0];
}
