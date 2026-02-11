/**
 * Initialize the database: create expenses table and indexes.
 * Usage: npm run db:init
 * Requires .env with DATABASE_URL or PG_* variables.
 */
const path = require('path');
const fs = require('fs');

// Load .env from backend root (so it works regardless of cwd)
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { pool } = require('../src/db');

const schemaPath = path.join(__dirname, '../src/schema.sql');
const sql = fs.readFileSync(schemaPath, 'utf8');

async function init() {
  try {
    await pool.query(sql);
    console.log('Database initialized successfully.');
  } catch (err) {
    const code = err.code || (err.cause && err.cause.code);
    const msg = err.message || (err.cause && err.cause.message) || err.toString();
    console.error('Database init failed:', msg);
    if (code) console.error('Error code:', code);
    if (process.env.DATABASE_URL) {
      console.error('Using DATABASE_URL.');
    } else {
      console.error('Using PG_* env (PG_HOST=%s, PG_DATABASE=%s).', process.env.PG_HOST || 'localhost', process.env.PG_DATABASE || 'expence_logger');
    }
    if (code === 'ECONNREFUSED') {
      console.error('\nPostgreSQL is not running or not reachable. Start PostgreSQL, then:');
      console.error('  1. Create the database: createdb expence_logger');
      console.error('  2. Copy .env.example to .env and set your connection (e.g. DATABASE_URL or PG_*).');
      console.error('  3. Run: npm run db:init');
    }
    process.exit(1);
  } finally {
    await pool.end();
  }
}

init();
