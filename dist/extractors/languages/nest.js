/** NestJS modules, controllers and the pipeline that wraps each handler. */
import ts from '../../core/typescript-loader.js';
import { sortBy, unique } from '../../core/index.js';
import { arrayItems, classes, decorator, decorators, lineOf, property, refName, stringValue, walk, } from './ast.js';
import { traceFlow } from './flow.js';
const VERBS = new Set(['Get', 'Post', 'Put', 'Patch', 'Delete', 'All', 'Options', 'Head']);
const APP_TOKENS = { APP_GUARD: 'guards', APP_INTERCEPTOR: 'interceptors', APP_PIPE: 'pipes' };
const joinPath = (...parts) => '/' +
    parts
        .flatMap((p) => p.split('/'))
        .filter(Boolean)
        .join('/');
function collectModules(files, model, context, globals) {
    for (const file of files)
        for (const node of classes(file)) {
            const meta = decorator(node, 'Module');
            if (!meta)
                continue;
            const options = meta.args[0];
            const list = (key) => arrayItems(property(options, key));
            const providers = [];
            for (const item of list('providers')) {
                if (!ts.isObjectLiteralExpression(item)) {
                    providers.push(refName(item));
                    continue;
                }
                const provide = property(item, 'provide');
                const token = provide && (stringValue(provide) ?? refName(provide));
                const impl = property(item, 'useClass') ?? property(item, 'useExisting');
                if (impl && token)
                    context.tokens.set(token, refName(impl));
                const stage = APP_TOKENS[token];
                if (stage && impl)
                    globals[stage].push(refName(impl));
                providers.push(impl ? refName(impl) : (token ?? 'unknown'));
            }
            const imports = list('imports');
            const module = {
                name: node.name.text,
                file: file.path,
                global: !!decorator(node, 'Global'),
                imports: unique(imports.map(refName)),
                forwardRefs: unique(imports.filter((i) => i.getText().startsWith('forwardRef')).map(refName)),
                providers: unique(providers),
                controllers: unique(list('controllers').map(refName)),
                exports: unique(list('exports').map(refName)),
            };
            model.nestModules.push(module);
        }
    model.nestModules = sortBy(model.nestModules, (m) => `${m.name}\0${m.file}`);
}
/** Global prefix, `app.useGlobal*` calls and `consumer.apply(...).forRoutes(...)`. */
function collectGlobals(files, globals) {
    for (const file of files)
        walk(file.source, (node) => {
            if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression))
                return;
            const name = node.expression.name.text;
            if (name === 'setGlobalPrefix')
                globals.prefix = stringValue(node.arguments[0]) ?? globals.prefix;
            if (name === 'useGlobalGuards')
                globals.guards.push(...node.arguments.map(refName));
            if (name === 'useGlobalInterceptors')
                globals.interceptors.push(...node.arguments.map(refName));
            if (name === 'useGlobalPipes')
                globals.pipes.push(...node.arguments.map(refName));
            if (name !== 'forRoutes')
                return;
            // Walk back over `consumer.apply(A, B).exclude(...)`.
            let link = node.expression.expression;
            let excluded = [];
            while (ts.isCallExpression(link) && ts.isPropertyAccessExpression(link.expression)) {
                const step = link.expression.name.text;
                if (step === 'exclude')
                    excluded = link.arguments.map(route);
                if (step === 'apply') {
                    const routes = node.arguments.map(route);
                    for (const item of link.arguments)
                        globals.middleware.push({ name: refName(item), routes, excluded });
                    return;
                }
                link = link.expression.expression;
            }
        });
}
function route(node) {
    const path = stringValue(node) ?? stringValue(property(node, 'path'));
    const method = property(node, 'method')?.getText().split('.').pop();
    return { path: path ?? refName(node), method: method === 'ALL' ? undefined : method };
}
const segments = (path) => joinPath(path).replace(/:[^/]+/g, ':');
/** Exact path and method, as Nest binds them; a `*` widens to everything under the prefix. */
const appliesTo = (routes, controller, method, path) => routes.some((r) => {
    if (r.method && r.method !== method)
        return false;
    if (r.path === controller)
        return true;
    const star = r.path.search(/[*(]/);
    if (star < 0)
        return segments(r.path) === segments(path);
    const base = segments(r.path.slice(0, star));
    return base === '/' || segments(path) === base || segments(path).startsWith(`${base}/`);
});
const useDecorator = (node, name) => decorators(node)
    .filter((d) => d.name === name)
    .flatMap((d) => d.args.map(refName));
function paramPipes(member) {
    return member.parameters.flatMap((p) => decorators(p)
        .filter((d) => ['Body', 'Query', 'Param'].includes(d.name))
        .flatMap((d) => d.args.filter((a) => /Pipe\b/.test(a.getText())).map(refName)));
}
export function extractNest(files, model, context) {
    const globals = { prefix: '', guards: [], interceptors: [], pipes: [], middleware: [] };
    collectModules(files, model, context, globals);
    collectGlobals(files, globals);
    for (const classList of context.index.values())
        for (const info of classList)
            addController(info, model, context, globals);
}
function addController(info, model, context, globals) {
    const controller = decorator(info.node, 'Controller');
    if (!controller)
        return;
    const [arg] = controller.args;
    const base = stringValue(arg) ?? stringValue(property(arg, 'path')) ?? '';
    if (arg && !stringValue(arg) && !property(arg, 'path'))
        model.unverified.push(`${info.file}: ${info.name} has a computed controller path`);
    for (const member of info.node.members) {
        if (!ts.isMethodDeclaration(member))
            continue;
        for (const route of decorators(member).filter((d) => VERBS.has(d.name))) {
            const method = route.name.toUpperCase();
            const sub = stringValue(route.args[0]) ?? '';
            const local = joinPath(base, sub);
            const path = joinPath(globals.prefix, base, sub);
            if (decorator(member, 'Version') || property(arg, 'version'))
                model.unverified.push(`${method} ${path}: API versioning is not applied to the path`);
            const stack = (scope) => [...useDecorator(info.node, scope), ...useDecorator(member, scope)];
            const endpoint = {
                id: `${method} ${path}`,
                method,
                path,
                framework: 'nestjs',
                controller: info.name,
                handler: member.name.getText(),
                file: info.file,
                line: lineOf(member),
                middleware: globals.middleware
                    .filter((m) => appliesTo(m.routes, info.name, method, local) && !appliesTo(m.excluded, info.name, method, local))
                    .map((m) => m.name),
                guards: [...globals.guards, ...stack('UseGuards')],
                interceptors: [...globals.interceptors, ...stack('UseInterceptors')],
                pipes: [...globals.pipes, ...stack('UsePipes'), ...paramPipes(member)],
                steps: traceFlow(context, info, member),
            };
            model.endpoints.push(endpoint);
        }
    }
}
