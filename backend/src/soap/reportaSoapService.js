// backend/src/soap/reportaSoapService.js
// ──────────────────────────────────────────────────────────────────
//  Implementación del servicio SOAP de Reporta MTY.
//
//  Cada método de este objeto corresponde 1:1 a una <operation> del
//  WSDL (reportaMTY.wsdl). El paquete `soap` npm mapea automáticamente
//  <Service><Port><Operacion> a la función correspondiente aquí abajo.
//
//  Usa el MISMO pool de PostgreSQL que la API REST (../db/pool.js),
//  para dejar claro que es la misma fuente de datos expuesta con dos
//  protocolos distintos (REST y SOAP), no un sistema paralelo.
// ──────────────────────────────────────────────────────────────────

const { query } = require('../db/pool');

const reportaSoapService = {
  ReportaMTY_Service: {
    ReportaMTY_Port: {

      // ── Operación 1: ObtenerReportePorId ────────────────────────
      // Input:  { id: 5 }
      // Output: { id, titulo, descripcion, categoria, estado,
      //           latitud, longitud, fechaCreacion }
      ObtenerReportePorId: async function (args, callback) {
        try {
          const id = parseInt(args.id, 10);

          if (!Number.isInteger(id)) {
            return callback({
              id: 0, titulo: '', descripcion: 'ID inválido', categoria: '',
              estado: '', latitud: 0, longitud: 0, fechaCreacion: ''
            });
          }

          const { rows } = await query(
            `SELECT id, titulo, descripcion, categoria, estado,
                    latitud, longitud, fecha_creacion
             FROM reportes WHERE id = $1`,
            [id]
          );

          if (!rows.length) {
            return callback({
              id: 0, titulo: '', descripcion: 'No encontrado', categoria: '',
              estado: '', latitud: 0, longitud: 0, fechaCreacion: ''
            });
          }

          const r = rows[0];
          callback({
            id: r.id,
            titulo: r.titulo || '',
            descripcion: r.descripcion || '',
            categoria: r.categoria || '',
            estado: r.estado || '',
            latitud: r.latitud !== null ? Number(r.latitud) : 0,
            longitud: r.longitud !== null ? Number(r.longitud) : 0,
            fechaCreacion: r.fecha_creacion ? r.fecha_creacion.toISOString() : ''
          });
        } catch (err) {
          console.error('[SOAP] ObtenerReportePorId error:', err.message);
          callback({
            id: 0, titulo: '', descripcion: 'Error interno', categoria: '',
            estado: '', latitud: 0, longitud: 0, fechaCreacion: ''
          });
        }
      },

      // ── Operación 2: ContarReportesPorEstado ────────────────────
      // Input:  { estado: 'pendiente' }
      // Output: { estado, total }
      ContarReportesPorEstado: async function (args, callback) {
        try {
          const estadosValidos = ['pendiente', 'en_proceso', 'resuelto', 'rechazado'];
          const estado = String(args.estado || '').toLowerCase();

          if (!estadosValidos.includes(estado)) {
            return callback({ estado, total: 0 });
          }

          const { rows } = await query(
            `SELECT COUNT(*)::int AS total FROM reportes WHERE estado = $1`,
            [estado]
          );

          callback({ estado, total: rows[0].total });
        } catch (err) {
          console.error('[SOAP] ContarReportesPorEstado error:', err.message);
          callback({ estado: args.estado || '', total: 0 });
        }
      },

      // ── Operación 3: ObtenerResumenGeneral ──────────────────────
      // Sin parámetros de entrada.
      // Output: { totalReportes, totalPendientes, totalResueltos,
      //           resumenPorCategoriaJSON }
      //
      // El desglose por categoría se manda como un string JSON en vez
      // de un array SOAP anidado: mantiene el WSDL simple sin perder
      // la información (práctica común cuando el estilo es rpc/encoded
      // y no se quiere modelar tipos complejos anidados en XSD).
      ObtenerResumenGeneral: async function (args, callback) {
        try {
          const totales = await query(`SELECT COUNT(*)::int AS total FROM reportes`);
          const pendientes = await query(
            `SELECT COUNT(*)::int AS total FROM reportes WHERE estado = 'pendiente'`
          );
          const resueltos = await query(
            `SELECT COUNT(*)::int AS total FROM reportes WHERE estado = 'resuelto'`
          );
          const porCategoria = await query(
            `SELECT categoria, COUNT(*)::int AS total
             FROM reportes GROUP BY categoria ORDER BY total DESC`
          );

          callback({
            totalReportes: totales.rows[0].total,
            totalPendientes: pendientes.rows[0].total,
            totalResueltos: resueltos.rows[0].total,
            resumenPorCategoriaJSON: JSON.stringify(porCategoria.rows)
          });
        } catch (err) {
          console.error('[SOAP] ObtenerResumenGeneral error:', err.message);
          callback({
            totalReportes: 0, totalPendientes: 0, totalResueltos: 0,
            resumenPorCategoriaJSON: '[]'
          });
        }
      }

    }
  }
};

module.exports = reportaSoapService;
