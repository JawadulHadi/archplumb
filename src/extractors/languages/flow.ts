/** Walks a handler body in source order and follows injected dependencies. */
import ts from 'typescript';
import type { FlowStep } from '../../core/index.js';
import { walk } from './ast.js';
import { findClass, type ClassIndex, type ClassInfo, type Injected } from './classes.js';

/** Call depth is unlimited; this only stops pathological fan-out from running forever. */
const MAX_STEPS = 5000;
const HTTP_CLIENTS = new Set(['fetch', 'axios', 'got', 'superagent']);
const PRISMA = /^Prisma(Service|Client)$/;
const EMITTERS = /^(EventEmitter2?|EventBus|ClientProxy|ClientKafka)$/;

export interface FlowContext {
  index: ClassIndex;
  importsOf: (file: string) => string[];
  /** DI token to implementation class name. */
  tokens: Map<string, string>;
}

const method = (info: ClassInfo, name: string): ts.MethodDeclaration | undefined =>
  info.node.members.find((m): m is ts.MethodDeclaration => ts.isMethodDeclaration(m) && m.name.getText() === name);

/** `this.a.b.c` → ['this','a','b','c']; undefined for anything computed. */
function chain(node: ts.Expression): string[] | undefined {
  if (node.kind === ts.SyntaxKind.ThisKeyword) return ['this'];
  if (ts.isIdentifier(node)) return [node.text];
  if (ts.isPropertyAccessExpression(node)) {
    const head = chain(node.expression);
    return head && [...head, node.name.text];
  }
  return undefined;
}

export function traceFlow(context: FlowContext, info: ClassInfo, handler: ts.MethodDeclaration): FlowStep[] {
  const steps: FlowStep[] = [];
  const stack = new Set<string>();

  const visit = (owner: ClassInfo, body: ts.Node): void => {
    walk(body, (node) => {
      if (!ts.isCallExpression(node) || steps.length >= MAX_STEPS) return;
      const path = chain(node.expression);
      if (!path) return;
      const from = owner.name;
      const last = path[path.length - 1] as string;
      if (path[0] !== 'this') {
        if (HTTP_CLIENTS.has(path[0] as string))
          steps.push({ from, to: 'External HTTP', label: path.join('.'), kind: 'external' });
        return;
      }
      // this.helper(): inline, attributed to the same participant.
      if (path.length === 2) return follow(owner, last);
      const [, field, ...rest] = path as [string, string, ...string[]];
      const dep: Injected | undefined = owner.injected.get(field);
      if (!dep) return;
      const label = rest.join('.');
      if (last === 'transaction' || last === '$transaction')
        steps.push({ from, to: 'Database', label: 'transaction', kind: 'db' });
      if (dep.data) steps.push({ from, to: `DB ${dep.data}`, label, kind: 'db' });
      else if (dep.queue) steps.push({ from, to: `Queue ${dep.queue}`, label, kind: 'async' });
      else if (dep.type && PRISMA.test(dep.type))
        steps.push({ from, to: rest.length > 1 ? `DB ${rest[0]}` : 'Database', label: last, kind: 'db' });
      else if (dep.type === 'HttpService') steps.push({ from, to: 'External HTTP', label, kind: 'external' });
      else if (dep.type && EMITTERS.test(dep.type)) steps.push({ from, to: 'Event bus', label, kind: 'async' });
      else {
        const name = (dep.token && context.tokens.get(dep.token)) || dep.type || dep.token || field;
        const target = findClass(context.index, name, context.importsOf(owner.file));
        steps.push({ from, to: name, label, kind: 'call' });
        if (target && rest.length === 1) follow(target, last);
      }
    });
  };

  const follow = (owner: ClassInfo, name: string): void => {
    const key = `${owner.file}#${owner.name}.${name}`;
    const target = method(owner, name);
    // The stack stops recursion.
    if (!target?.body || stack.has(key)) return;
    stack.add(key);
    visit(owner, target.body);
    stack.delete(key);
  };

  if (handler.body) visit(info, handler.body);
  return steps;
}
