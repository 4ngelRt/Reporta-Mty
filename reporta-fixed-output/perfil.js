// ============================================================
//  perfil.js — Reporta MTY  |  Codificación Segura v2.1
//  Correcciones de seguridad aplicadas en esta revisión:
//    ✅ Eliminado innerHTML con datos de Firestore sin sanitizar (XSS)
//    ✅ Validación de entradas en editProfile (antes solo prompt() sin validar)
//    ✅ Auditoría de eventos de perfil (logout, edición, apoyo a reporte)
//    ✅ Colección 'users' consistente con script.js y dashboard.js
//      (antes configuracion.html usaba 'usuarios', desincronizado)
// ============================================================

const firebaseConfig = {
  apiKey: "AIzaSyBTPfjUzikscBsLJ6w5a4BrQACpDD-rRQM",
  authDomain: "reportamty.firebaseapp.com",
  projectId: "reportamty",
  storageBucket: "reportamty.appspot.com",
  messagingSenderId: "266718780340",
  appId: "1:266718780340:web:57b2b1e7e815c5c9b530e1"
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

const auth = firebase.auth();
const db = firebase.firestore();

// ── VALIDACIÓN DE PERFIL ─────────────────────────────────────
function validateProfileInput(name, location) {
  if (!name || name.trim().length < 2) {
    return 'El nombre debe tener al menos 2 caracteres.';
  }
  if (name.trim().length > 60) {
    return 'El nombre no puede superar 60 caracteres.';
  }
  // Solo letras (incluye acentos/ñ), espacios y guiones
  if (!/^[A-Za-zÀ-ÿ\s'-]+$/.test(name.trim())) {
    return 'El nombre contiene caracteres no permitidos.';
  }
  if (location && location.trim().length > 80) {
    return 'La ciudad no puede superar 80 caracteres.';
  }
  return null;
}

// ── AUDITORÍA ────────────────────────────────────────────────
async function logAudit(eventType, details = {}) {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await db.collection('audit_log').add({
      event: eventType,
      userId: user.uid,
      details,
      userAgent: navigator.userAgent,
      timestamp: firebase.firestore.FieldValue.serverTimestamp()
    });
  } catch (e) {
    console.warn('[Audit]', e.message);
  }
}

document.addEventListener('DOMContentLoaded', () => {

  auth.onAuthStateChanged(async (user) => {
    if (user) {
      // ── VERIFICACIÓN DE BLOQUEO ────────────────────────────
      // Mismo problema que en dashboard.js: admin.html guarda
      // blocked:true correctamente, pero ninguna otra página lo
      // revisaba. Se corta aquí antes de cargar nada del perfil.
      const userDoc = await db.collection('users').doc(user.uid).get();
      if (userDoc.exists && userDoc.data().blocked === true) {
        await logAudit('BLOCKED_USER_KICKED', {});
        alert('Tu cuenta ha sido bloqueada por un administrador.');
        await auth.signOut();
        window.location.href = 'index.html';
        return;
      }

      await loadUserData(user);
      await loadStats(user.uid);
      loadUserActivity(user.uid);
    } else {
      window.location.href = "index.html";
    }
  });

  // Logout
  document.getElementById("logoutButton")?.addEventListener("click", async () => {
    await logAudit('LOGOUT');
    auth.signOut().then(() => {
      window.location.href = "index.html";
    });
  });

  // Nuevo reporte
  document.querySelector(".new-report-button")?.addEventListener("click", () => {
    window.location.href = "dashboard.html";
  });

  // Editar perfil
  document.querySelector(".edit-profile-button")?.addEventListener("click", editProfile);
});


/* ================== USUARIO ================== */
async function loadUserData(user) {
  const doc = await db.collection("users").doc(user.uid).get();

  if (doc.exists) {
    const data = doc.data();

    // textContent es seguro frente a XSS: no interpreta HTML
    document.getElementById("userNameSidebar").textContent = data.name || "Usuario";
    document.getElementById("userNameProfile").textContent = data.name || "Usuario";
    document.getElementById("userLocation").textContent = data.location || "Sin ciudad";
  }
}


/* ================== ESTADÍSTICAS REALES ================== */
async function loadStats(userId) {

  // 🔹 CONTAR REPORTES DEL USUARIO
  const reportsSnapshot = await db.collection("reports")
    .where("userId", "==", userId)
    .get();

  let totalReports = reportsSnapshot.size;
  let totalSupports = 0;
  let totalResolved = 0;

  reportsSnapshot.forEach(doc => {
    const data = doc.data();

    // Sumar apoyos
    totalSupports += data.supports || 0;

    // Contar resultados (estado consistente con dashboard.js: 'Resuelto')
    if (data.status === "Resuelto") {
      totalResolved++;
    }
  });

  // 🔹 ACTUALIZAR UI
  document.getElementById("userReports").textContent = totalReports;
  document.getElementById("userSupports").textContent = totalSupports;
  document.getElementById("userResults").textContent = totalResolved;

  // Sidebar texto
  document.getElementById("userStats").textContent =
    `${totalReports} reportes • ${totalSupports} apoyos dados`;
}


/* ================== ACTIVIDAD ================== */
function loadUserActivity(userId) {
  db.collection("reports")
    .where("userId", "==", userId)
    .orderBy("createdAt", "desc")
    .onSnapshot((querySnapshot) => {

      const activityContent = document.getElementById("activityContent");
      if (!activityContent) return;

      activityContent.innerHTML = "";

      querySnapshot.forEach((doc) => {
        const report = doc.data();
        const reportId = doc.id;

        // ── Construcción segura del DOM (antes: innerHTML con template
        //    string insertando report.type/description sin sanitizar) ──
        const div = document.createElement('div');
        div.className = 'activity-item';

        const iconDiv = document.createElement('div');
        iconDiv.className = 'activity-icon trafico';
        const icon = document.createElement('i');
        icon.className = 'fas fa-car-crash';
        iconDiv.appendChild(icon);

        const detailsDiv = document.createElement('div');
        detailsDiv.className = 'activity-details';

        const h4 = document.createElement('h4');
        h4.textContent = report.type || 'Reporte'; // textContent: no interpreta HTML/JS

        const pDesc = document.createElement('p');
        pDesc.textContent = report.description || 'Sin descripción';

        const pDate = document.createElement('p');
        pDate.textContent = report.createdAt
          ? new Date(report.createdAt.toDate()).toLocaleDateString()
          : '';

        detailsDiv.appendChild(h4);
        detailsDiv.appendChild(pDesc);
        detailsDiv.appendChild(pDate);

        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'activity-actions';

        const btn = document.createElement('button');
        btn.className = 'action-button';
        btn.textContent = `👍 Apoyar (${report.supports || 0})`;
        btn.addEventListener('click', () => supportReport(reportId));

        actionsDiv.appendChild(btn);

        div.appendChild(iconDiv);
        div.appendChild(detailsDiv);
        div.appendChild(actionsDiv);

        activityContent.appendChild(div);
      });
    });
}


/* ================== APOYAR ================== */
async function supportReport(reportId) {
  if (!auth.currentUser) return;
  try {
    await db.collection('reports').doc(reportId).update({
      supports: firebase.firestore.FieldValue.increment(1)
    });
    await logAudit('REPORT_SUPPORTED', { reportId });
  } catch (e) {
    console.error('[supportReport]', e);
  }
}


/* ================== EDITAR PERFIL ================== */
async function editProfile() {
  const newName = prompt("Nuevo nombre:");
  if (newName === null) return; // usuario canceló

  const newLocation = prompt("Ciudad:");
  if (newLocation === null) return;

  // ── Validar antes de tocar la base de datos (antes no había validación) ──
  const error = validateProfileInput(newName, newLocation);
  if (error) {
    alert('⚠ ' + error);
    return;
  }

  const user = auth.currentUser;
  if (!user) return;

  try {
    await db.collection("users").doc(user.uid).update({
      name: newName.trim(),
      location: (newLocation || '').trim()
    });

    await logAudit('PROFILE_UPDATED', { name: newName.trim() });

    alert("Perfil actualizado");
    // Refrescar UI con los nuevos datos (vía textContent, seguro)
    document.getElementById("userNameSidebar").textContent = newName.trim();
    document.getElementById("userNameProfile").textContent = newName.trim();
    document.getElementById("userLocation").textContent = (newLocation || '').trim() || "Sin ciudad";
  } catch (e) {
    console.error('[editProfile]', e);
    alert("No se pudo actualizar el perfil. Intenta de nuevo.");
  }
}

window.supportReport = supportReport;
