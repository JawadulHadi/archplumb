/** Exit codes are part of the public CLI contract; see README. */
export const EXIT = { ok: 0, drift: 1, usage: 2, config: 3, extract: 4 } as const;

export class ArchplumbError extends Error {
  readonly exitCode: number = EXIT.extract;
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class UsageError extends ArchplumbError {
  override readonly exitCode = EXIT.usage;
}

export class ConfigError extends ArchplumbError {
  override readonly exitCode = EXIT.config;
}

export class ExtractError extends ArchplumbError {
  override readonly exitCode = EXIT.extract;
}

/** The pinned TypeScript parser has not been installed yet. */
export class DependencyError extends ArchplumbError {
  override readonly exitCode = EXIT.config;
}
