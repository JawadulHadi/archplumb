import { describe, expect, it } from 'vitest';
import { repo, SHOP } from '../../../test/helpers.js';
import { loadConfig, snapshot, type ArchModel, type Table } from '../../core/index.js';
import { extract } from '../index.js';

const run = (files: Record<string, string>): ArchModel => extract(loadConfig(repo(files)));
const table = (model: ArchModel, id: string): Table => model.tables.find((t) => t.id === id) as Table;
const columns = (t: Table): string[] => t.columns.map((c) => c.name);

describe('fixture repository', () => {
  const model = extract(loadConfig(SHOP));
  const endpoint = (id: string) => model.endpoints.find((e) => e.id === id);

  it('is deterministic and matches the golden model', async () => {
    expect(snapshot(extract(loadConfig(SHOP)))).toBe(snapshot(model));
    await expect(snapshot(model)).toMatchFileSnapshot('../../../test/golden/model.json');
  });

  it('wraps handlers in global, class and method stages', () => {
    expect(endpoint('POST /api/orders')).toMatchObject({
      guards: ['AuthGuard'],
      middleware: ['LoggerMiddleware'],
      pipes: ['ValidationPipe'],
    });
  });

  it('follows the call chain across services', () => {
    expect(endpoint('POST /api/orders')?.steps.map((s) => `${s.to}.${s.label}`)).toEqual([
      'OrdersService.create',
      'UsersService.assertActive',
      'DB Profile.findById',
      'DB Order.save',
      'External HTTP.post',
      'Queue emails.add',
    ]);
  });

  it('applies Express mount prefixes', () => {
    expect(endpoint('POST /billing/invoices')?.middleware).toEqual(['requireAuth']);
  });

  it('records inherited TypeORM columns and typed join columns', () => {
    const orders = table(model, 'typeorm:orders');
    expect(columns(orders)).toEqual(['id', 'created_at', 'status', 'total', 'user_id']);
    expect(orders.columns.at(-1)).toMatchObject({ type: 'uuid', fk: true, nullable: false });
  });

  it('replays SQL migrations', () => {
    const orders = table(model, 'sql:orders');
    expect(columns(orders)).toEqual(['id', 'status', 'user_id', 'created_at', 'total']);
    expect(orders.relations).toEqual([{ to: 'users', kind: 'many-to-one', column: 'user_id', onDelete: 'CASCADE' }]);
  });

  it('separates Mongoose references from embedding', () => {
    expect(table(model, 'mongoose:Profile').relations.map((r) => `${r.kind}:${r.to}`)).toEqual([
      'embedded:Address',
      'reference:Avatar',
    ]);
  });

  it('reads Prisma relations and mapped names', () => {
    expect(table(model, 'prisma:Line').relations[0]).toMatchObject({ to: 'invoices', column: 'invoice_id' });
    expect(table(model, 'prisma:invoices').relations).toEqual([{ to: 'Tag', kind: 'many-to-many' }]);
  });
});

describe('SQL statements', () => {
  it('handles renames, drops, alters and literals containing semicolons', () => {
    const model = run({
      'db/V2__b.sql': `
        ALTER TABLE a RENAME TO b;
        ALTER TABLE b RENAME COLUMN x TO y;
        ALTER TABLE b ALTER COLUMN y TYPE bigint, ALTER COLUMN y SET NOT NULL;
        ALTER TABLE b ADD CONSTRAINT u UNIQUE (y);
        ALTER TABLE b ADD COLUMN z int REFERENCES c (id);
        ALTER TABLE b DROP COLUMN z;
        DROP TABLE IF EXISTS c CASCADE;
        ALTER TABLE ghost ADD q int;`,
      'db/V10__c.sql': 'CREATE UNIQUE INDEX i ON b (y);',
      'db/V1__a.sql': `/* c; */ CREATE TABLE a (x int DEFAULT ';', k int, PRIMARY KEY (k));
        CREATE TABLE c (id int primary key);
        CREATE FUNCTION f() RETURNS void AS $$ CREATE TABLE no (x int); $$ LANGUAGE sql;`,
      'db/down.sql': 'DROP TABLE b;',
    });
    expect(model.tables.map((t) => t.id)).toEqual(['sql:b']);
    expect(columns(table(model, 'sql:b'))).toEqual(['y', 'k']);
    expect(table(model, 'sql:b').columns[0]).toMatchObject({ type: 'bigint', nullable: false, unique: true });
    expect(model.unverified[0]).toContain('no CREATE TABLE');
  });
});

describe('SQL dialects', () => {
  it('reads SQL Server batches, and ignores ownership changes and attached partitions', () => {
    const model = run({
      'db/s.sql': `CREATE TABLE [dbo].[Album]
(
  [AlbumId] INT NOT NULL,
  [Title] NVARCHAR(160) NOT NULL,
  CONSTRAINT [PK_Album] PRIMARY KEY CLUSTERED ([AlbumId])
)
GO
CREATE TABLE [dbo].[Track] ([Id] INT, [AlbumId] INT)
go
ALTER TABLE [dbo].[Track] ADD CONSTRAINT [FK_T] FOREIGN KEY ([AlbumId]) REFERENCES [dbo].[Album] ([AlbumId]) ON DELETE NO ACTION
GO
ALTER TABLE some_view OWNER TO postgres;
CREATE TABLE p_2024 (id int);
ALTER TABLE ONLY Track ATTACH PARTITION p_2024 FOR VALUES FROM (1) TO (2);
ALTER TABLE p_2024 ADD CONSTRAINT f FOREIGN KEY (Id) REFERENCES Album (AlbumId);`,
    });
    expect(model.tables.map((t) => t.name)).toEqual(['Album', 'Track']);
    expect(table(model, 'sql:Album').columns[0]).toMatchObject({ name: 'AlbumId', pk: true });
    expect(table(model, 'sql:Track').relations.map((r) => `${r.column}>${r.to}`)).toEqual([
      'AlbumId>Album',
      'Id>Album',
    ]);
    expect(model.unverified).toEqual([]);
  });

  it('calls a foreign key one-to-one only when it identifies a single row', () => {
    const model = run({
      'db/s.sql': `CREATE TABLE a (id int PRIMARY KEY);
CREATE TABLE b (id int PRIMARY KEY);
CREATE TABLE link (a_id int REFERENCES a, b_id int REFERENCES b, PRIMARY KEY (a_id, b_id));
CREATE TABLE later (a_id int REFERENCES a, b_id int REFERENCES b);
CREATE UNIQUE INDEX ux ON later (a_id);`,
      'prisma/schema.prisma': `model A {
  id Int @id
  links Link[]
}
model Link {
  aId Int
  n   Int
  a   A   @relation(fields: [aId], references: [id])
  @@id([aId, n])
}`,
    });
    const kinds = (id: string) => table(model, id).relations.map((r) => r.kind);
    expect(kinds('sql:link')).toEqual(['many-to-one', 'many-to-one']);
    expect(kinds('sql:later')).toEqual(['one-to-one', 'many-to-one']);
    expect(kinds('prisma:Link')).toEqual(['many-to-one']);
  });
});

describe('TypeScript and NestJS edges', () => {
  it('reports what it cannot confirm', () => {
    const model = run({
      'src/a.ts': `import x from './missing'; export const load = (n: string) => import(n);
        export interface I { a: string } export type T = 'a'; export enum E { A } export function f(a?: number): void {}`,
      'src/b.controller.ts': `const P = 'p'; @Controller(P) export class B { @Version('2') @Get() g() {} }`,
    });
    expect(model.unverified.join('\n')).toMatch(/computed specifier[\s\S]*computed controller path|not resolved/);
    expect(model.files[0]?.symbols.map((s) => s.kind)).toEqual(['enum', 'interface', 'type', 'function', 'function']);
  });

  it('resolves custom tokens, app-wide guards, helpers, events and Prisma calls', () => {
    const model = run({
      'src/m.ts': `@Global() @Module({ providers: [{ provide: 'STORE', useClass: Store }, { provide: APP_GUARD, useClass: ApiGuard }, { provide: 'V', useValue: 1 }] })
        export class M {}`,
      'src/s.ts': `export class Store { constructor(private prisma: PrismaService, private events: EventEmitter2) {}
        save() { this.prisma.$transaction([]); this.prisma.user.create({}); this.events.emit('x'); fetch('u'); this.again(); }
        again() { this.save(); } }`,
      'src/c.ts': `@Controller({ path: 'c' }) export class C { @Inject('STORE') private store: IStore; @Post() add() { this.helper(); } private helper() { this.store.save(); } }`,
      'src/main.ts': `app.useGlobalGuards(new G()); app.useGlobalInterceptors(new L()); consumer.apply(Mw).forRoutes({ path: 'c', method: RequestMethod.ALL });`,
    });
    const [endpoint] = model.endpoints;
    expect(endpoint).toMatchObject({ guards: ['ApiGuard', 'G'], interceptors: ['L'], middleware: ['Mw'] });
    expect(endpoint?.steps.map((s) => s.to)).toEqual([
      'Store',
      'Database',
      'Database',
      'DB user',
      'Event bus',
      'External HTTP',
    ]);
    expect(model.nestModules[0]).toMatchObject({ global: true, providers: ['ApiGuard', 'Store', 'V'] });
  });

  it('disambiguates duplicate routes and traces inline Express handlers', () => {
    const model = run({
      'src/r.ts': `import { svc } from './svc'; const app = express(); app.get('/x', () => { svc.go(); axios.get('u'); }); app.get('/x', svc.other);`,
      'src/svc.ts': 'export const svc = { go() {}, other() {} };',
    });
    expect(model.endpoints.map((e) => e.id)).toEqual(['GET /x', 'GET /x #2']);
    expect(model.endpoints[0]?.steps.map((s) => s.kind)).toEqual(['call', 'external']);
  });

  it('binds middleware by exact path and method, honouring exclude', () => {
    const model = run({
      'src/c.ts': `@Controller('a') export class A { @Get() list() {} @Post() add() {} @Get(':slug') one() {} @Delete(':slug') del() {} @Get('x/y') deep() {} }`,
      'src/m.ts': `consumer.apply(Auth).forRoutes({ path: 'a', method: RequestMethod.POST }, { path: 'a/:id', method: RequestMethod.DELETE });
        consumer.apply(Log).exclude({ path: 'a', method: RequestMethod.ALL }).forRoutes('a/*');`,
    });
    expect(Object.fromEntries(model.endpoints.map((e) => [e.id, e.middleware]))).toEqual({
      'GET /a': [],
      'POST /a': ['Auth'],
      'GET /a/:slug': ['Log'],
      'DELETE /a/:slug': ['Auth', 'Log'],
      'GET /a/x/y': ['Log'],
    });
  });
});
