const { app } = require('@azure/functions');
const { sql, getPool } = require('../db');

// Esta función NO se llama por HTTP — se dispara automáticamente cada
// vez que llega un mensaje nuevo al IoT Hub (usa su endpoint compatible
// con Event Hub por debajo).
app.eventHub('ingestaTelemetria', {
  connection: 'IOT_HUB_EVENTHUB_CONNECTION', // nombre del Application Setting (se configura en el portal)
  eventHubName: process.env.IOT_HUB_EVENTHUB_NAME || 'destilacion-hub',
  cardinality: 'many',
  handler: async (messages, context) => {
    const lista = Array.isArray(messages) ? messages : [messages];

    for (const msg of lista) {
      try {
        const datos = typeof msg === 'string' ? JSON.parse(msg) : msg;
        const { deviceId, moduleKey, temp_interna, temp_externa, densidad, ph } = datos;

        const pool = await getPool();

        // Si el mensaje trae moduleKey, buscamos a qué módulo (y por lo
        // tanto a qué usuario) pertenece. Si no lo trae (como el ESP32
        // actual, que todavía no lo manda), se guarda sin módulo asignado.
        let moduloId = null;
        if (moduleKey) {
          const modResult = await pool.request()
            .input('moduleKey', sql.NVarChar, moduleKey)
            .query('SELECT id FROM Modulos WHERE moduleKey = @moduleKey');
          if (modResult.recordset.length > 0) {
            moduloId = modResult.recordset[0].id;
          }
        }

        await pool.request()
          .input('deviceId', sql.NVarChar, deviceId || 'desconocido')
          .input('ph', sql.Float, ph ?? null)
          .input('densidad', sql.Float, densidad ?? null)
          .input('tempFermentador', sql.Float, temp_interna ?? null)
          .input('tempRefrigerador', sql.Float, temp_externa ?? null)
          .input('moduloId', sql.Int, moduloId)
          .query(`INSERT INTO LecturasSensores
                    (deviceId, ph, densidad, tempFermentador, tempRefrigerador, moduloId)
                  VALUES
                    (@deviceId, @ph, @densidad, @tempFermentador, @tempRefrigerador, @moduloId)`);

        context.log(`Lectura guardada: ${deviceId} (ph=${ph}, densidad=${densidad})`);
      } catch (err) {
        context.error('Error procesando mensaje de IoT Hub:', err);
      }
    }
  },
});
