import { literal, type Session } from "./psql.ts";

export interface Relation {
  schema: string;
  name: string;
  kind: string;
  columns: { name: string; type: string; definition: string }[];
  pk: string[];
}
export interface Catalog {
  relations: Relation[];
  structure: string[];
  permissions: string[];
}

// Do not compare installation-local OIDs, physical paths, statistics or role password material.
export async function catalog(db: Session, schema?: string): Promise<Catalog> {
  const scope = schema ? "n.nspname=" + literal(schema) : "n.nspname !~ '^pg_' AND n.nspname <> 'information_schema'";
  const relations = `FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace`;
  const rows = await db.query(`SELECT json_build_object('schema',n.nspname,'name',c.relname,'kind',c.relkind,
    'columns',ARRAY(SELECT json_build_object('name',a.attname,'type',format_type(a.atttypid,a.atttypmod),
      'definition',json_build_array(a.attnotnull,a.attidentity,a.attgenerated,a.attcollation::regcollation::text,
        pg_get_expr(d.adbin,d.adrelid))::text)
      FROM pg_attribute a LEFT JOIN pg_attrdef d ON a.attrelid=d.adrelid AND d.adnum=a.attnum
      WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum),
    'pk',ARRAY(SELECT a.attname FROM pg_index i, unnest(i.indkey) WITH ORDINALITY k(num,pos), pg_attribute a
      WHERE i.indrelid=c.oid AND i.indisprimary AND a.attrelid=c.oid AND a.attnum=k.num AND k.pos<=i.indnkeyatts
      ORDER BY k.pos))
    ${relations} WHERE ${scope} AND c.relkind IN ('r','p','m','f','S') ORDER BY n.nspname,c.relname`);
  const structure = await db.query(`
    SELECT json_build_array('schema',nspname) FROM pg_namespace n WHERE ${scope}
    UNION ALL SELECT json_build_array('relation',nspname,relname,relkind,relpersistence,reloptions,
      pg_get_expr(relpartbound,c.oid),pg_get_partkeydef(c.oid),
      CASE WHEN relkind IN ('v','m') THEN pg_get_viewdef(c.oid) END)
      ${relations} WHERE ${scope}
    UNION ALL SELECT json_build_array('parent',nspname,relname,i.inhparent::regclass::text)
      ${relations} JOIN pg_inherits i ON i.inhrelid=c.oid WHERE ${scope}
    UNION ALL SELECT json_build_array('index',nspname,relname,pg_get_indexdef(c.oid),i.indisvalid,i.indisready)
      ${relations} JOIN pg_index i ON i.indexrelid=c.oid WHERE ${scope}
    UNION ALL SELECT json_build_array('constraint',nspname,x.conrelid::regclass::text,x.conname,
      pg_get_constraintdef(x.oid),x.convalidated) FROM pg_constraint x JOIN pg_namespace n ON n.oid=x.connamespace WHERE ${scope}
    UNION ALL SELECT json_build_array('sequence',nspname,relname,format_type(s.seqtypid,NULL),s.seqstart,
      s.seqincrement,s.seqmax,s.seqmin,s.seqcache,s.seqcycle)
      ${relations} JOIN pg_sequence s ON s.seqrelid=c.oid WHERE ${scope}
    UNION ALL SELECT json_build_array('trigger',nspname,relname,t.tgenabled,pg_get_triggerdef(t.oid))
      ${relations} JOIN pg_trigger t ON t.tgrelid=c.oid WHERE ${scope} AND NOT t.tgisinternal`);
  const permissions = await db.query(`
    SELECT json_build_array('schema',nspname,pg_get_userbyid(nspowner),nspacl) FROM pg_namespace n WHERE ${scope}
    UNION ALL SELECT json_build_array('relation',nspname,relname,pg_get_userbyid(relowner),relacl,relrowsecurity,relforcerowsecurity)
      ${relations} WHERE ${scope}
    UNION ALL SELECT json_build_array('column',nspname,relname,attname,attacl)
      ${relations} JOIN pg_attribute a ON a.attrelid=c.oid WHERE ${scope} AND attacl IS NOT NULL
    UNION ALL SELECT json_build_array('policy',nspname,relname,polname,polcmd,polpermissive,
      ARRAY(SELECT pg_get_userbyid(id) FROM unnest(polroles) id ORDER BY 1),pg_get_expr(polqual,c.oid),pg_get_expr(polwithcheck,c.oid))
      ${relations} JOIN pg_policy p ON p.polrelid=c.oid WHERE ${scope}
    UNION ALL SELECT json_build_array('routine',nspname,proname,pg_get_function_identity_arguments(p.oid),
      pg_get_userbyid(proowner),proacl,prosecdef) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE ${scope}
    UNION ALL SELECT json_build_array('default',nspname,pg_get_userbyid(defaclrole),defaclobjtype,defaclacl)
      FROM pg_default_acl LEFT JOIN pg_namespace n ON n.oid=defaclnamespace WHERE ${scope} OR defaclnamespace=0`);
  if (!schema) permissions.push(...await db.query(`
    SELECT json_build_array('role',rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,
      rolreplication,rolbypassrls,rolvaliduntil,rolconfig) FROM pg_roles
    UNION ALL SELECT json_build_array('membership',pg_get_userbyid(roleid),pg_get_userbyid(member),
      pg_get_userbyid(grantor),admin_option,inherit_option,set_option) FROM pg_auth_members
    UNION ALL SELECT json_build_array('database',pg_get_userbyid(datdba),datacl) FROM pg_database WHERE datname=current_database()`));
  return { relations: rows.map(row => JSON.parse(row)), structure: structure.sort(), permissions: permissions.sort() };
}
