// =======================================================
// CONFIGURACIÓN DEL PROYECTO — ESCAPADA RURAL 2027 (v4.0.1)
// =======================================================
const SUPABASE_URL = "https://rzorlcsjkfhhtqpvehin.supabase.co";
const SUPABASE_KEY = "sb_publishable_6hguXUk0zhIMKEMcMiiZHg_pFqR6drU";
const CLAVE_GRUPO = "RURAL2027";
const ADMIN_HASH_SHA256 = "2059a9adc9e144c07d9a2589716e9dca8754da75414288d0ef872b1491d2dc63";
const APP_VERSION = "v4.0.1";

// "auto" = activo del 20 dic al 7 ene | true = forzar | false = desactivar
const MODO_NAVIDAD = "auto";

let OBJETIVO_BOTE = 600;
let OBJETIVO_TOTAL = 0;
let FASE_ACTUAL = 1;
let NOCHES_VIAJE = 2;
let REGLA_REPARTO_CASA = "adultos_ninos50";

let CONFIG_FASE_2 = {
  fechaDefinitiva: "2027-05-01",
  casaNombre: "Por confirmar",
  horarios: "Entrada 17:00 · Salida 12:00",
  mapsUrl: "https://maps.google.com",
  propietarioContacto: "",
  recogidaLlaves: "",
  sabanasToallas: "",
  normasCasa: ""
};

const REGLAS_ETIQUETAS = {
  adultos: "Solo adultos (niños y bebés 0 €)",
  adultos_ninos50: "Adultos + niños al 50% (bebés 0 €)",
  adultos_noches: "Adultos × noches (niños y bebés 0 €)",
  adultos_ninos50_noches: "(Adultos + niños 50%) × noches"
};

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Estado global en memoria
let state = {
  familias: [],
  fechas: [],
  votosFechas: [],
  casas: [],
  monedero: [],
  gastos: [],
  ideas: [],
  comentarios: [],
  f2Habitaciones: [],
  f2Menu: [],
  filtroIdea: "TODAS",
  filtroGasto: "TODOS",
  usuarioActivo: localStorage.getItem("escapada_usuario") || "",
  adminUnlocked: sessionStorage.getItem("escapada_admin_session") === "1"
};

// =======================================================
// UTILIDADES GENERALES Y CRIPTOGRAFÍA SHA-256
// =======================================================
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text ?? "";
  return div.innerHTML;
}

function escapeJs(text) {
  return String(text ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/"/g, "&quot;")
    .replace(/\n/g, " ");
}

function formatearFecha(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleString("es-ES", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function formatearEur(num) {
  return `${Number(num || 0).toFixed(2).replace(".", ",")} €`;
}

function parseNumero(val) {
  return Number(String(val ?? "").replace(",", "."));
}

// SHA-256 nativo con fallback en JS puro (funciona también fuera de HTTPS)
function sha256Fallback(ascii) {
  function rightRotate(value, amount) {
    return (value >>> amount) | (value << (32 - amount));
  }
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = "";
  const words = [];
  const asciiBitLength = ascii.length * 8;
  const hash = [];
  const k = [];
  let primeCounter = 0;
  const isComposite = {};

  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  ascii += "\x80";
  while ((ascii.length % 64) - 56) ascii += "\x00";
  for (let i = 0; i < ascii.length; i++) {
    const j = ascii.charCodeAt(i);
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length;) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15], w2 = w[i - 2];
      const a = hash[0], e = hash[4];
      const temp1 = hash[7]
        + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25))
        + ((e & hash[5]) ^ (~e & hash[6]))
        + k[i]
        + (w[i] = i < 16
          ? w[i]
          : (w[i - 16]
            + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3))
            + w[i - 7]
            + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) | 0);
      const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22))
        + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash.unshift((temp1 + temp2) | 0);
      hash[4] = (hash[4] + temp1) | 0;
      hash.pop();
    }
    for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? "0" : "") + b.toString(16);
    }
  }
  return result;
}

async function sha256Hex(texto) {
  const bytes = new TextEncoder().encode(texto);
  if (window.crypto && window.crypto.subtle) {
    const hashBuffer = await window.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  let bin = "";
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return sha256Fallback(bin);
}

async function esClaveAdmin(valor) {
  const normalizada = String(valor || "").trim().toUpperCase();
  if (!normalizada) return false;
  const hash = await sha256Hex(normalizada);
  return hash === ADMIN_HASH_SHA256;
}

function aplicarModoNavidad() {
  let activo = false;
  if (MODO_NAVIDAD === true) {
    activo = true;
  } else if (MODO_NAVIDAD === "auto") {
    const hoy = new Date();
    const mes = hoy.getMonth() + 1;
    const dia = hoy.getDate();
    activo = (mes === 12 && dia >= 20) || (mes === 1 && dia <= 7);
  }

  document.body.classList.toggle("modo-navidad", activo);
  const banner = document.getElementById("navidad-banner");
  const gateNav = document.getElementById("gate-navidad");
  if (banner) banner.classList.toggle("hidden", !activo);
  if (gateNav) gateNav.classList.toggle("hidden", !activo);
}

let toastTimer = null;
function mostrarToast(mensaje) {
  const el = document.getElementById("rt-toast");
  if (!el) return;
  el.textContent = mensaje;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.add("hidden");
  }, 3400);
}

async function copiarAlPortapapeles(texto) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(texto);
      mostrarToast("📋 Copiado al portapapeles (listo para WhatsApp)");
      return;
    }
  } catch {
    // Fallback abajo
  }
  const ta = document.createElement("textarea");
  ta.value = texto;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  document.execCommand("copy");
  document.body.removeChild(ta);
  mostrarToast("📋 Copiado al portapapeles (listo para WhatsApp)");
}

// =======================================================
// GESTIÓN DE MODALES Y SEGURIDAD (PIN / ADMIN POR SESIÓN)
// =======================================================
function abrirModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove("hidden");
}

function cerrarModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add("hidden");
}

document.querySelectorAll("[data-close-modal]").forEach((btn) => {
  btn.addEventListener("click", () => cerrarModal(btn.dataset.closeModal));
});

document.querySelectorAll(".modal-overlay").forEach((overlay) => {
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay && overlay.id !== "modal-auth") {
      cerrarModal(overlay.id);
    }
  });
});

function actualizarBotonAdmin() {
  const btn = document.getElementById("btn-admin-lock");
  if (!btn) return;
  if (state.adminUnlocked) {
    btn.textContent = "🔓 Admin";
    btn.classList.add("admin-unlocked");
  } else {
    btn.textContent = "🔒 Admin";
    btn.classList.remove("admin-unlocked");
  }
}

function activarAdminSesion() {
  state.adminUnlocked = true;
  sessionStorage.setItem("escapada_admin_session", "1");
  actualizarBotonAdmin();
}

function bloquearAdminSesion() {
  state.adminUnlocked = false;
  sessionStorage.removeItem("escapada_admin_session");
  actualizarBotonAdmin();
}

let authResolver = null;
let authValidator = null;

function pedirAuthModal({ titulo, desc, label, validar }) {
  return new Promise((resolve) => {
    authResolver = resolve;
    authValidator = validar;

    document.getElementById("modal-auth-titulo").textContent = titulo || "🔐 Confirmación requerida";
    document.getElementById("modal-auth-desc").textContent = desc || "";
    document.getElementById("modal-auth-label").textContent = label || "Introduce el PIN o clave";
    const input = document.getElementById("auth-input");
    input.value = "";
    document.getElementById("auth-error").classList.add("hidden");
    abrirModal("modal-auth");
    setTimeout(() => input.focus(), 60);
  });
}

function finalizarAuth(resultado) {
  cerrarModal("modal-auth");
  const res = authResolver;
  authResolver = null;
  authValidator = null;
  if (res) res(resultado);
}

document.getElementById("btn-auth-close").addEventListener("click", () => finalizarAuth(false));
document.getElementById("btn-auth-cancel").addEventListener("click", () => finalizarAuth(false));
document.getElementById("modal-auth").addEventListener("click", (e) => {
  if (e.target.id === "modal-auth") finalizarAuth(false);
});

document.getElementById("form-auth").addEventListener("submit", async (e) => {
  e.preventDefault();
  const val = document.getElementById("auth-input").value.trim();
  const ok = authValidator ? await authValidator(val) : false;
  if (ok) {
    finalizarAuth(true);
  } else {
    document.getElementById("auth-error").classList.remove("hidden");
  }
});

async function pedirClaveAdmin(motivo = "realizar esta acción de organizador") {
  if (state.adminUnlocked) return true;
  const ok = await pedirAuthModal({
    titulo: "🔑 Acceso de organizador",
    desc: `Introduce la clave de organizador para ${motivo}. Quedará desbloqueada en esta pestaña.`,
    label: "Clave de organizador",
    validar: async (v) => await esClaveAdmin(v)
  });
  if (ok) {
    activarAdminSesion();
    mostrarToast("🔓 Modo organizador activado en esta sesión");
  }
  return ok;
}

async function verificarPinFamiliaOAdmin(familiaNombre, accionTexto) {
  if (state.adminUnlocked) return true;

  const fam = state.familias.find((f) => f.nombre === familiaNombre);
  const pinFamilia = (fam?.pin || "").trim();

  if (!familiaNombre || !pinFamilia) {
    return pedirClaveAdmin(accionTexto);
  }

  return pedirAuthModal({
    titulo: `🔐 PIN de ${familiaNombre}`,
    desc: `Introduce el PIN de "${familiaNombre}" (o la clave de organizador) para ${accionTexto}.`,
    label: "PIN personal o clave Admin",
    validar: async (v) => {
      if (await esClaveAdmin(v)) {
        activarAdminSesion();
        return true;
      }
      return v.toUpperCase() === pinFamilia.toUpperCase();
    }
  });
}

document.getElementById("btn-admin-lock").addEventListener("click", async () => {
  if (state.adminUnlocked) {
    bloquearAdminSesion();
    mostrarToast("🔒 Modo organizador bloqueado");
  } else {
    await pedirClaveAdmin("activar el modo organizador");
  }
});

// Recarga limpia (especialmente útil en app instalada en iPhone)
document.getElementById("btn-recargar-app").addEventListener("click", () => {
  mostrarToast("🔄 Actualizando aplicación...");
  const url = new URL(window.location.href);
  url.searchParams.set("r", String(Date.now()));
  setTimeout(() => {
    window.location.replace(url.toString());
  }, 180);
});

// =======================================================
// REALTIME INTELIGENTE (CON DEBOUNCE)
// =======================================================
let rtChannel = null;
let rtDebounceTimer = null;
let ignorarSiguienteEventoLocal = false;

const ETIQUETAS_TABLA = {
  familias: "Asistentes",
  fechas: "Fechas",
  votos_fechas: "Votos de fechas",
  casas: "Casas",
  monedero: "Bote",
  gastos_compartidos: "Gastos del viaje",
  ideas: "Ideas y checklist",
  comentarios: "Comentarios",
  config_viaje: "Ajustes del viaje",
  fase2_habitaciones: "Habitaciones (Fase 2)",
  fase2_menu: "Menú y turnos (Fase 2)"
};

function programarRecargaRealtime(tabla, eventType) {
  clearTimeout(rtDebounceTimer);
  rtDebounceTimer = setTimeout(() => {
    cargarTodo();
    if (ignorarSiguienteEventoLocal) {
      ignorarSiguienteEventoLocal = false;
      return;
    }
    const nombreTabla = ETIQUETAS_TABLA[tabla] || tabla;
    const accion =
      eventType === "INSERT"
        ? "Nuevo registro"
        : eventType === "DELETE"
          ? "Elemento eliminado"
          : "Actualización";
    mostrarToast(`🔔 ${accion} en ${nombreTabla}`);
  }, 380);
}

function iniciarRealtime() {
  if (rtChannel) return;
  rtChannel = db.channel("escapada-realtime-v401");

  Object.keys(ETIQUETAS_TABLA).forEach((tabla) => {
    rtChannel.on(
      "postgres_changes",
      { event: "*", schema: "public", table: tabla },
      (payload) => programarRecargaRealtime(tabla, payload.eventType)
    );
  });

  rtChannel.subscribe();
}

// =======================================================
// 1. ACCESO CON CLAVE DEL GRUPO Y PERFIL ACTIVO
// =======================================================
const gateScreen = document.getElementById("gate-screen");
const appContainer = document.getElementById("app-container");

function iniciarSesionSiGuardada() {
  if (localStorage.getItem("escapada_auth") === CLAVE_GRUPO) {
    gateScreen.classList.add("hidden");
    appContainer.classList.remove("hidden");
    actualizarBotonAdmin();
    actualizarLabelUsuario();
    cargarTodo();
    iniciarRealtime();
  }
}

document.getElementById("gate-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const val = document.getElementById("gate-input").value.trim();
  if (val.toUpperCase() === CLAVE_GRUPO.toUpperCase()) {
    localStorage.setItem("escapada_auth", CLAVE_GRUPO);
    iniciarSesionSiGuardada();
  } else {
    document.getElementById("gate-error").classList.remove("hidden");
  }
});

function actualizarLabelUsuario() {
  const lbl = document.getElementById("usuario-activo-label");
  if (lbl) lbl.textContent = state.usuarioActivo || "Elegir ficha";

  if (state.usuarioActivo) {
    const monFam = document.getElementById("mon-familia");
    if (monFam && !monFam.value.trim()) monFam.value = state.usuarioActivo;

    const ideaAutor = document.getElementById("idea-autor");
    if (ideaAutor && !ideaAutor.value.trim()) ideaAutor.value = state.usuarioActivo;

    document.querySelectorAll(".com-autor").forEach((input) => {
      if (!input.value.trim()) input.value = state.usuarioActivo;
    });

    const selPagador = document.getElementById("gasto-pagador");
    if (selPagador && Array.from(selPagador.options).some((o) => o.value === state.usuarioActivo)) {
      selPagador.value = state.usuarioActivo;
    }
  }
}

// Selector modal reutilizable (asignar Fase 2 o elegir quién eres)
let asignarModalCallback = null;

function abrirModalSelectorFamilia({ titulo, opciones, actual, onConfirm }) {
  document.getElementById("modal-f2-asig-titulo").textContent = titulo;
  const sel = document.getElementById("f2-asig-select");
  sel.innerHTML = opciones
    .map((op) => `<option value="${escapeHtml(op)}">${escapeHtml(op)}</option>`)
    .join("");
  if (actual && opciones.includes(actual)) sel.value = actual;
  asignarModalCallback = onConfirm;
  abrirModal("modal-f2-asignar");
}

document.getElementById("form-f2-asignar").addEventListener("submit", async (e) => {
  e.preventDefault();
  const valor = document.getElementById("f2-asig-select").value;
  cerrarModal("modal-f2-asignar");
  if (asignarModalCallback) {
    const cb = asignarModalCallback;
    asignarModalCallback = null;
    await cb(valor);
  }
});

document.getElementById("btn-cambiar-usuario").addEventListener("click", () => {
  if (state.familias.length === 0) {
    mostrarToast("Apunta primero una ficha en la pestaña Asistentes");
    return;
  }
  const nombres = state.familias.map((f) => f.nombre);
  abrirModalSelectorFamilia({
    titulo: "👤 ¿Qué ficha eres?",
    opciones: nombres,
    actual: state.usuarioActivo || nombres[0],
    onConfirm: (elegida) => {
      state.usuarioActivo = elegida;
      localStorage.setItem("escapada_usuario", elegida);
      actualizarLabelUsuario();
      renderFamilias();
      renderFechas();
      renderGastosCompartidos();
      renderChecklist();
      mostrarToast(`👤 Activo como ${elegida}`);
    }
  });
});

// =======================================================
// 2. NAVEGACIÓN POR PESTAÑAS Y SUB-PESTAÑAS INDEPENDIENTES
// =======================================================
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.tab).classList.add("active");
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
});

document.querySelectorAll(".sub-tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const grupo = btn.dataset.subtabGroup;
    document
      .querySelectorAll(`.sub-tab-btn[data-subtab-group="${grupo}"]`)
      .forEach((b) => b.classList.remove("active"));
    document
      .querySelectorAll(`.sub-tab-content[data-subtab-group="${grupo}"]`)
      .forEach((c) => c.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.subtab).classList.add("active");
  });
});

function togglePanel(panelId, forzarAbrir = null) {
  const panel = document.getElementById(panelId);
  if (!panel) return;
  const abrir = forzarAbrir !== null ? forzarAbrir : panel.classList.contains("hidden");
  panel.classList.toggle("hidden", !abrir);
  if (abrir) {
    panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

// =======================================================
// 3. AJUSTES (MODAL REAL), BACKUP Y LIMPIEZA SELECTIVA
// =======================================================
function construirPayloadConfig(overrides = {}) {
  return {
    id: "principal",
    fase: FASE_ACTUAL,
    noches_viaje: NOCHES_VIAJE,
    regla_reparto_casa: REGLA_REPARTO_CASA,
    fecha_definitiva: CONFIG_FASE_2.fechaDefinitiva,
    casa_nombre: CONFIG_FASE_2.casaNombre,
    horarios: CONFIG_FASE_2.horarios,
    maps_url: CONFIG_FASE_2.mapsUrl,
    objetivo_bote: OBJETIVO_BOTE,
    objetivo_total: OBJETIVO_TOTAL,
    propietario_contacto: CONFIG_FASE_2.propietarioContacto,
    recogida_llaves: CONFIG_FASE_2.recogidaLlaves,
    sabanas_toallas: CONFIG_FASE_2.sabanasToallas,
    normas_casa: CONFIG_FASE_2.normasCasa,
    updated_at: new Date().toISOString(),
    ...overrides
  };
}

document.getElementById("btn-ajustes").addEventListener("click", async () => {
  if (!(await pedirClaveAdmin("abrir los ajustes del viaje"))) return;

  document.getElementById("aj-fase").value = String(FASE_ACTUAL);
  document.getElementById("aj-noches").value = String(NOCHES_VIAJE);
  document.getElementById("aj-regla-casa").value = REGLA_REPARTO_CASA;
  document.getElementById("aj-objetivo-bote").value = String(OBJETIVO_BOTE);
  document.getElementById("aj-objetivo-total").value = String(OBJETIVO_TOTAL);
  document.getElementById("aj-fecha").value = CONFIG_FASE_2.fechaDefinitiva || "";
  document.getElementById("aj-casa").value = CONFIG_FASE_2.casaNombre || "";
  document.getElementById("aj-horarios").value = CONFIG_FASE_2.horarios || "";
  document.getElementById("aj-maps").value = CONFIG_FASE_2.mapsUrl || "";
  document.getElementById("wipe-confirm-input").value = "";
  document.querySelectorAll(".wipe-check").forEach((c) => {
    c.checked = false;
  });

  abrirModal("modal-ajustes");
});

document.getElementById("form-ajustes").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = document.getElementById("btn-guardar-ajustes");
  btn.disabled = true;
  btn.textContent = "Guardando...";

  const payload = construirPayloadConfig({
    fase: Number(document.getElementById("aj-fase").value) === 2 ? 2 : 1,
    noches_viaje: Math.max(1, Number(document.getElementById("aj-noches").value || 2)),
    regla_reparto_casa: document.getElementById("aj-regla-casa").value,
    objetivo_bote: Math.max(1, parseNumero(document.getElementById("aj-objetivo-bote").value) || 600),
    objetivo_total: Math.max(0, parseNumero(document.getElementById("aj-objetivo-total").value) || 0),
    fecha_definitiva: document.getElementById("aj-fecha").value || CONFIG_FASE_2.fechaDefinitiva,
    casa_nombre: document.getElementById("aj-casa").value.trim() || "Por confirmar",
    horarios: document.getElementById("aj-horarios").value.trim(),
    maps_url: document.getElementById("aj-maps").value.trim() || "https://maps.google.com"
  });

  ignorarSiguienteEventoLocal = true;
  const { error } = await db.from("config_viaje").upsert([payload]);
  btn.disabled = false;
  btn.textContent = "Guardar ajustes";

  if (error) {
    ignorarSiguienteEventoLocal = false;
    alert("Error al guardar ajustes: " + error.message);
    return;
  }

  cerrarModal("modal-ajustes");
  mostrarToast("✅ Ajustes guardados correctamente");
  cargarTodo();
});

document.getElementById("btn-aplicar-noches-todas").addEventListener("click", async () => {
  const nuevasNoches = Math.max(1, Number(document.getElementById("aj-noches").value || 2));
  if (!confirm(`¿Actualizar todas las fichas actuales (${state.familias.length}) a ${nuevasNoches} noches?`)) {
    return;
  }
  ignorarSiguienteEventoLocal = true;
  const { error } = await db
    .from("familias")
    .update({ noches: nuevasNoches })
    .not("id", "is", null);

  if (error) {
    ignorarSiguienteEventoLocal = false;
    alert("Error al actualizar noches: " + error.message);
    return;
  }
  mostrarToast(`🌙 Todas las fichas actualizadas a ${nuevasNoches} noches`);
  cargarTodo();
});

document.getElementById("btn-exportar-backup").addEventListener("click", () => {
  const backup = {
    version: APP_VERSION,
    exportado_en: new Date().toISOString(),
    config: {
      fase: FASE_ACTUAL,
      noches_viaje: NOCHES_VIAJE,
      regla_reparto_casa: REGLA_REPARTO_CASA,
      objetivo_bote: OBJETIVO_BOTE,
      objetivo_total: OBJETIVO_TOTAL,
      ...CONFIG_FASE_2
    },
    familias: state.familias,
    fechas: state.fechas,
    votos_fechas: state.votosFechas,
    casas: state.casas,
    monedero: state.monedero,
    gastos_compartidos: state.gastos,
    ideas: state.ideas,
    comentarios: state.comentarios,
    fase2_habitaciones: state.f2Habitaciones,
    fase2_menu: state.f2Menu
  };

  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const fechaStr = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `backup_escapada_2027_${fechaStr}.json`;
  a.click();
  URL.revokeObjectURL(url);
  mostrarToast("📥 Copia de seguridad descargada");
});

document.getElementById("btn-ejecutar-limpieza").addEventListener("click", async () => {
  const marcados = Array.from(document.querySelectorAll(".wipe-check:checked")).map((c) => c.value);
  if (marcados.length === 0) {
    alert("Marca al menos un apartado para limpiar.");
    return;
  }

  const confirmText = document.getElementById("wipe-confirm-input").value.trim().toUpperCase();
  if (confirmText !== "LIMPIAR") {
    alert("Escribe LIMPIAR en el recuadro para confirmar el borrado.");
    return;
  }

  const resumenConteos = {
    gastos_compartidos: `${state.gastos.length} gastos/Bizums`,
    monedero: `${state.monedero.length} movimientos del bote`,
    fechas: `${state.fechas.length} fechas y ${state.votosFechas.length} votos`,
    casas: `${state.casas.length} casas`,
    ideas: `${state.ideas.length} ideas/checklist`,
    comentarios: `${state.comentarios.length} comentarios`,
    fase2: `${state.f2Habitaciones.length} habitaciones y ${state.f2Menu.length} turnos de menú`,
    familias: `${state.familias.length} fichas de asistentes (incluidos PINes)`
  };

  const listaMsg = marcados.map((m) => `• ${resumenConteos[m]}`).join("\n");
  if (!confirm(`Se van a borrar permanentemente:\n\n${listaMsg}\n\n¿Continuar?`)) {
    return;
  }

  const btn = document.getElementById("btn-ejecutar-limpieza");
  btn.disabled = true;
  btn.textContent = "Limpiando...";

  try {
    ignorarSiguienteEventoLocal = true;
    for (const bloque of marcados) {
      if (bloque === "fechas") {
        await db.from("votos_fechas").delete().not("id", "is", null);
        await db.from("fechas").delete().not("id", "is", null);
      } else if (bloque === "fase2") {
        await db.from("fase2_habitaciones").delete().not("id", "is", null);
        await db.from("fase2_menu").delete().not("id", "is", null);
        await db.from("config_viaje").upsert([
          construirPayloadConfig({
            fase: 1,
            casa_nombre: "Por confirmar",
            objetivo_total: 0,
            propietario_contacto: "",
            recogida_llaves: "",
            sabanas_toallas: "",
            normas_casa: ""
          })
        ]);
      } else {
        await db.from(bloque).delete().not("id", "is", null);
      }
    }

    document.getElementById("wipe-confirm-input").value = "";
    document.querySelectorAll(".wipe-check").forEach((c) => {
      c.checked = false;
    });
    cerrarModal("modal-ajustes");
    mostrarToast("🧹 Limpieza completada correctamente");
    await cargarTodo();
  } catch (err) {
    ignorarSiguienteEventoLocal = false;
    alert("Error durante la limpieza: " + (err?.message || err));
  } finally {
    btn.disabled = false;
    btn.textContent = "🗑️ Borrar apartados marcados";
  }
});

// =======================================================
// 4. CARGA GLOBAL DE DATOS
// =======================================================
async function cargarTodo() {
  const [resFam, resFec, resVot, resCas, resMon, resGas, resIde, resCom, resCfg, resHab, resMenu] = await Promise.all([
    db.from("familias").select("*").order("created_at", { ascending: true }),
    db.from("fechas").select("*").order("created_at", { ascending: true }),
    db.from("votos_fechas").select("*"),
    db.from("casas").select("*").order("votos", { ascending: false }),
    db.from("monedero").select("*").order("created_at", { ascending: false }),
    db.from("gastos_compartidos").select("*").order("created_at", { ascending: false }),
    db.from("ideas").select("*").order("votos", { ascending: false }),
    db.from("comentarios").select("*").order("created_at", { ascending: false }),
    db.from("config_viaje").select("*").eq("id", "principal").maybeSingle(),
    db.from("fase2_habitaciones").select("*").order("orden", { ascending: true }),
    db.from("fase2_menu").select("*").order("orden", { ascending: true })
  ]);

  if (resCfg && resCfg.data) {
    FASE_ACTUAL = Number(resCfg.data.fase || 1);
    NOCHES_VIAJE = Math.max(1, Number(resCfg.data.noches_viaje || 2));
    REGLA_REPARTO_CASA = resCfg.data.regla_reparto_casa || "adultos_ninos50";
    OBJETIVO_BOTE = Number(resCfg.data.objetivo_bote || 600);
    OBJETIVO_TOTAL = Number(resCfg.data.objetivo_total || 0);
    CONFIG_FASE_2.fechaDefinitiva = resCfg.data.fecha_definitiva || CONFIG_FASE_2.fechaDefinitiva;
    CONFIG_FASE_2.casaNombre = resCfg.data.casa_nombre || CONFIG_FASE_2.casaNombre;
    CONFIG_FASE_2.horarios = resCfg.data.horarios || CONFIG_FASE_2.horarios;
    CONFIG_FASE_2.mapsUrl = resCfg.data.maps_url || CONFIG_FASE_2.mapsUrl;
    CONFIG_FASE_2.propietarioContacto = resCfg.data.propietario_contacto || "";
    CONFIG_FASE_2.recogidaLlaves = resCfg.data.recogida_llaves || "";
    CONFIG_FASE_2.sabanasToallas = resCfg.data.sabanas_toallas || "";
    CONFIG_FASE_2.normasCasa = resCfg.data.normas_casa || "";
  }

  state.familias = resFam.data || [];
  state.fechas = resFec.data || [];
  state.votosFechas = resVot.data || [];
  state.casas = resCas.data || [];
  state.monedero = resMon.data || [];
  state.gastos = resGas.data || [];
  state.ideas = resIde.data || [];
  state.comentarios = resCom.data || [];
  state.f2Habitaciones = resHab?.data || [];
  state.f2Menu = resMenu?.data || [];

  poblarDatalistFamilias();
  actualizarLabelUsuario();
  inicializarFase2();
  renderResumenGlobal();
  renderFamilias();
  renderFechas();
  renderCasas();
  renderMonedero();
  renderSelectoresGastos();
  renderGastosCompartidos();
  renderIdeas();
  renderChecklist();
  renderTodosComentarios();
}

function poblarDatalistFamilias() {
  const dl = document.getElementById("dl-familias");
  if (!dl) return;
  dl.innerHTML = state.familias
    .map((f) => `<option value="${escapeHtml(f.nombre)}"></option>`)
    .join("");
}

function getTotalesGrupo() {
  let adultos = 0, ninos = 0, bebes = 0, mascotas = 0;
  state.familias.forEach((f) => {
    if (f.estado !== "Solo visita") {
      adultos += Number(f.adultos || 0);
      ninos += Number(f.ninos || 0);
      bebes += Number(f.bebes || 0);
      mascotas += Number(f.mascotas || 0);
    }
  });
  return { adultos, ninos, camas: adultos + ninos, bebes, mascotas };
}

function calcularPesoFamiliaCasa(f, regla = REGLA_REPARTO_CASA) {
  if (!f || f.estado === "Solo visita") return 0;
  const adultos = Math.max(0, Number(f.adultos || 0));
  const ninos = Math.max(0, Number(f.ninos || 0));
  const noches = Math.max(1, Number(f.noches || NOCHES_VIAJE || 2));

  if (regla === "adultos") return adultos;
  if (regla === "adultos_noches") return adultos * noches;
  if (regla === "adultos_ninos50_noches") return (adultos + ninos * 0.5) * noches;
  return adultos + ninos * 0.5;
}

function renderResumenGlobal() {
  const tot = getTotalesGrupo();
  const totalPagado = state.monedero
    .filter((m) => m.estado === "Pagado")
    .reduce((acc, m) => acc + Number(m.cantidad || 0), 0);

  document.getElementById("stat-familias").textContent = state.familias.length;
  document.getElementById("stat-camas").textContent = `${tot.adultos} 🧔 · ${tot.ninos} 👧`;
  document.getElementById("stat-extras").textContent = `${tot.bebes} 👶 · ${tot.mascotas} 🐶`;
  document.getElementById("stat-bote").textContent = formatearEur(totalPagado);

  const nochesBadge = document.getElementById("fechas-noches-badge");
  if (nochesBadge) {
    nochesBadge.textContent = `🌙 Estancia: ${NOCHES_VIAJE} ${NOCHES_VIAJE === 1 ? "noche" : "noches"}`;
  }

  const reglaBadge = document.getElementById("casas-regla-badge");
  if (reglaBadge) {
    reglaBadge.textContent = `Regla: ${REGLAS_ETIQUETAS[REGLA_REPARTO_CASA] || REGLA_REPARTO_CASA}`;
  }
}

// =======================================================
// 5. FASE 2 (LOGÍSTICA EDITABLE CON MODALES)
// =======================================================
function poblarSelectoresFase2() {
  const opciones = [
    `<option value="Por asignar">Por asignar</option>`,
    ...state.familias.map((f) => `<option value="${escapeHtml(f.nombre)}">${escapeHtml(f.nombre)}</option>`)
  ].join("");

  const selHab = document.getElementById("f2-hab-asignado");
  const selMenu = document.getElementById("f2-menu-encargado");
  if (selHab) selHab.innerHTML = opciones;
  if (selMenu) selMenu.innerHTML = opciones;
}

function inicializarFase2() {
  const panel = document.getElementById("fase2-panel");
  const badge = document.getElementById("badge-fase");
  if (!panel) return;

  if (FASE_ACTUAL < 2) {
    panel.classList.add("hidden");
    if (badge) badge.textContent = "🟢 Fase 1: Cuadrando asistentes y fechas";
    return;
  }

  panel.classList.remove("hidden");
  if (badge) badge.textContent = "🟡 Fase 2: Logística de la escapada";

  const dias = Math.max(
    0,
    Math.ceil((new Date(CONFIG_FASE_2.fechaDefinitiva) - new Date()) / 86400000)
  );
  document.getElementById("f2-resumen").textContent =
    `${CONFIG_FASE_2.casaNombre} · ${CONFIG_FASE_2.horarios} · ${NOCHES_VIAJE} noches`;
  document.getElementById("f2-cuenta-atras").innerHTML =
    `⏳ <strong>Cuenta atrás:</strong> faltan ${dias} días para la escapada`;
  document.getElementById("f2-maps").href = CONFIG_FASE_2.mapsUrl;

  const infoBox = document.getElementById("f2-info-practica");
  if (infoBox) {
    const lineas = [];
    if (CONFIG_FASE_2.propietarioContacto) lineas.push(`📞 <strong>Propietario:</strong> ${escapeHtml(CONFIG_FASE_2.propietarioContacto)}`);
    if (CONFIG_FASE_2.recogidaLlaves) lineas.push(`🗝️ <strong>Llaves / llegada:</strong> ${escapeHtml(CONFIG_FASE_2.recogidaLlaves)}`);
    if (CONFIG_FASE_2.sabanasToallas) lineas.push(`🛏️ <strong>Sábanas y toallas:</strong> ${escapeHtml(CONFIG_FASE_2.sabanasToallas)}`);
    if (CONFIG_FASE_2.normasCasa) lineas.push(`📌 <strong>Normas / extras:</strong> ${escapeHtml(CONFIG_FASE_2.normasCasa)}`);
    infoBox.innerHTML = lineas.length
      ? lineas.join("<br>")
      : `<p class="hint" style="margin: 0;">Aún no has rellenado los datos prácticos de la casa. Pulsa <strong>Editar datos de la casa</strong>.</p>`;
  }

  poblarSelectoresFase2();

  const habCont = document.getElementById("f2-habitaciones");
  if (!state.f2Habitaciones.length) {
    habCont.innerHTML = `<p class="hint">Aún no hay habitaciones añadidas en Fase 2.</p>`;
  } else {
    habCont.innerHTML = state.f2Habitaciones
      .map((h) => `
        <div class="item-card">
          <div class="item-header">
            <span class="item-title">🛏️ ${escapeHtml(h.nombre)}</span>
            <span class="pill">${escapeHtml(h.asignado || "Por asignar")}</span>
          </div>
          ${h.camas_desc ? `<div class="item-meta">${escapeHtml(h.camas_desc)}</div>` : ""}
          <div class="item-actions">
            <button class="btn-sm" onclick="reasignarHabitacionF2('${h.id}')">👤 Asignar</button>
            <button class="btn-sm btn-danger" onclick="borrarFase2Item('fase2_habitaciones', '${h.id}')">🗑️</button>
          </div>
        </div>
      `)
      .join("");
  }

  const menuCont = document.getElementById("f2-menu");
  if (!state.f2Menu.length) {
    menuCont.innerHTML = `<p class="hint">Aún no hay turnos de menú configurados en Fase 2.</p>`;
  } else {
    menuCont.innerHTML = state.f2Menu
      .map((m) => `
        <div class="item-card">
          <div class="item-header">
            <span class="item-title">🍽️ ${escapeHtml(m.turno)}</span>
            <span class="pill cat">${escapeHtml(m.encargado || "Por asignar")}</span>
          </div>
          ${m.plato ? `<div class="item-meta">${escapeHtml(m.plato)}</div>` : ""}
          <div class="item-actions">
            <button class="btn-sm" onclick="reasignarMenuF2('${m.id}')">👤 Cambiar encargado</button>
            <button class="btn-sm btn-danger" onclick="borrarFase2Item('fase2_menu', '${m.id}')">🗑️</button>
          </div>
        </div>
      `)
      .join("");
  }
}

document.getElementById("btn-f2-info").addEventListener("click", async () => {
  if (!(await pedirClaveAdmin("editar los datos prácticos de la casa"))) return;
  document.getElementById("f2i-propietario").value = CONFIG_FASE_2.propietarioContacto || "";
  document.getElementById("f2i-llaves").value = CONFIG_FASE_2.recogidaLlaves || "";
  document.getElementById("f2i-sabanas").value = CONFIG_FASE_2.sabanasToallas || "";
  document.getElementById("f2i-normas").value = CONFIG_FASE_2.normasCasa || "";
  abrirModal("modal-f2-info");
});

document.getElementById("form-f2-info").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = document.getElementById("btn-guardar-f2-info");
  btn.disabled = true;
  btn.textContent = "Guardando...";

  const payload = construirPayloadConfig({
    propietario_contacto: document.getElementById("f2i-propietario").value.trim(),
    recogida_llaves: document.getElementById("f2i-llaves").value.trim(),
    sabanas_toallas: document.getElementById("f2i-sabanas").value.trim(),
    normas_casa: document.getElementById("f2i-normas").value.trim()
  });

  ignorarSiguienteEventoLocal = true;
  const { error } = await db.from("config_viaje").upsert([payload]);
  btn.disabled = false;
  btn.textContent = "Guardar datos";

  if (error) {
    ignorarSiguienteEventoLocal = false;
    alert("Error al guardar datos prácticos: " + error.message);
    return;
  }
  cerrarModal("modal-f2-info");
  mostrarToast("✅ Datos prácticos actualizados");
  cargarTodo();
});

document.getElementById("form-f2-habitacion").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!(await pedirClaveAdmin("añadir una habitación"))) return;

  const nombre = document.getElementById("f2-hab-nombre").value.trim();
  const camasDesc = document.getElementById("f2-hab-camas").value.trim();
  const asignado = document.getElementById("f2-hab-asignado").value;

  ignorarSiguienteEventoLocal = true;
  const { error } = await db.from("fase2_habitaciones").insert([
    { nombre, camas_desc: camasDesc, asignado, orden: state.f2Habitaciones.length + 1 }
  ]);
  if (error) {
    ignorarSiguienteEventoLocal = false;
    alert("Error al añadir habitación: " + error.message);
    return;
  }
  e.target.reset();
  cargarTodo();
});

document.getElementById("form-f2-menu").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!(await pedirClaveAdmin("añadir un turno de menú"))) return;

  const turno = document.getElementById("f2-menu-turno").value.trim();
  const plato = document.getElementById("f2-menu-plato").value.trim();
  const encargado = document.getElementById("f2-menu-encargado").value;

  ignorarSiguienteEventoLocal = true;
  const { error } = await db.from("fase2_menu").insert([
    { turno, plato, encargado, orden: state.f2Menu.length + 1 }
  ]);
  if (error) {
    ignorarSiguienteEventoLocal = false;
    alert("Error al añadir turno: " + error.message);
    return;
  }
  e.target.reset();
  cargarTodo();
});

window.reasignarHabitacionF2 = async (id) => {
  if (!(await pedirClaveAdmin("reasignar una habitación"))) return;
  const actual = state.f2Habitaciones.find((h) => String(h.id) === String(id));
  const opciones = ["Por asignar", ...state.familias.map((f) => f.nombre)];
  abrirModalSelectorFamilia({
    titulo: `🛏️ ${actual?.nombre || "Habitación"}`,
    opciones,
    actual: actual?.asignado || "Por asignar",
    onConfirm: async (nueva) => {
      ignorarSiguienteEventoLocal = true;
      const { error } = await db.from("fase2_habitaciones").update({ asignado: nueva }).eq("id", id);
      if (error) alert("Error: " + error.message);
      cargarTodo();
    }
  });
};

window.reasignarMenuF2 = async (id) => {
  if (!(await pedirClaveAdmin("cambiar el encargado del menú"))) return;
  const actual = state.f2Menu.find((m) => String(m.id) === String(id));
  const opciones = ["Por asignar", ...state.familias.map((f) => f.nombre)];
  abrirModalSelectorFamilia({
    titulo: `🍽️ ${actual?.turno || "Turno"}`,
    opciones,
    actual: actual?.encargado || "Por asignar",
    onConfirm: async (nueva) => {
      ignorarSiguienteEventoLocal = true;
      const { error } = await db.from("fase2_menu").update({ encargado: nueva }).eq("id", id);
      if (error) alert("Error: " + error.message);
      cargarTodo();
    }
  });
};

window.borrarFase2Item = async (tabla, id) => {
  if (!(await pedirClaveAdmin("borrar un elemento de Fase 2"))) return;
  if (!confirm("¿Borrar este elemento de Fase 2?")) return;
  ignorarSiguienteEventoLocal = true;
  const { error } = await db.from(tabla).delete().eq("id", id);
  if (error) alert("Error al borrar: " + error.message);
  cargarTodo();
};

// =======================================================
// 6. MÓDULO ASISTENTES (1 ADULTO POR DEFECTO + NOCHES + PIN)
// =======================================================
function resetFormFamilia(ocultar = true) {
  document.getElementById("form-familia").reset();
  document.getElementById("fam-edit-id").value = "";
  document.getElementById("fam-adultos").value = 1;
  document.getElementById("fam-noches").value = NOCHES_VIAJE;
  document.getElementById("fam-form-titulo").textContent = "👥 Apúntate (solo, pareja o familia)";
  document.getElementById("btn-guardar-familia").textContent = "Guardar ficha";
  if (ocultar) togglePanel("panel-form-familia", false);
}

document.getElementById("btn-toggle-form-familia").addEventListener("click", () => {
  const editId = document.getElementById("fam-edit-id").value;
  if (editId) {
    resetFormFamilia(false);
    togglePanel("panel-form-familia", true);
  } else {
    document.getElementById("fam-adultos").value = 1;
    document.getElementById("fam-noches").value = NOCHES_VIAJE;
    togglePanel("panel-form-familia");
  }
});

document.getElementById("btn-cancelar-edit-familia").addEventListener("click", () => resetFormFamilia(true));

async function renombrarFamiliaEnCascada(nombreViejo, nombreNuevo) {
  if (!nombreViejo || !nombreNuevo || nombreViejo === nombreNuevo) return;

  await Promise.all([
    db.from("votos_fechas").update({ familia_nombre: nombreNuevo }).eq("familia_nombre", nombreViejo),
    db.from("fechas").update({ propuesto_por: nombreNuevo }).eq("propuesto_por", nombreViejo),
    db.from("casas").update({ propuesto_por: nombreNuevo }).eq("propuesto_por", nombreViejo),
    db.from("monedero").update({ familia_nombre: nombreNuevo }).eq("familia_nombre", nombreViejo),
    db.from("gastos_compartidos").update({ pagado_por: nombreNuevo }).eq("pagado_por", nombreViejo),
    db.from("ideas").update({ autor: nombreNuevo }).eq("autor", nombreViejo),
    db.from("ideas").update({ encargado: nombreNuevo }).eq("encargado", nombreViejo),
    db.from("comentarios").update({ autor: nombreNuevo }).eq("autor", nombreViejo),
    db.from("fase2_habitaciones").update({ asignado: nombreNuevo }).eq("asignado", nombreViejo),
    db.from("fase2_menu").update({ encargado: nombreNuevo }).eq("encargado", nombreViejo)
  ]);

  for (const g of state.gastos) {
    let cambio = false;
    let nuevosPart = g.participantes;
    let nuevosExactos = g.importes_exactos;

    if (Array.isArray(g.participantes)) {
      nuevosPart = g.participantes.map((p) => {
        if (p === nombreViejo) {
          cambio = true;
          return nombreNuevo;
        }
        if (typeof p === "string" && p.startsWith(`${nombreViejo}|||`)) {
          cambio = true;
          return `${nombreNuevo}|||${p.slice(nombreViejo.length + 3)}`;
        }
        return p;
      });
    }

    if (g.importes_exactos && typeof g.importes_exactos === "object" && Object.prototype.hasOwnProperty.call(g.importes_exactos, nombreViejo)) {
      cambio = true;
      nuevosExactos = { ...g.importes_exactos };
      nuevosExactos[nombreNuevo] = nuevosExactos[nombreViejo];
      delete nuevosExactos[nombreViejo];
    }

    if (cambio) {
      await db
        .from("gastos_compartidos")
        .update({ participantes: nuevosPart, importes_exactos: nuevosExactos })
        .eq("id", g.id);
    }
  }

  if (state.usuarioActivo === nombreViejo) {
    state.usuarioActivo = nombreNuevo;
    localStorage.setItem("escapada_usuario", nombreNuevo);
  }
}

document.getElementById("form-familia").addEventListener("submit", async (e) => {
  e.preventDefault();
  const editId = document.getElementById("fam-edit-id").value.trim();
  const nombre = document.getElementById("fam-nombre").value.trim();
  const pin = document.getElementById("fam-pin").value.trim();

  if (!pin) {
    alert("Debes indicar un PIN personal para proteger tu ficha.");
    return;
  }

  const duplicado = state.familias.find(
    (f) => f.nombre.toLowerCase() === nombre.toLowerCase() && String(f.id) !== String(editId)
  );
  if (duplicado) {
    alert(`Ya existe una ficha llamada "${duplicado.nombre}". Usa un nombre distinto o edita la existente.`);
    return;
  }

  const payload = {
    nombre,
    adultos: Number(document.getElementById("fam-adultos").value),
    ninos: Number(document.getElementById("fam-ninos").value),
    bebes: Number(document.getElementById("fam-bebes").value),
    mascotas: Number(document.getElementById("fam-mascotas").value),
    noches: Math.max(1, Number(document.getElementById("fam-noches").value || NOCHES_VIAJE)),
    nombres_adultos: document.getElementById("fam-nombres-adultos").value.trim(),
    nombres_ninos: document.getElementById("fam-nombres-ninos").value.trim(),
    estado: document.getElementById("fam-estado").value,
    pin,
    alergias: document.getElementById("fam-alergias").value.trim()
  };

  const btn = document.getElementById("btn-guardar-familia");
  btn.disabled = true;
  btn.textContent = "Guardando...";

  ignorarSiguienteEventoLocal = true;
  if (editId) {
    const anterior = state.familias.find((f) => String(f.id) === String(editId));
    const { error } = await db.from("familias").update(payload).eq("id", editId);
    if (error) {
      ignorarSiguienteEventoLocal = false;
      btn.disabled = false;
      btn.textContent = "Guardar cambios";
      alert("Error al actualizar la ficha: " + error.message);
      return;
    }
    if (anterior && anterior.nombre !== nombre) {
      await renombrarFamiliaEnCascada(anterior.nombre, nombre);
    }
    mostrarToast("✅ Ficha actualizada");
  } else {
    const { error } = await db.from("familias").insert([payload]);
    if (error) {
      ignorarSiguienteEventoLocal = false;
      btn.disabled = false;
      btn.textContent = "Guardar ficha";
      alert("Error al guardar la ficha: " + error.message);
      return;
    }
    if (!state.usuarioActivo) {
      state.usuarioActivo = nombre;
      localStorage.setItem("escapada_usuario", nombre);
    }
    mostrarToast("✅ ¡Apuntado en la lista!");
  }

  btn.disabled = false;
  resetFormFamilia(true);
  cargarTodo();
});

window.editarFamilia = async (id) => {
  const f = state.familias.find((item) => String(item.id) === String(id));
  if (!f) return;
  if (!(await verificarPinFamiliaOAdmin(f.nombre, "editar esta ficha"))) return;

  document.getElementById("fam-edit-id").value = f.id;
  document.getElementById("fam-nombre").value = f.nombre || "";
  document.getElementById("fam-adultos").value = f.adultos ?? 1;
  document.getElementById("fam-ninos").value = f.ninos ?? 0;
  document.getElementById("fam-bebes").value = f.bebes ?? 0;
  document.getElementById("fam-mascotas").value = f.mascotas ?? 0;
  document.getElementById("fam-noches").value = f.noches ?? NOCHES_VIAJE;
  document.getElementById("fam-nombres-adultos").value = f.nombres_adultos || "";
  document.getElementById("fam-nombres-ninos").value = f.nombres_ninos || "";
  document.getElementById("fam-estado").value = f.estado || "Confirmado";
  document.getElementById("fam-pin").value = f.pin || "";
  document.getElementById("fam-alergias").value = f.alergias || "";

  document.getElementById("fam-form-titulo").textContent = `✏️ Editando: ${f.nombre}`;
  document.getElementById("btn-guardar-familia").textContent = "Guardar cambios";
  togglePanel("panel-form-familia", true);
};

window.borrarFamilia = async (id) => {
  const f = state.familias.find((item) => String(item.id) === String(id));
  if (!f) return;
  if (!(await verificarPinFamiliaOAdmin(f.nombre, `quitar a "${f.nombre}" de la lista`))) return;
  if (!confirm(`¿Seguro que quieres quitar a "${f.nombre}"?`)) return;

  ignorarSiguienteEventoLocal = true;
  const { error } = await db.from("familias").delete().eq("id", id);
  if (error) {
    ignorarSiguienteEventoLocal = false;
    alert("Error al borrar ficha: " + error.message);
    return;
  }
  mostrarToast("🗑️ Ficha eliminada");
  cargarTodo();
};

document.getElementById("btn-copiar-familias").addEventListener("click", () => {
  const tot = getTotalesGrupo();
  const lineas = [
    `🏡 *Escapada Rural 2027 — Asistentes (${state.familias.length} fichas)*`,
    `👥 ${tot.adultos} adultos · ${tot.ninos} niños · ${tot.bebes} bebés · ${tot.mascotas} mascotas`,
    `🛏️ Camas necesarias: ${tot.camas} (estancia base: ${NOCHES_VIAJE} noches)`,
    ""
  ];
  state.familias.forEach((f) => {
    const ic = f.estado === "Confirmado" ? "✅" : f.estado === "Pendiente" ? "⏳" : "🚗";
    const noc = f.estado === "Solo visita" ? "visita" : `${f.noches || NOCHES_VIAJE} noches`;
    lineas.push(`${ic} *${f.nombre}*: ${f.adultos}A${f.ninos ? ` + ${f.ninos}N` : ""}${f.bebes ? ` + ${f.bebes}B` : ""}${f.mascotas ? ` + ${f.mascotas}🐶` : ""} (${noc})`);
  });
  copiarAlPortapapeles(lineas.join("\n"));
});

function renderFamilias() {
  const cont = document.getElementById("lista-familias");
  const alertBox = document.getElementById("resumen-alergias");
  const avisoExtra = document.getElementById("aviso-familias-extra");

  const pendientes = state.familias.filter((f) => f.estado === "Pendiente");
  const nochesDistintas = state.familias.filter(
    (f) => f.estado !== "Solo visita" && Number(f.noches || NOCHES_VIAJE) !== NOCHES_VIAJE
  );

  const avisos = [];
  if (pendientes.length > 0) {
    avisos.push(`⏳ <strong>Pendientes de confirmar (${pendientes.length}):</strong> ${pendientes.map((f) => escapeHtml(f.nombre)).join(", ")}`);
  }
  if (nochesDistintas.length > 0) {
    avisos.push(`🌙 <strong>Pernoctan noches distintas a las ${NOCHES_VIAJE} del viaje:</strong> ${nochesDistintas.map((f) => `${escapeHtml(f.nombre)} (${f.noches}n)`).join(", ")}`);
  }

  if (avisos.length > 0) {
    avisoExtra.innerHTML = avisos.join("<br>");
    avisoExtra.classList.remove("hidden");
  } else {
    avisoExtra.classList.add("hidden");
  }

  const notasAlergias = state.familias
    .filter((f) => f.alergias)
    .map((f) => `<strong>${escapeHtml(f.nombre)}:</strong> ${escapeHtml(f.alergias)}`);

  if (notasAlergias.length > 0) {
    alertBox.innerHTML = `⚠️ <strong>Notas, edades y alergias del grupo:</strong><br>${notasAlergias.join(" · ")}`;
    alertBox.classList.remove("hidden");
  } else {
    alertBox.classList.add("hidden");
  }

  if (state.familias.length === 0) {
    cont.innerHTML = `<div class="card"><p class="hint" style="margin: 0;">Aún no se ha apuntado nadie. Pulsa <strong>➕ Apuntarse</strong> arriba.</p></div>`;
    return;
  }

  cont.innerHTML = state.familias.map((f) => {
    const noches = Number(f.noches || NOCHES_VIAJE);
    const pillEstado = f.estado === "Confirmado" ? "" : f.estado === "Pendiente" ? "warn" : "neutral";
    const chips = [
      `<span class="chip">🧔 ${f.adultos} ${Number(f.adultos) === 1 ? "adulto" : "adultos"}</span>`,
      f.ninos > 0 ? `<span class="chip">👧 ${f.ninos} ${Number(f.ninos) === 1 ? "niño" : "niños"}</span>` : "",
      f.bebes > 0 ? `<span class="chip">👶 ${f.bebes} ${Number(f.bebes) === 1 ? "bebé" : "bebés"}</span>` : "",
      f.mascotas > 0 ? `<span class="chip">🐶 ${f.mascotas} ${Number(f.mascotas) === 1 ? "mascota" : "mascotas"}</span>` : "",
      f.estado !== "Solo visita" ? `<span class="chip">🌙 ${noches} ${noches === 1 ? "noche" : "noches"}</span>` : ""
    ].filter(Boolean).join("");

    return `
      <div class="item-card">
        <div class="item-header">
          <span class="item-title">${escapeHtml(f.nombre)}</span>
          <span class="pill ${pillEstado}">${escapeHtml(f.estado)}</span>
        </div>
        <div class="chips-row">${chips}</div>
        <div class="item-meta" style="margin-top: 0.45rem;">
          ${f.nombres_adultos ? `👥 <strong>Adultos:</strong> ${escapeHtml(f.nombres_adultos)}<br>` : ""}
          ${f.nombres_ninos ? `👧 <strong>Niños:</strong> ${escapeHtml(f.nombres_ninos)}<br>` : ""}
          ${f.alergias ? `📝 <em>${escapeHtml(f.alergias)}</em><br>` : ""}
          ${!f.pin ? `<small style="color: var(--danger);">🔑 Sin PIN (pide al organizador que lo configure en Editar)</small>` : ""}
        </div>
        <div class="item-actions">
          <button class="btn-sm ${state.usuarioActivo === f.nombre ? "active-vote" : ""}" onclick="seleccionarComoYo('${escapeJs(f.nombre)}')">
            ${state.usuarioActivo === f.nombre ? "✅ Soy yo" : "👤 Soy yo"}
          </button>
          <button class="btn-sm" onclick="editarFamilia('${f.id}')">✏️ Editar</button>
          <button class="btn-sm btn-danger" onclick="borrarFamilia('${f.id}')">🗑️ Quitar</button>
        </div>
      </div>
    `;
  }).join("");
}

window.seleccionarComoYo = (nombre) => {
  state.usuarioActivo = nombre;
  localStorage.setItem("escapada_usuario", nombre);
  actualizarLabelUsuario();
  renderFamilias();
  renderFechas();
  renderGastosCompartidos();
  renderChecklist();
  mostrarToast(`👤 Activo como ${nombre}`);
};

// =======================================================
// 7. MÓDULO FECHAS (ENCUESTA VISUAL ESTILO WHATSAPP)
// =======================================================
function resetFormFecha(ocultar = true) {
  document.getElementById("form-fecha").reset();
  document.getElementById("fecha-edit-id").value = "";
  document.getElementById("fecha-form-titulo").textContent = "📅 Proponer nueva fecha";
  document.getElementById("btn-guardar-fecha").textContent = "Guardar fecha";
  if (ocultar) togglePanel("panel-form-fecha", false);
}

document.getElementById("btn-toggle-form-fecha").addEventListener("click", () => {
  if (document.getElementById("fecha-edit-id").value) {
    resetFormFecha(false);
    togglePanel("panel-form-fecha", true);
  } else {
    togglePanel("panel-form-fecha");
  }
});

document.getElementById("btn-cancelar-edit-fecha").addEventListener("click", () => resetFormFecha(true));

document.getElementById("form-fecha").addEventListener("submit", async (e) => {
  e.preventDefault();
  const editId = document.getElementById("fecha-edit-id").value.trim();
  const etiqueta = document.getElementById("fecha-etiqueta").value.trim();
  const btn = document.getElementById("btn-guardar-fecha");
  btn.disabled = true;

  ignorarSiguienteEventoLocal = true;
  if (editId) {
    const { error } = await db.from("fechas").update({ etiqueta }).eq("id", editId);
    if (error) {
      ignorarSiguienteEventoLocal = false;
      alert("Error al actualizar fecha: " + error.message);
    } else {
      mostrarToast("✅ Fecha actualizada");
    }
  } else {
    const { error } = await db.from("fechas").insert([
      { etiqueta, propuesto_por: state.usuarioActivo || "" }
    ]);
    if (error) {
      ignorarSiguienteEventoLocal = false;
      alert("Error al añadir fecha: " + error.message);
    } else {
      mostrarToast("📅 Fecha añadida");
    }
  }

  btn.disabled = false;
  resetFormFecha(true);
  cargarTodo();
});

window.editarFecha = async (id) => {
  const f = state.fechas.find((item) => String(item.id) === String(id));
  if (!f) return;
  if (!(await verificarPinFamiliaOAdmin(f.propuesto_por, "editar esta fecha"))) return;

  document.getElementById("fecha-edit-id").value = f.id;
  document.getElementById("fecha-etiqueta").value = f.etiqueta || "";
  document.getElementById("fecha-form-titulo").textContent = "✏️ Editar fecha propuesta";
  document.getElementById("btn-guardar-fecha").textContent = "Guardar cambios";
  togglePanel("panel-form-fecha", true);
};

window.borrarFecha = async (id) => {
  const f = state.fechas.find((item) => String(item.id) === String(id));
  if (!f) return;
  if (!(await verificarPinFamiliaOAdmin(f.propuesto_por, "borrar esta fecha"))) return;
  if (!confirm(`¿Seguro que quieres borrar "${f.etiqueta}" y sus votos?`)) return;

  ignorarSiguienteEventoLocal = true;
  await db.from("votos_fechas").delete().eq("fecha_id", id);
  const { error } = await db.from("fechas").delete().eq("id", id);
  if (error) {
    ignorarSiguienteEventoLocal = false;
    alert("Error al borrar fecha: " + error.message);
    return;
  }
  mostrarToast("🗑️ Fecha eliminada");
  cargarTodo();
};

function renderFechas() {
  const cont = document.getElementById("lista-fechas");
  const liderCard = document.getElementById("fechas-lider-card");

  if (state.fechas.length === 0) {
    if (liderCard) liderCard.classList.add("hidden");
    cont.innerHTML = `<div class="card"><p class="hint" style="margin: 0;">No hay fechas propuestas todavía. Pulsa <strong>➕ Proponer fecha</strong> arriba.</p></div>`;
    return;
  }

  const totalFichas = state.familias.length;
  const nombresTodas = state.familias.map((f) => f.nombre);

  const conteos = state.fechas
    .map((f) => {
      const votos = state.votosFechas.filter((v) => v.fecha_id === f.id);
      const si = votos.filter((v) => v.disponibilidad === "si");
      const depende = votos.filter((v) => v.disponibilidad === "depende");
      const no = votos.filter((v) => v.disponibilidad === "no");
      const yaVotaron = new Set(votos.map((v) => v.familia_nombre));
      const faltan = nombresTodas.filter((n) => !yaVotaron.has(n));
      return { ...f, votos, si, depende, no, faltan };
    })
    .sort((a, b) => {
      if (b.si.length !== a.si.length) return b.si.length - a.si.length;
      if (b.depende.length !== a.depende.length) return b.depende.length - a.depende.length;
      return a.no.length - b.no.length;
    });

  const maxSi = conteos.length ? conteos[0].si.length : 0;
  const ganadoras = maxSi > 0 ? conteos.filter((c) => c.si.length === maxSi) : [];

  if (liderCard) {
    if (ganadoras.length === 1) {
      const g = ganadoras[0];
      const baseStr = totalFichas > 0 ? `${g.si.length}/${totalFichas}` : `${g.si.length}`;
      liderCard.innerHTML = `
        <div>
          <div class="poll-leader-title">🏆 Va ganando: ${escapeHtml(g.etiqueta)}</div>
          <small>${g.depende.length ? `Además ${g.depende.length} en "Depende"` : "Opción con más votos positivos"}</small>
        </div>
        <span class="pill">✅ ${baseStr} Sí</span>
      `;
      liderCard.classList.remove("hidden");
    } else if (ganadoras.length > 1) {
      const baseStr = totalFichas > 0 ? `${maxSi}/${totalFichas}` : `${maxSi}`;
      liderCard.innerHTML = `
        <div>
          <div class="poll-leader-title">⚖️ Empate en cabeza (${ganadoras.length} opciones)</div>
          <small>${ganadoras.map((g) => escapeHtml(g.etiqueta)).join(" · ")}</small>
        </div>
        <span class="pill">✅ ${baseStr} Sí</span>
      `;
      liderCard.classList.remove("hidden");
    } else {
      liderCard.innerHTML = `
        <div class="poll-leader-title">🗳️ Encuesta abierta · ¡Vota tus fechas disponibles!</div>
      `;
      liderCard.classList.remove("hidden");
    }
  }

  cont.innerHTML = conteos.map((f) => {
    const esGanadora = maxSi > 0 && f.si.length === maxSi;
    const votoObj = f.votos.find((v) => v.familia_nombre === state.usuarioActivo);
    const miVoto = votoObj?.disponibilidad;

    const denom = Math.max(totalFichas, f.votos.length, 1);
    const pctSi = Math.round((f.si.length / denom) * 100);
    const pctDep = Math.round((f.depende.length / denom) * 100);
    const pctNo = Math.min(100 - pctSi - pctDep, Math.round((f.no.length / denom) * 100));
    const ratioVotado = totalFichas > 0 ? `${f.votos.length}/${totalFichas} votaron` : `${f.votos.length} votos`;

    return `
      <div class="item-card ${esGanadora ? "winner" : ""}">
        <div class="item-header">
          <span class="item-title">${esGanadora ? "🏆 " : "📅 "}${escapeHtml(f.etiqueta)}</span>
          <span class="pill ${esGanadora ? "" : "neutral"}">${f.si.length} Sí</span>
        </div>

        <div class="poll-bar" aria-label="Resultado de votación">
          <div class="poll-seg-si" style="width: ${pctSi}%;"></div>
          <div class="poll-seg-dep" style="width: ${pctDep}%;"></div>
          <div class="poll-seg-no" style="width: ${pctNo}%;"></div>
        </div>

        <div class="poll-stats-row">
          <span>✅ ${f.si.length} Sí · 🤔 ${f.depende.length} Dep. · ❌ ${f.no.length} No</span>
          <span>${ratioVotado}</span>
        </div>

        <div class="item-meta">
          ${f.propuesto_por ? `<small>Propuesto por <strong>${escapeHtml(f.propuesto_por)}</strong></small><br>` : ""}
          ${f.si.length ? `✅ <strong>Pueden:</strong> ${f.si.map((v) => escapeHtml(v.familia_nombre)).join(", ")}<br>` : ""}
          ${f.depende.length ? `🤔 <strong>Depende:</strong> ${f.depende.map((v) => escapeHtml(v.familia_nombre)).join(", ")}<br>` : ""}
          ${f.no.length ? `❌ <strong>No pueden:</strong> ${f.no.map((v) => escapeHtml(v.familia_nombre)).join(", ")}` : ""}
        </div>

        ${f.faltan.length > 0 ? `<div class="poll-missing">⏳ <strong>Faltan por votar (${f.faltan.length}):</strong> ${f.faltan.map((n) => escapeHtml(n)).join(", ")}</div>` : ""}

        <div class="item-actions">
          <button class="btn-sm ${miVoto === "si" ? "active-vote" : ""}" onclick="votarFecha('${f.id}', 'si')">✅ Sí</button>
          <button class="btn-sm ${miVoto === "depende" ? "active-warn" : ""}" onclick="votarFecha('${f.id}', 'depende')">🤔 Depende</button>
          <button class="btn-sm ${miVoto === "no" ? "active-danger" : ""}" onclick="votarFecha('${f.id}', 'no')">❌ No</button>
          ${votoObj ? `<button class="btn-sm" onclick="quitarVotoFecha('${votoObj.id}')">↩️ Quitar</button>` : ""}
          <button class="btn-sm" onclick="editarFecha('${f.id}')">✏️</button>
          <button class="btn-sm btn-danger" onclick="borrarFecha('${f.id}')">🗑️</button>
        </div>
      </div>
    `;
  }).join("");
}

window.votarFecha = async (fechaId, disponibilidad) => {
  if (!state.usuarioActivo) {
    if (state.familias.length > 0) {
      const nombres = state.familias.map((f) => f.nombre);
      abrirModalSelectorFamilia({
        titulo: "👤 ¿Quién vota?",
        opciones: nombres,
        actual: nombres[0],
        onConfirm: async (elegida) => {
          state.usuarioActivo = elegida;
          localStorage.setItem("escapada_usuario", elegida);
          actualizarLabelUsuario();
          await window.votarFecha(fechaId, disponibilidad);
        }
      });
      return;
    }
    mostrarToast("Apunta primero tu ficha en la pestaña Asistentes");
    return;
  }

  const quien = state.usuarioActivo;
  const existente = state.votosFechas.find(
    (v) => v.fecha_id === fechaId && v.familia_nombre === quien
  );

  ignorarSiguienteEventoLocal = true;
  if (existente) {
    if (existente.disponibilidad === disponibilidad) {
      await db.from("votos_fechas").delete().eq("id", existente.id);
    } else {
      await db.from("votos_fechas").update({ disponibilidad }).eq("id", existente.id);
    }
  } else {
    await db.from("votos_fechas").insert([{ fecha_id: fechaId, familia_nombre: quien, disponibilidad }]);
  }
  cargarTodo();
};

window.quitarVotoFecha = async (votoId) => {
  ignorarSiguienteEventoLocal = true;
  await db.from("votos_fechas").delete().eq("id", votoId);
  cargarTodo();
};

// =======================================================
// 8. MÓDULO CASAS (EDICIÓN PROTEGIDA + CÁLCULO POR REGLA)
// =======================================================
function resetFormCasa(ocultar = true) {
  document.getElementById("form-casa").reset();
  document.getElementById("casa-edit-id").value = "";
  document.getElementById("casa-form-titulo").textContent = "🏠 Añadir casa rural candidata";
  document.getElementById("btn-guardar-casa").textContent = "Guardar casa";
  if (ocultar) togglePanel("panel-form-casa", false);
}

document.getElementById("btn-toggle-form-casa").addEventListener("click", () => {
  if (document.getElementById("casa-edit-id").value) {
    resetFormCasa(false);
    togglePanel("panel-form-casa", true);
  } else {
    togglePanel("panel-form-casa");
  }
});

document.getElementById("btn-cancelar-edit-casa").addEventListener("click", () => resetFormCasa(true));

document.getElementById("form-casa").addEventListener("submit", async (e) => {
  e.preventDefault();
  const editId = document.getElementById("casa-edit-id").value.trim();
  const payload = {
    nombre: document.getElementById("casa-nombre").value.trim(),
    zona: document.getElementById("casa-zona").value.trim(),
    url: document.getElementById("casa-url").value.trim(),
    precio_total: parseNumero(document.getElementById("casa-precio").value),
    capacidad: Number(document.getElementById("casa-capacidad").value),
    dormitorios: Number(document.getElementById("casa-dormitorios").value || 0),
    camas: Number(document.getElementById("casa-camas").value || 0),
    camas_matrimonio: Number(document.getElementById("casa-matrimonio").value || 0),
    camas_individuales: Number(document.getElementById("casa-individuales").value || 0),
    cunas: Number(document.getElementById("casa-cunas").value || 0),
    extras: document.getElementById("casa-extras").value.trim()
  };

  const btn = document.getElementById("btn-guardar-casa");
  btn.disabled = true;

  ignorarSiguienteEventoLocal = true;
  if (editId) {
    const { error } = await db.from("casas").update(payload).eq("id", editId);
    if (error) {
      ignorarSiguienteEventoLocal = false;
      alert("Error al actualizar casa: " + error.message);
    } else {
      mostrarToast("✅ Casa actualizada");
    }
  } else {
    payload.propuesto_por = state.usuarioActivo || "";
    const { error } = await db.from("casas").insert([payload]);
    if (error) {
      ignorarSiguienteEventoLocal = false;
      alert("Error al añadir casa: " + error.message);
    } else {
      mostrarToast("🏠 Casa añadida");
    }
  }

  btn.disabled = false;
  resetFormCasa(true);
  cargarTodo();
});

window.editarCasa = async (id) => {
  const c = state.casas.find((item) => String(item.id) === String(id));
  if (!c) return;
  if (!(await verificarPinFamiliaOAdmin(c.propuesto_por, `editar "${c.nombre}"`))) return;

  document.getElementById("casa-edit-id").value = c.id;
  document.getElementById("casa-nombre").value = c.nombre || "";
  document.getElementById("casa-zona").value = c.zona || "";
  document.getElementById("casa-url").value = c.url || "";
  document.getElementById("casa-precio").value = c.precio_total ?? "";
  document.getElementById("casa-capacidad").value = c.capacidad ?? "";
  document.getElementById("casa-dormitorios").value = c.dormitorios || "";
  document.getElementById("casa-camas").value = c.camas || "";
  document.getElementById("casa-matrimonio").value = c.camas_matrimonio || "";
  document.getElementById("casa-individuales").value = c.camas_individuales || "";
  document.getElementById("casa-cunas").value = c.cunas || "";
  document.getElementById("casa-extras").value = c.extras || "";

  document.getElementById("casa-form-titulo").textContent = `✏️ Editando: ${c.nombre}`;
  document.getElementById("btn-guardar-casa").textContent = "Guardar cambios";
  togglePanel("panel-form-casa", true);
};

window.borrarCasa = async (id) => {
  const c = state.casas.find((item) => String(item.id) === String(id));
  if (!c) return;
  if (!(await verificarPinFamiliaOAdmin(c.propuesto_por, `borrar "${c.nombre}"`))) return;
  if (!confirm(`¿Seguro que quieres borrar "${c.nombre}"?`)) return;

  ignorarSiguienteEventoLocal = true;
  const { error } = await db.from("casas").delete().eq("id", id);
  if (error) {
    ignorarSiguienteEventoLocal = false;
    alert("Error al borrar casa: " + error.message);
    return;
  }
  mostrarToast("🗑️ Casa eliminada");
  cargarTodo();
};

window.elegirCasaGanadora = async (casaId) => {
  if (!(await pedirClaveAdmin("elegir la casa ganadora"))) return;
  const casa = state.casas.find((c) => String(c.id) === String(casaId));
  if (!casa) return;

  if (!confirm(`¿Marcar "${casa.nombre}" (${formatearEur(casa.precio_total)}) como casa ganadora?\n\nEsto actualizará la Fase 2 y activará la tabla de cuotas sobre el precio total en el Monedero.`)) {
    return;
  }

  const activarFase2 = confirm("¿Quieres activar también la Fase 2 ahora mismo?");
  const payload = construirPayloadConfig({
    fase: activarFase2 ? 2 : FASE_ACTUAL,
    casa_nombre: casa.nombre,
    objetivo_total: Number(casa.precio_total || 0)
  });

  ignorarSiguienteEventoLocal = true;
  const { error } = await db.from("config_viaje").upsert([payload]);
  if (error) {
    ignorarSiguienteEventoLocal = false;
    alert("Error al guardar la casa ganadora: " + error.message);
    return;
  }
  mostrarToast(`🏆 ¡"${casa.nombre}" fijada como ganadora!`);
  cargarTodo();
};

function renderCasas() {
  const cont = document.getElementById("lista-casas");
  const tot = getTotalesGrupo();

  if (state.casas.length === 0) {
    cont.innerHTML = `<div class="card"><p class="hint" style="margin: 0;">Todavía no hay casas candidatas. Pulsa <strong>➕ Añadir casa</strong> arriba.</p></div>`;
    return;
  }

  const pesoTotalRegla = state.familias.reduce((acc, f) => acc + calcularPesoFamiliaCasa(f), 0);
  const usaNoches = REGLA_REPARTO_CASA.includes("noches");

  cont.innerHTML = state.casas.map((c) => {
    const cabe = c.capacidad >= tot.camas;
    const porAdulto = tot.adultos > 0 ? Math.round(c.precio_total / tot.adultos) : c.precio_total;
    const unidades50 = tot.adultos + tot.ninos * 0.5;
    const porAdulto50 = unidades50 > 0 ? Math.round(c.precio_total / unidades50) : c.precio_total;
    const porUnidadRegla = pesoTotalRegla > 0 ? (c.precio_total / pesoTotalRegla) : 0;

    const marcado = esMarcado("escapada_likes_casas", c.id);
    const esGanadora = CONFIG_FASE_2.casaNombre === c.nombre && OBJETIVO_TOTAL > 0;

    const chips = [
      Number(c.dormitorios) > 0 ? `<span class="chip">🚪 ${c.dormitorios} dorm.</span>` : "",
      Number(c.camas) > 0 ? `<span class="chip">🛏️ ${c.camas} camas</span>` : "",
      Number(c.camas_matrimonio) > 0 ? `<span class="chip">💑 ${c.camas_matrimonio} matr.</span>` : "",
      Number(c.camas_individuales) > 0 ? `<span class="chip">🛌 ${c.camas_individuales} indiv.</span>` : "",
      Number(c.cunas) > 0 ? `<span class="chip">🍼 ${c.cunas} cunas</span>` : ""
    ].filter(Boolean).join("");

    const lineaNoches = usaNoches && porUnidadRegla > 0
      ? `<br>🌙 <strong>Según regla activa (${NOCHES_VIAJE}n base):</strong> ~<strong>${Math.round(porUnidadRegla * NOCHES_VIAJE)} €</strong>/adulto completo (${formatearEur(porUnidadRegla)}/noche)`
      : "";

    return `
      <div class="item-card ${esGanadora ? "winner" : ""}">
        <div class="item-header">
          <div>
            <span class="item-title">${esGanadora ? "🏆 " : "🏠 "}${escapeHtml(c.nombre)}</span>
            <div class="item-meta">${escapeHtml(c.zona)}${c.propuesto_por ? ` · por ${escapeHtml(c.propuesto_por)}` : ""}</div>
          </div>
          <div class="item-amount-col">
            <span class="item-amount">${formatearEur(c.precio_total)}</span>
            <span class="pill ${cabe ? "" : "danger"}">${cabe ? `✅ ${c.capacidad} pl.` : `⚠️ Faltan ${tot.camas - c.capacidad}`}</span>
          </div>
        </div>
        ${chips ? `<div class="chips-row">${chips}</div>` : ""}
        <div class="item-meta" style="margin-top: 0.45rem;">
          💶 ~<strong>${porAdulto} €/adulto</strong> (o ~<strong>${porAdulto50} €</strong> con niños 50%)${lineaNoches}
          ${c.extras ? `<br>✨ ${escapeHtml(c.extras)}` : ""}
          ${c.url ? `<br>🔗 <a href="${escapeHtml(c.url)}" target="_blank" rel="noopener">Ver anuncio de la casa</a>` : ""}
        </div>
        <div class="item-actions">
          <button class="btn-sm ${marcado ? "active-vote" : ""}" onclick="alternarVoto('casas', 'escapada_likes_casas', '${c.id}', ${c.votos})">
            ${marcado ? "💚 Te gusta" : "❤️ Me gusta"} (${c.votos})
          </button>
          <button class="btn-sm" onclick="elegirCasaGanadora('${c.id}')">🏆 Ganadora</button>
          <button class="btn-sm" onclick="editarCasa('${c.id}')">✏️</button>
          <button class="btn-sm btn-danger" onclick="borrarCasa('${c.id}')">🗑️</button>
        </div>
      </div>
    `;
  }).join("");
}

// =======================================================
// 9. MÓDULO MONEDERO — SUB-PESTAÑA 4A: BOTE Y CUOTAS
// =======================================================
function actualizarBarraProgreso(barraId, badgeId, actual, objetivo) {
  const barra = document.getElementById(barraId);
  const badge = document.getElementById(badgeId);
  const obj = Math.max(1, Number(objetivo || 0));
  const pctReal = Math.round((actual / obj) * 100);
  const pctVisual = Math.min(100, Math.max(0, pctReal));
  const clase = actual >= obj ? "prog-done" : pctReal >= 50 ? "prog-mid" : "prog-low";

  if (barra) {
    barra.style.width = `${pctVisual}%`;
    barra.classList.remove("prog-low", "prog-mid", "prog-done");
    barra.classList.add(clase);
  }
  if (badge) {
    badge.classList.remove("prog-low", "prog-mid", "prog-done");
    badge.classList.add(clase);
    if (actual >= obj) {
      const sobra = actual - obj;
      badge.textContent = sobra > 0.01 ? `✅ Cubierto (+${formatearEur(sobra)})` : "✅ 100% · Cubierto";
    } else {
      badge.textContent = `${pctReal}%`;
    }
  }
}

document.getElementById("btn-toggle-form-monedero").addEventListener("click", () => {
  if (state.usuarioActivo && !document.getElementById("mon-familia").value.trim()) {
    document.getElementById("mon-familia").value = state.usuarioActivo;
  }
  togglePanel("panel-form-monedero");
});

document.getElementById("btn-cancelar-monedero").addEventListener("click", () => {
  document.getElementById("form-monedero").reset();
  document.getElementById("mon-cantidad").value = 50;
  togglePanel("panel-form-monedero", false);
});

document.getElementById("form-monedero").addEventListener("submit", async (e) => {
  e.preventDefault();
  const cantidad = parseNumero(document.getElementById("mon-cantidad").value);
  if (isNaN(cantidad) || cantidad <= 0) {
    alert("Introduce una cantidad válida mayor que 0.");
    return;
  }

  const btn = document.getElementById("btn-guardar-monedero");
  btn.disabled = true;

  const payload = {
    familia_nombre: document.getElementById("mon-familia").value.trim(),
    cantidad,
    metodo: document.getElementById("mon-metodo").value,
    estado: document.getElementById("mon-estado").value,
    notas: document.getElementById("mon-notas").value.trim()
  };

  ignorarSiguienteEventoLocal = true;
  const { error } = await db.from("monedero").insert([payload]);
  btn.disabled = false;

  if (error) {
    ignorarSiguienteEventoLocal = false;
    alert("Error al registrar en el bote: " + error.message);
    return;
  }

  e.target.reset();
  document.getElementById("mon-cantidad").value = 50;
  togglePanel("panel-form-monedero", false);
  mostrarToast("💰 Aportación registrada en el bote");
  cargarTodo();
});

function calcularTablaCuotasBote() {
  const baseTotal = OBJETIVO_TOTAL > 0 ? OBJETIVO_TOTAL : OBJETIVO_BOTE;
  const etiquetaBase = OBJETIVO_TOTAL > 0 ? `Precio casa (${formatearEur(OBJETIVO_TOTAL)})` : `Señal (${formatearEur(OBJETIVO_BOTE)})`;
  const familiasActivas = state.familias.filter((f) => f.estado !== "Solo visita");
  const pesoTotal = familiasActivas.reduce((acc, f) => acc + calcularPesoFamiliaCasa(f), 0);

  const pagadoPorFam = {};
  const pendPorFam = {};

  state.monedero.forEach((m) => {
    const k = m.familia_nombre || "Sin nombre";
    if (m.estado === "Pagado") pagadoPorFam[k] = (pagadoPorFam[k] || 0) + Number(m.cantidad || 0);
    else pendPorFam[k] = (pendPorFam[k] || 0) + Number(m.cantidad || 0);
  });

  const nombresSet = new Set([
    ...familiasActivas.map((f) => f.nombre),
    ...Object.keys(pagadoPorFam),
    ...Object.keys(pendPorFam)
  ]);

  const filas = Array.from(nombresSet).map((nombre) => {
    const fam = state.familias.find((f) => f.nombre === nombre);
    const peso = fam ? calcularPesoFamiliaCasa(fam) : 0;
    const cuota = pesoTotal > 0 && peso > 0 ? Math.round((baseTotal * peso / pesoTotal) * 100) / 100 : 0;
    const pagado = Math.round((pagadoPorFam[nombre] || 0) * 100) / 100;
    const pendienteRegistro = Math.round((pendPorFam[nombre] || 0) * 100) / 100;
    const diferencia = Math.round((pagado - cuota) * 100) / 100;
    const noches = fam ? Number(fam.noches || NOCHES_VIAJE) : null;
    return { nombre, cuota, pagado, pendienteRegistro, diferencia, noches };
  });

  return { baseTotal, etiquetaBase, filas };
}

document.getElementById("btn-copiar-bote").addEventListener("click", () => {
  const { etiquetaBase, filas } = calcularTablaCuotasBote();
  const totalPagado = state.monedero
    .filter((m) => m.estado === "Pagado")
    .reduce((acc, m) => acc + Number(m.cantidad || 0), 0);

  const lineas = [
    `🏠 *Bote Escapada Rural 2027*`,
    `💰 Recaudado: *${formatearEur(totalPagado)}* · Base: ${etiquetaBase}`,
    `📐 Regla: ${REGLAS_ETIQUETAS[REGLA_REPARTO_CASA]}`,
    ""
  ];
  filas.forEach((r) => {
    const estado = r.diferencia >= -0.01
      ? `✅ Al día${r.diferencia > 0.01 ? ` (+${formatearEur(r.diferencia)})` : ""}`
      : `⏳ Falta ${formatearEur(-r.diferencia)}`;
    lineas.push(`• *${r.nombre}*: cuota ${formatearEur(r.cuota)} · pagado ${formatearEur(r.pagado)} → ${estado}`);
  });
  copiarAlPortapapeles(lineas.join("\n"));
});

function renderMonedero() {
  const cont = document.getElementById("lista-monedero");
  const totalPagado = state.monedero
    .filter((m) => m.estado === "Pagado")
    .reduce((acc, m) => acc + Number(m.cantidad || 0), 0);

  document.getElementById("monedero-total").textContent = formatearEur(totalPagado);
  document.getElementById("monedero-objetivo").textContent = formatearEur(OBJETIVO_BOTE);
  actualizarBarraProgreso("monedero-barra", "monedero-pct-senal", totalPagado, OBJETIVO_BOTE);

  const totalWrap = document.getElementById("monedero-total-wrap");
  if (totalWrap) {
    if (OBJETIVO_TOTAL > 0) {
      totalWrap.classList.remove("hidden");
      document.getElementById("monedero-total-2").textContent = formatearEur(totalPagado);
      document.getElementById("monedero-objetivo-total").textContent = formatearEur(OBJETIVO_TOTAL);
      actualizarBarraProgreso("monedero-barra-total", "monedero-pct-total", totalPagado, OBJETIVO_TOTAL);
    } else {
      totalWrap.classList.add("hidden");
    }
  }

  // Tabla compacta sin scroll horizontal (estado apilado sobre los 2 decimales)
  const { etiquetaBase, filas } = calcularTablaCuotasBote();
  document.getElementById("monedero-base-badge").textContent = `Base: ${etiquetaBase}`;
  document.getElementById("monedero-regla-info").textContent =
    `Regla activa: ${REGLAS_ETIQUETAS[REGLA_REPARTO_CASA]} (editable en ⚙️ Ajustes).`;

  const tablaWrap = document.getElementById("monedero-tabla-cuotas");
  if (filas.length === 0) {
    tablaWrap.innerHTML = `<p class="hint" style="margin: 0;">Añade asistentes para ver cuánto corresponde aportar a cada ficha.</p>`;
  } else {
    tablaWrap.innerHTML = `
      <table class="quota-table">
        <thead>
          <tr>
            <th>Asistente</th>
            <th class="num">Cuota</th>
            <th class="num">Pagado</th>
            <th class="num">Estado</th>
          </tr>
        </thead>
        <tbody>
          ${filas.map((r) => {
            let celdaEstado = `
              <div class="quota-status ok">
                <span class="quota-status-label">✅</span>
                <span class="quota-status-val">Al día</span>
              </div>
            `;
            if (r.diferencia < -0.01) {
              celdaEstado = `
                <div class="quota-status warn">
                  <span class="quota-status-label">Falta</span>
                  <span class="quota-status-val">${formatearEur(-r.diferencia)}</span>
                </div>
              `;
            } else if (r.diferencia > 0.01) {
              celdaEstado = `
                <div class="quota-status ok">
                  <span class="quota-status-label">Sobra</span>
                  <span class="quota-status-val">+${formatearEur(r.diferencia)}</span>
                </div>
              `;
            }

            const extraPend = r.pendienteRegistro > 0
              ? `<br><small style="color: var(--warn);">⏳ ${formatearEur(r.pendienteRegistro)} pend.</small>`
              : "";
            return `
              <tr>
                <td class="quota-name"><strong>${escapeHtml(r.nombre)}</strong>${r.noches ? ` <small style="color: var(--text-muted);">(${r.noches}n)</small>` : ""}${extraPend}</td>
                <td class="num">${formatearEur(r.cuota)}</td>
                <td class="num">${formatearEur(r.pagado)}</td>
                <td class="num">${celdaEstado}</td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    `;
  }

  if (state.monedero.length === 0) {
    cont.innerHTML = `<div class="card"><p class="hint" style="margin: 0;">Aún no hay aportaciones registradas en el bote.</p></div>`;
    return;
  }

  cont.innerHTML = state.monedero.map((m) => `
    <div class="item-card">
      <div class="item-header">
        <span class="item-title">${escapeHtml(m.familia_nombre)}</span>
        <div class="item-amount-col">
          <span class="item-amount">${formatearEur(m.cantidad)}</span>
          <span class="pill ${m.estado === "Pagado" ? "" : "warn"}">${m.estado === "Pagado" ? "✅ Pagado" : "⏳ Pendiente"}</span>
        </div>
      </div>
      <div class="item-meta">
        Método: <strong>${escapeHtml(m.metodo)}</strong>${m.notas ? ` · ${escapeHtml(m.notas)}` : ""}${m.created_at ? ` · ${formatearFecha(m.created_at)}` : ""}
      </div>
      <div class="item-actions">
        <button class="btn-sm" onclick="alternarPago('${m.id}', '${m.estado}')">
          ${m.estado === "Pagado" ? "🔒 Marcar pendiente" : "✅ Confirmar pago"}
        </button>
        <button class="btn-sm btn-danger" onclick="borrarMonederoAdmin('${m.id}')">🗑️ Borrar</button>
      </div>
    </div>
  `).join("");
}

window.alternarPago = async (id, estadoActual) => {
  if (!(await pedirClaveAdmin("cambiar el estado de un pago del bote"))) return;
  const nuevo = estadoActual === "Pagado" ? "Pendiente" : "Pagado";
  ignorarSiguienteEventoLocal = true;
  const { error } = await db.from("monedero").update({ estado: nuevo }).eq("id", id);
  if (error) alert("Error: " + error.message);
  cargarTodo();
};

window.borrarMonederoAdmin = async (id) => {
  if (!(await pedirClaveAdmin("borrar un movimiento del bote"))) return;
  if (!confirm("¿Seguro que quieres borrar este movimiento del bote?")) return;
  ignorarSiguienteEventoLocal = true;
  const { error } = await db.from("monedero").delete().eq("id", id);
  if (error) alert("Error: " + error.message);
  cargarTodo();
};

// =======================================================
// 10. SUB-PESTAÑA 4B: GASTOS COMPARTIDOS (SPLITWISE PRO)
// =======================================================
function actualizarVisibilidadRepartoGasto() {
  const val = document.getElementById("gasto-reparto").value;
  document.getElementById("gasto-participantes-wrap").classList.toggle("hidden", val !== "seleccion");
  document.getElementById("gasto-personas-wrap").classList.toggle("hidden", val !== "personas");
  document.getElementById("gasto-exactos-wrap").classList.toggle("hidden", val !== "exacto");
  if (val === "exacto") actualizarEstadoExactos();
}

document.getElementById("gasto-reparto").addEventListener("change", actualizarVisibilidadRepartoGasto);
document.getElementById("gasto-importe").addEventListener("input", actualizarEstadoExactos);

function actualizarEstadoExactos() {
  const estadoEl = document.getElementById("gasto-exactos-estado");
  if (!estadoEl) return;
  const total = parseNumero(document.getElementById("gasto-importe").value) || 0;
  let suma = 0;
  document.querySelectorAll(".gasto-exacto-input").forEach((inp) => {
    const v = parseNumero(inp.value);
    if (!isNaN(v) && v > 0) suma += v;
  });
  const diff = Math.round((total - suma) * 100) / 100;
  if (Math.abs(diff) <= 0.02 && total > 0) {
    estadoEl.style.color = "var(--primary-mid)";
    estadoEl.textContent = `✅ Cuadra exacto: ${formatearEur(suma)} de ${formatearEur(total)}`;
  } else {
    estadoEl.style.color = diff > 0 ? "var(--warn)" : "var(--danger)";
    estadoEl.textContent = diff > 0
      ? `⏳ Faltan ${formatearEur(diff)} por asignar (llevas ${formatearEur(suma)})`
      : `⚠️ Te pasas por ${formatearEur(-diff)} (llevas ${formatearEur(suma)})`;
  }
}

function resetFormGasto(ocultar = true) {
  document.getElementById("form-gasto").reset();
  document.getElementById("gasto-edit-id").value = "";
  document.getElementById("gasto-form-titulo").textContent = "🧾 Añadir gasto compartido";
  document.getElementById("btn-guardar-gasto").textContent = "Guardar gasto";
  const ticketActual = document.getElementById("gasto-ticket-actual");
  ticketActual.textContent = "";
  ticketActual.classList.add("hidden");
  actualizarVisibilidadRepartoGasto();
  actualizarLabelUsuario();
  if (ocultar) togglePanel("panel-form-gasto", false);
}

document.getElementById("btn-toggle-form-gasto").addEventListener("click", () => {
  if (document.getElementById("gasto-edit-id").value) {
    resetFormGasto(false);
    togglePanel("panel-form-gasto", true);
  } else {
    togglePanel("panel-form-gasto");
  }
});

document.getElementById("btn-cancelar-edit-gasto").addEventListener("click", () => resetFormGasto(true));

document.querySelectorAll("#filtros-gastos .filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("#filtros-gastos .filter-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.filtroGasto = btn.dataset.gfiltro;
    renderGastosCompartidos();
  });
});

function getFamiliasActivasGastos() {
  return state.familias.filter((f) => f.estado !== "Solo visita");
}

function getAdultosDeFamilia(f) {
  const nombres = (f.nombres_adultos || "")
    .split(",")
    .map((n) => n.trim())
    .filter(Boolean);
  if (nombres.length > 0) return nombres;
  const total = Math.max(1, Number(f.adultos || 1));
  return Array.from({ length: total }, (_, idx) => `${f.nombre} (Adulto ${idx + 1})`);
}

function renderSelectoresGastos() {
  const selPagador = document.getElementById("gasto-pagador");
  const contChecks = document.getElementById("gasto-participantes-lista");
  const contPersonas = document.getElementById("gasto-personas-lista");
  const contExactos = document.getElementById("gasto-exactos-lista");
  if (!selPagador || !contChecks) return;

  const familias = state.familias;
  if (familias.length === 0) {
    selPagador.innerHTML = `<option value="">Apunta primero una ficha</option>`;
    contChecks.innerHTML = `<p class="hint">Añade asistentes primero.</p>`;
    if (contPersonas) contPersonas.innerHTML = `<p class="hint">Añade asistentes primero.</p>`;
    if (contExactos) contExactos.innerHTML = `<p class="hint">Añade asistentes primero.</p>`;
    return;
  }

  const prev = selPagador.value || state.usuarioActivo;
  selPagador.innerHTML = familias
    .map((f) => `<option value="${escapeHtml(f.nombre)}">${escapeHtml(f.nombre)}</option>`)
    .join("");
  if (prev && familias.some((f) => f.nombre === prev)) {
    selPagador.value = prev;
  }

  contChecks.innerHTML = familias
    .map((f) => `
      <label class="check-item">
        <input type="checkbox" class="gasto-part-check" value="${escapeHtml(f.nombre)}" checked />
        <span>${escapeHtml(f.nombre)}</span>
      </label>
    `)
    .join("");

  if (contPersonas) {
    const itemsPersonas = [];
    familias.forEach((f) => {
      getAdultosDeFamilia(f).forEach((persona) => {
        const valor = `${f.nombre}|||${persona}`;
        itemsPersonas.push(`
          <label class="check-item">
            <input type="checkbox" class="gasto-pers-check" value="${escapeHtml(valor)}" checked />
            <span>${escapeHtml(persona)} <small>(${escapeHtml(f.nombre)})</small></span>
          </label>
        `);
      });
    });
    contPersonas.innerHTML = itemsPersonas.join("");
  }

  if (contExactos) {
    contExactos.innerHTML = familias
      .map((f) => `
        <div class="exact-row">
          <span>${escapeHtml(f.nombre)}</span>
          <input type="number" class="gasto-exacto-input" data-familia="${escapeHtml(f.nombre)}" min="0" step="0.01" placeholder="0.00" />
        </div>
      `)
      .join("");
    contExactos.querySelectorAll(".gasto-exacto-input").forEach((inp) => {
      inp.addEventListener("input", actualizarEstadoExactos);
    });
  }
}

async function comprimirImagenSiProcede(file) {
  if (!file || !file.type || !file.type.startsWith("image/")) {
    return { blob: file, ext: (file?.name?.split(".").pop() || "pdf").toLowerCase() };
  }
  try {
    const url = URL.createObjectURL(file);
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    URL.revokeObjectURL(url);

    const maxDim = 1280;
    let w = img.width;
    let h = img.height;
    if (w > maxDim || h > maxDim) {
      if (w >= h) {
        h = Math.round((h * maxDim) / w);
        w = maxDim;
      } else {
        w = Math.round((w * maxDim) / h);
        h = maxDim;
      }
    }

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, w, h);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.72));
    if (blob && blob.size < file.size) {
      return { blob, ext: "jpg" };
    }
  } catch {
    // Fallback al archivo original
  }
  return { blob: file, ext: (file.name.split(".").pop() || "jpg").toLowerCase() };
}

document.getElementById("form-gasto").addEventListener("submit", async (e) => {
  e.preventDefault();
  const editId = document.getElementById("gasto-edit-id").value.trim();
  const pagadoPor = document.getElementById("gasto-pagador").value;
  if (!pagadoPor) {
    alert("Primero debe haber al menos un asistente apuntado.");
    return;
  }

  const importe = parseNumero(document.getElementById("gasto-importe").value);
  if (isNaN(importe) || importe <= 0) {
    alert("Introduce un importe válido mayor que 0.");
    return;
  }

  const concepto = document.getElementById("gasto-concepto").value.trim();
  const categoria = document.getElementById("gasto-categoria").value;
  const tipoReparto = document.getElementById("gasto-reparto").value;

  let participantes = [];
  let importesExactos = {};

  if (tipoReparto === "seleccion") {
    participantes = Array.from(document.querySelectorAll(".gasto-part-check:checked")).map((c) => c.value);
    if (participantes.length === 0) {
      alert("Marca al menos un participante.");
      return;
    }
  } else if (tipoReparto === "personas") {
    participantes = Array.from(document.querySelectorAll(".gasto-pers-check:checked")).map((c) => c.value);
    if (participantes.length === 0) {
      alert("Marca al menos una persona participante.");
      return;
    }
  } else if (tipoReparto === "exacto") {
    let suma = 0;
    document.querySelectorAll(".gasto-exacto-input").forEach((inp) => {
      const val = parseNumero(inp.value);
      if (!isNaN(val) && val > 0) {
        importesExactos[inp.dataset.familia] = Math.round(val * 100) / 100;
        suma += val;
      }
    });
    if (Object.keys(importesExactos).length === 0) {
      alert("Introduce al menos un importe exacto.");
      return;
    }
    if (Math.abs(suma - importe) > 0.05) {
      alert(`La suma de importes exactos (${formatearEur(suma)}) no coincide con el total (${formatearEur(importe)}).`);
      return;
    }
  }

  const btn = document.getElementById("btn-guardar-gasto");
  btn.disabled = true;
  btn.textContent = "Guardando...";

  const gastoExistente = editId ? state.gastos.find((g) => String(g.id) === String(editId)) : null;
  let ticketUrl = gastoExistente ? gastoExistente.ticket_url : null;

  const fileInput = document.getElementById("gasto-ticket");
  const file = fileInput?.files?.[0];

  if (file) {
    btn.textContent = "Subiendo ticket...";
    const { blob, ext } = await comprimirImagenSiProcede(file);
    const fileName = `ticket_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error: upErr } = await db.storage.from("tickets").upload(fileName, blob, {
      cacheControl: "3600",
      upsert: false
    });
    if (upErr) {
      alert("No se pudo subir el ticket: " + upErr.message);
      btn.disabled = false;
      btn.textContent = editId ? "Guardar cambios" : "Guardar gasto";
      return;
    }
    const { data: pubData } = db.storage.from("tickets").getPublicUrl(fileName);
    ticketUrl = pubData?.publicUrl || null;
  }

  const payload = {
    pagado_por: pagadoPor,
    concepto,
    categoria,
    importe,
    tipo_reparto: tipoReparto,
    participantes,
    importes_exactos: importesExactos,
    ticket_url: ticketUrl
  };

  ignorarSiguienteEventoLocal = true;
  const { error } = editId
    ? await db.from("gastos_compartidos").update(payload).eq("id", editId)
    : await db.from("gastos_compartidos").insert([payload]);

  btn.disabled = false;
  if (error) {
    ignorarSiguienteEventoLocal = false;
    btn.textContent = editId ? "Guardar cambios" : "Guardar gasto";
    alert("Error al guardar el gasto: " + error.message);
    return;
  }

  mostrarToast(editId ? "✅ Gasto actualizado" : "🧾 Gasto añadido");
  resetFormGasto(true);
  cargarTodo();
});

window.editarGasto = async (id) => {
  const g = state.gastos.find((item) => String(item.id) === String(id));
  if (!g || g.tipo_reparto === "liquidacion") return;
  if (!(await verificarPinFamiliaOAdmin(g.pagado_por, `editar el gasto "${g.concepto}"`))) return;

  document.getElementById("gasto-edit-id").value = g.id;
  document.getElementById("gasto-pagador").value = g.pagado_por;
  document.getElementById("gasto-importe").value = g.importe;
  document.getElementById("gasto-concepto").value = g.concepto;

  const selCat = document.getElementById("gasto-categoria");
  const catNormalizada = g.categoria === "Gasolina / Coche" ? "Transporte común" : (g.categoria || "Otros");
  selCat.value = Array.from(selCat.options).some((o) => o.value === catNormalizada) ? catNormalizada : "Otros";

  document.getElementById("gasto-reparto").value = g.tipo_reparto || "adultos";
  actualizarVisibilidadRepartoGasto();

  if (g.tipo_reparto === "seleccion" && Array.isArray(g.participantes)) {
    document.querySelectorAll(".gasto-part-check").forEach((c) => {
      c.checked = g.participantes.includes(c.value);
    });
  } else if (g.tipo_reparto === "personas" && Array.isArray(g.participantes)) {
    document.querySelectorAll(".gasto-pers-check").forEach((c) => {
      c.checked = g.participantes.includes(c.value);
    });
  } else if (g.tipo_reparto === "exacto" && g.importes_exactos) {
    document.querySelectorAll(".gasto-exacto-input").forEach((inp) => {
      inp.value = g.importes_exactos[inp.dataset.familia] ?? "";
    });
    actualizarEstadoExactos();
  }

  const ticketActual = document.getElementById("gasto-ticket-actual");
  if (g.ticket_url) {
    ticketActual.textContent = "📎 Este gasto ya tiene un ticket adjunto (sube otro solo si quieres reemplazarlo).";
    ticketActual.classList.remove("hidden");
  } else {
    ticketActual.classList.add("hidden");
  }

  document.getElementById("gasto-form-titulo").textContent = `✏️ Editando: ${g.concepto}`;
  document.getElementById("btn-guardar-gasto").textContent = "Guardar cambios";
  togglePanel("panel-form-gasto", true);
};

function calcularCuotasDeUnGasto(g, activas) {
  const cuotas = {};
  const imp = Number(g.importe || 0);
  if (imp <= 0 || g.tipo_reparto === "liquidacion") return cuotas;

  if (g.tipo_reparto === "exacto" && g.importes_exactos && typeof g.importes_exactos === "object") {
    Object.entries(g.importes_exactos).forEach(([fam, val]) => {
      const n = Number(val || 0);
      if (n > 0) cuotas[fam] = (cuotas[fam] || 0) + n;
    });
    return cuotas;
  }

  if (g.tipo_reparto === "personas") {
    const lista = Array.isArray(g.participantes) ? g.participantes : [];
    const parte = lista.length > 0 ? imp / lista.length : 0;
    lista.forEach((entrada) => {
      const familia = String(entrada).split("|||")[0];
      cuotas[familia] = (cuotas[familia] || 0) + parte;
    });
    return cuotas;
  }

  if (g.tipo_reparto === "seleccion") {
    const lista = Array.isArray(g.participantes) && g.participantes.length > 0
      ? g.participantes
      : activas.map((f) => f.nombre);
    const parte = lista.length > 0 ? imp / lista.length : 0;
    lista.forEach((nombre) => {
      cuotas[nombre] = (cuotas[nombre] || 0) + parte;
    });
    return cuotas;
  }

  if (g.tipo_reparto === "familias") {
    const lista = activas.length > 0 ? activas : state.familias;
    const parte = lista.length > 0 ? imp / lista.length : 0;
    lista.forEach((f) => {
      cuotas[f.nombre] = (cuotas[f.nombre] || 0) + parte;
    });
    return cuotas;
  }

  const lista = activas.length > 0 ? activas : state.familias;
  const totalAdultos = lista.reduce((acc, f) => acc + Math.max(1, Number(f.adultos || 1)), 0);
  if (totalAdultos > 0) {
    lista.forEach((f) => {
      const peso = Math.max(1, Number(f.adultos || 1));
      cuotas[f.nombre] = (cuotas[f.nombre] || 0) + (imp * peso) / totalAdultos;
    });
  }
  return cuotas;
}

function calcularBalancesYLiquidacion() {
  const activas = getFamiliasActivasGastos();
  const balances = {};
  const asegurar = (nombre) => {
    if (!balances[nombre]) {
      balances[nombre] = { comprasReales: 0, pagado: 0, cuota: 0, neto: 0 };
    }
  };

  state.familias.forEach((f) => asegurar(f.nombre));

  let totalGastos = 0;

  state.gastos.forEach((g) => {
    const imp = Number(g.importe || 0);
    if (imp <= 0) return;

    asegurar(g.pagado_por);
    balances[g.pagado_por].pagado += imp;

    if (g.tipo_reparto === "liquidacion") {
      const receptor = Array.isArray(g.participantes) ? g.participantes[0] : null;
      if (receptor) {
        asegurar(receptor);
        balances[receptor].cuota += imp;
      }
      return;
    }

    balances[g.pagado_por].comprasReales += imp;
    totalGastos += imp;

    const cuotas = calcularCuotasDeUnGasto(g, activas);
    Object.entries(cuotas).forEach(([nombre, parte]) => {
      asegurar(nombre);
      balances[nombre].cuota += parte;
    });
  });

  Object.keys(balances).forEach((nombre) => {
    balances[nombre].neto = Math.round((balances[nombre].pagado - balances[nombre].cuota) * 100) / 100;
  });

  const deudores = [];
  const acreedores = [];

  Object.entries(balances).forEach(([nombre, b]) => {
    if (b.neto < -0.01) deudores.push({ nombre, cantidad: -b.neto });
    else if (b.neto > 0.01) acreedores.push({ nombre, cantidad: b.neto });
  });

  deudores.sort((a, b) => b.cantidad - a.cantidad);
  acreedores.sort((a, b) => b.cantidad - a.cantidad);

  const transferencias = [];
  let i = 0, j = 0;
  while (i < deudores.length && j < acreedores.length) {
    const pago = Math.min(deudores[i].cantidad, acreedores[j].cantidad);
    if (pago > 0.01) {
      transferencias.push({
        de: deudores[i].nombre,
        a: acreedores[j].nombre,
        cantidad: Math.round(pago * 100) / 100
      });
    }
    deudores[i].cantidad -= pago;
    acreedores[j].cantidad -= pago;
    if (deudores[i].cantidad <= 0.01) i++;
    if (acreedores[j].cantidad <= 0.01) j++;
  }

  return { balances, transferencias, totalGastos };
}

document.getElementById("btn-copiar-bizums").addEventListener("click", () => {
  const { transferencias, totalGastos } = calcularBalancesYLiquidacion();
  const lineas = [
    `🧾 *Gastos compartidos — Escapada Rural 2027*`,
    `💶 Total gastado en compras: *${formatearEur(totalGastos)}*`,
    ""
  ];
  if (transferencias.length === 0) {
    lineas.push("✅ ¡Todas las cuentas están saldadas a cero!");
  } else {
    lineas.push("💸 *Bizums pendientes:*");
    transferencias.forEach((t) => {
      lineas.push(`• *${t.de}* → *${formatearEur(t.cantidad)}* a *${t.a}*`);
    });
  }
  copiarAlPortapapeles(lineas.join("\n"));
});

function renderGastosCompartidos() {
  const contResumen = document.getElementById("resumen-liquidacion");
  const contLista = document.getElementById("lista-gastos");
  const banner = document.getElementById("mi-balance-banner");
  if (!contResumen || !contLista) return;

  if (state.gastos.length === 0) {
    if (banner) banner.classList.add("hidden");
    contResumen.classList.add("hidden");
    contLista.innerHTML = `<div class="card"><p class="hint" style="margin: 0;">Todavía no hay gastos compartidos. Pulsa <strong>➕ Nuevo gasto</strong> arriba cuando alguien adelante una compra común.</p></div>`;
    return;
  }

  const activas = getFamiliasActivasGastos();
  const { balances, transferencias, totalGastos } = calcularBalancesYLiquidacion();

  if (banner) {
    const yo = state.usuarioActivo;
    if (yo && balances[yo]) {
      const miNeto = balances[yo].neto;
      banner.classList.remove("hidden", "pos", "neg", "zero");
      if (miNeto > 0.01) {
        banner.classList.add("pos");
        banner.innerHTML = `
          <div>
            <strong>${escapeHtml(yo)}</strong><br>
            <small>Has comprado por ${formatearEur(balances[yo].comprasReales)}</small>
          </div>
          <div class="my-balance-big">🟢 Te deben ${formatearEur(miNeto)}</div>
        `;
      } else if (miNeto < -0.01) {
        banner.classList.add("neg");
        banner.innerHTML = `
          <div>
            <strong>${escapeHtml(yo)}</strong><br>
            <small>Has comprado por ${formatearEur(balances[yo].comprasReales)}</small>
          </div>
          <div class="my-balance-big">🔴 Debes ${formatearEur(-miNeto)}</div>
        `;
      } else {
        banner.classList.add("zero");
        banner.innerHTML = `
          <div><strong>${escapeHtml(yo)}</strong></div>
          <div class="my-balance-big">✅ Estás al día (0,00 €)</div>
        `;
      }
    } else {
      banner.classList.add("hidden");
    }
  }

  contResumen.classList.remove("hidden");
  const filasBalances = Object.entries(balances)
    .filter(([, b]) => b.pagado > 0 || b.cuota > 0)
    .map(([nombre, b]) => {
      const clase = b.neto >= 0 ? "balance-pos" : "balance-neg";
      const signo = b.neto > 0 ? "+" : "";
      return `
        <div class="bizum-row">
          <span><strong>${escapeHtml(nombre)}</strong> <small style="color: var(--text-muted);">(compró ${formatearEur(b.comprasReales)})</small></span>
          <span class="${clase}">${signo}${formatearEur(b.neto)}</span>
        </div>
      `;
    })
    .join("");

  const filasBizums = transferencias.length === 0
    ? `<p class="hint" style="margin: 0.4rem 0 0;">✅ ¡Todas las cuentas están saldadas a cero!</p>`
    : transferencias
        .map((t) => `
          <div class="bizum-row">
            <span>💸 <strong>${escapeHtml(t.de)}</strong> → <strong>${formatearEur(t.cantidad)}</strong> a <strong>${escapeHtml(t.a)}</strong></span>
            <button class="btn-sm" onclick="abrirModalSaldar('${escapeJs(t.de)}', '${escapeJs(t.a)}', ${t.cantidad})">
              ✅ Saldar
            </button>
          </div>
        `)
        .join("");

  contResumen.innerHTML = `
    <h3>📊 Balances del viaje (Total compras: ${formatearEur(totalGastos)})</h3>
    ${filasBalances}
    <h3 style="margin-top: 1rem;">💸 Quién hace Bizum a quién</h3>
    ${filasBizums}
  `;

  const yo = state.usuarioActivo;
  const filtrados = state.gastos.filter((g) => {
    if (state.filtroGasto === "GASTOS") return g.tipo_reparto !== "liquidacion";
    if (state.filtroGasto === "LIQUIDACIONES") return g.tipo_reparto === "liquidacion";
    if (state.filtroGasto === "MIOS") {
      if (!yo) return true;
      if (g.pagado_por === yo) return true;
      if (g.tipo_reparto === "liquidacion") return Array.isArray(g.participantes) && g.participantes.includes(yo);
      const cuotas = calcularCuotasDeUnGasto(g, activas);
      return Number(cuotas[yo] || 0) > 0;
    }
    return true;
  });

  if (filtrados.length === 0) {
    contLista.innerHTML = `<div class="card"><p class="hint" style="margin: 0;">No hay movimientos en este filtro.</p></div>`;
    return;
  }

  const textoReparto = {
    adultos: "Por adulto",
    familias: "Por ficha / familia",
    seleccion: "Solo algunas fichas",
    personas: "Por persona",
    exacto: "Importes exactos",
    liquidacion: "Liquidación Bizum"
  };

  contLista.innerHTML = filtrados.map((g) => {
    const esLiq = g.tipo_reparto === "liquidacion";
    let extraPart = "";
    if (g.tipo_reparto === "seleccion" && Array.isArray(g.participantes) && g.participantes.length) {
      extraPart = ` (${g.participantes.map((p) => escapeHtml(p)).join(", ")})`;
    } else if (g.tipo_reparto === "personas" && Array.isArray(g.participantes) && g.participantes.length) {
      const nombres = g.participantes.map((p) => escapeHtml(String(p).split("|||")[1] || p));
      extraPart = ` (${nombres.join(", ")})`;
    } else if (g.tipo_reparto === "exacto" && g.importes_exactos) {
      const pares = Object.entries(g.importes_exactos).map(([k, v]) => `${escapeHtml(k)}: ${formatearEur(v)}`);
      if (pares.length) extraPart = ` (${pares.join(", ")})`;
    }

    let badgePersonal = "";
    if (!esLiq && yo) {
      const cuotas = calcularCuotasDeUnGasto(g, activas);
      const miCuota = Number(cuotas[yo] || 0);
      if (g.pagado_por === yo) {
        const prestado = Math.max(0, Number(g.importe || 0) - miCuota);
        badgePersonal = prestado > 0.01
          ? `<span class="share-badge lent">Prestaste ${formatearEur(prestado)}</span>`
          : `<span class="share-badge none">Solo tú</span>`;
      } else if (miCuota > 0.01) {
        badgePersonal = `<span class="share-badge owe">Tu parte: ${formatearEur(miCuota)}</span>`;
      } else {
        badgePersonal = `<span class="share-badge none">No participas</span>`;
      }
    }

    const catMostrar = g.categoria === "Gasolina / Coche" ? "Transporte común" : (g.categoria || "Gasto");

    return `
      <div class="item-card" ${esLiq ? 'style="background: #f6fbf8; border-style: dashed;"' : ""}>
        <div class="item-header">
          <div>
            <span class="item-title">${esLiq ? "💸 " : ""}${escapeHtml(g.concepto)}</span>
            <div class="item-meta">Pagó <strong>${escapeHtml(g.pagado_por)}</strong> · ${formatearFecha(g.created_at)}</div>
          </div>
          <div class="item-amount-col">
            <span class="item-amount">${formatearEur(g.importe)}</span>
            ${badgePersonal || `<span class="pill cat">${escapeHtml(catMostrar)}</span>`}
          </div>
        </div>
        <div class="item-meta">
          ${!esLiq ? `<span class="pill cat" style="margin-right: 0.35rem;">${escapeHtml(catMostrar)}</span>` : ""}
          Reparto: <strong>${textoReparto[g.tipo_reparto] || g.tipo_reparto}</strong>${extraPart}
        </div>
        <div class="item-actions">
          ${g.ticket_url ? `<a href="${escapeHtml(g.ticket_url)}" target="_blank" rel="noopener" class="btn-sm">📸 Ver ticket</a>` : ""}
          ${!esLiq ? `<button class="btn-sm" onclick="editarGasto('${g.id}')">✏️ Editar</button>` : ""}
          <button class="btn-sm btn-danger" onclick="borrarGastoProtegido('${g.id}')">🗑️ Borrar</button>
        </div>
      </div>
    `;
  }).join("");
}

// Modal de Saldar Bizum (con importe parcial editable y PIN del receptor o Admin)
let saldarPendiente = null;

window.abrirModalSaldar = (de, a, cantidad) => {
  saldarPendiente = { de, a, cantidad };
  document.getElementById("modal-saldar-desc").innerHTML =
    `<strong>${escapeHtml(de)}</strong> paga a <strong>${escapeHtml(a)}</strong>. Si solo ha enviado una parte, ajusta el importe.`;
  document.getElementById("saldar-importe").value = Number(cantidad).toFixed(2);
  document.getElementById("saldar-pin").value = "";
  document.getElementById("saldar-error").classList.add("hidden");

  const pinWrap = document.getElementById("saldar-pin-wrap");
  const pinInput = document.getElementById("saldar-pin");
  if (state.adminUnlocked) {
    pinWrap.classList.add("hidden");
    pinInput.required = false;
  } else {
    pinWrap.classList.remove("hidden");
    pinInput.required = true;
    const famRec = state.familias.find((f) => f.nombre === a);
    document.getElementById("saldar-pin-label").textContent = famRec?.pin
      ? `PIN de "${a}" (o clave de organizador)`
      : `Clave de organizador ("${a}" no tiene PIN)`;
  }

  abrirModal("modal-saldar");
};

document.getElementById("form-saldar").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!saldarPendiente) return;

  const { de, a } = saldarPendiente;
  const importe = parseNumero(document.getElementById("saldar-importe").value);
  if (isNaN(importe) || importe <= 0) {
    alert("Introduce un importe válido mayor que 0.");
    return;
  }

  if (!state.adminUnlocked) {
    const entrada = document.getElementById("saldar-pin").value.trim();
    const famRec = state.familias.find((f) => f.nombre === a);
    const pinRec = (famRec?.pin || "").trim();
    const esAdmin = await esClaveAdmin(entrada);
    const esPin = pinRec && entrada.toUpperCase() === pinRec.toUpperCase();
    if (!esAdmin && !esPin) {
      document.getElementById("saldar-error").classList.remove("hidden");
      return;
    }
    if (esAdmin) activarAdminSesion();
  }

  const btn = document.getElementById("btn-confirmar-saldar");
  btn.disabled = true;
  btn.textContent = "Registrando...";

  ignorarSiguienteEventoLocal = true;
  const { error } = await db.from("gastos_compartidos").insert([
    {
      pagado_por: de,
      concepto: `Bizum saldado (${de} → ${a})`,
      categoria: "Liquidación",
      importe,
      tipo_reparto: "liquidacion",
      participantes: [a],
      importes_exactos: {},
      ticket_url: null
    }
  ]);

  btn.disabled = false;
  btn.textContent = "✅ Confirmar pago";

  if (error) {
    ignorarSiguienteEventoLocal = false;
    alert("Error al registrar liquidación: " + error.message);
    return;
  }

  cerrarModal("modal-saldar");
  saldarPendiente = null;
  mostrarToast(`💸 Pago de ${formatearEur(importe)} confirmado`);
  cargarTodo();
});

window.borrarGastoProtegido = async (id) => {
  const g = state.gastos.find((item) => String(item.id) === String(id));
  if (!g) return;
  const ok = g.tipo_reparto === "liquidacion"
    ? await pedirClaveAdmin("borrar una liquidación Bizum")
    : await verificarPinFamiliaOAdmin(g.pagado_por, `borrar "${g.concepto}"`);
  if (!ok) return;
  if (!confirm(`¿Seguro que quieres borrar "${g.concepto}"?`)) return;

  ignorarSiguienteEventoLocal = true;
  const { error } = await db.from("gastos_compartidos").delete().eq("id", id);
  if (error) {
    ignorarSiguienteEventoLocal = false;
    alert("Error al borrar gasto: " + error.message);
    return;
  }
  mostrarToast("🗑️ Movimiento eliminado");
  cargarTodo();
};

// =======================================================
// 11. MÓDULO IDEAS (5A) Y CHECKLIST DEDICADA (5B)
// =======================================================
document.getElementById("btn-toggle-form-idea").addEventListener("click", () => {
  if (state.usuarioActivo && !document.getElementById("idea-autor").value.trim()) {
    document.getElementById("idea-autor").value = state.usuarioActivo;
  }
  togglePanel("panel-form-idea");
});

document.getElementById("btn-cancelar-idea").addEventListener("click", () => {
  document.getElementById("form-idea").reset();
  togglePanel("panel-form-idea", false);
});

document.getElementById("form-idea").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = document.getElementById("btn-guardar-idea");
  btn.disabled = true;

  const payload = {
    categoria: document.getElementById("idea-categoria").value,
    autor: document.getElementById("idea-autor").value.trim(),
    titulo: document.getElementById("idea-titulo").value.trim(),
    descripcion: document.getElementById("idea-desc").value.trim(),
    encargado: "",
    completado: false
  };

  ignorarSiguienteEventoLocal = true;
  const { error } = await db.from("ideas").insert([payload]);
  btn.disabled = false;

  if (error) {
    ignorarSiguienteEventoLocal = false;
    alert("Error al publicar idea: " + error.message);
    return;
  }

  e.target.reset();
  togglePanel("panel-form-idea", false);
  mostrarToast("💡 Idea publicada");
  cargarTodo();
});

document.querySelectorAll("#filtros-ideas .filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("#filtros-ideas .filter-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.filtroIdea = btn.dataset.cat;
    renderIdeas();
  });
});

// Añadido rápido en 1 línea para Checklist (5B)
document.getElementById("form-checklist-rapido").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = document.getElementById("check-rapido-titulo");
  const titulo = input.value.trim();
  if (!titulo) return;

  const btn = document.getElementById("btn-guardar-check");
  btn.disabled = true;

  ignorarSiguienteEventoLocal = true;
  const { error } = await db.from("ideas").insert([
    {
      categoria: "Qué no olvidar",
      autor: state.usuarioActivo || "Grupo",
      titulo,
      descripcion: "",
      encargado: "",
      completado: false
    }
  ]);

  btn.disabled = false;
  if (error) {
    ignorarSiguienteEventoLocal = false;
    alert("Error al añadir a la checklist: " + error.message);
    return;
  }

  input.value = "";
  mostrarToast("✅ Añadido a la checklist");
  cargarTodo();
});

window.asignarmeChecklist = async (id) => {
  const item = state.ideas.find((i) => String(i.id) === String(id));
  if (!item) return;

  let quien = state.usuarioActivo;
  if (!quien) {
    if (state.familias.length > 0) {
      const nombres = state.familias.map((f) => f.nombre);
      abrirModalSelectorFamilia({
        titulo: "🙋 ¿Quién se encarga de llevarlo?",
        opciones: nombres,
        actual: nombres[0],
        onConfirm: async (elegida) => {
          state.usuarioActivo = elegida;
          localStorage.setItem("escapada_usuario", elegida);
          actualizarLabelUsuario();
          await window.asignarmeChecklist(id);
        }
      });
      return;
    }
    mostrarToast("Elige primero tu ficha arriba");
    return;
  }

  const nuevoEncargado = item.encargado === quien ? "" : quien;
  ignorarSiguienteEventoLocal = true;
  const { error } = await db.from("ideas").update({ encargado: nuevoEncargado }).eq("id", id);
  if (error) alert("Error: " + error.message);
  cargarTodo();
};

window.alternarCompletadoChecklist = async (id) => {
  const item = state.ideas.find((i) => String(i.id) === String(id));
  if (!item) return;
  ignorarSiguienteEventoLocal = true;
  const { error } = await db.from("ideas").update({ completado: !item.completado }).eq("id", id);
  if (error) alert("Error: " + error.message);
  cargarTodo();
};

window.borrarIdeaProtegida = async (id) => {
  const item = state.ideas.find((i) => String(i.id) === String(id));
  if (!item) return;
  if (!(await verificarPinFamiliaOAdmin(item.autor, `borrar "${item.titulo}"`))) return;
  if (!confirm(`¿Seguro que quieres borrar "${item.titulo}"?`)) return;

  ignorarSiguienteEventoLocal = true;
  const { error } = await db.from("ideas").delete().eq("id", id);
  if (error) alert("Error al borrar: " + error.message);
  cargarTodo();
};

function renderIdeas() {
  const cont = document.getElementById("lista-ideas");
  const soloIdeas = state.ideas.filter((i) => i.categoria !== "Qué no olvidar");
  const filtradas = state.filtroIdea === "TODAS"
    ? soloIdeas
    : soloIdeas.filter((i) => i.categoria === state.filtroIdea);

  if (filtradas.length === 0) {
    cont.innerHTML = `<div class="card"><p class="hint" style="margin: 0;">No hay propuestas en esta categoría. Pulsa <strong>➕ Nueva idea</strong> arriba.</p></div>`;
    return;
  }

  cont.innerHTML = filtradas.map((i) => {
    const apoyado = esMarcado("escapada_apoyos_ideas", i.id);
    return `
      <div class="item-card">
        <div class="item-header">
          <span class="item-title">${escapeHtml(i.titulo)}</span>
          <span class="pill cat">${escapeHtml(i.categoria)}</span>
        </div>
        <div class="item-meta">
          ${i.descripcion ? `${escapeHtml(i.descripcion)}<br>` : ""}
          Propuesto por: <strong>${escapeHtml(i.autor || "Anónimo")}</strong>
        </div>
        <div class="item-actions">
          <button class="btn-sm ${apoyado ? "active-vote" : ""}" onclick="alternarVoto('ideas', 'escapada_apoyos_ideas', '${i.id}', ${i.votos})">
            ${apoyado ? "✅ Apoyado" : "👍 Me apunto"} (${i.votos})
          </button>
          <button class="btn-sm btn-danger" onclick="borrarIdeaProtegida('${i.id}')">🗑️</button>
        </div>
      </div>
    `;
  }).join("");
}

function renderChecklist() {
  const cont = document.getElementById("lista-checklist");
  const resumenEl = document.getElementById("checklist-resumen");
  const badgeTab = document.getElementById("badge-checklist-tab");
  if (!cont || !resumenEl) return;

  const items = state.ideas
    .filter((i) => i.categoria === "Qué no olvidar")
    .sort((a, b) => {
      if (Boolean(a.completado) !== Boolean(b.completado)) return a.completado ? 1 : -1;
      return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    });

  const total = items.length;
  const listas = items.filter((i) => i.completado).length;
  const sinAsignar = items.filter((i) => !i.completado && !i.encargado).length;

  if (badgeTab) {
    badgeTab.textContent = total > 0 ? `(${listas}/${total})` : "";
  }

  const pct = total > 0 ? Math.round((listas / total) * 100) : 0;
  const claseBarra = total > 0 && listas === total ? "prog-done" : pct >= 50 ? "prog-mid" : "prog-low";

  resumenEl.innerHTML = `
    <div class="progress-info" style="margin-bottom: 0.4rem;">
      <span><strong>🎒 Checklist del grupo:</strong> ${listas} / ${total} listas</span>
      <span class="pill ${sinAsignar > 0 ? "warn" : ""}">${sinAsignar > 0 ? `${sinAsignar} sin asignar` : (total > 0 ? "✅ Todo asignado" : "Vacía")}</span>
    </div>
    <div class="progress-bar">
      <div class="progress-fill ${claseBarra}" style="width: ${pct}%;"></div>
    </div>
  `;

  if (total === 0) {
    cont.innerHTML = `<div class="card"><p class="hint" style="margin: 0;">Todavía no hay nada en la checklist. Añade arriba cosas clave (carbón, botiquín, cafetera, hielos...) para repartir quién las lleva.</p></div>`;
    return;
  }

  cont.innerHTML = items.map((i) => {
    const loLlevoYo = Boolean(i.encargado && i.encargado === state.usuarioActivo);
    const pillEncargado = i.encargado
      ? `<span class="pill">🙋 Lo lleva: ${escapeHtml(i.encargado)}</span>`
      : `<span class="pill warn">⏳ Sin asignar</span>`;

    return `
      <div class="checklist-row ${i.completado ? "is-done" : ""}">
        <button
          type="button"
          class="check-toggle-btn ${i.completado ? "checked" : ""}"
          onclick="alternarCompletadoChecklist('${i.id}')"
          aria-label="Marcar como listo"
          title="${i.completado ? "Marcar como pendiente" : "Marcar como listo"}"
        >✓</button>
        <div class="checklist-content">
          <div class="checklist-title">${escapeHtml(i.titulo)}</div>
          ${i.descripcion ? `<div class="checklist-desc">${escapeHtml(i.descripcion)}</div>` : ""}
          <div class="checklist-meta-row">
            ${pillEncargado}
            <div class="toolbar-group">
              <button type="button" class="btn-sm ${loLlevoYo ? "active-vote" : ""}" onclick="asignarmeChecklist('${i.id}')">
                ${loLlevoYo ? "↩️ Soltar" : "🙋 Lo llevo yo"}
              </button>
              <button type="button" class="btn-sm btn-danger" onclick="borrarIdeaProtegida('${i.id}')">🗑️</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

// =======================================================
// 12. COMENTARIOS COLAPSABLES POR APARTADO
// =======================================================
document.querySelectorAll(".form-comentario").forEach((form) => {
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const apartado = form.dataset.apartado;
    const autorInput = form.querySelector(".com-autor");
    const textoInput = form.querySelector(".com-texto");
    const autor = autorInput.value.trim();
    const texto = textoInput.value.trim();
    if (!autor || !texto) return;

    const btn = form.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;

    ignorarSiguienteEventoLocal = true;
    const { error } = await db.from("comentarios").insert([{ apartado, autor, texto }]);
    if (btn) btn.disabled = false;

    if (error) {
      ignorarSiguienteEventoLocal = false;
      alert("Error al publicar comentario: " + error.message);
      return;
    }

    if (!state.usuarioActivo) {
      state.usuarioActivo = autor;
      localStorage.setItem("escapada_usuario", autor);
    }
    textoInput.value = "";
    actualizarLabelUsuario();
    cargarTodo();
  });
});

window.responderComentario = (apartado, autor) => {
  const form = document.querySelector(`.form-comentario[data-apartado="${apartado}"]`);
  if (!form) return;
  const details = form.closest("details");
  if (details) details.open = true;
  const textoInput = form.querySelector(".com-texto");
  textoInput.value = `@${autor}: `;
  textoInput.focus();
  form.scrollIntoView({ behavior: "smooth", block: "center" });
};

window.borrarComentarioProtegido = async (id) => {
  const c = state.comentarios.find((item) => String(item.id) === String(id));
  if (!c) return;
  if (!(await verificarPinFamiliaOAdmin(c.autor, "borrar este comentario"))) return;
  if (!confirm("¿Seguro que quieres borrar este comentario?")) return;

  ignorarSiguienteEventoLocal = true;
  const { error } = await db.from("comentarios").delete().eq("id", id);
  if (error) alert("Error al borrar comentario: " + error.message);
  cargarTodo();
};

function renderComentariosApartado(apartado, contenedorId, contadorId) {
  const cont = document.getElementById(contenedorId);
  const badge = document.getElementById(contadorId);
  if (!cont) return;

  const lista = state.comentarios.filter((c) => c.apartado === apartado);
  if (badge) badge.textContent = String(lista.length);

  if (lista.length === 0) {
    cont.innerHTML = `<p class="hint" style="margin: 0;">Aún no hay comentarios en este apartado.</p>`;
    return;
  }

  cont.innerHTML = lista.map((c) => `
    <div class="item-card">
      <div class="item-header">
        <span class="item-title">💬 ${escapeHtml(c.autor)}</span>
        <span class="pill neutral">${formatearFecha(c.created_at)}</span>
      </div>
      <div class="item-meta">${escapeHtml(c.texto)}</div>
      <div class="item-actions">
        <button class="btn-sm" onclick="responderComentario('${apartado}', '${escapeJs(c.autor)}')">↩️ Responder</button>
        <button class="btn-sm btn-danger" onclick="borrarComentarioProtegido('${c.id}')">🗑️</button>
      </div>
    </div>
  `).join("");
}

function renderTodosComentarios() {
  renderComentariosApartado("familias", "comentarios-familias", "count-com-familias");
  renderComentariosApartado("fechas", "comentarios-fechas", "count-com-fechas");
  renderComentariosApartado("casas", "comentarios-casas", "count-com-casas");
  renderComentariosApartado("monedero", "comentarios-monedero", "count-com-monedero");
  renderComentariosApartado("ideas", "comentarios-ideas", "count-com-ideas");
}

// =======================================================
// UTILIDADES DE VOTOS
// =======================================================
function getMarcados(storageKey) {
  try {
    return JSON.parse(localStorage.getItem(storageKey) || "[]");
  } catch {
    return [];
  }
}

function esMarcado(storageKey, id) {
  return getMarcados(storageKey).includes(String(id));
}

window.alternarVoto = async (tabla, storageKey, id, votosActuales) => {
  const lista = getMarcados(storageKey);
  const idStr = String(id);
  const yaMarcado = lista.includes(idStr);
  const actual = Number(votosActuales || 0);

  ignorarSiguienteEventoLocal = true;
  if (yaMarcado) {
    const nuevaLista = lista.filter((item) => item !== idStr);
    localStorage.setItem(storageKey, JSON.stringify(nuevaLista));
    await db.from(tabla).update({ votos: Math.max(0, actual - 1) }).eq("id", id);
  } else {
    lista.push(idStr);
    localStorage.setItem(storageKey, JSON.stringify(lista));
    await db.from(tabla).update({ votos: actual + 1 }).eq("id", id);
  }
  cargarTodo();
};

// =======================================================
// ARRANQUE
// =======================================================
const elVer = document.getElementById("app-version");
if (elVer) elVer.textContent = APP_VERSION;
aplicarModoNavidad();
actualizarBotonAdmin();
iniciarSesionSiGuardada();