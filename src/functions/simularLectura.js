const { app, output } = require('@azure/functions');
const { sql, getPool } = require('../db');

const signalROutput = output.generic({
  type: 'signalR',
  name: 'signalRMessages',
  hubName: 'destilacion',
  connectionStringSetting: 'AzureSignalRConnectionString',
});

// Endpoint de prueba: inserta una lectura (real o inventada) en la BD y
// la empuja por SignalR al instante — sirve para probar el "en vivo" de
// verdad sin depender de que el ESP32 ya esté mandando datos.
// Llamar por POST a /api/simularLectura (puede ir vacío el body, o con
// valores propios: {"ph": 4.3, "densidad": 1.02, ...}).
app.http('simularLectura', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'simularLectura',
  extraOutputs: [signalROutput],
  handler: async (request, context) => {
    try {
      const body = await request.json().catch(() => ({}));
      const deviceId = body.deviceId || 'esp32-destilacion';
      const ph = body.ph ?? +(4.0 + Math.random() * 0.6).toFixed(2);
      const densidad = body.densidad ?? +(1.012 + Math.random() * 0.038).toFixed(3);
      const tempFermentador = body.tempFermentador ?? +(18 + Math.random() * 4).toFixed(2);
      const tempRefrigerador = body.tempRefrigerador ?? +(14 + Math.random() * 4).toFixed(2);

      const pool = await getPool();
      await pool.request()
        .input('deviceId', sql.NVarChar, deviceId)
        .input('ph', sql.Float, ph)
        .input('densidad', sql.Float, densidad)
        .input('tempFermentador', sql.Float, tempFermentador)
        .input('tempRefrigerador', sql.Float, tempRefrigerador)
        .query(`INSERT INTO LecturasSensores (deviceId, ph, densidad, tempFermentador, tempRefrigerador)
                VALUES (@deviceId, @ph, @densidad, @tempFermentador, @tempRefrigerador)`);

      const lectura = {
        deviceId, ph, densidad, tempFermentador, tempRefrigerador,
        timestamp: new Date().toISOString(),
      };

      context.extraOutputs.set(signalROutput, {
        target: 'nuevaLectura',
        arguments: [lectura],
      });

      return { status: 200, jsonBody: { ok: true, lectura } };
    } catch (err) {
      context.error(err);
      return { status: 500, jsonBody: { error: 'Error al simular lectura' } };
    }
  },
});
