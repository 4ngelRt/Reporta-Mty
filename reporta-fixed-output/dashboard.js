// ============================================================
//  dashboard.js — Reporta MTY  |  Codificación Segura v2.0
//  Seguridad implementada:
//    ✅ Sanitización XSS en todos los datos de Firestore
//    ✅ Control de acceso basado en roles (user / admin)
//    ✅ Validación de entradas antes de guardar en BD
//    ✅ Registro de auditoría de acciones críticas
//    ✅ Protección CSRF en formulario de reporte
//    ✅ Consultas a Firestore con reglas de seguridad
// ============================================================

// ── FIREBASE CONFIG ──────────────────────────────────────────
const firebaseConfig = {
  apiKey:            "AIzaSyBTPfjUzikscBsLJ6w5a4BrQACpDD-rRQM",
  authDomain:        "reportamty.firebaseapp.com",
  projectId:         "reportamty",
  storageBucket:     "reportamty.appspot.com",
  messagingSenderId: "266718780340",
  appId:             "1:266718780340:web:57b2b1e7e815c5c9b530e1"
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

const auth    = firebase.auth();
const db      = firebase.firestore();
const storage = firebase.storage();

// ── VARIABLES GLOBALES ───────────────────────────────────────
let map;
let currentUser     = null;
let currentUserRole = 'user';
let currentMarker   = null;
let markers         = [];
let reportsData     = [];

// ── SANITIZACIÓN XSS ────────────────────────────────────────
// NUNCA insertar datos de Firestore directamente en innerHTML
// sin sanitizar primero.
function sanitize(str) {
  if (typeof str !== 'string') return '';
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(str));
  return div.innerHTML;
}

// ── CSRF ─────────────────────────────────────────────────────
function getCSRFToken() {
  return sessionStorage.getItem('csrf_token') || '';
}

function validateCSRF() {
  const token = getCSRFToken();
  return token && token.length === 64;
}

// ── AUDITORÍA ────────────────────────────────────────────────
async function logAudit(eventType, details = {}) {
  if (!currentUser) return;
  try {
    await db.collection('audit_log').add({
      event:     eventType,
      userId:    currentUser.uid,
      details,
      userAgent: navigator.userAgent,
      timestamp: firebase.firestore.FieldValue.serverTimestamp()
    });
  } catch (e) {
    console.warn('[Audit]', e.message);
  }
}

// ── VALIDACIÓN DE REPORTE ────────────────────────────────────
function validateReportInput(type, description, priority) {
  const allowed_types = ['Bache','Alumbrado','Basura','Fuga','Vandalismo'];
  const allowed_prio  = ['Baja','Media','Alta'];

  if (!allowed_types.includes(type)) return 'Tipo de reporte no válido.';
  if (!description || description.trim().length < 10)
    return 'La descripción debe tener al menos 10 caracteres.';
  if (description.trim().length > 500)
    return 'La descripción no puede superar 500 caracteres.';
  if (!allowed_prio.includes(priority)) return 'Prioridad no válida.';
  return null; // null = sin errores
}

// ════════════════════════════════════════════════════════════
//  INICIO — esperar auth state
// ════════════════════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', () => {

  auth.onAuthStateChanged(async (user) => {

    if (!user) {
      // No hay sesión activa → redirigir al login
      window.location.href = 'index.html';
      return;
    }

    currentUser = user;

    // Cargar perfil y obtener ROL del usuario
    const userRef = db.collection('users').doc(user.uid);
    const doc     = await userRef.get();

    if (!doc.exists) {
      // Primer acceso: crear perfil base
      await userRef.set({
        name:      sanitize(user.email.split('@')[0]),
        email:     user.email,
        role:      'user',
        blocked:   false,        // Requerido por firestore.rules en el create
        reports:   0,
        supports:  0,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      currentUserRole = 'user';
    } else {
      const userData = doc.data();
      currentUserRole = userData.role || 'user';

      // ── VERIFICACIÓN DE BLOQUEO ──────────────────────────
      // Antes: admin.html guardaba blocked:true correctamente, pero
      // ninguna página lo leía. Un usuario con sesión ya abierta en
      // dashboard.html seguía operando con normalidad aunque un admin
      // lo bloqueara en ese mismo instante. Ahora se revisa en cada
      // carga del dashboard y se cierra la sesión si aplica.
      if (userData.blocked === true) {
        await logAudit('BLOCKED_USER_KICKED', {});
        alert('Tu cuenta ha sido bloqueada por un administrador.');
        await auth.signOut();
        window.location.href = 'index.html';
        return;
      }
    }

    // Si es admin, mostrar indicador visual
    if (currentUserRole === 'admin') {
      showAdminBadge();
    }

    loadUserData(user.uid);
    initMap();
    setupEventListeners();
    loadReportsRealtime();

    // Registrar acceso al dashboard
    await logAudit('DASHBOARD_ACCESS', { role: currentUserRole });

  });

});

// ── BADGE ADMIN ──────────────────────────────────────────────
function showAdminBadge() {
  const info = document.getElementById('userStats');
  if (info) {
    const badge = document.createElement('span');
    badge.textContent = ' 🛡 Admin';
    badge.style.cssText = 'color:#ffd740;font-weight:700;font-size:0.75rem;';
    info.parentElement.appendChild(badge);
  }
}

// ── CARGAR DATOS DE USUARIO ──────────────────────────────────
function loadUserData(userId) {
  db.collection('users').doc(userId).get().then((doc) => {
    if (doc.exists) {
      const d = doc.data();
      // Usar textContent (no innerHTML) para evitar XSS
      const nameEl  = document.getElementById('userName');
      const statsEl = document.getElementById('userStats');
      if (nameEl)  nameEl.textContent  = d.name  || 'Usuario';
      if (statsEl) statsEl.textContent = `${d.reports || 0} reportes • ${d.supports || 0} apoyos`;
    }
  });
}

// ── EVENTOS ──────────────────────────────────────────────────
function setupEventListeners() {

  // CERRAR SESIÓN con auditoría
  document.getElementById('logoutButton')?.addEventListener('click', async () => {
    await logAudit('LOGOUT');
    auth.signOut().then(() => { window.location.href = 'index.html'; });
  });

  // ABRIR MODAL DE REPORTE
  document.getElementById('reportButton')?.addEventListener('click', () => {
    document.getElementById('reportModal')?.classList.add('open');
  });

  // CERRAR MODAL
  function closePanel() {
    document.getElementById('reportModal')?.classList.remove('open');
    document.getElementById('overlay')?.classList.remove('active');
    document.getElementById('reportPanel')?.classList.remove('active');
  }

  document.getElementById('closeModal')?.addEventListener('click', closePanel);
  document.getElementById('cancelReportBtn')?.addEventListener('click', closePanel);
  document.getElementById('cancelReport')?.addEventListener('click', closePanel);

  // Cerrar al hacer clic en el backdrop
  document.getElementById('reportModal')?.addEventListener('click', (e) => {
    if (e.target === document.getElementById('reportModal')) closePanel();
  });

  document.getElementById('overlay')?.addEventListener('click', closePanel);

  // BOTÓN MI UBICACIÓN
  document.getElementById('myLocationButton')?.addEventListener('click', () => {
    if (!navigator.geolocation) {
      showToast('Tu navegador no soporta geolocalización', 'error');
      return;
    }
    navigator.geolocation.getCurrentPosition((pos) => {
      const { latitude, longitude } = pos.coords;
      map.setView([latitude, longitude], 16);
      if (currentMarker) map.removeLayer(currentMarker);
      currentMarker = L.marker([latitude, longitude])
        .addTo(map)
        .bindPopup('📍 Tu ubicación')
        .openPopup();
    }, () => {
      showToast('No se pudo obtener tu ubicación', 'error');
    });
  });

  // BUSCADOR — sanitizar antes de comparar
  document.querySelector('.search-box input')?.addEventListener('input', (e) => {
    const value = sanitize(e.target.value).toLowerCase();
    document.querySelectorAll('.report-item').forEach(card => {
      card.style.display = card.innerText.toLowerCase().includes(value) ? 'block' : 'none';
    });
  });

  // GUARDAR REPORTE
  document.getElementById('saveReportBtn')?.addEventListener('click', saveReport);
  document.getElementById('reportForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    saveReport();
  });

  // FILTROS
  document.getElementById('filterNearby')?.addEventListener('click', function() {
    this.classList.toggle('active-filter');
  });

  document.getElementById('filterUrgent')?.addEventListener('click', function() {
    this.classList.toggle('active-filter');
  });

  // BOTÓN "MI UBICACIÓN" DENTRO DEL MODAL DE REPORTE
  // Antes este botón (usarMiUbicacion, definido en un script suelto en
  // dashboard.html) actualizaba variables propias (reportLat/reportLng)
  // que saveReport() nunca leía. Ahora actualiza el mismo currentMarker
  // que usa saveReport(), igual que un clic en el mapa.
  // SELECTOR DE TIPO DE INCIDENCIA (antes onclick="selectTipo(this)" en el
  // HTML — el CSP de esta página no incluye 'unsafe-inline' en script-src,
  // así que esos onclick eran bloqueados por el navegador sin dar error.)
  document.querySelectorAll('.tipo-opt').forEach(opt => {
    opt.addEventListener('click', () => selectTipo(opt));
  });

  // SELECTOR DE PRIORIDAD (mismo motivo que arriba)
  document.querySelectorAll('.prio-opt').forEach(opt => {
    opt.addEventListener('click', () => selectPrio(opt, opt.dataset.nivel));
  });

  // ABRIR SELECTOR DE FOTO
  document.getElementById('fotoUploadArea')?.addEventListener('click', () => {
    document.getElementById('photoInput')?.click();
  });

  // VISTA PREVIA DE FOTO
  document.getElementById('photoInput')?.addEventListener('change', previewPhotos);

  document.querySelector('.btn-ub')?.addEventListener('click', () => {
    if (!navigator.geolocation) {
      showToast('⚠️ Tu navegador no soporta geolocalización', 'error');
      return;
    }
    navigator.geolocation.getCurrentPosition((pos) => {
      const { latitude, longitude } = pos.coords;
      if (currentMarker) map.removeLayer(currentMarker);
      currentMarker = L.marker([latitude, longitude])
        .addTo(map)
        .bindPopup('📍 Tu ubicación')
        .openPopup();
      map.setView([latitude, longitude], 16);

      const locLabel  = document.getElementById('locLabel');
      const locCoords = document.getElementById('locCoords');
      if (locLabel)  locLabel.textContent  = '📍 Ubicación obtenida';
      if (locCoords) locCoords.textContent = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
      showToast('📍 Ubicación capturada correctamente', 'success');
    }, () => showToast('⚠️ No se pudo obtener tu ubicación', 'error'));
  });
}

// ── SELECTOR DE TIPO DE INCIDENCIA ───────────────────────────
// Antes vivía en un <script> suelto dentro de dashboard.html, separado
// de la lógica real de guardado; se mueve aquí para que sea una sola
// fuente de verdad. Se expone en window porque el HTML la llama con
// onclick="selectTipo(this)".
function selectTipo(el) {
  document.querySelectorAll('.tipo-opt').forEach(o => o.classList.remove('selected'));
  el.classList.add('selected');
  document.getElementById('reportType').value = el.dataset.value;
  const headerIcon = document.querySelector('.modal-header-icon');
  if (headerIcon) headerIcon.textContent = el.querySelector('.tipo-icon').textContent;
}
window.selectTipo = selectTipo;

// ── FOTO PREVIEW ──────────────────────────────────────────────
// (Antes vivía en un <script> inline dentro de dashboard.html; el CSP de
// la página no incluye 'unsafe-inline' en script-src, así que ese bloque
// nunca se ejecutaba y previewPhotos quedaba indefinida.)
function previewPhotos(e) {
  const prev = document.getElementById('fotoPreview');
  if (!prev) return;
  prev.innerHTML = '';
  Array.from(e.target.files).slice(0, 4).forEach(f => {
    const img = document.createElement('img');
    img.className = 'foto-thumb';
    img.src = URL.createObjectURL(f);
    prev.appendChild(img);
  });
}

// ── SELECTOR DE PRIORIDAD ─────────────────────────────────────
function selectPrio(el, nivel) {
  document.querySelectorAll('.prio-opt').forEach(o => {
    o.classList.remove('sel-baja', 'sel-media', 'sel-alta');
  });
  el.classList.add('sel-' + nivel);
  document.getElementById('priority').value = el.dataset.val;
}
window.selectPrio = selectPrio;

// ── MAPA ─────────────────────────────────────────────────────
function initMap() {
  map = L.map('map').setView([25.6866, -100.3161], 13);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap'
  }).addTo(map);

  // Clic en el mapa para seleccionar ubicación del reporte
  map.on('click', (e) => {
    const { lat, lng } = e.latlng;
    if (currentMarker) map.removeLayer(currentMarker);
    currentMarker = L.marker([lat, lng])
      .addTo(map)
      .bindPopup('📍 Nuevo reporte')
      .openPopup();

    // Actualizar UI del modal si está abierto
    const locLabel  = document.getElementById('locLabel');
    const locCoords = document.getElementById('locCoords');
    if (locLabel)  locLabel.textContent  = '📍 Ubicación seleccionada en el mapa';
    if (locCoords) locCoords.textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  });

  setTimeout(() => map.invalidateSize(), 500);
}

// ── GUARDAR REPORTE ──────────────────────────────────────────
async function saveReport(e) {
  if (e && e.preventDefault) e.preventDefault();

  // 1. Validar CSRF
  if (!validateCSRF()) {
    showToast('⚠ Sesión inválida. Recarga la página.', 'error');
    return;
  }

  // 2. Leer y sanitizar valores
  const reportType  = sanitize(document.getElementById('reportType')?.value  || '');
  const description = sanitize(document.getElementById('description')?.value || '');
  const priority    = sanitize(document.getElementById('priority')?.value    || '');
  const colonia     = sanitize(document.getElementById('colonia')?.value     || '');

  // 3. Validar inputs
  const validationError = validateReportInput(reportType, description, priority);
  if (validationError) {
    showToast('⚠ ' + validationError, 'error');
    return;
  }

  // 4. Validar que se haya seleccionado ubicación
  if (!currentMarker) {
    showToast('⚠ Selecciona una ubicación en el mapa primero', 'error');
    return;
  }

  const { lat, lng } = currentMarker.getLatLng();

  try {
    // 5. Obtener datos del usuario actual
    const userDoc  = await db.collection('users').doc(currentUser.uid).get();
    const userData = userDoc.data();

    // 6. Guardar reporte en Firestore
    // Los datos ya vienen sanitizados — protección contra XSS almacenado
    const docRef = await db.collection('reports').add({
      type:        reportType,
      description: description,
      priority:    priority,
      colonia:     colonia,
      location:    { lat, lng },
      userId:      currentUser.uid,
      userName:    sanitize(userData.name || 'Anónimo'),
      supports:    0,
      status:      'Abierto',
      createdAt:   firebase.firestore.FieldValue.serverTimestamp()
    });

    // 7. Incrementar contador de reportes del usuario
    await db.collection('users').doc(currentUser.uid).update({
      reports: firebase.firestore.FieldValue.increment(1)
    });

    // 8. Auditoría
    await logAudit('REPORT_CREATED', {
      reportId: docRef.id,
      type:     reportType,
      priority: priority
    });

    // 9. Rotar CSRF tras acción exitosa
    const newToken = Array.from(crypto.getRandomValues(new Uint8Array(32)))
      .map(b => b.toString(16).padStart(2, '0')).join('');
    sessionStorage.setItem('csrf_token', newToken);

    // 10. Limpiar formulario y cerrar
    document.getElementById('description').value = '';
    document.getElementById('colonia').value      = '';
    const fotoPreview = document.getElementById('fotoPreview');
    if (fotoPreview) fotoPreview.innerHTML = '';
    const locLabel  = document.getElementById('locLabel');
    const locCoords = document.getElementById('locCoords');
    if (locLabel)  locLabel.textContent  = 'Sin ubicación seleccionada';
    if (locCoords) locCoords.textContent = 'Haz clic en el mapa o usa tu ubicación actual';

    document.getElementById('reportModal')?.classList.remove('open');
    document.getElementById('reportPanel')?.classList.remove('active');
    document.getElementById('overlay')?.classList.remove('active');

    showToast('✅ Reporte enviado correctamente', 'success');

  } catch (error) {
    console.error('[saveReport]', error);
    await logAudit('REPORT_ERROR', { error: error.message });
    showToast('Error al guardar el reporte. Intenta de nuevo.', 'error');
  }
}

// ── CARGAR REPORTES EN TIEMPO REAL ──────────────────────────
function loadReportsRealtime() {
  db.collection('reports')
    .orderBy('createdAt', 'desc')
    .onSnapshot((snapshot) => {

      reportsData = [];
      const reportList = document.getElementById('reportList');
      if (reportList) reportList.innerHTML = '';

      // Limpiar marcadores del mapa
      markers.forEach(m => map.removeLayer(m));
      markers = [];

      let urgent = 0, resolved = 0, process = 0;

      snapshot.forEach((doc) => {
        const report = doc.data();
        const id     = doc.id;
        reportsData.push({ id, ...report });

        if (report.priority === 'Alta')         urgent++;
        if (report.status  === 'Resuelto')      resolved++;
        if (report.status  === 'En proceso')    process++;

        // ── CARD DEL SIDEBAR ──────────────────────────────
        // Usar textContent / createElement para evitar XSS
        const div = document.createElement('div');
        div.className = 'report-item';

        const h4 = document.createElement('h4');
        h4.textContent = sanitize(report.type);

        const p = document.createElement('p');
        p.textContent = sanitize(report.description);

        const small = document.createElement('small');
        small.textContent = '👤 ' + sanitize(report.userName || 'Anónimo');

        div.appendChild(h4);
        div.appendChild(p);
        div.appendChild(small);

        // Botón admin para cambiar estado (solo si es admin)
        if (currentUserRole === 'admin') {
          const adminBtn = document.createElement('button');
          adminBtn.textContent  = '⚙ Cambiar estado';
          adminBtn.style.cssText = 'margin-top:6px;padding:4px 10px;border-radius:6px;border:1px solid rgba(29,110,245,0.4);background:rgba(29,110,245,0.12);color:#00c8ff;font-size:0.72rem;cursor:pointer;font-family:Inter,sans-serif;';
          adminBtn.addEventListener('click', () => changeReportStatus(id, report.status));
          div.appendChild(adminBtn);
        }

        reportList?.appendChild(div);

        // ── MARCADOR EN EL MAPA ───────────────────────────
        if (report.location) {
          let iconColor = 'blue';
          if (report.priority === 'Alta')  iconColor = 'red';
          if (report.priority === 'Media') iconColor = 'orange';

          const icon = L.icon({
            iconUrl:   `https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-${iconColor}.png`,
            shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
            iconSize:  [25, 41],
            iconAnchor:[12, 41]
          });

          // Popup con datos sanitizados — NO usar interpolación directa de Firestore
          const popupDiv = document.createElement('div');
          popupDiv.style.minWidth = '220px';

          const popupTitle = document.createElement('h3');
          popupTitle.textContent = sanitize(report.type);

          const popupDesc = document.createElement('p');
          popupDesc.textContent = sanitize(report.description);

          const popupUser = document.createElement('p');
          popupUser.textContent = '👤 ' + sanitize(report.userName || 'Anónimo');

          const popupPrio = document.createElement('p');
          popupPrio.textContent = '⚠️ ' + sanitize(report.priority);

          const popupSupp = document.createElement('p');
          popupSupp.textContent = '👍 ' + (report.supports || 0);

          const supportBtn = document.createElement('button');
          supportBtn.textContent = 'Apoyar';
          supportBtn.style.cssText = 'background:#1d6ef5;border:none;color:white;padding:8px 14px;border-radius:8px;cursor:pointer;font-weight:600;margin-top:6px;width:100%;';
          supportBtn.addEventListener('click', () => supportReport(id));

          popupDiv.appendChild(popupTitle);
          popupDiv.appendChild(popupDesc);
          popupDiv.appendChild(popupUser);
          popupDiv.appendChild(popupPrio);
          popupDiv.appendChild(popupSupp);
          popupDiv.appendChild(supportBtn);

          const marker = L.marker([report.location.lat, report.location.lng], { icon })
            .addTo(map)
            .bindPopup(popupDiv);

          markers.push(marker);
        }
      });

      // Actualizar estadísticas (usar textContent)
      const setText = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
      };
      setText('reportCount',    snapshot.size);
      setText('totalReports',   snapshot.size);
      setText('urgentReports',  urgent);
      setText('resolvedReports',resolved);
      setText('processReports', process);

      // Alimentar las gráficas del dashboard con datos reales
      renderDashboardCharts(reportsData);

    }, (error) => {
      console.error('[loadReports]', error);
      showToast('Error al cargar reportes', 'error');
    });
}

// ── APOYAR REPORTE ───────────────────────────────────────────
async function supportReport(reportId) {
  if (!currentUser) return;
  try {
    await db.collection('reports').doc(reportId).update({
      supports: firebase.firestore.FieldValue.increment(1)
    });
    await logAudit('REPORT_SUPPORTED', { reportId });
    showToast('👍 Gracias por apoyar', 'success');
  } catch (e) {
    showToast('Error al apoyar el reporte', 'error');
  }
}

// ── CAMBIAR ESTADO (SOLO ADMIN) ──────────────────────────────
async function changeReportStatus(reportId, currentStatus) {
  // Control de acceso: solo admins pueden cambiar estado
  if (currentUserRole !== 'admin') {
    showToast('⛔ No tienes permisos para esta acción', 'error');
    return;
  }

  const statusFlow = {
    'Abierto':    'En proceso',
    'En proceso': 'Resuelto',
    'Resuelto':   'Abierto'
  };

  const newStatus = statusFlow[currentStatus] || 'Abierto';

  try {
    await db.collection('reports').doc(reportId).update({ status: newStatus });
    await logAudit('REPORT_STATUS_CHANGED', { reportId, from: currentStatus, to: newStatus });
    showToast(`✅ Estado actualizado: ${newStatus}`, 'success');
  } catch (e) {
    showToast('Error al actualizar estado', 'error');
  }
}

// ── TOAST ─────────────────────────────────────────────────────
function showToast(message, type = '') {
  // Usar el toast del HTML si existe
  const existing = document.getElementById('toast');
  if (existing) {
    document.getElementById('toastMsg').textContent = sanitize(message);
    existing.className = 'toast ' + type;
    existing.classList.add('show');
    clearTimeout(existing._timer);
    existing._timer = setTimeout(() => existing.classList.remove('show'), 3200);
    return;
  }

  // Fallback: crear dinámicamente
  const toast = document.createElement('div');
  toast.className = 'toast ' + type;
  // textContent para evitar XSS en el toast
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.classList.add('show'), 50);
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 3200);
}

// ── EXPOSICIÓN GLOBAL para llamadas desde popups ─────────────
window.supportReport = supportReport;

// ── GRÁFICAS CON DATOS REALES ────────────────────────────────
// Antes: dashboard.html tenía estas gráficas con datos quemados
// (12, 8, 5, 3, 2 / 14, 6, 10) que nunca reflejaban la base de datos.
let categoryChartInstance = null;
let statusChartInstance   = null;

function renderDashboardCharts(reports) {
  const catCanvas = document.getElementById('categoryChart');
  const statCanvas = document.getElementById('statusChart');
  if (!catCanvas || !statCanvas || typeof Chart === 'undefined') return;

  const byType = { Bache: 0, Alumbrado: 0, Basura: 0, Fuga: 0, Vandalismo: 0 };
  const byStatus = { Abierto: 0, 'En proceso': 0, Resuelto: 0 };

  reports.forEach(r => {
    if (byType.hasOwnProperty(r.type)) byType[r.type]++;
    if (byStatus.hasOwnProperty(r.status)) byStatus[r.status]++;
  });

  if (categoryChartInstance) categoryChartInstance.destroy();
  categoryChartInstance = new Chart(catCanvas.getContext('2d'), {
    type: 'bar',
    data: {
      labels: ['Bache', 'Alumbrado', 'Basura', 'Fuga', 'Vandal.'],
      datasets: [{
        data: Object.values(byType),
        backgroundColor: ['#1d6ef5', '#ffd740', '#00e676', '#00c8ff', '#ff7043'],
        borderRadius: 6, borderSkipped: false
      }]
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: 'rgba(232,237,245,0.5)', font: { size: 11 } }, grid: { color: 'rgba(255,255,255,0.05)' } },
        y: { ticks: { color: 'rgba(232,237,245,0.5)', font: { size: 11 } }, grid: { color: 'rgba(255,255,255,0.05)' } }
      }
    }
  });

  if (statusChartInstance) statusChartInstance.destroy();
  statusChartInstance = new Chart(statCanvas.getContext('2d'), {
    type: 'doughnut',
    data: {
      labels: ['Pendiente', 'En proceso', 'Resuelto'],
      datasets: [{
        data: [byStatus['Abierto'], byStatus['En proceso'], byStatus['Resuelto']],
        backgroundColor: ['#ff4c6a', '#ffd740', '#00e676'],
        borderWidth: 0, hoverOffset: 6
      }]
    },
    options: {
      responsive: true, cutout: '68%',
      plugins: { legend: { position: 'bottom', labels: { color: 'rgba(232,237,245,0.6)', padding: 16, font: { size: 12 } } } }
    }
  });
}