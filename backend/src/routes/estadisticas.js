const express = require('express');
const router = express.Router();
const { query } = require('../db/pool');

// Estadísticas agregadas para el panel (estadisticas.html / dashboard.html).
// Aprovecha SQL (GROUP BY, agregaciones) algo que en Firestore es costoso/limitado.

router.get('/estadisticas/resumen', async (req, res) => {
  try {
    const porCategoria = await query(
      `SELECT categoria, COUNT(*)::int AS total
       FROM reportes GROUP BY categoria ORDER BY total DESC`
    );
    const porEstado = await query(
      `SELECT estado, COUNT(*)::int AS total
       FROM reportes GROUP BY estado ORDER BY total DESC`
    );
    const porMes = await query(
      `SELECT to_char(fecha_creacion, 'YYYY-MM') AS mes, COUNT(*)::int AS total
       FROM reportes
       GROUP BY mes ORDER BY mes DESC LIMIT 12`
    );

    res.json({
      por_categoria: porCategoria.rows,
      por_estado: porEstado.rows,
      por_mes: porMes.rows
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al calcular estadísticas' });
  }
});

module.exports = router;
