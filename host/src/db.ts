// Structural subset of a host-supplied PostgreSQL pool or transaction.
export type Database = {
  query(sql: string, values?: unknown[]): Promise<{ rows: any[] }>;
};
export type Pool = Database & {
  connect(): Promise<Database & { release(): void }>;
};

export async function transaction<T>(pool: Pool, work: (db: Database) => Promise<T>): Promise<T> {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const result = await work(db);
    await db.query("COMMIT");
    return result;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}
