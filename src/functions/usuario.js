const { app } = require('@azure/functions');
const { sql, getPool } = require('../db');

// Guarda cuál fue la última receta que el usuario seleccionó, directo en
// la tabla Usuarios (columna ultimaRecetaId) — sin depender de ningún
// sistema de módulos/vinculación.
app.http('usuario', {
  methods: ['PUT'],
  authLevel: 'anonymous',
  route: 'usuario',
  handler: async (request, context) => {
    try {
      const body = await request.json();
      const { usuarioId, ultimaRecetaId } = body || {};
      if (!usuarioId) {
        return { status: 400, jsonBody: { error: 'Falta usuarioId' } };
      }

      const pool = await getPool();
      await pool.request()
        .input('usuarioId', sql.Int, usuarioId)
        .input('ultimaRecetaId', sql.Int, ultimaRecetaId ?? null)
        .query('UPDATE Usuarios SET ultimaRecetaId = @ultimaRecetaId WHERE id = @usuarioId');

      return { status: 200, jsonBody: { ok: true } };
    } catch (err) {
      context.error(err);
      return { status: 500, jsonBody: { error: 'Error al guardar la última receta' } };
    }
  },
});
