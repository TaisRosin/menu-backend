const { Client } = require('pg');
const assert = require('node:assert/strict');

const quote = (value) => '"' + value.replaceAll('"', '""') + '"';

async function migrateOrderStatus(client, schema) {
  const table = quote(schema) + '."order"';
  await client.query('BEGIN');
  try {
    await client.query("SET LOCAL lock_timeout = '5s'");
    await client.query("SET LOCAL statement_timeout = '15s'");
    await client.query('LOCK TABLE ' + table + ' IN ACCESS EXCLUSIVE MODE');
    const { rows } = await client.query(
      "SELECT t.typname,n.nspname,e.enumlabel FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace JOIN pg_enum e ON e.enumtypid=t.oid WHERE t.oid=(SELECT atttypid FROM pg_attribute WHERE attrelid=to_regclass($1) AND attname='status') ORDER BY e.enumsortorder",
      [table],
    );
    const old = rows.find((row) => row.enumlabel === 'DELIVERY');
    if (!old) {
      assert.ok(
        rows.some((row) => row.enumlabel === 'DELIVERED'),
        'Enum de status incompatível',
      );
      await client.query('COMMIT');
      return { changed: false };
    }
    assert.ok(
      !rows.some((row) => row.enumlabel === 'DELIVERED'),
      'Enum contém ambos os valores; revisar antes de migrar',
    );
    const before = (
      await client.query('SELECT * FROM ' + table + ' ORDER BY id')
    ).rows;
    await client.query(
      'ALTER TYPE ' +
        quote(old.nspname) +
        '.' +
        quote(old.typname) +
        " RENAME VALUE 'DELIVERY' TO 'DELIVERED'",
    );
    const after = (
      await client.query('SELECT * FROM ' + table + ' ORDER BY id')
    ).rows;
    assert.deepEqual(
      after,
      before.map((row) => ({
        ...row,
        status: row.status === 'DELIVERY' ? 'DELIVERED' : row.status,
      })),
    );
    await client.query('COMMIT');
    return {
      changed: true,
      preservedOrders: before.length,
      convertedOrders: before.filter((row) => row.status === 'DELIVERY').length,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

module.exports = { migrateOrderStatus };

if (require.main === module) {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 12000,
  });
  (async () => {
    try {
      if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL ausente');
      await client.connect();
      console.log(
        await migrateOrderStatus(
          client,
          process.env.DATABSE_SCHEMA || 'public',
        ),
      );
    } catch (error) {
      console.error(
        'Migração não concluída; transação revertida. Código:',
        error.code || error.name,
      );
      process.exitCode = 1;
    } finally {
      await client.end();
    }
  })();
}
