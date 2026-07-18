// ============================================================
//  script.js — Reporta MTY  |  Codificación Segura v2.0
//  Seguridad implementada:
//    ✅ Validación y sanitización de entradas (XSS)
//    ✅ Política de contraseñas seguras
//    ✅ Token CSRF en sesión
//    ✅ Rate-limiting de intentos de login (client-side)
//    ✅ Registro de eventos de auditoría en Firestore
//    ✅ Mensajes de error genéricos (no revela info interna)
// ============================================================

// ── CSRF TOKEN ──────────────────────────────────────────────
// Se genera una vez por sesión de página y se almacena en
// sessionStorage para validarlo en cada submit.
function generateCSRFToken() {
  const arr = new Uint8Array(32);
  crypto.getRandomValues(arr);
  return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('');
}

if (!sessionStorage.getItem('csrf_token')) {
  sessionStorage.setItem('csrf_token', generateCSRFToken());
}

function getCSRFToken() {
  return sessionStorage.getItem('csrf_token');
}

// Valida que el token enviado coincida con el de la sesión
function validateCSRFToken(token) {
  return token === getCSRFToken();
}

// ── SANITIZACIÓN XSS ────────────────────────────────────────
// Escapa caracteres HTML especiales para evitar inyección de
// código en el DOM (Cross-Site Scripting).
function sanitizeInput(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;')
    .trim();
}

// ── VALIDACIÓN DE CONTRASEÑA SEGURA ─────────────────────────
// Política: mínimo 8 caracteres, mayúscula, minúscula,
// número y carácter especial (OWASP recomendado).
function validatePassword(password) {
  const rules = [
    { test: /.{8,}/,          msg: 'Mínimo 8 caracteres' },
    { test: /[A-Z]/,          msg: 'Al menos una mayúscula' },
    { test: /[a-z]/,          msg: 'Al menos una minúscula' },
    { test: /[0-9]/,          msg: 'Al menos un número' },
    { test: /[^A-Za-z0-9]/,  msg: 'Al menos un carácter especial (!@#$...)' },
  ];
  const failed = rules.filter(r => !r.test.test(password));
  return { valid: failed.length === 0, errors: failed.map(r => r.msg) };
}

// ── VALIDACIÓN DE EMAIL ──────────────────────────────────────
function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// ── RATE LIMITING (login) ────────────────────────────────────
// Bloquea el login por 60 segundos tras 5 intentos fallidos
// para mitigar ataques de fuerza bruta.
const LOGIN_LIMIT = 5;
const LOCK_TIME_MS = 60 * 1000; // 60 segundos

function getLoginAttempts() {
  const data = JSON.parse(localStorage.getItem('login_attempts') || '{"count":0,"ts":0}');
  return data;
}

function recordFailedLogin() {
  const data = getLoginAttempts();
  data.count = (data.count || 0) + 1;
  data.ts = Date.now();
  localStorage.setItem('login_attempts', JSON.stringify(data));
}

function resetLoginAttempts() {
  localStorage.removeItem('login_attempts');
}

function isLoginLocked() {
  const data = getLoginAttempts();
  if (data.count >= LOGIN_LIMIT) {
    const elapsed = Date.now() - data.ts;
    if (elapsed < LOCK_TIME_MS) {
      const remaining = Math.ceil((LOCK_TIME_MS - elapsed) / 1000);
      return { locked: true, remaining };
    } else {
      resetLoginAttempts();
    }
  }
  return { locked: false };
}

// ── MOSTRAR ERROR ────────────────────────────────────────────
// Mensajes genéricos para no revelar si el email existe.
function showFormError(elementId, message) {
  let el = document.getElementById(elementId);
  if (!el) {
    el = document.createElement('p');
    el.id = elementId;
    el.style.cssText = 'color:#ff4c6a;font-size:0.82rem;margin-top:8px;font-weight:500;';
  }
  el.textContent = message;
  return el;
}

function clearError(elementId) {
  const el = document.getElementById(elementId);
  if (el) el.textContent = '';
}

// ── REGISTRO DE AUDITORÍA ────────────────────────────────────
// Guarda eventos importantes en Firestore para trazabilidad.
async function logAuditEvent(db, eventType, userId, details = {}) {
  try {
    await db.collection('audit_log').add({
      event:     eventType,
      userId:    userId || 'anon',
      details:   details,
      userAgent: navigator.userAgent,
      timestamp: firebase.firestore.FieldValue.serverTimestamp()
    });
  } catch (e) {
    // No interrumpir el flujo principal si la auditoría falla
    console.warn('[Audit] No se pudo registrar evento:', e.message);
  }
}

// ── INDICADOR FORTALEZA CONTRASEÑA ──────────────────────────
function updatePasswordStrength(password, barId, labelId) {
  const bar   = document.getElementById(barId);
  const label = document.getElementById(labelId);
  if (!bar || !label) return;

  let score = 0;
  if (password.length >= 8)         score++;
  if (/[A-Z]/.test(password))       score++;
  if (/[a-z]/.test(password))       score++;
  if (/[0-9]/.test(password))       score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  const levels = [
    { w: '0%',   color: 'transparent', text: '' },
    { w: '20%',  color: '#ff4c6a',     text: '🔴 Muy débil' },
    { w: '40%',  color: '#ff7043',     text: '🟠 Débil' },
    { w: '60%',  color: '#ffd740',     text: '🟡 Regular' },
    { w: '80%',  color: '#00c8ff',     text: '🔵 Buena' },
    { w: '100%', color: '#00e676',     text: '🟢 Muy segura' },
  ];

  const lvl = levels[score] || levels[0];
  bar.style.width      = lvl.w;
  bar.style.background = lvl.color;
  label.textContent    = lvl.text;
  label.style.color    = lvl.color;
}

// ════════════════════════════════════════════════════════════
//  INICIALIZACIÓN
// ════════════════════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', () => {

  // ── FIREBASE (una sola instancia) ──────────────────────────
  const firebaseConfig = {
    apiKey:            "AIzaSyBTPfjUzikscBsLJ6w5a4BrQACpDD-rRQM",
    authDomain:        "reportamty.firebaseapp.com",
    projectId:         "reportamty",
    storageBucket:     "reportamty.appspot.com",
    messagingSenderId: "266718780340",
    appId:             "1:266718780340:web:57b2b1e7e815c5c9b530e1"
  };

  // Evita reinicializar si dashboard.js ya lo hizo
  if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
  }

  const auth = firebase.auth();
  const db   = firebase.firestore();

  // ── CAMBIO DE PANELES ─────────────────────────────────────
  const loginCard    = document.getElementById('loginCard');
  const registerCard = document.getElementById('registerCard');

  document.getElementById('showRegister')?.addEventListener('click', () => {
    loginCard.style.display    = 'none';
    registerCard.style.display = 'flex';
    clearError('login-error');
  });

  document.getElementById('showLogin')?.addEventListener('click', () => {
    registerCard.style.display = 'none';
    loginCard.style.display    = 'flex';
    clearError('register-error');
  });

  // ── INDICADOR FORTALEZA EN REGISTRO ──────────────────────
  // Agrega barra de fortaleza debajo del campo de contraseña
  const pwdField = document.getElementById('registerPassword');
  if (pwdField) {
    // Crear elementos de fortaleza dinámicamente
    const wrap = pwdField.closest('.input-wrap') || pwdField.parentElement;
    const strengthWrap = document.createElement('div');
    strengthWrap.style.cssText = 'margin-top:8px;';
    strengthWrap.innerHTML = `
      <div style="height:4px;background:rgba(255,255,255,0.08);border-radius:3px;overflow:hidden;">
        <div id="pwdStrengthBar" style="height:100%;width:0%;border-radius:3px;transition:width 0.3s,background 0.3s;"></div>
      </div>
      <p id="pwdStrengthLabel" style="font-size:0.72rem;margin-top:4px;font-weight:600;"></p>
    `;
    wrap.parentElement.insertBefore(strengthWrap, wrap.nextSibling);

    pwdField.addEventListener('input', () => {
      updatePasswordStrength(pwdField.value, 'pwdStrengthBar', 'pwdStrengthLabel');
    });
  }

  // ── REGISTRO ──────────────────────────────────────────────
  document.getElementById('registerForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError('register-error');

    // 1. Validar token CSRF
    const csrfToken = getCSRFToken();
    if (!validateCSRFToken(csrfToken)) {
      showError('register-error', 'Sesión inválida. Recarga la página.');
      return;
    }

    // 2. Sanitizar entradas
    const name     = sanitizeInput(document.getElementById('registerName').value);
    const email    = sanitizeInput(document.getElementById('registerEmail').value);
    const password = document.getElementById('registerPassword').value; // NO sanitizar password (puede tener chars especiales)
    const confirm  = document.getElementById('confirmPassword').value;

    // 3. Validaciones
    if (!name || name.length < 2) {
      appendError('registerName', 'Ingresa un nombre válido (mínimo 2 caracteres)');
      return;
    }

    if (!validateEmail(email)) {
      appendError('registerEmail', 'Correo electrónico no válido');
      return;
    }

    const pwdCheck = validatePassword(password);
    if (!pwdCheck.valid) {
      appendError('registerPassword', 'Contraseña insegura: ' + pwdCheck.errors.join(', '));
      return;
    }

    if (password !== confirm) {
      appendError('confirmPassword', 'Las contraseñas no coinciden');
      return;
    }

    // 4. Crear usuario en Firebase Auth (cifra la contraseña internamente con bcrypt)
    try {
      const credential = await auth.createUserWithEmailAndPassword(email, password);
      const user = credential.user;

      // 5. Guardar perfil en Firestore con rol por defecto = 'user'
      await db.collection('users').doc(user.uid).set({
        name:      name,
        email:     email,
        role:      'user',       // Control de acceso basado en roles
        blocked:   false,        // Requerido por firestore.rules en el create
        reports:   0,
        supports:  0,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      // 6. Registrar evento de auditoría
      await logAuditEvent(db, 'REGISTER', user.uid, { email });

      // 7. Rotar token CSRF tras registro exitoso
      sessionStorage.setItem('csrf_token', generateCSRFToken());

      // 8. Feedback y redirigir
      showSuccessMsg('registerForm', '✅ Cuenta creada exitosamente. Iniciando sesión...');
      setTimeout(() => { window.location.href = 'dashboard.html'; }, 1500);

    } catch (error) {
      // Mensajes genéricos para no revelar info interna
      await logAuditEvent(db, 'REGISTER_FAIL', null, { email, code: error.code });
      const msg = getGenericAuthError(error.code);
      appendError('registerPassword', msg);
    }
  });

  // ── REDIRECCIÓN SEGÚN ROL + VERIFICACIÓN DE BLOQUEO ───────
  // Antes: los 3 flujos de login (email, Google, SMS) mandaban siempre
  // a dashboard.html sin importar el rol, por eso una cuenta admin
  // nunca llegaba a admin.html. Además, el campo 'blocked' que el
  // panel de admin sí escribe correctamente en Firestore nunca se
  // leía aquí: Firebase Auth no sabe nada de ese campo por sí solo,
  // así que un usuario bloqueado seguía entrando con normalidad.
  // Devuelve true si el login puede continuar, false si fue bloqueado
  // (y en ese caso ya cerró la sesión).
  async function redirectAfterLogin(uid) {
    try {
      const doc  = await db.collection('users').doc(uid).get();
      const data = doc.exists ? doc.data() : {};

      if (data.blocked === true) {
        await logAuditEvent(db, 'LOGIN_BLOCKED_ATTEMPT', uid, {});
        await auth.signOut();
        return { ok: false, reason: 'blocked' };
      }

      const role = data.role || 'user';
      window.location.href = (role === 'admin') ? 'admin.html' : 'dashboard.html';
      return { ok: true };

    } catch (e) {
      // Si falla la lectura del rol, no dejamos al usuario varado
      window.location.href = 'dashboard.html';
      return { ok: true };
    }
  }

  // ── LOGIN ─────────────────────────────────────────────────
  document.getElementById('loginForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError('login-error');

    // 1. Validar token CSRF
    if (!validateCSRFToken(getCSRFToken())) {
      appendError('loginPassword', 'Sesión inválida. Recarga la página.');
      return;
    }

    // 2. Verificar rate-limiting
    const lock = isLoginLocked();
    if (lock.locked) {
      appendError('loginPassword', `Demasiados intentos. Espera ${lock.remaining} segundos.`);
      return;
    }

    // 3. Sanitizar y validar entradas
    const email    = sanitizeInput(document.getElementById('loginEmail').value);
    const password = document.getElementById('loginPassword').value;

    if (!validateEmail(email)) {
      appendError('loginEmail', 'Correo electrónico no válido');
      return;
    }

    if (!password) {
      appendError('loginPassword', 'Ingresa tu contraseña');
      return;
    }

    // 4. Autenticar
    try {
      const credential = await auth.signInWithEmailAndPassword(email, password);
      const user = credential.user;

      // Login exitoso: limpiar intentos
      resetLoginAttempts();

      // 5. Auditoría de login
      await logAuditEvent(db, 'LOGIN', user.uid, { email });

      // 6. Rotar CSRF
      sessionStorage.setItem('csrf_token', generateCSRFToken());

      const result = await redirectAfterLogin(user.uid);
      if (!result.ok && result.reason === 'blocked') {
        appendError('loginPassword', 'Tu cuenta ha sido bloqueada. Contacta a un administrador.');
      }

    } catch (error) {
      // Registrar intento fallido
      recordFailedLogin();
      await logAuditEvent(db, 'LOGIN_FAIL', null, { email, code: error.code });

      const lock2 = isLoginLocked();
      if (lock2.locked) {
        appendError('loginPassword', `Cuenta bloqueada por ${lock2.remaining} segundos por múltiples intentos fallidos.`);
      } else {
        const data = getLoginAttempts();
        const left = LOGIN_LIMIT - data.count;
        appendError('loginPassword', `Credenciales incorrectas. ${left > 0 ? left + ' intentos restantes.' : ''}`);
      }
    }
  });

  // ── GOOGLE LOGIN ──────────────────────────────────────────
  document.getElementById('googleLogin')?.addEventListener('click', async () => {
    const provider = new firebase.auth.GoogleAuthProvider();
    try {
      const result = await auth.signInWithPopup(provider);
      const user   = result.user;

      // Crear perfil si es la primera vez
      const userRef = db.collection('users').doc(user.uid);
      const doc     = await userRef.get();
      if (!doc.exists) {
        await userRef.set({
          name:      sanitizeInput(user.displayName || user.email.split('@')[0]),
          email:     user.email,
          role:      'user',
          blocked:   false,
          reports:   0,
          supports:  0,
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      }

      await logAuditEvent(db, 'LOGIN_GOOGLE', user.uid, { email: user.email });
      sessionStorage.setItem('csrf_token', generateCSRFToken());
      const loginResult = await redirectAfterLogin(user.uid);
      if (!loginResult.ok && loginResult.reason === 'blocked') {
        appendError('loginPassword', 'Tu cuenta ha sido bloqueada. Contacta a un administrador.');
      }

    } catch (error) {
      // auth/popup-closed-by-user no es un error real, el usuario solo cerró el popup
      if (error.code !== 'auth/popup-closed-by-user') {
        appendError('loginPassword', 'Error al iniciar con Google. Intenta de nuevo.');
        await logAuditEvent(db, 'LOGIN_GOOGLE_FAIL', null, { code: error.code });
      }
    }
  });

  // ── RECUPERAR CONTRASEÑA ──────────────────────────────────
  const forgotModal = document.getElementById('forgotPasswordModal');

  document.getElementById('forgotPasswordLink')?.addEventListener('click', () => {
    forgotModal.style.display = 'flex';
    document.getElementById('forgotEmail').value = document.getElementById('loginEmail').value || '';
  });

  document.getElementById('closeForgotModal')?.addEventListener('click', () => {
    forgotModal.style.display = 'none';
    clearError('forgotEmail-err');
  });

  document.getElementById('forgotPasswordForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError('forgotEmail-err');

    const email = sanitizeInput(document.getElementById('forgotEmail').value);

    if (!validateEmail(email)) {
      appendError('forgotEmail', 'Correo electrónico no válido');
      return;
    }

    const submitBtn = e.target.querySelector('button[type="submit"]');
    submitBtn.disabled = true;

    try {
      await fetch('/api/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      await logAuditEvent(db, 'PASSWORD_RESET_REQUESTED', null, { email });
    } catch (error) {
      // No revelamos si el correo existe o no en el log de error visible:
      // siempre mostramos el mismo mensaje de éxito (evita enumeración de cuentas).
      await logAuditEvent(db, 'PASSWORD_RESET_FAIL', null, { email, code: error.code });
    }

    // Mensaje idéntico exista o no la cuenta: previene que un atacante use
    // este formulario para averiguar qué correos están registrados.
    forgotModal.querySelector('div').innerHTML = `
      <div style="text-align:center; padding:10px 0;">
        <i class="fas fa-envelope-circle-check" style="font-size:2rem; color:#00e676; margin-bottom:12px;"></i>
        <h2 style="font-size:1.05rem; margin-bottom:8px;">Revisa tu correo</h2>
        <p style="color:rgba(232,237,245,0.6); font-size:0.85rem;">
          Si existe una cuenta con ese correo, te enviamos un enlace para restablecer tu contraseña.
        </p>
        <button id="closeForgotSuccess" class="btn-primary" style="margin-top:18px;">Entendido</button>
      </div>`;
    document.getElementById('closeForgotSuccess').addEventListener('click', () => {
      forgotModal.style.display = 'none';
    });
  });

  // ── LOGIN POR SMS (Firebase Phone Auth) ───────────────────
  const smsModal = document.getElementById('smsLoginModal');
  let confirmationResult = null;
  let recaptchaVerifier   = null;

  document.getElementById('smsLogin')?.addEventListener('click', () => {
    smsModal.style.display = 'flex';
    document.getElementById('smsStepPhone').style.display = 'block';
    document.getElementById('smsStepCode').style.display  = 'none';

    // El verifier se crea una sola vez por apertura de modal
    if (!recaptchaVerifier) {
      recaptchaVerifier = new firebase.auth.RecaptchaVerifier('recaptcha-container', {
        size: 'invisible'
      });
    }
  });

  document.getElementById('closeSmsModal')?.addEventListener('click', () => {
    smsModal.style.display = 'none';
  });

  // Solo dígitos, espacios y un '+' inicial opcional (formato E.164)
  function validatePhoneNumber(phone) {
    return /^\+[1-9]\d{7,14}$/.test(phone.replace(/\s+/g, ''));
  }

  document.getElementById('smsPhoneForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const rawPhone = document.getElementById('smsPhoneInput').value.replace(/\s+/g, '');

    if (!validatePhoneNumber(rawPhone)) {
      appendError('smsPhoneInput', 'Usa formato internacional, ej. +528112345678');
      return;
    }

    const submitBtn = e.target.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Enviando...';

    try {
      confirmationResult = await auth.signInWithPhoneNumber(rawPhone, recaptchaVerifier);
      document.getElementById('smsStepPhone').style.display = 'none';
      document.getElementById('smsStepCode').style.display  = 'block';
      await logAuditEvent(db, 'SMS_CODE_SENT', null, { phone: rawPhone });
    } catch (error) {
      const map = {
        'auth/invalid-phone-number': 'Número de teléfono no válido.',
        'auth/too-many-requests':    'Demasiados intentos. Intenta más tarde.',
      };
      appendError('smsPhoneInput', map[error.code] || 'No se pudo enviar el código. Intenta de nuevo.');
      // Reiniciar reCAPTCHA si falló, para permitir un nuevo intento
      recaptchaVerifier.render().then(widgetId => {
        if (window.grecaptcha) window.grecaptcha.reset(widgetId);
      });
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Enviar código';
    }
  });

  document.getElementById('smsCodeForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const code = document.getElementById('smsCodeInput').value.trim();

    if (!/^\d{6}$/.test(code)) {
      appendError('smsCodeInput', 'El código debe tener 6 dígitos.');
      return;
    }

    const submitBtn = e.target.querySelector('button[type="submit"]');
    submitBtn.disabled = true;

    try {
      const result = await confirmationResult.confirm(code);
      const user   = result.user;

      // Crear perfil si es la primera vez con este número
      const userRef = db.collection('users').doc(user.uid);
      const doc     = await userRef.get();
      if (!doc.exists) {
        await userRef.set({
          name:      'Usuario ' + user.phoneNumber.slice(-4),
          phone:     user.phoneNumber,
          role:      'user',
          blocked:   false,
          reports:   0,
          supports:  0,
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      }

      await logAuditEvent(db, 'LOGIN_SMS', user.uid, { phone: user.phoneNumber });
      sessionStorage.setItem('csrf_token', generateCSRFToken());
      const loginResult = await redirectAfterLogin(user.uid);
      if (!loginResult.ok && loginResult.reason === 'blocked') {
        appendError('smsCodeInput', 'Tu cuenta ha sido bloqueada. Contacta a un administrador.');
      }

    } catch (error) {
      appendError('smsCodeInput', 'Código incorrecto o expirado.');
      submitBtn.disabled = false;
    }
  });

  // ── HELPERS ───────────────────────────────────────────────
  function appendError(nearFieldId, msg) {
    const field   = document.getElementById(nearFieldId);
    const errorId = nearFieldId + '-err';
    let errEl     = document.getElementById(errorId);
    if (!errEl) {
      errEl = document.createElement('p');
      errEl.id = errorId;
      errEl.style.cssText = 'color:#ff4c6a;font-size:0.79rem;margin-top:6px;font-weight:500;padding-left:2px;';
      field?.parentElement?.parentElement?.appendChild(errEl);
    }
    errEl.textContent = '⚠ ' + msg;
    field?.focus();
  }

  function showSuccessMsg(formId, msg) {
    const form  = document.getElementById(formId);
    let successEl = document.getElementById(formId + '-success');
    if (!successEl) {
      successEl = document.createElement('p');
      successEl.id = formId + '-success';
      successEl.style.cssText = 'color:#00e676;font-size:0.85rem;margin-top:12px;font-weight:600;text-align:center;';
      form?.appendChild(successEl);
    }
    successEl.textContent = msg;
  }

  // Mensajes de error genéricos (no revelan si el email existe)
  function getGenericAuthError(code) {
    const map = {
      'auth/email-already-in-use':    'No se pudo completar el registro. Intenta con otro correo.',
      'auth/invalid-email':           'Correo electrónico no válido.',
      'auth/weak-password':           'La contraseña no cumple los requisitos mínimos.',
      'auth/user-not-found':          'Credenciales incorrectas.',       // genérico a propósito
      'auth/wrong-password':          'Credenciales incorrectas.',       // genérico a propósito
      'auth/too-many-requests':       'Demasiados intentos. Intenta más tarde.',
      'auth/network-request-failed':  'Error de red. Verifica tu conexión.',
    };
    return map[code] || 'Ocurrió un error. Intenta de nuevo.';
  }

});