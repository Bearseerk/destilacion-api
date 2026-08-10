const { app } = require('@azure/functions');
const { sql, getPool } = require('../db');

app.http('lecturas', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'lecturas',
  handler: async (request, context) => {
    try {
      const pool = await getPool();

      const moduloIdRaw = request.query.get('moduloId');
      const deviceId = request.query.get('deviceId');
      const limiteRaw = request.query.get('limite');
      // desde/hasta: ISO datetime — para pedir un rango exacto (ej. un día
      // específico del historial) en vez de "las últimas N lecturas".
      // Se espera que el frontend ya calcule el rango en UTC correctamente
      // (medianoche a medianoche en la hora LOCAL del usuario, convertida).
      const desde = request.query.get('desde');
      const hasta = request.query.get('hasta');
      // Tope en 4000 — a 12s por lectura, un día completo son ~3600 puntos
      const limite = limiteRaw ? Math.min(parseInt(limiteRaw, 10) || 24, 4000) : 24;

      const req = pool.request().input('limite', sql.Int, limite);

      const condiciones = [];
      if (moduloIdRaw) {
        req.input('moduloId', sql.Int, parseInt(moduloIdRaw, 10));
        condiciones.push('moduloId = @moduloId');
      } else if (deviceId) {
        req.input('deviceId', sql.NVarChar, deviceId);
        condiciones.push('deviceId = @deviceId');
      }
      if (desde) {
        req.input('desde', sql.DateTime2, new Date(desde));
        condiciones.push('timestamp >= @desde');
      }
      if (hasta) {
        req.input('hasta', sql.DateTime2, new Date(hasta));
        condiciones.push('timestamp <= @hasta');
      }
      const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

      const result = await req.query(`
        SELECT TOP (@limite)
          id, deviceId, timestamp, ph, densidad, tempFermentador, tempRefrigerador, moduloId
        FROM LecturasSensores
        ${where}
        ORDER BY timestamp DESC
      `);

      // Se regresan en orden cronológico ascendente (más antiguo primero)
      // para que sea directo dibujarlas en la gráfica de izquierda a derecha.
      const lecturas = result.recordset.reverse();

      return { status: 200, jsonBody: { lecturas } };
    } catch (err) {
      context.error(err);
      return { status: 500, jsonBody: { error: 'Error al obtener lecturas' } };
    }
  },
});
