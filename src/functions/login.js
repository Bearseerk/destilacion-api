const { app } = require('@azure/functions');
const bcrypt = require('bcryptjs');
const { sql, getPool } = require('../db');

app.http('login', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'login',
  handler: async (request, context) => {
    try {
      const body = await request.json();
      const { usuario, contrasena } = body || {};

      if (!usuario || !contrasena) {
        return { status: 400, jsonBody: { error: 'Faltan campos: usuario, contrasena' } };
      }

      const pool = await getPool();

      const result = await pool.request()
        .input('usuario', sql.NVarChar, usuario)
        .query('SELECT id, nombre, usuario, contrasena, ultimaRecetaId FROM Usuarios WHERE usuario = @usuario');

      if (result.recordset.length === 0) {
        return { status: 401, jsonBody: { error: 'Usuario o contraseña incorrectos' } };
      }

      const usuarioRow = result.recordset[0];
      const coincide = await bcrypt.compare(contrasena, usuarioRow.contrasena);

      if (!coincide) {
        return { status: 401, jsonBody: { error: 'Usuario o contraseña incorrectos' } };
      }

      return {
        status: 200,
        jsonBody: {
          user: {
            id: usuarioRow.id,
            nombre: usuarioRow.nombre,
            usuario: usuarioRow.usuario,
            ultimaRecetaId: usuarioRow.ultimaRecetaId,
          },
        },
      };
    } catch (err) {
      context.error(err);
      return { status: 500, jsonBody: { error: 'Error interno al iniciar sesión' } };
    }
  },
});
