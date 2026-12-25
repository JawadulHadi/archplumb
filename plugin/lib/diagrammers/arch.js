/** NestJS module graph and per-module dependency graphs. */
import { slug } from '../core/index.js';
import { graph } from './graph.js';
export function nestMap(model, cycles, backend) {
    if (!model.nestModules.length)
        return [];
    const known = new Set(model.nestModules.map((m) => m.name));
    const spec = {
        nodes: model.nestModules.map((m) => ({ id: m.name, label: m.global ? `${m.name} (global)` : m.name })),
        edges: model.nestModules.flatMap((m) => m.imports
            .filter((i) => known.has(i))
            .map((to) => ({ from: m.name, to, highlight: cycles.some((c) => c.includes(m.name) && c.includes(to)) }))),
    };
    return [graph('arch', 'NestJS modules', 'nest-modules', spec, backend)];
}
export function dependencyGraphs(model, backend) {
    const files = new Map(model.files.map((f) => [f.path, f]));
    return model.modules
        .filter((m) => m.files.length > 1)
        .map((m) => {
        const own = new Set(m.files);
        const short = (path) => path.slice(path.lastIndexOf(`${m.id}/`) + (m.id === '(root)' ? 0 : m.id.length + 1));
        const spec = {
            nodes: m.files.map((f) => ({ id: f, label: short(f) })),
            edges: m.files.flatMap((f) => (files.get(f)?.imports ?? []).filter((to) => own.has(to)).map((to) => ({ from: f, to }))),
        };
        return graph('deps', `Inside ${m.id}`, `deps/${slug(m.id)}`, spec, backend);
    });
}
