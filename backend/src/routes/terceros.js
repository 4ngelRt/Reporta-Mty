// backend/src/routes/terceros.js
// ──────────────────────────────────────────────────────────────────
//  Integraciones con API's de terceros (servicios externos que NO son
//  de Reporta MTY ni de Firebase). Cumple el rubro "API's a terceros"
//  de forma explícita y separada del "Web Services SOAP/REST" propio.
//
//  1. Geocodificación inversa — OpenStreetMap Nominatim
//     Convierte lat/lon de un reporte en una dirección legible
//     ("Av. Constitución 400, Monterrey, NL") para mostrarla en el
//     dashboard/admin en vez de solo coordenadas.
//     Docs: https://nominatim.org/release-docs/latest/api/Reverse/
//     No requiere API key. Uso gratuito con límites de tasa (1 req/seg
//     recomendado) — por eso NO se llama en bucles ni de forma masiva.
//
//  2. Clima — Open-Meteo
//     Da el clima actual en la ubicación de un reporte (útil, por
//     ejemplo, para reportes de "Fuga" o "Bache": el clima al momento
//     puede ser relevante para priorizar).
//     Docs: https://open-meteo.com/en/docs
//     Tampoco requiere API key.
// ──────────────────────────────────────────────────────────────────

const express = require('express');
const router = express.Router();

// User-Agent identificable es requerido por la política de uso de
// Nominatim (https://operations.osmfoundation.org/policies/nominatim/).
const NOMINATIM_USER_AGENT = 'ReportaMTY-App/1.0 (proyecto escolar; contacto@reportamty.example.com)';

function validarCoordenadas(lat, lon) {
  const la = Number(lat);
  const lo = Number(lon);
  if (Number.isNaN(la) || Number.isNaN(lo)) return null;
  if (la < -90 || la > 90 || lo < -180 || lo > 180) return null;
  return { la, lo };
}

// GET /api/geocodificar?lat=25.6866&lon=-100.3161
// → { direccion: "...", detalle: {...} }
router.get('/geocodificar', async (req, res) => {
  const coords = validarCoordenadas(req.query.lat, req.query.lon);
  if (!coords) {
    return res.status(400).json({ error: 'lat y lon son obligatorios y deben ser numéricos válidos' });
  }

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coords.la}&lon=${coords.lo}&zoom=18&addressdetails=1`;

    const respuesta = await fetch(url, {
      headers: { 'User-Agent': NOMINATIM_USER_AGENT }
    });

    if (!respuesta.ok) {
      throw new Error(`Nominatim respondió ${respuesta.status}`);
    }

    const datos = await respuesta.json();

    res.json({
      direccion: datos.display_name || 'Dirección no encontrada',
      detalle: datos.address || {},
      fuente: 'OpenStreetMap Nominatim'
    });
  } catch (err) {
    console.error('[terceros] Error geocodificando:', err.message);
    res.status(502).json({ error: 'No se pudo contactar el servicio de geocodificación' });
  }
});

// GET /api/clima?lat=25.6866&lon=-100.3161
// → { temperatura, condicion, viento, ... }
router.get('/clima', async (req, res) => {
  const coords = validarCoordenadas(req.query.lat, req.query.lon);
  if (!coords) {
    return res.status(400).json({ error: 'lat y lon son obligatorios y deben ser numéricos válidos' });
  }

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.la}&longitude=${coords.lo}&current_weather=true`;

    const respuesta = await fetch(url);

    if (!respuesta.ok) {
      throw new Error(`Open-Meteo respondió ${respuesta.status}`);
    }

    const datos = await respuesta.json();
    const actual = datos.current_weather || {};

    res.json({
      temperaturaC: actual.temperature ?? null,
      vientoKmH: actual.windspeed ?? null,
      horaObservacion: actual.time || null,
      fuente: 'Open-Meteo'
    });
  } catch (err) {
    console.error('[terceros] Error consultando clima:', err.message);
    res.status(502).json({ error: 'No se pudo contactar el servicio de clima' });
  }
});

module.exports = router;
