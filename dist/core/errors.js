/** Exit codes are part of the public CLI contract; see README. */
export const EXIT = { ok: 0, drift: 1, usage: 2, config: 3, extract: 4 };
export class ArchplumbError extends Error {
    exitCode = EXIT.extract;
    constructor(message) {
        super(message);
        this.name = new.target.name;
    }
}
export class UsageError extends ArchplumbError {
    exitCode = EXIT.usage;
}
export class ConfigError extends ArchplumbError {
    exitCode = EXIT.config;
}
export class ExtractError extends ArchplumbError {
    exitCode = EXIT.extract;
}
/** The pinned TypeScript parser has not been installed yet. */
export class DependencyError extends ArchplumbError {
    exitCode = EXIT.config;
}
