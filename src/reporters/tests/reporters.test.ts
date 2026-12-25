import { describe, expect, it } from 'vitest';
import { SHOP } from '../../../test/helpers.js';
import { loadConfig } from '../../core/index.js';
import { extract } from '../../extractors/index.js';
import { detectDrift } from '../../analyzers/drift/index.js';
import { analyze } from '../../analyzers/graph/index.js';
import { draw } from '../../diagrammers/index.js';
import { report, REPORT_FORMATS, type ReportInput } from '../index.js';

const model = extract(loadConfig(SHOP));
const documented = structuredClone(model);
documented.tables.pop();
const input: ReportInput = {
  model,
  findings: analyze(model),
  drift: detectDrift({ documented, current: model, threshold: 0 }),
  diagrams: draw(model, { types: ['arch', 'er'] }),
  version: '0.0.0-test',
};

describe('reporters', () => {
  it.each(REPORT_FORMATS)('matches the golden %s report', async (format) => {
    await expect(report(format, input)).toMatchFileSnapshot(`../../../test/golden/report.${format}`);
  });

  it('keeps repository text inert', () => {
    const hostile = { ...input, model: { ...model, unverified: ['<img src=x onerror=alert(1)> [a](javascript:1)'] } };
    expect(report('html', hostile)).not.toContain('<img src=x');
    expect(report('md', hostile)).not.toContain('[a](javascript');
  });

  it('embeds every diagram as an image', () => {
    const html = report('html', { ...input, commit: 'abc' });
    expect(html.match(/data:image\/svg\+xml;base64,/g)).toHaveLength(input.diagrams.length);
    expect(html).not.toContain('<pre>');
    expect(html).toContain('Commit: abc');
  });
});
