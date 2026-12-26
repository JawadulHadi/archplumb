/** Module dependency changes: green added, red removed. Used in reports, not committed. */
import { unique } from '../core/index.js';
import { label, nodeId } from './text.js';
export function driftDiagram(model, deltas) {
    const changes = deltas
        .filter((d) => d.kind === 'dependency')
        .map((d) => {
        const [from = '', to = ''] = d.subject.split(' -> ');
        return { from, to, added: d.type === 'dep-added' };
    });
    if (!changes.length)
        return undefined;
    const lines = ['flowchart LR'];
    for (const id of unique(changes.flatMap((c) => [c.from, c.to]))) {
        const gone = !model.modules.some((m) => m.id === id);
        lines.push(`  ${nodeId(id)}["${label(gone ? `${id} (removed)` : id)}"]`);
    }
    changes.forEach((c, i) => {
        lines.push(`  ${nodeId(c.from)} -->|${c.added ? 'added' : 'removed'}| ${nodeId(c.to)}`);
        lines.push(`  linkStyle ${i} stroke:${c.added ? '#1e8449' : '#b42318'},stroke-width:2px`);
    });
    const picture = {
        kind: 'graph',
        nodes: unique(changes.flatMap((c) => [c.from, c.to])).map((id) => ({ id, label: id })),
        edges: changes.map((c) => ({
            from: c.from,
            to: c.to,
            label: c.added ? 'added' : 'removed',
            dashed: !c.added,
            highlight: !c.added,
        })),
    };
    return {
        picture,
        type: 'drift',
        title: 'Dependency changes',
        path: 'drift.mmd',
        content: lines.join('\n'),
        notes: [],
    };
}
