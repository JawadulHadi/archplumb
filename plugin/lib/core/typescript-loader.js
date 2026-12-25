/**
 * The TypeScript compiler is the only runtime dependency. It is not bundled: the
 * user installs one pinned version outside any project. The build step points
 * every `import ts from 'typescript'` here.
 */
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DependencyError } from './errors.js';
export const TYPESCRIPT_VERSION = '5.9.3';
export const dependencyDir = () => join(process.env['ARCHPLUMB_HOME'] ?? join(homedir(), '.archplumb'), 'deps');
export function loadTypeScript(bases) {
    for (const base of bases) {
        try {
            const found = createRequire(base)('typescript');
            if (found.version.startsWith('5.'))
                return found;
        }
        catch {
            // Not installed at this location.
        }
    }
    throw new DependencyError(`TypeScript ${TYPESCRIPT_VERSION} is required. Install it once with:\n` +
        `  npm install --prefix "${dependencyDir()}" typescript@${TYPESCRIPT_VERSION} --ignore-scripts`);
}
// The installed copy first; the second base serves a development checkout.
export default loadTypeScript([join(dependencyDir(), 'package.json'), import.meta.url]);
