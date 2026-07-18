// backend/src/routes/email.js
// ──────────────────────────────────────────────────────────────────
//  Ruta: POST /api/reset-password
//  Genera el enlace de restablecimiento con Firebase Admin SDK y
//  lo envía en un correo HTML bonito usando Nodemailer.
//
//  INSTALACIÓN (en la carpeta backend/):
//    npm install nodemailer firebase-admin
//
//  VARIABLES DE ENTORNO (.env):
//    SMTP_HOST=smtp.gmail.com          (o smtp.sendgrid.net, etc.)
//    SMTP_PORT=587
//    SMTP_USER=tu-correo@gmail.com
//    SMTP_PASS=tu-contraseña-app       (App Password de Google, NO tu contraseña normal)
//    EMAIL_FROM="Reporta MTY <noreply@reportamty.com>"
//    FIREBASE_SERVICE_ACCOUNT_PATH=./serviceAccountKey.json
//    APP_URL=https://reportamty.firebaseapp.com
// ──────────────────────────────────────────────────────────────────

const express  = require('express');
const nodemailer = require('nodemailer');
const admin    = require('firebase-admin');
const path     = require('path');
const fs       = require('fs');

const router = express.Router();

// ── Inicializar Firebase Admin (perezoso, una sola vez) ────────────
// Antes esto se ejecutaba al cargar el archivo (con require() directo
// del serviceAccountKey.json), lo que TUMBABA TODO EL SERVIDOR si el
// archivo no existía — aunque nadie estuviera usando /api/reset-password.
// Ahora se intenta inicializar solo cuando de verdad llega una petición
// a esa ruta, y si falla, se responde con un error controlado en vez
// de crashear el proceso completo.
function inicializarFirebaseAdmin() {
  if (admin.apps.length) return true;

  const serviceAccountPath = path.join(__dirname, '..', '..', 'serviceAccountKey.json');

  if (!fs.existsSync(serviceAccountPath)) {
    console.warn(
      '[email] serviceAccountKey.json no encontrado — /api/reset-password ' +
      'no funcionará hasta que lo agregues (ver backend/serviceAccountKey.json.example).'
    );
    return false;
  }

  try {
    admin.initializeApp({
      credential: admin.credential.cert(require(serviceAccountPath)),
    });
    return true;
  } catch (err) {
    console.error('[email] Error inicializando Firebase Admin:', err.message);
    return false;
  }
}

// ── Transporter de Nodemailer ─────────────────────────────────────
const transporter = nodemailer.createTransport({
  host:   process.env.SMTP_HOST  || 'smtp.gmail.com',
  port:   parseInt(process.env.SMTP_PORT || '587'),
  secure: process.env.SMTP_PORT === '465',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

// ── Cargar template HTML ──────────────────────────────────────────
// Pon el archivo email-reset-password.html en backend/src/templates/
const TEMPLATE_PATH = path.join(__dirname, '../templates/email-reset-password.html');

function buildEmailHTML(resetLink, userEmail) {
  let html = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  html = html.replaceAll('%LINK%', resetLink);
  html = html.replaceAll('%EMAIL%', userEmail);
  return html;
}

// ── Ruta principal ────────────────────────────────────────────────
/**
 * POST /api/reset-password
 * Body: { email: "usuario@ejemplo.com" }
 *
 * Siempre responde 200 (evita enumeración de cuentas).
 */
router.post('/reset-password', async (req, res) => {
  const { email } = req.body;

  if (!email || typeof email !== 'string' || email.length > 254) {
    return res.status(400).json({ error: 'Correo inválido' });
  }

  if (!inicializarFirebaseAdmin()) {
    return res.status(503).json({
      error: 'Servicio de correo no configurado en este servidor (falta serviceAccountKey.json).'
    });
  }

  // Responder de inmediato — procesamos en background para evitar timing attacks
  res.json({ ok: true, message: 'Si existe una cuenta con ese correo, recibirás un enlace pronto.' });

  try {
    // 1. Generar enlace de restablecimiento desde Firebase Admin
    const actionCodeSettings = {
      url: `${process.env.APP_URL || 'https://reportamty.firebaseapp.com'}/index.html`,
      handleCodeInApp: false,
    };

    const resetLink = await admin.auth().generatePasswordResetLink(email, actionCodeSettings);

    // 2. Construir HTML del correo
    const htmlBody = buildEmailHTML(resetLink, email);

    // 3. Enviar correo
    await transporter.sendMail({
      from:    process.env.EMAIL_FROM || '"Reporta MTY" <noreply@reportamty.com>',
      to:      email,
      subject: '🔒 Restablece tu contraseña en Reporta MTY',
      html:    htmlBody,
      // Versión texto plano como fallback
      text: `Hola,\n\nRecibimos una solicitud para restablecer la contraseña de tu cuenta en Reporta MTY.\n\nEnlace de restablecimiento (válido por 1 hora):\n${resetLink}\n\nSi no solicitaste esto, ignora este mensaje.\n\n---\nAviso de Privacidad: ${process.env.APP_URL}/privacidad.html`,
    });

    console.log(`[reset-password] Correo enviado a ${email}`);

  } catch (err) {
    // auth/user-not-found → silencioso (evita enumeración)
    if (err.code !== 'auth/user-not-found') {
      console.error('[reset-password] Error:', err.code || err.message);
    }
  }
});

module.exports = router;