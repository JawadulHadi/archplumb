/** Files, imports, exported symbols and folder-level modules for TS/JS sources. */
import { dirname, posix, relative, resolve } from 'node:path';
import { builtinModules } from 'node:module';
import ts from 'typescript';
import {
  compare,
  sortBy,
  toPosix,
  unique,
  type Dependency,
  type ExtractContext,
  type SymbolInfo,
} from '../../core/index.js';
import { lineOf, oneLine, walk, type ParsedFile } from './ast.js';

export const SOURCE_EXT = /\.(?:[cm]?[jt]sx?)$/;

export function moduleOf(path: string, sourceRoots: string[], depth: number): string {
  const roots = sourceRoots.map((r) => (r === '.' ? '' : `${toPosix(r).replace(/\/$/, '')}/`));
  const root = roots.find((r) => path.startsWith(r)) ?? '';
  const dirs = path.slice(root.length).split('/').slice(0, -1).slice(0, depth);
  const id = dirs.join('/') || '(root)';
  return roots.length > 1 ? posix.join(root, id) : id;
}

function compilerOptions(root: string): ts.CompilerOptions {
  const configPath = resolve(root, 'tsconfig.json');
  let options: ts.CompilerOptions = {};
  if (ts.sys.fileExists(configPath)) {
    const { config } = ts.readConfigFile(configPath, (p) => ts.sys.readFile(p));
    const host: ts.ParseConfigHost = { ...ts.sys, readDirectory: () => [] };
    options = ts.parseJsonConfigFileContent(config ?? {}, host, root).options;
  }
  return { ...options, allowJs: true, resolveJsonModule: false, moduleResolution: ts.ModuleResolutionKind.Bundler };
}

interface ImportRef {
  specifier: string;
  typeOnly: boolean;
}

function imports(file: ParsedFile, unverified: string[]): ImportRef[] {
  const out: ImportRef[] = [];
  walk(file.source, (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      const typeOnly = ts.isImportDeclaration(node) ? !!node.importClause?.isTypeOnly : node.isTypeOnly;
      out.push({ specifier: (node.moduleSpecifier as ts.StringLiteral).text, typeOnly });
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.getText() === 'require')
    ) {
      const [arg] = node.arguments;
      if (arg && ts.isStringLiteralLike(arg)) out.push({ specifier: arg.text, typeOnly: false });
      else unverified.push(`${file.path}:${lineOf(node)} dynamic import with a computed specifier`);
    }
  });
  return out;
}

const packageName = (specifier: string): string =>
  specifier
    .split('/')
    .slice(0, specifier.startsWith('@') ? 2 : 1)
    .join('/');

const params = (fn: ts.SignatureDeclarationBase): string =>
  fn.parameters
    .map(
      (p) =>
        `${p.dotDotDotToken ? '...' : ''}${p.questionToken || p.initializer ? '?' : ''}${p.type ? oneLine(p.type.getText()) : 'unknown'}`,
    )
    .join(', ');

const callable = (fn: ts.SignatureDeclarationBase): string =>
  `(${params(fn)})${fn.type ? `: ${oneLine(fn.type.getText())}` : ''}`;

const isPublic = (member: ts.ClassElement): boolean =>
  !(ts.getCombinedModifierFlags(member as ts.Declaration) & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected));

function symbols(file: ParsedFile): SymbolInfo[] {
  const out: SymbolInfo[] = [];
  const add = (node: ts.Node, name: string, kind: SymbolInfo['kind'], signature: string): void => {
    out.push({ name, kind, signature, line: lineOf(node) });
  };
  for (const node of file.source.statements) {
    const exported =
      ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (!exported) continue;
    if (ts.isClassDeclaration(node) && node.name) {
      const methods = node.members
        .filter((m): m is ts.MethodDeclaration => ts.isMethodDeclaration(m) && isPublic(m))
        .map((m) => `${m.name.getText()}${callable(m)}`)
        .sort(compare);
      add(node, node.name.text, 'class', methods.join('; '));
    } else if (ts.isFunctionDeclaration(node) && node.name) add(node, node.name.text, 'function', callable(node));
    else if (ts.isInterfaceDeclaration(node))
      add(
        node,
        node.name.text,
        'interface',
        node.members.map((m) => oneLine(m.getText()).replace(/[;,]$/, '')).join('; '),
      );
    else if (ts.isTypeAliasDeclaration(node)) add(node, node.name.text, 'type', oneLine(node.type.getText()));
    else if (ts.isEnumDeclaration(node))
      add(node, node.name.text, 'enum', node.members.map((m) => m.name.getText()).join(', '));
    else if (ts.isVariableStatement(node))
      for (const d of node.declarationList.declarations) {
        const init = d.initializer;
        const fn = init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) ? init : undefined;
        // Values are never recorded: they may hold secrets.
        add(
          d,
          d.name.getText(),
          fn ? 'function' : 'const',
          fn ? callable(fn) : d.type ? oneLine(d.type.getText()) : '',
        );
      }
  }
  return sortBy(out, (s) => s.name);
}

export function extractTypeScript(context: ExtractContext, parsed: ParsedFile[]): void {
  const { config, model } = context;
  const options = compilerOptions(config.root);
  const known = new Set(parsed.map((f) => f.path));
  const cache = ts.createModuleResolutionCache(config.root, (s) => s, options);
  const edges = new Map<string, Dependency>();
  const modules = new Map<string, string[]>();

  for (const file of parsed) {
    const module = moduleOf(file.path, config.sourceRoots, config.moduleDepth);
    modules.set(module, [...(modules.get(module) ?? []), file.path]);
    const internal: string[] = [];
    const externals: string[] = [];
    for (const { specifier, typeOnly } of imports(file, model.unverified)) {
      const containing = resolve(config.root, file.path);
      const resolved = ts.resolveModuleName(specifier, containing, options, ts.sys, cache).resolvedModule;
      const target = resolved && toPosix(relative(config.root, resolved.resolvedFileName));
      if (target && known.has(target)) {
        internal.push(target);
        const to = moduleOf(target, config.sourceRoots, config.moduleDepth);
        if (to === module) continue;
        const key = `${module}\0${to}`;
        const kind = typeOnly && edges.get(key)?.kind !== 'import' ? 'type-import' : 'import';
        edges.set(key, { from: module, to, kind });
      } else if (specifier.startsWith('.')) {
        const missing = !ts.sys.fileExists(resolve(dirname(containing), specifier));
        if (missing) model.unverified.push(`${file.path} imports "${specifier}", which was not resolved`);
      } else if (!specifier.startsWith('node:') && !builtinModules.includes(specifier)) {
        externals.push(packageName(specifier));
      }
    }
    model.files.push({
      path: file.path,
      module,
      imports: unique(internal),
      externals: unique(externals),
      symbols: symbols(file),
    });
  }
  model.modules = sortBy(
    [...modules].map(([id, files]) => ({ id, files: files.sort(compare) })),
    (m) => m.id,
  );
  model.dependencies = sortBy([...edges.values()], (e) => `${e.from}\0${e.to}`);
}
