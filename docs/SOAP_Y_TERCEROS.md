# Servicio SOAP y APIs de terceros — Reporta MTY

Este documento cubre dos rubros de la rúbrica que se agregaron al backend
existente sin tocar el frontend (Firebase) ni las demás funcionalidades:

1. **Web Service SOAP** (complementa la API REST ya existente)
2. **API's a terceros** (dos integraciones externas reales)

---

## 1. Servicio SOAP

### ¿Por qué junto al REST y no en vez de?

La API REST (`/api/reportes`, `/api/estadisticas/*`) sigue igual — la usa el
frontend. El servicio SOAP es una **segunda forma de exponer los mismos
datos** (misma base PostgreSQL), pensado para cumplir el rubro de forma
explícita, tal como se pediría integrar con un sistema legado empresarial
que solo hable SOAP.

### Archivos

| Archivo | Qué contiene |
|---|---|
| `backend/src/soap/reportaMTY.wsdl` | El **contrato** (WSDL): qué operaciones existen, qué reciben y qué devuelven |
| `backend/src/soap/reportaSoapService.js` | La **implementación**: el código que realmente consulta PostgreSQL |
| `backend/src/index.js` | Monta el servicio con `soap.listen(server, '/wsdl', ...)` sobre el mismo servidor HTTP que Express |

### Operaciones expuestas

| Operación | Entrada | Salida |
|---|---|---|
| `ObtenerReportePorId` | `id` (int) | datos completos del reporte |
| `ContarReportesPorEstado` | `estado` (string: pendiente/en_proceso/resuelto/rechazado) | `total` (int) |
| `ObtenerResumenGeneral` | (ninguna) | totales + desglose por categoría (JSON embebido) |

### Cómo probarlo

**Opción A — SOAP-UI (recomendada para la entrega, tiene interfaz gráfica):**
1. Descarga SOAP-UI (gratis): https://www.soapui.org/downloads/soapui/
2. "New SOAP Project" → en WSDL pega: `http://localhost:3000/wsdl?wsdl`
3. Importa automáticamente las 3 operaciones, doble clic en cualquiera y "Run".

**Opción B — curl (sin instalar nada):**
```bash
curl -X POST http://localhost:3000/wsdl \
  -H "Content-Type: text/xml; charset=utf-8" \
  -H 'SOAPAction: "urn:reportamty-soap#ObtenerResumenGeneral"' \
  -d '<?xml version="1.0" encoding="UTF-8"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:tns="urn:reportamty-soap">
  <soap:Body>
    <tns:ObtenerResumenGeneral/>
  </soap:Body>
</soap:Envelope>'
```

Para `ObtenerReportePorId`:
```bash
curl -X POST http://localhost:3000/wsdl \
  -H "Content-Type: text/xml; charset=utf-8" \
  -H 'SOAPAction: "urn:reportamty-soap#ObtenerReportePorId"' \
  -d '<?xml version="1.0" encoding="UTF-8"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:tns="urn:reportamty-soap">
  <soap:Body>
    <tns:ObtenerReportePorId><id>1</id></tns:ObtenerReportePorId>
  </soap:Body>
</soap:Envelope>'
```

El WSDL en sí (para revisarlo o mostrarlo en tu documentación/exposición):
```
http://localhost:3000/wsdl?wsdl
```

---

## 2. API's a terceros

Dos servicios **externos reales**, sin necesidad de API key (ideal para
demo), que enriquecen la información de un reporte:

| API | Qué hace | Endpoint propio | Requiere key |
|---|---|---|---|
| **OpenStreetMap Nominatim** | Geocodificación inversa: convierte lat/lon en una dirección legible | `GET /api/geocodificar?lat=..&lon=..` | No |
| **Open-Meteo** | Clima actual en la ubicación del reporte | `GET /api/clima?lat=..&lon=..` | No |

### Ejemplo de uso

```bash
curl "http://localhost:3000/api/geocodificar?lat=25.6866&lon=-100.3161"
# → { "direccion": "...", "detalle": {...}, "fuente": "OpenStreetMap Nominatim" }

curl "http://localhost:3000/api/clima?lat=25.6866&lon=-100.3161"
# → { "temperaturaC": 28.4, "vientoKmH": 12.1, "horaObservacion": "...", "fuente": "Open-Meteo" }
```

### Dónde usarlas en el frontend (sugerencia, no implementado aún)

En `admin.html` o `dashboard.js`, al mostrar el detalle de un reporte, se
podría llamar a `/api/geocodificar?lat=...&lon=...` con las coordenadas del
reporte y mostrar la dirección en vez de (o junto a) las coordenadas crudas.
Si quieres que lo conecte directamente a la tabla de reportes del admin,
dime y lo agrego.

### Notas de buenas prácticas ya aplicadas

- **User-Agent identificable** en las llamadas a Nominatim (su política de
  uso lo exige: https://operations.osmfoundation.org/policies/nominatim/).
- **Validación de coordenadas** antes de llamar a la API externa (evita
  llamadas innecesarias con datos basura).
- **Manejo de errores**: si el servicio externo falla o no responde, se
  regresa un `502` controlado en vez de tumbar el servidor.
- Ninguna requiere API key — no hay secretos que exponer ni configurar.

---

## Instalación

Ya se agregó `"soap": "^1.1.4"` a `backend/package.json`. Solo falta:

```bash
cd backend
npm install
```

(Las APIs de terceros usan `fetch` nativo de Node 20+, no se necesita
ninguna librería adicional para ellas.)
