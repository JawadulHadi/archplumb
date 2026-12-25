export class LoggerMiddleware {
  use(req: unknown, res: unknown, next: () => void): void {
    next();
  }
}
