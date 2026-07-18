const { Pool } = require('pg');

// Pool de conexiones a PostgreSQL. Las credenciales llegan por variables
// de entorno (ver .env.example) para no exponer secretos en el código,
// y para que el mismo backend funcione igual en Docker Compose local,
// AWS RDS, Azure Database for PostgreSQL o Cloud SQL.
const pool = new Pool({
  host: process.env.DB_HOST || 'db',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  user: process.env.DB_USER || 'reporta_user',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'reporta_mty',
  max: parseInt(process.env.DB_POOL_MAX || '10', 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false
});

pool.on('error', (err) => {
  console.error('Error inesperado en el pool de PostgreSQL:', err.message);
});

async function query(text, params) {
  const start = Date.now();
  const res = await pool.query(text, params);
  const duration = Date.now() - start;
  if (process.env.LOG_QUERIES === 'true') {
    console.log('SQL ejecutado', { text, duration, rows: res.rowCount });
  }
  return res;
}

async function healthCheck() {
  await pool.query('SELECT 1');
  return true;
}

module.exports = { pool, query, healthCheck };
