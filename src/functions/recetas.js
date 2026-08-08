const { app } = require('@azure/functions');
const { sql, getPool } = require('../db');

app.http('recetas', {
  methods: ['GET', 'POST'],
  authLevel: 'anonymous',
  route: 'recetas',
  handler: async (request, context) => {
    const pool = await getPool();

    // ── Listar recetas: las globales + las del usuario que pidió ──
    if (request.method === 'GET') {
      const usuarioIdRaw = request.query.get('usuarioId');
      const usuarioId = usuarioIdRaw ? parseInt(usuarioIdRaw, 10) : null;
      try {
        const result = await pool.request()
          .input('usuarioId', sql.Int, usuarioId)
          .query(`SELECT id, nombre, descripcion, esGlobal, usuarioId,
                          tempMinFermentador, tempMaxFermentador,
                          tempMinRefrigerador, tempMaxRefrigerador,
                          phMin, phMax, densidadInicial, densidadFinal
                   FROM Recetas
                   WHERE esGlobal = 1 OR usuarioId = @usuarioId
                   ORDER BY esGlobal DESC, nombre ASC`);
        return { status: 200, jsonBody: { recetas: result.recordset } };
      } catch (err) {
        context.error(err);
        return { status: 500, jsonBody: { error: 'Error al obtener recetas' } };
      }
    }

    // ── Crear una receta personalizada, ligada al usuario ──
    if (request.method === 'POST') {
      try {
        const body = await request.json();
        const {
          usuarioId, nombre,
          tempMinFermentador, tempMaxFermentador,
          tempMinRefrigerador, tempMaxRefrigerador,
          phMin, phMax, densidadInicial, densidadFinal,
        } = body || {};

        if (!usuarioId || !nombre) {
          return { status: 400, jsonBody: { error: 'Faltan campos: usuarioId, nombre' } };
        }

        const result = await pool.request()
          .input('usuarioId', sql.Int, usuarioId)
          .input('nombre', sql.NVarChar, nombre)
          .input('tempMinFermentador', sql.Float, tempMinFermentador ?? null)
          .input('tempMaxFermentador', sql.Float, tempMaxFermentador ?? null)
          .input('tempMinRefrigerador', sql.Float, tempMinRefrigerador ?? null)
          .input('tempMaxRefrigerador', sql.Float, tempMaxRefrigerador ?? null)
          .input('phMin', sql.Float, phMin ?? null)
          .input('phMax', sql.Float, phMax ?? null)
          .input('densidadInicial', sql.Float, densidadInicial ?? null)
          .input('densidadFinal', sql.Float, densidadFinal ?? null)
          .query(`INSERT INTO Recetas
                    (nombre, esGlobal, usuarioId, tempMinFermentador, tempMaxFermentador,
                     tempMinRefrigerador, tempMaxRefrigerador, phMin, phMax, densidadInicial, densidadFinal)
                  OUTPUT INSERTED.*
                  VALUES
                    (@nombre, 0, @usuarioId, @tempMinFermentador, @tempMaxFermentador,
                     @tempMinRefrigerador, @tempMaxRefrigerador, @phMin, @phMax, @densidadInicial, @densidadFinal)`);

        return { status: 201, jsonBody: { receta: result.recordset[0] } };
      } catch (err) {
        context.error(err);
        return { status: 500, jsonBody: { error: 'Error al crear la receta' } };
      }
    }

    return { status: 405, jsonBody: { error: 'Método no permitido' } };
  },
});
