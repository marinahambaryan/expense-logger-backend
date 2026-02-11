const { Pool } = require('pg');

function getPool() {
  if (process.env.DATABASE_URL) {
    return new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: true } : false,
    });
  }
  return new Pool({
    host: process.env.PG_HOST || 'localhost',
    port: Number(process.env.PG_PORT) || 5432,
    user: process.env.PG_USER || 'postgres',
    password: process.env.PG_PASSWORD || '',
    database: process.env.PG_DATABASE || 'expence_logger',
  });
}

const pool = getPool();

pool.on('error', (err) => {
  console.error('Unexpected DB pool error:', err);
});

async function query(text, params) {
  const start = Date.now();
  try {
    const res = await pool.query(text, params);
    const duration = Date.now() - start;
    if (process.env.NODE_ENV === 'development' && duration > 50) {
      console.log('Query took', duration, 'ms:', text.substring(0, 60));
    }
    return res;
  } catch (err) {
    console.error('DB query error:', { text: text.substring(0, 80), err: err.message });
    throw err;
  }
}

module.exports = { query, pool };
