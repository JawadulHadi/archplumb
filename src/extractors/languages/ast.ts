/** Small helpers over the TypeScript compiler API. */
import ts from 'typescript';

export interface ParsedFile {
  path: string;
  source: ts.SourceFile;
}

export const parseSource = (path: string, text: string): ParsedFile => ({
  path,
  source: ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true),
});

export const lineOf = (node: ts.Node): number =>
  node.getSourceFile().getLineAndCharacterOfPosition(node.getStart()).line + 1;

export function walk(node: ts.Node, visit: (node: ts.Node) => void): void {
  visit(node);
  node.forEachChild((child) => walk(child, visit));
}

export interface DecoratorInfo {
  name: string;
  args: readonly ts.Expression[];
}

export function decorators(node: ts.Node): DecoratorInfo[] {
  if (!ts.canHaveDecorators(node)) return [];
  return (ts.getDecorators(node) ?? []).map(({ expression }) =>
    ts.isCallExpression(expression)
      ? { name: expression.expression.getText(), args: expression.arguments }
      : { name: expression.getText(), args: [] },
  );
}

export const decorator = (node: ts.Node, name: string): DecoratorInfo | undefined =>
  decorators(node).find((d) => d.name === name);

export const stringValue = (node: ts.Node | undefined): string | undefined =>
  node && ts.isStringLiteralLike(node) ? node.text : undefined;

export function property(node: ts.Node | undefined, name: string): ts.Expression | undefined {
  if (!node || !ts.isObjectLiteralExpression(node)) return undefined;
  for (const p of node.properties) {
    if (ts.isPropertyAssignment(p) && p.name.getText().replace(/['"]/g, '') === name) return p.initializer;
    if (ts.isShorthandPropertyAssignment(p) && p.name.text === name) return p.name;
  }
  return undefined;
}

export const arrayItems = (node: ts.Expression | undefined): ts.Expression[] =>
  node && ts.isArrayLiteralExpression(node) ? [...node.elements] : [];

/**
 * The class a module/guard/relation expression refers to: `X`, `new X()`,
 * `X.forRoot()`, `forwardRef(() => X)`, `() => X` or `AuthGuard('jwt')`.
 */
export function refName(node: ts.Expression): string {
  if (ts.isArrowFunction(node) && !ts.isBlock(node.body)) return refName(node.body);
  if (ts.isNewExpression(node)) return node.expression.getText();
  if (ts.isCallExpression(node)) {
    const callee = node.expression.getText();
    const [first] = node.arguments;
    if (callee === 'forwardRef' && first) return refName(first);
    if (ts.isPropertyAccessExpression(node.expression)) return node.expression.expression.getText();
    return node.getText().replace(/\s+/g, ' ');
  }
  return node.getText();
}

/** Name of the type in `x: Foo` or `x: Repository<Foo>`. */
export const typeName = (type: ts.TypeNode | undefined): string | undefined =>
  type && ts.isTypeReferenceNode(type) ? type.typeName.getText() : undefined;

export const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim();

export const classes = (file: ParsedFile): ts.ClassDeclaration[] => {
  const out: ts.ClassDeclaration[] = [];
  walk(file.source, (node) => {
    if (ts.isClassDeclaration(node) && node.name) out.push(node);
  });
  return out;
};
