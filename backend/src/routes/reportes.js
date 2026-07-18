const express = require('express');
const router = express.Router();
const { query } = require('../db/pool');

// API REST de reportes ciudadanos, respaldada por PostgreSQL.
// Esta tabla es independiente de Firestore: aquí se guardan los mismos
// reportes pero en una base relacional, para cumplir con el requisito
// de "servidor de base de datos" propio y permitir consultas analíticas
// (estadísticas, filtros, joins) más eficientes que en Firestore.

// Listar reportes (con filtros opcionales)
router.get('/reportes', async (req, res) => {
  try {
    const { categoria, estado, limite = 50 } = req.query;
    const condiciones = [];
    const valores = [];

    if (categoria) {
      valores.push(categoria);
      condiciones.push(`categoria = $${valores.length}`);
    }
    if (estado) {
      valores.push(estado);
      condiciones.push(`estado = $${valores.length}`);
    }

    const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
    valores.push(Math.min(parseInt(limite, 10) || 50, 200));

    const sql = `
      SELECT id, titulo, descripcion, categoria, estado,
             latitud, longitud, usuario_id, fecha_creacion
      FROM reportes
      ${where}
      ORDER BY fecha_creacion DESC
      LIMIT $${valores.length}
    `;

    const { rows } = await query(sql, valores);
    res.json({ total: rows.length, reportes: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al consultar reportes' });
  }
});

// Crear un reporte nuevo
router.post('/reportes', async (req, res) => {
  try {
    const { titulo, descripcion, categoria, latitud, longitud, usuario_id } = req.body;

    if (!titulo || !categoria) {
      return res.status(400).json({ error: 'titulo y categoria son obligatorios' });
    }

    const { rows } = await query(
      `INSERT INTO reportes (titulo, descripcion, categoria, estado, latitud, longitud, usuario_id)
       VALUES ($1, $2, $3, 'pendiente', $4, $5, $6)
       RETURNING id, titulo, categoria, estado, fecha_creacion`,
      [titulo, descripcion || null, categoria, latitud || null, longitud || null, usuario_id || null]
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al crear el reporte' });
  }
});

// Actualizar el estado de un reporte (ej. admin lo marca "resuelto")
router.patch('/reportes/:id/estado', async (req, res) => {
  try {
    const { id } = req.params;
    const { estado } = req.body;
    const estadosValidos = ['pendiente', 'en_proceso', 'resuelto', 'rechazado'];

    if (!estadosValidos.includes(estado)) {
      return res.status(400).json({ error: `estado debe ser uno de: ${estadosValidos.join(', ')}` });
    }

    const { rows } = await query(
      `UPDATE reportes SET estado = $1 WHERE id = $2 RETURNING id, estado`,
      [estado, id]
    );

    if (!rows.length) return res.status(404).json({ error: 'Reporte no encontrado' });
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al actualizar el reporte' });
  }
});

module.exports = router;
