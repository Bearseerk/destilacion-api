const sql = require('mssql');

// Estos valores NO van escritos aquí — se configuran como Application
// Settings en el portal de Azure (Function App -> Configuration).
const config = {
  server: process.env.SQL_SERVER,       // ej: server-destilacion2.database.windows.net
  database: process.env.SQL_DATABASE,   // ej: server-destilacion
  user: process.env.SQL_USER,           // ej: admindestilacion
  password: process.env.SQL_PASSWORD,
  options: {
    encrypt: true,
    trustServerCertificate: false,
  },
  pool: { max: 5, min: 0, idleTimeoutMillis: 30000 },
};

let poolPromise;

// Reutiliza la misma conexión entre invocaciones "calientes" de la
// Function, en vez de abrir una conexión nueva cada vez (mucho más rápido).
function getPool() {
  if (!poolPromise) {
    poolPromise = sql.connect(config);
  }
  return poolPromise;
}

module.exports = { sql, getPool };
