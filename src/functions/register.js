const { app } = require('@azure/functions');
const bcrypt = require('bcryptjs');
const { sql, getPool } = require('../db');

app.http('register', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'register',
  handler: async (request, context) => {
    try {
      const body = await request.json();
      const { nombre, usuario, contrasena } = body || {};

      if (!nombre || !usuario || !contrasena) {
        return { status: 400, jsonBody: { error: 'Faltan campos: nombre, usuario, contrasena' } };
      }
      if (contrasena.length < 6) {
        return { status: 400, jsonBody: { error: 'La contraseña debe tener al menos 6 caracteres' } };
      }

      const pool = await getPool();

      const existe = await pool.request()
        .input('usuario', sql.NVarChar, usuario)
        .query('SELECT id FROM Usuarios WHERE usuario = @usuario');

      if (existe.recordset.length > 0) {
        return { status: 409, jsonBody: { error: 'Ese usuario ya está registrado' } };
      }

      const hash = await bcrypt.hash(contrasena, 10);

      const result = await pool.request()
        .input('nombre', sql.NVarChar, nombre)
        .input('usuario', sql.NVarChar, usuario)
        .input('contrasena', sql.NVarChar, hash)
        .query(`INSERT INTO Usuarios (nombre, usuario, contrasena)
                OUTPUT INSERTED.id, INSERTED.nombre, INSERTED.usuario
                VALUES (@nombre, @usuario, @contrasena)`);

      return { status: 201, jsonBody: { user: result.recordset[0] } };
    } catch (err) {
      context.error(err);
      return { status: 500, jsonBody: { error: 'Error interno al registrar' } };
    }
  },
});
