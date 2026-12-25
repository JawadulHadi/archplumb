/** Express routes declared on `express()` or `Router()` instances with literal paths. */
import ts from '../../core/typescript-loader.js';
import { lineOf, refName, stringValue, walk } from './ast.js';
const VERBS = new Set(['get', 'post', 'put', 'patch', 'delete', 'all', 'options', 'head']);
const APP = /^(express\(\)|(express\.)?Router\()/;
function calls(handler, imported) {
    const steps = [];
    walk(handler, (node) => {
        if (!ts.isCallExpression(node))
            return;
        const callee = node.expression.getText();
        const [head = '', ...rest] = callee.split('.');
        if (head === 'fetch' || head === 'axios')
            steps.push({ from: 'Handler', to: 'External HTTP', label: callee, kind: 'external' });
        else if (rest.length && imported.has(head) && /^[\w$.]+$/.test(callee))
            steps.push({ from: 'Handler', to: head, label: rest.join('.'), kind: 'call' });
    });
    return steps;
}
export function extractExpress(files, model) {
    for (const file of files) {
        const routers = new Set();
        const imported = new Set();
        walk(file.source, (node) => {
            if (ts.isVariableDeclaration(node) && node.initializer && APP.test(node.initializer.getText()))
                routers.add(node.name.getText());
            if (ts.isImportClause(node) && node.name)
                imported.add(node.name.text);
            if (ts.isImportSpecifier(node) || ts.isNamespaceImport(node))
                imported.add(node.name.text);
        });
        if (!routers.size)
            continue;
        const mounts = new Map();
        walk(file.source, (node) => {
            if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression))
                return;
            const [path, target] = node.arguments;
            const prefix = stringValue(path);
            if (node.expression.name.text === 'use' && prefix && target)
                mounts.set(refName(target), prefix);
        });
        walk(file.source, (node) => {
            if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression))
                return;
            const router = node.expression.expression.getText();
            const verb = node.expression.name.text;
            const [first, ...handlers] = node.arguments;
            const route = stringValue(first);
            const handler = handlers.at(-1);
            if (!routers.has(router) || !VERBS.has(verb) || !route?.startsWith('/') || !handler)
                return;
            const method = verb.toUpperCase();
            const path = `${mounts.get(router) ?? ''}${route}`.replace(/\/{2,}/g, '/');
            const named = ts.isIdentifier(handler) || ts.isPropertyAccessExpression(handler);
            model.endpoints.push({
                id: `${method} ${path}`,
                method,
                path,
                framework: 'express',
                controller: 'Handler',
                handler: named ? handler.getText() : '(inline)',
                file: file.path,
                line: lineOf(node),
                middleware: handlers.slice(0, -1).map(refName),
                guards: [],
                interceptors: [],
                pipes: [],
                steps: named ? [] : calls(handler, imported),
            });
        });
    }
}
