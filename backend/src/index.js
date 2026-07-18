require('dotenv').config();
const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const soap = require('soap');

const healthRoutes = require('./routes/health');
const reportesRoutes = require('./routes/reportes');
const estadisticasRoutes = require('./routes/estadisticas');
const emailRoutes = require('./routes/email');
const tercerosRoutes = require('./routes/terceros');
const reportaSoapService = require('./soap/reportaSoapService');

const app = express();
const PORT = process.env.PORT || 3000;

// Seguridad básica de cabeceras HTTP
app.use(helmet());

// CORS: permite que el frontend en Firebase Hosting llame a esta API
// (ej. https://reportamty.web.app o tu dominio propio).
const allowedOrigins = (process.env.CORS_ORIGINS || '*')
  .split(',')
  .map((o) => o.trim());
app.use(cors({
  origin: allowedOrigins.includes('*') ? true : allowedOrigins  
}));

app.use(express.json({ limit: '1mb' }));

// Rate limiting para mitigar abuso/DoS básico a nivel de aplicación
app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false
}));

// Rutas
app.use('/api', healthRoutes);
app.use('/api', reportesRoutes);
app.use('/api', estadisticasRoutes);
app.use('/api', emailRoutes);
app.use('/api', tercerosRoutes); // API's a terceros: geocodificación + clima

app.get('/', (req, res) => {
  res.json({
    service: 'Reporta MTY - API',
    instance: process.env.HOSTNAME || 'local',
    docs: '/api/health, /api/reportes, /api/estadisticas/resumen, /api/geocodificar, /api/clima',
    soap_wsdl: '/wsdl?wsdl'
  });
});

app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('Error no controlado:', err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

// `soap.listen` necesita el servidor HTTP crudo (no solo la app de
// Express) para poder interceptar peticiones SOAP en la ruta /wsdl,
// por eso guardamos la referencia que regresa app.listen(...).
const server = app.listen(PORT, () => {
  console.log(`Reporta MTY backend escuchando en el puerto ${PORT} (instancia ${process.env.HOSTNAME || 'local'})`);
});

// ── Servicio SOAP (Web Service SOAP, complementa la API REST) ──────
const wsdlXml = fs.readFileSync(path.join(__dirname, 'soap', 'reportaMTY.wsdl'), 'utf8');
soap.listen(server, '/wsdl', reportaSoapService, wsdlXml);
console.log(`Servicio SOAP disponible en /wsdl (WSDL: /wsdl?wsdl)`);

