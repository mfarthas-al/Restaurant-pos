import pg from 'pg';

/**
 * The application must connect as a role that row-level security applies to (doc 21 §0):
 * not a superuser, no BYPASSRLS, owns no tables (owners could switch RLS off),
 * cannot create roles and is a member of no other role (so it cannot SET ROLE to one).
 * Returns the problems found; an empty list means the role is safe.
 */
export async function appRoleProblems(client: pg.ClientBase): Promise<string[]> {
  const { rows } = await client.query<{
    name: string;
    superuser: boolean;
    bypass: boolean;
    createrole: boolean;
    owned: string[];
    member_of: string[];
  }>(`
    select r.rolname as name, r.rolsuper as superuser, r.rolbypassrls as bypass, r.rolcreaterole as createrole,
      coalesce((select array_agg(c.relname::text order by c.relname) from pg_class c
                where c.relowner = r.oid and c.relnamespace = 'public'::regnamespace), '{}') as owned,
      coalesce((select array_agg(g.rolname::text order by g.rolname) from pg_auth_members m
                join pg_roles g on g.oid = m.roleid where m.member = r.oid), '{}') as member_of
    from pg_roles r where r.rolname = current_user`);
  const r = rows[0];
  if (!r) return ['current role not found'];
  const problems: string[] = [];
  if (r.superuser) problems.push(`${r.name} is a superuser (row-level security does not apply)`);
  if (r.bypass) problems.push(`${r.name} has BYPASSRLS`);
  if (r.createrole) problems.push(`${r.name} can create roles`);
  if (r.owned.length)
    problems.push(`${r.name} owns tables (${r.owned.join(', ')}) and could switch RLS off`);
  if (r.member_of.length)
    problems.push(`${r.name} can switch to other roles (${r.member_of.join(', ')})`);
  return problems;
}

/** Connects with `url`, checks the role, and throws if it is not safe for the application. */
export async function assertSafeAppRole(url: string): Promise<void> {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5000 });
  await client.connect();
  try {
    const problems = await appRoleProblems(client);
    if (problems.length) {
      throw new Error(
        `Refusing to start: the database role is not safe for the application.\n- ${problems.join('\n- ')}`,
      );
    }
  } finally {
    await client.end();
  }
}
