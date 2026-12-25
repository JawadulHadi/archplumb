import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ConfigError } from './errors.js';
import { readText, resolveInside } from './fs.js';
const DEFAULT_IGNORE = [
    '**/*.d.ts',
    '**/*.{spec,test,e2e-spec}.*',
    '**/{test,tests,__tests__,__mocks__,fixtures,examples}/**',
    '*.config.*',
];
/** JSON only: a TS/JS config would mean executing code from the analysed repository. */
const CANDIDATE = 'archplumb.config.json';
const text = (v) => typeof v === 'string' && v.length > 0;
const texts = (v) => Array.isArray(v) && v.every(text);
const whole = (min, max) => (v) => Number.isInteger(v) && v >= min && v <= max;
const object = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/** Mirrors config.schema.json, which editors use. */
const FIELDS = {
    $schema: text,
    sourceRoots: (v) => texts(v) && v.length > 0,
    ignore: texts,
    sql: texts,
    moduleDepth: whole(1, 5),
    outDir: text,
    reportDir: text,
    drift: object,
};
const DRIFT_FIELDS = { threshold: whole(0, Number.MAX_SAFE_INTEGER), baseline: text };
function problems(raw, fields, prefix = '') {
    if (!object(raw))
        return [`${prefix || 'config'} must be an object`];
    return Object.entries(raw).flatMap(([key, value]) => {
        if (!Object.hasOwn(fields, key))
            return [`unknown key "${prefix}${key}"`];
        return fields[key]?.(value) ? [] : [`invalid value for "${prefix}${key}"`];
    });
}
/** `{a,b}` alternation is expanded before glob matching. */
export function expandBraces(glob) {
    const match = /\{([^{}]*)\}/.exec(glob);
    if (!match)
        return [glob];
    return match[1]
        .split(',')
        .flatMap((part) => expandBraces(glob.slice(0, match.index) + part + glob.slice(match.index + match[0].length)));
}
export function loadConfig(rootDir, explicit) {
    const root = resolve(rootDir);
    if (!existsSync(root))
        throw new ConfigError(`Repository path does not exist: ${rootDir}`);
    const file = explicit ?? (existsSync(join(root, CANDIDATE)) ? CANDIDATE : undefined);
    let raw = {};
    if (file) {
        const path = resolve(root, file);
        if (!existsSync(path))
            throw new ConfigError(`Config file not found: ${file}`);
        try {
            raw = JSON.parse(readText(path));
        }
        catch (error) {
            throw new ConfigError(`Cannot parse ${file}: ${error.message}`);
        }
    }
    const errors = problems(raw, FIELDS);
    const nested = raw?.drift;
    if (object(nested))
        errors.push(...problems(nested, DRIFT_FIELDS, 'drift.'));
    if (errors.length)
        throw new ConfigError(`Invalid ${file}: ${errors.join('; ')}`);
    const user = raw;
    const config = {
        root,
        sourceRoots: user.sourceRoots ?? [existsSync(join(root, 'src')) ? 'src' : '.'],
        ignore: [...DEFAULT_IGNORE, ...(user.ignore ?? [])].flatMap(expandBraces),
        sql: (user.sql ?? ['**/*.sql']).flatMap(expandBraces),
        moduleDepth: user.moduleDepth ?? 1,
        outDir: user.outDir ?? 'docs/architecture',
        reportDir: user.reportDir ?? 'reports',
        drift: { threshold: 0, baseline: 'archplumb.baseline.json', ...user.drift },
    };
    for (const path of [...config.sourceRoots, config.outDir, config.reportDir, config.drift.baseline])
        resolveInside(root, path);
    return config;
}
