const { app } = require('@azure/functions');
const { sql, getPool } = require('../db');

app.http('modulos', {
  methods: ['GET', 'POST', 'PUT'],
  authLevel: 'anonymous',
  route: 'modulos',
  handler: async (request, context) => {
    const pool = await getPool();

    // ── Listar los módulos que ya tiene vinculados este usuario ──
    if (request.method === 'GET') {
      const usuarioIdRaw = request.query.get('usuarioId');
      const usuarioId = usuarioIdRaw ? parseInt(usuarioIdRaw, 10) : null;
      if (!usuarioId) return { status: 400, jsonBody: { error: 'Falta usuarioId' } };

      try {
        const result = await pool.request()
          .input('usuarioId', sql.Int, usuarioId)
          .query(`SELECT um.id AS usuarioModuloId, m.id AS moduloId, m.moduleKey, m.nombre, m.descripcion, um.apodo, um.ultimaRecetaId
                  FROM UsuarioModulos um
                  JOIN Modulos m ON m.id = um.moduloId
                  WHERE um.usuarioId = @usuarioId
                  ORDER BY um.id ASC`);
        return { status: 200, jsonBody: { modulos: result.recordset } };
      } catch (err) {
        context.error(err);
        return { status: 500, jsonBody: { error: 'Error al obtener módulos' } };
      }
    }

    // ── Vincular un módulo existente (por su key) a este usuario ──
    if (request.method === 'POST') {
      try {
        const body = await request.json();
        const { usuarioId, moduleKey, apodo } = body || {};
        if (!usuarioId || !moduleKey) {
          return { status: 400, jsonBody: { error: 'Faltan campos: usuarioId, moduleKey' } };
        }

        const modResult = await pool.request()
          .input('moduleKey', sql.NVarChar, moduleKey)
          .query('SELECT id, nombre, descripcion FROM Modulos WHERE moduleKey = @moduleKey');

        if (modResult.recordset.length === 0) {
          return { status: 404, jsonBody: { error: 'No existe ningún módulo con esa key' } };
        }

        const modulo = modResult.recordset[0];

        const yaVinculado = await pool.request()
          .input('usuarioId', sql.Int, usuarioId)
          .input('moduloId', sql.Int, modulo.id)
          .query('SELECT id FROM UsuarioModulos WHERE usuarioId = @usuarioId AND moduloId = @moduloId');

        if (yaVinculado.recordset.length > 0) {
          return { status: 409, jsonBody: { error: 'Ya tienes vinculado este módulo' } };
        }

        const apodoFinal = apodo && apodo.trim() ? apodo.trim() : (modulo.nombre || moduleKey);

        const insertResult = await pool.request()
          .input('usuarioId', sql.Int, usuarioId)
          .input('moduloId', sql.Int, modulo.id)
          .input('apodo', sql.NVarChar, apodoFinal)
          .query(`INSERT INTO UsuarioModulos (usuarioId, moduloId, apodo)
                  OUTPUT INSERTED.id AS usuarioModuloId
                  VALUES (@usuarioId, @moduloId, @apodo)`);

        return {
          status: 201,
          jsonBody: {
            usuarioModuloId: insertResult.recordset[0].usuarioModuloId,
            moduloId: modulo.id,
            moduleKey,
            nombre: modulo.nombre,
            descripcion: modulo.descripcion,
            apodo: apodoFinal,
          },
        };
      } catch (err) {
        context.error(err);
        return { status: 500, jsonBody: { error: 'Error al vincular módulo' } };
      }
    }

    // ── Renombrar el apodo y/o guardar la última receta seleccionada ──
    if (request.method === 'PUT') {
      try {
        const body = await request.json();
        const { usuarioModuloId, apodo, recetaId } = body || {};
        if (!usuarioModuloId || (apodo === undefined && recetaId === undefined)) {
          return { status: 400, jsonBody: { error: 'Falta usuarioModuloId y (apodo o recetaId)' } };
        }

        const req = pool.request().input('usuarioModuloId', sql.Int, usuarioModuloId);
        const sets = [];

        if (apodo !== undefined && apodo.trim()) {
          req.input('apodo', sql.NVarChar, apodo.trim());
          sets.push('apodo = @apodo');
        }
        if (recetaId !== undefined) {
          req.input('recetaId', sql.Int, recetaId);
          sets.push('ultimaRecetaId = @recetaId');
        }
        if (sets.length === 0) {
          return { status: 400, jsonBody: { error: 'Nada que actualizar' } };
        }

        await req.query(`UPDATE UsuarioModulos SET ${sets.join(', ')} WHERE id = @usuarioModuloId`);

        return { status: 200, jsonBody: { ok: true } };
      } catch (err) {
        context.error(err);
        return { status: 500, jsonBody: { error: 'Error al actualizar módulo' } };
      }
    }

    return { status: 405, jsonBody: { error: 'Método no permitido' } };
  },
});
