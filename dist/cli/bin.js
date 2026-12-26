#!/usr/bin/env node
// Loading is deferred so a missing dependency prints instructions, not a stack trace.
try {
    const { main } = await import('./main.js');
    process.exitCode = main(process.argv.slice(2), {
        out: (line) => process.stdout.write(`${line}\n`),
        err: (line) => process.stderr.write(`${line}\n`),
        env: process.env,
    });
}
catch (error) {
    const { name, message, exitCode } = error;
    if (name !== 'DependencyError')
        throw error;
    process.stderr.write(`${message}\n`);
    process.exitCode = exitCode;
}
export {};
