// =======================================================
// CONFIGURACIÓN DE TU PROYECTO (CAMBIA SOLO LAS CLAVES)
// =======================================================
const SUPABASE_URL = "https://rzorlcsjkfhhtqpvehin.supabase.co";
const SUPABASE_KEY = "sb_publishable_6hguXUk0zhIMKEMcMiiZHg_pFqR6drU";
const CLAVE_GRUPO = "RURAL2027"; // Clave para tus amigos
const CLAVE_ADMIN = "CAPO27";    // Clave solo para ti (Ajustes y acciones protegidas)
const APP_VERSION = "v3.2";

let OBJETIVO_BOTE = 600;
let OBJETIVO_TOTAL = 0; // Si es 0, la segunda barra permanece oculta
let FASE_ACTUAL = 1;
let CONFIG_FASE_2 = {
  fechaDefinitiva: "2027-05-01",
  casaNombre: "Por confirmar",
  horarios: "Entrada 17:00 · Salida 12:00",
  mapsUrl: "https://maps.google.com",
  propietarioContacto: "",
  recogidaLlaves: "",
  sabanasToallas: "",
  normasCasa: "",
  habitaciones: [],
  menu: []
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
  usuarioActivo: localStorage.getItem("escapada_usuario") || ""
};

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text ?? "";
  return div.innerHTML;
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

function pedirClaveAdmin() {
  const clave = prompt("Clave de organizador requerida:");
  if (clave === null) return false;
  if (clave.trim().toUpperCase() !== CLAVE_ADMIN.toUpperCase()) {
    alert("Clave de organizador incorrecta.");
    return false;
  }
  return true;
}

function verificarPinFamiliaOAdmin(familiaNombre, accionTexto) {
  const fam = state.familias.find((f) => f.nombre === familiaNombre);
  const pinFamilia = (fam?.pin || "").trim();
  const msg = pinFamilia
    ? `Introduce el PIN de "${familiaNombre}" (o la clave de organizador) para ${accionTexto}:`
    : `"${familiaNombre}" aún no tiene PIN configurado. Introduce la clave de organizador para ${accionTexto}:`;

  const entrada = prompt(msg);
  if (entrada === null) return false;
  const limpia = entrada.trim();

  if (limpia.toUpperCase() === CLAVE_ADMIN.toUpperCase()) return true;
  if (pinFamilia && limpia.toUpperCase() === pinFamilia.toUpperCase()) return true;

  alert("PIN o clave incorrectos.");
  return false;
}

// =======================================================
// AVISOS EN TIEMPO REAL (SUPABASE REALTIME + TOAST)
// =======================================================
let toastTimer = null;
let rtChannel = null;
let ignorarSiguienteEventoLocal = false;

function mostrarToast(mensaje) {
  const el = document.getElementById("rt-toast");
  if (!el) return;
  el.textContent = mensaje;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.add("hidden");
  }, 3500);
}

const ETIQUETAS_TABLA = {
  familias: "Familias",
  fechas: "Fechas",
  votos_fechas: "Votos de fechas",
  casas: "Casas",
  monedero: "Monedero",
  gastos_compartidos: "Gastos compartidos",
  ideas: "Ideas",
  comentarios: "Comentarios",
  config_viaje: "Ajustes del viaje",
  fase2_habitaciones: "Habitaciones (Fase 2)",
  fase2_menu: "Menú y turnos (Fase 2)"
};

function iniciarRealtime() {
  if (rtChannel) return;

  const tablas = Object.keys(ETIQUETAS_TABLA);
  rtChannel = db.channel("escapada-realtime");

  tablas.forEach((tabla) => {
    rtChannel.on(
      "postgres_changes",
      { event: "*", schema: "public", table: tabla },
      (payload) => {
        cargarTodo();
        if (ignorarSiguienteEventoLocal) {
          ignorarSiguienteEventoLocal = false;
          return;
        }
        const nombreTabla = ETIQUETAS_TABLA[tabla] || tabla;
        const accion =
          payload.eventType === "INSERT"
            ? "Nuevo registro"
            : payload.eventType === "DELETE"
              ? "Elemento eliminado"
              : "Actualización";
        mostrarToast(`🔔 ${accion} en ${nombreTabla}`);
      }
    );
  });

  rtChannel.subscribe();
}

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
  const badge = document.querySelector(".badge-fase");
  if (!panel) return;

  if (FASE_ACTUAL < 2) {
    panel.classList.add("hidden");
    if (badge) badge.textContent = "🟢 Fase 1: Cuadrando familias y fechas";
    return;
  }

  panel.classList.remove("hidden");
  if (badge) badge.textContent = "🟡 Fase 2: Reserva, habitaciones y logística";

  const dias = Math.max(
    0,
    Math.ceil((new Date(CONFIG_FASE_2.fechaDefinitiva) - new Date()) / 86400000)
  );
  document.getElementById("f2-resumen").textContent =
    `${CONFIG_FASE_2.casaNombre} · ${CONFIG_FASE_2.horarios}`;
  document.getElementById("f2-cuenta-atras").innerHTML =
    `<strong>Días restantes:</strong> ${dias} días`;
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
      : `<p class="hint" style="margin: 0;">Aún no has rellenado los datos prácticos de la casa. Pulsa <strong>Editar datos de la casa</strong> (Admin).</p>`;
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
            <button class="btn-sm" onclick="reasignarHabitacionF2('${h.id}')">👤 Asignar familia</button>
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

const btnF2Info = document.getElementById("btn-f2-info");
if (btnF2Info) {
  btnF2Info.addEventListener("click", async () => {
    if (!pedirClaveAdmin()) return;

    const prop = prompt("Contacto del propietario (nombre y teléfono):", CONFIG_FASE_2.propietarioContacto) ?? CONFIG_FASE_2.propietarioContacto;
    const llaves = prompt("Recogida de llaves / quién llega primero:", CONFIG_FASE_2.recogidaLlaves) ?? CONFIG_FASE_2.recogidaLlaves;
    const ropa = prompt("Sábanas y toallas (incluidas / traer):", CONFIG_FASE_2.sabanasToallas) ?? CONFIG_FASE_2.sabanasToallas;
    const normas = prompt("Normas de la casa (fianza, leña, piscina...):", CONFIG_FASE_2.normasCasa) ?? CONFIG_FASE_2.normasCasa;

    ignorarSiguienteEventoLocal = true;
    const { error } = await db.from("config_viaje").upsert([
      {
        id: "principal",
        fase: FASE_ACTUAL,
        fecha_definitiva: CONFIG_FASE_2.fechaDefinitiva,
        casa_nombre: CONFIG_FASE_2.casaNombre,
        horarios: CONFIG_FASE_2.horarios,
        maps_url: CONFIG_FASE_2.mapsUrl,
        objetivo_bote: OBJETIVO_BOTE,
        objetivo_total: OBJETIVO_TOTAL,
        propietario_contacto: prop.trim(),
        recogida_llaves: llaves.trim(),
        sabanas_toallas: ropa.trim(),
        normas_casa: normas.trim(),
        updated_at: new Date().toISOString()
      }
    ]);
    if (error) {
      ignorarSiguienteEventoLocal = false;
      alert("Error al guardar datos prácticos: " + error.message);
      return;
    }
    mostrarToast("✅ Datos de la casa actualizados");
    cargarTodo();
  });
}

const formF2Hab = document.getElementById("form-f2-habitacion");
if (formF2Hab) {
  formF2Hab.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!pedirClaveAdmin()) return;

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
}

const formF2Menu = document.getElementById("form-f2-menu");
if (formF2Menu) {
  formF2Menu.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!pedirClaveAdmin()) return;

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
}

window.reasignarHabitacionF2 = async (id) => {
  if (!pedirClaveAdmin()) return;
  const actual = state.f2Habitaciones.find((h) => String(h.id) === String(id));
  const nuevo = prompt("Familia asignada (o 'Por asignar'):", actual?.asignado || "Por asignar");
  if (nuevo === null) return;
  ignorarSiguienteEventoLocal = true;
  await db.from("fase2_habitaciones").update({ asignado: nuevo.trim() || "Por asignar" }).eq("id", id);
  cargarTodo();
};

window.reasignarMenuF2 = async (id) => {
  if (!pedirClaveAdmin()) return;
  const actual = state.f2Menu.find((m) => String(m.id) === String(id));
  const nuevo = prompt("Familia encargada (o 'Por asignar'):", actual?.encargado || "Por asignar");
  if (nuevo === null) return;
  ignorarSiguienteEventoLocal = true;
  await db.from("fase2_menu").update({ encargado: nuevo.trim() || "Por asignar" }).eq("id", id);
  cargarTodo();
};

window.borrarFase2Item = async (tabla, id) => {
  if (!pedirClaveAdmin()) return;
  if (!confirm("¿Borrar este elemento de Fase 2?")) return;
  ignorarSiguienteEventoLocal = true;
  await db.from(tabla).delete().eq("id", id);
  cargarTodo();
};

// =======================================================
// 1. ACCESO CON CLAVE DEL GRUPO
// =======================================================
const gateScreen = document.getElementById("gate-screen");
const appContainer = document.getElementById("app-container");

function iniciarSesionSiGuardada() {
  if (localStorage.getItem("escapada_auth") === CLAVE_GRUPO) {
    gateScreen.classList.add("hidden");
    appContainer.classList.remove("hidden");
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
  document.getElementById("usuario-activo-label").textContent =
    state.usuarioActivo || "Pulsa 'Soy yo' en tu familia";
  if (state.usuarioActivo) {
    document.getElementById("mon-familia").value = state.usuarioActivo;
    document.getElementById("idea-autor").value = state.usuarioActivo;
    document.querySelectorAll(".com-autor").forEach((input) => {
      if (!input.value.trim()) {
        input.value = state.usuarioActivo;
      }
    });
    const selPagador = document.getElementById("gasto-pagador");
    if (selPagador && Array.from(selPagador.options).some((o) => o.value === state.usuarioActivo)) {
      selPagador.value = state.usuarioActivo;
    }
  }
}

document.getElementById("btn-cambiar-usuario").addEventListener("click", () => {
  const nuevo = prompt("Escribe tu nombre o el de tu familia para votar y firmar:", state.usuarioActivo);
  if (nuevo !== null && nuevo.trim() !== "") {
    state.usuarioActivo = nuevo.trim();
    localStorage.setItem("escapada_usuario", state.usuarioActivo);
    actualizarLabelUsuario();
    renderFechas();
  }
});

// Botón de Ajustes de organizador (Fase, Señal y Precio total de la casa)
const btnAjustes = document.getElementById("btn-ajustes");
if (btnAjustes) {
  btnAjustes.addEventListener("click", async () => {
    if (!pedirClaveAdmin()) return;

    const nuevaFase = prompt("Fase actual (escribe 1 o 2):", String(FASE_ACTUAL));
    if (nuevaFase === null) return;
    const faseNum = Number(nuevaFase) === 2 ? 2 : 1;

    const nuevaFecha = prompt("Fecha definitiva (AAAA-MM-DD):", CONFIG_FASE_2.fechaDefinitiva) ?? CONFIG_FASE_2.fechaDefinitiva;
    const nuevaCasa = prompt("Nombre de la casa:", CONFIG_FASE_2.casaNombre) ?? CONFIG_FASE_2.casaNombre;
    const nuevosHorarios = prompt("Horarios:", CONFIG_FASE_2.horarios) ?? CONFIG_FASE_2.horarios;
    const nuevoMaps = prompt("Enlace de Google Maps:", CONFIG_FASE_2.mapsUrl) ?? CONFIG_FASE_2.mapsUrl;
    const nuevoBote = prompt("Objetivo de la señal (€):", String(OBJETIVO_BOTE));
    const nuevoTotal = prompt("Precio total de la casa (€, deja 0 para ocultar la segunda barra):", String(OBJETIVO_TOTAL));

    const payload = {
      id: "principal",
      fase: faseNum,
      fecha_definitiva: nuevaFecha.trim(),
      casa_nombre: nuevaCasa.trim(),
      horarios: nuevosHorarios.trim(),
      maps_url: nuevoMaps.trim(),
      objetivo_bote: Number(nuevoBote) > 0 ? Number(nuevoBote) : OBJETIVO_BOTE,
      objetivo_total: nuevoTotal !== null && Number(nuevoTotal) >= 0 ? Number(nuevoTotal) : OBJETIVO_TOTAL,
      propietario_contacto: CONFIG_FASE_2.propietarioContacto,
      recogida_llaves: CONFIG_FASE_2.recogidaLlaves,
      sabanas_toallas: CONFIG_FASE_2.sabanasToallas,
      normas_casa: CONFIG_FASE_2.normasCasa,
      updated_at: new Date().toISOString()
    };

    ignorarSiguienteEventoLocal = true;
    const { error } = await db.from("config_viaje").upsert([payload]);
    if (error) {
      ignorarSiguienteEventoLocal = false;
      alert("Error al guardar en Supabase: " + error.message);
      return;
    }
    alert(`¡Ajustes guardados! Ahora está activa la Fase ${faseNum}.`);
    cargarTodo();
  });
}

// =======================================================
// 2. NAVEGACIÓN POR PESTAÑAS
// =======================================================
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.tab).classList.add("active");
  });
});

// =======================================================
// 3. CARGA DE DATOS DESDE SUPABASE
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

  inicializarFase2();
  renderResumenGlobal();
  renderFamilias();
  renderFechas();
  renderCasas();
  renderMonedero();
  renderSelectoresGastos();
  renderGastosCompartidos();
  renderIdeas();
  renderTodosComentarios();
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

function renderResumenGlobal() {
  const tot = getTotalesGrupo();
  const totalPagado = state.monedero
    .filter((m) => m.estado === "Pagado")
    .reduce((acc, m) => acc + Number(m.cantidad || 0), 0);

  document.getElementById("stat-familias").textContent = state.familias.length;
  document.getElementById("stat-camas").textContent = `${tot.adultos} 🧑 · ${tot.ninos} 🧒`;
  document.getElementById("stat-extras").textContent = `${tot.bebes} 👶 · ${tot.mascotas} 🐶`;
  document.getElementById("stat-bote").textContent = `${totalPagado} €`;
}

// =======================================================
// 4. MÓDULO FAMILIAS Y AMIGOS (PIN OBLIGATORIO + EDICIÓN)
// =======================================================
function resetFormFamilia() {
  const form = document.getElementById("form-familia");
  form.reset();
  document.getElementById("fam-edit-id").value = "";
  document.getElementById("fam-adultos").value = 2;
  document.getElementById("fam-form-titulo").textContent = "👨‍👩‍👧‍👦 Apunta tu familia o grupo";
  document.getElementById("btn-guardar-familia").textContent = "Guardar familia";
  document.getElementById("btn-cancelar-edit-familia").classList.add("hidden");
}

const btnCancelarEditFam = document.getElementById("btn-cancelar-edit-familia");
if (btnCancelarEditFam) {
  btnCancelarEditFam.addEventListener("click", resetFormFamilia);
}

document.getElementById("form-familia").addEventListener("submit", async (e) => {
  e.preventDefault();
  const editId = document.getElementById("fam-edit-id").value.trim();
  const nombre = document.getElementById("fam-nombre").value.trim();
  const pin = document.getElementById("fam-pin").value.trim();

  if (!pin) {
    alert("Debes indicar un PIN personal para esta familia.");
    return;
  }

  const payload = {
    nombre,
    adultos: Number(document.getElementById("fam-adultos").value),
    ninos: Number(document.getElementById("fam-ninos").value),
    bebes: Number(document.getElementById("fam-bebes").value),
    mascotas: Number(document.getElementById("fam-mascotas").value),
    nombres_adultos: document.getElementById("fam-nombres-adultos").value.trim(),
    nombres_ninos: document.getElementById("fam-nombres-ninos").value.trim(),
    estado: document.getElementById("fam-estado").value,
    pin,
    alergias: document.getElementById("fam-alergias").value.trim()
  };

  ignorarSiguienteEventoLocal = true;
  if (editId) {
    const { error } = await db.from("familias").update(payload).eq("id", editId);
    if (error) {
      ignorarSiguienteEventoLocal = false;
      alert("Error al actualizar la familia: " + error.message);
      return;
    }
    mostrarToast("✅ Familia actualizada");
  } else {
    const { error } = await db.from("familias").insert([payload]);
    if (error) {
      ignorarSiguienteEventoLocal = false;
      alert("Error al guardar la familia: " + error.message);
      return;
    }
    if (!state.usuarioActivo) {
      state.usuarioActivo = nombre;
      localStorage.setItem("escapada_usuario", nombre);
      actualizarLabelUsuario();
    }
  }

  resetFormFamilia();
  cargarTodo();
});

window.editarFamilia = (id) => {
  const f = state.familias.find((item) => String(item.id) === String(id));
  if (!f) return;

  if (!verificarPinFamiliaOAdmin(f.nombre, "editar esta familia")) return;

  document.getElementById("fam-edit-id").value = f.id;
  document.getElementById("fam-nombre").value = f.nombre || "";
  document.getElementById("fam-adultos").value = f.adultos ?? 2;
  document.getElementById("fam-ninos").value = f.ninos ?? 0;
  document.getElementById("fam-bebes").value = f.bebes ?? 0;
  document.getElementById("fam-mascotas").value = f.mascotas ?? 0;
  document.getElementById("fam-nombres-adultos").value = f.nombres_adultos || "";
  document.getElementById("fam-nombres-ninos").value = f.nombres_ninos || "";
  document.getElementById("fam-estado").value = f.estado || "Confirmado";
  document.getElementById("fam-pin").value = f.pin || "";
  document.getElementById("fam-alergias").value = f.alergias || "";

  document.getElementById("fam-form-titulo").textContent = `✏️ Editando: ${f.nombre}`;
  document.getElementById("btn-guardar-familia").textContent = "Guardar cambios";
  document.getElementById("btn-cancelar-edit-familia").classList.remove("hidden");

  document.getElementById("form-familia").scrollIntoView({ behavior: "smooth", block: "center" });
};

function renderFamilias() {
  const cont = document.getElementById("lista-familias");
  const alertBox = document.getElementById("resumen-alergias");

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
    cont.innerHTML = `<div class="card"><p class="hint">Aún no se ha apuntado nadie. ¡Sé el primero en añadir tu familia o grupo!</p></div>`;
    return;
  }

  cont.innerHTML = state.familias.map((f) => `
    <div class="item-card">
      <div class="item-header">
        <span class="item-title">${escapeHtml(f.nombre)}</span>
        <span class="pill ${f.estado === 'Confirmado' ? '' : 'warn'}">${escapeHtml(f.estado)}</span>
      </div>
      <div class="item-meta">
        🧑 ${f.adultos} adultos · 🧒 ${f.ninos} niños (cama) · 👶 ${f.bebes} bebés · 🐶 ${f.mascotas} mascotas
        ${f.nombres_adultos ? `<br>👥 <strong>Adultos:</strong> ${escapeHtml(f.nombres_adultos)}` : ""}
        ${f.nombres_ninos ? `<br>🧒 <strong>Niños:</strong> ${escapeHtml(f.nombres_ninos)}` : ""}
        ${f.alergias ? `<br>📝 <em>${escapeHtml(f.alergias)}</em>` : ""}
        ${!f.pin ? `<br><small style="color: #c92a2a;">🔑 Sin PIN asignado (pide al organizador que lo configure en Editar)</small>` : ""}
      </div>
      <div class="item-actions">
        <button class="btn-sm" onclick="seleccionarComoYo('${escapeHtml(f.nombre).replace(/'/g, "\\'")}')">
          ${state.usuarioActivo === f.nombre ? "✅ Soy yo" : "👤 Soy yo"}
        </button>
        <button class="btn-sm" onclick="editarFamilia('${f.id}')">✏️ Editar</button>
        <button class="btn-sm btn-danger" onclick="borrarRegistro('familias', '${f.id}')">🗑️ Quitar</button>
      </div>
    </div>
  `).join("");
}

window.seleccionarComoYo = (nombre) => {
  state.usuarioActivo = nombre;
  localStorage.setItem("escapada_usuario", nombre);
  actualizarLabelUsuario();
  renderFamilias();
  renderFechas();
};

// =======================================================
// 5. MÓDULO FECHAS Y VOTACIONES
// =======================================================
document.getElementById("form-fecha").addEventListener("submit", async (e) => {
  e.preventDefault();
  const etiqueta = document.getElementById("fecha-etiqueta").value.trim();
  ignorarSiguienteEventoLocal = true;
  await db.from("fechas").insert([{ etiqueta, propuesto_por: state.usuarioActivo }]);
  e.target.reset();
  cargarTodo();
});

function renderFechas() {
  const cont = document.getElementById("lista-fechas");
  if (state.fechas.length === 0) {
    cont.innerHTML = `<div class="card"><p class="hint">No hay fechas propuestas todavía. Añade el primer fin de semana o puente arriba.</p></div>`;
    return;
  }

  const conteos = state.fechas.map((f) => {
    const votos = state.votosFechas.filter((v) => v.fecha_id === f.id);
    const si = votos.filter((v) => v.disponibilidad === "si");
    const depende = votos.filter((v) => v.disponibilidad === "depende");
    const no = votos.filter((v) => v.disponibilidad === "no");
    return { ...f, votos, si, depende, no };
  });

  const maxSi = Math.max(...conteos.map((c) => c.si.length));

  cont.innerHTML = conteos.map((f) => {
    const esGanadora = maxSi > 0 && f.si.length === maxSi;
    const votoObj = f.votos.find((v) => v.familia_nombre === state.usuarioActivo);
    const miVoto = votoObj?.disponibilidad;

    return `
      <div class="item-card ${esGanadora ? "winner" : ""}">
        <div class="item-header">
          <span class="item-title">${esGanadora ? "🏆 " : ""}${escapeHtml(f.etiqueta)}</span>
          <span class="pill">${f.si.length} Sí · ${f.depende.length} Depende · ${f.no.length} No</span>
        </div>
        <div class="item-meta">
          ${f.si.length ? `✅ <strong>Pueden:</strong> ${f.si.map((v) => escapeHtml(v.familia_nombre)).join(", ")}<br>` : ""}
          ${f.depende.length ? `🤔 <strong>Depende:</strong> ${f.depende.map((v) => escapeHtml(v.familia_nombre)).join(", ")}<br>` : ""}
          ${f.no.length ? `❌ <strong>No pueden:</strong> ${f.no.map((v) => escapeHtml(v.familia_nombre)).join(", ")}` : ""}
        </div>
        <div class="item-actions">
          <button class="btn-sm ${miVoto === 'si' ? 'active-vote' : ''}" onclick="votarFecha('${f.id}', 'si')">✅ Sí puedo</button>
          <button class="btn-sm ${miVoto === 'depende' ? 'active-vote' : ''}" onclick="votarFecha('${f.id}', 'depende')">🤔 Depende</button>
          <button class="btn-sm ${miVoto === 'no' ? 'active-vote' : ''}" onclick="votarFecha('${f.id}', 'no')">❌ No puedo</button>
          ${votoObj ? `<button class="btn-sm" onclick="quitarVotoFecha('${votoObj.id}')">↩️ Quitar voto</button>` : ""}
          <button class="btn-sm btn-danger" onclick="borrarRegistro('fechas', '${f.id}')">🗑️</button>
        </div>
      </div>
    `;
  }).join("");
}

window.votarFecha = async (fechaId, disponibilidad) => {
  let quien = state.usuarioActivo;
  if (!quien) {
    quien = prompt("¿Quién vota? Escribe tu nombre o familia:");
    if (!quien || !quien.trim()) return;
    quien = quien.trim();
    state.usuarioActivo = quien;
    localStorage.setItem("escapada_usuario", quien);
    actualizarLabelUsuario();
  }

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
// 6. MÓDULO CASAS RURALES (DORMITORIOS, CAMAS Y GANADORA)
// =======================================================
document.getElementById("form-casa").addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = {
    nombre: document.getElementById("casa-nombre").value.trim(),
    zona: document.getElementById("casa-zona").value.trim(),
    url: document.getElementById("casa-url").value.trim(),
    precio_total: Number(document.getElementById("casa-precio").value),
    capacidad: Number(document.getElementById("casa-capacidad").value),
    dormitorios: Number(document.getElementById("casa-dormitorios").value || 0),
    camas: Number(document.getElementById("casa-camas").value || 0),
    camas_matrimonio: Number(document.getElementById("casa-matrimonio").value || 0),
    camas_individuales: Number(document.getElementById("casa-individuales").value || 0),
    cunas: Number(document.getElementById("casa-cunas").value || 0),
    extras: document.getElementById("casa-extras").value.trim(),
    propuesto_por: state.usuarioActivo
  };
  ignorarSiguienteEventoLocal = true;
  await db.from("casas").insert([payload]);
  e.target.reset();
  cargarTodo();
});

window.elegirCasaGanadora = async (casaId) => {
  if (!pedirClaveAdmin()) return;
  const casa = state.casas.find((c) => String(c.id) === String(casaId));
  if (!casa) return;

  if (!confirm(`¿Marcar "${casa.nombre}" (${casa.precio_total} €) como casa ganadora?\n\nEsto actualizará automáticamente el nombre en Fase 2 y activará la barra del precio total en el Monedero.`)) {
    return;
  }

  const activarFase2 = confirm("¿Quieres activar también la Fase 2 ahora mismo?");
  const nuevaFase = activarFase2 ? 2 : FASE_ACTUAL;

  const payload = {
    id: "principal",
    fase: nuevaFase,
    fecha_definitiva: CONFIG_FASE_2.fechaDefinitiva,
    casa_nombre: casa.nombre,
    horarios: CONFIG_FASE_2.horarios,
    maps_url: CONFIG_FASE_2.mapsUrl,
    objetivo_bote: OBJETIVO_BOTE,
    objetivo_total: Number(casa.precio_total || 0),
    propietario_contacto: CONFIG_FASE_2.propietarioContacto,
    recogida_llaves: CONFIG_FASE_2.recogidaLlaves,
    sabanas_toallas: CONFIG_FASE_2.sabanasToallas,
    normas_casa: CONFIG_FASE_2.normasCasa,
    updated_at: new Date().toISOString()
  };

  ignorarSiguienteEventoLocal = true;
  const { error } = await db.from("config_viaje").upsert([payload]);
  if (error) {
    ignorarSiguienteEventoLocal = false;
    alert("Error al guardar la casa ganadora: " + error.message);
    return;
  }
  alert(`🏆 ¡"${casa.nombre}" guardada! La barra del precio total (${casa.precio_total} €) ya está activa en el Monedero.`);
  cargarTodo();
};

function renderCasas() {
  const cont = document.getElementById("lista-casas");
  const tot = getTotalesGrupo();

  if (state.casas.length === 0) {
    cont.innerHTML = `<div class="card"><p class="hint">Todavía no hay casas candidatas. Pega aquí arriba enlaces de casas que vayáis viendo.</p></div>`;
    return;
  }

  cont.innerHTML = state.casas.map((c) => {
    const cabe = c.capacidad >= tot.camas;
    const porAdulto = tot.adultos > 0 ? Math.round(c.precio_total / tot.adultos) : c.precio_total;
    const unidadesPago = tot.adultos + tot.ninos * 0.5;
    const porAdultoConNinos50 = unidadesPago > 0 ? Math.round(c.precio_total / unidadesPago) : c.precio_total;
    const marcado = esMarcado("escapada_likes_casas", c.id);
    const esGanadora = CONFIG_FASE_2.casaNombre === c.nombre && OBJETIVO_TOTAL > 0;

    const infoCamas = [];
    if (Number(c.dormitorios) > 0) infoCamas.push(`🚪 ${c.dormitorios} dormitorios`);
    if (Number(c.camas) > 0) infoCamas.push(`🛏️ ${c.camas} camas total`);
    if (Number(c.camas_matrimonio) > 0) infoCamas.push(`💑 ${c.camas_matrimonio} matrimonio`);
    if (Number(c.camas_individuales) > 0) infoCamas.push(`🛌 ${c.camas_individuales} individuales/literas`);
    if (Number(c.cunas) > 0) infoCamas.push(`🍼 ${c.cunas} cunas`);

    return `
      <div class="item-card ${esGanadora ? "winner" : ""}">
        <div class="item-header">
          <span class="item-title">${esGanadora ? "🏆 " : "🏠 "}${escapeHtml(c.nombre)} (${escapeHtml(c.zona)})</span>
          <span class="pill ${cabe ? '' : 'warn'}">${cabe ? `✅ Cabemos (${c.capacidad} plazas)` : `⚠️ Faltan ${tot.camas - c.capacidad} plazas`}</span>
        </div>
        <div class="item-meta">
          💶 <strong>Total: ${c.precio_total} €</strong> → ~<strong>${porAdulto} €/adulto</strong> (o ~${porAdultoConNinos50} €/adulto si niños pagan 50%)<br>
          ${infoCamas.length ? `${infoCamas.join(" · ")}<br>` : ""}
          ${c.extras ? `✨ ${escapeHtml(c.extras)}<br>` : ""}
          ${c.url ? `🔗 <a href="${escapeHtml(c.url)}" target="_blank" rel="noopener">Ver ficha de la casa</a>` : ""}
        </div>
        <div class="item-actions">
          <button class="btn-sm ${marcado ? 'active-vote' : ''}" onclick="alternarVoto('casas', 'escapada_likes_casas', '${c.id}', ${c.votos})">
            ${marcado ? '💚 Te gusta' : '❤️ Me gusta'} (${c.votos})
          </button>
          <button class="btn-sm" onclick="elegirCasaGanadora('${c.id}')">🏆 Elegir ganadora</button>
          <button class="btn-sm btn-danger" onclick="borrarRegistro('casas', '${c.id}')">🗑️</button>
        </div>
      </div>
    `;
  }).join("");
}

// =======================================================
// 7. MÓDULO MONEDERO (BOTE COMÚN + DOBLE BARRA + ADMIN)
// =======================================================
document.getElementById("form-monedero").addEventListener("submit", async (e) => {
  e.preventDefault();
  const cantidad = Number(String(document.getElementById("mon-cantidad").value).replace(",", "."));
  if (isNaN(cantidad) || cantidad <= 0) {
    alert("Introduce una cantidad válida mayor que 0.");
    return;
  }

  const payload = {
    familia_nombre: document.getElementById("mon-familia").value.trim(),
    cantidad,
    metodo: document.getElementById("mon-metodo").value,
    estado: document.getElementById("mon-estado").value,
    notas: document.getElementById("mon-notas").value.trim()
  };
  ignorarSiguienteEventoLocal = true;
  await db.from("monedero").insert([payload]);
  e.target.reset();
  document.getElementById("mon-cantidad").value = 50;
  actualizarLabelUsuario();
  cargarTodo();
});

function renderMonedero() {
  const cont = document.getElementById("lista-monedero");
  const totalPagado = state.monedero
    .filter((m) => m.estado === "Pagado")
    .reduce((acc, m) => acc + Number(m.cantidad || 0), 0);

  // Barra 1: Señal / Reserva
  document.getElementById("monedero-total").textContent = `${totalPagado} €`;
  document.getElementById("monedero-objetivo").textContent = `${OBJETIVO_BOTE} €`;
  const pct = Math.min(100, Math.round((totalPagado / OBJETIVO_BOTE) * 100));
  document.getElementById("monedero-barra").style.width = `${pct}%`;

  // Barra 2: Total de la casa (dormida mientras OBJETIVO_TOTAL sea 0)
  const totalWrap = document.getElementById("monedero-total-wrap");
  if (totalWrap) {
    if (OBJETIVO_TOTAL > 0) {
      totalWrap.classList.remove("hidden");
      document.getElementById("monedero-total-2").textContent = `${totalPagado} €`;
      document.getElementById("monedero-objetivo-total").textContent = `${OBJETIVO_TOTAL} €`;
      const pctTotal = Math.min(100, Math.round((totalPagado / OBJETIVO_TOTAL) * 100));
      document.getElementById("monedero-barra-total").style.width = `${pctTotal}%`;
    } else {
      totalWrap.classList.add("hidden");
    }
  }

  // Resumen agrupado por familia
  const resumenBox = document.getElementById("monedero-resumen-familias");
  if (resumenBox) {
    if (state.monedero.length === 0) {
      resumenBox.classList.add("hidden");
    } else {
      const porFamilia = {};
      state.monedero.forEach((m) => {
        const key = m.familia_nombre || "Sin nombre";
        if (!porFamilia[key]) porFamilia[key] = { pagado: 0, pendiente: 0 };
        if (m.estado === "Pagado") porFamilia[key].pagado += Number(m.cantidad || 0);
        else porFamilia[key].pendiente += Number(m.cantidad || 0);
      });

      const filas = Object.entries(porFamilia)
        .map(([nombre, vals]) => {
          const badgePend = vals.pendiente > 0
            ? `<span class="pill warn">⏳ ${vals.pendiente} € pend.</span>`
            : "";
          return `
            <div class="bote-resumen-row">
              <span><strong>${escapeHtml(nombre)}</strong></span>
              <span style="display: flex; gap: 0.4rem; align-items: center;">
                <span class="pill">✅ ${vals.pagado} €</span>
                ${badgePend}
              </span>
            </div>
          `;
        })
        .join("");

      resumenBox.innerHTML = `<h3>📊 Resumen del bote por familia</h3>${filas}`;
      resumenBox.classList.remove("hidden");
    }
  }

  if (state.monedero.length === 0) {
    cont.innerHTML = `<div class="card"><p class="hint">Aún no hay movimientos registrados en el monedero.</p></div>`;
    return;
  }

  cont.innerHTML = state.monedero.map((m) => `
    <div class="item-card">
      <div class="item-header">
        <span class="item-title">${escapeHtml(m.familia_nombre)} — ${m.cantidad} €</span>
        <span class="pill ${m.estado === 'Pagado' ? '' : 'warn'}">${m.estado === 'Pagado' ? '✅ Pagado' : '⏳ Pendiente'}</span>
      </div>
      <div class="item-meta">
        Método: <strong>${escapeHtml(m.metodo)}</strong> ${m.notas ? `· ${escapeHtml(m.notas)}` : ""}
      </div>
      <div class="item-actions">
        <button class="btn-sm" onclick="alternarPago('${m.id}', '${m.estado}')">
          ${m.estado === 'Pagado' ? '🔒 Marcar pendiente' : '✅ Confirmar pago'}
        </button>
        <button class="btn-sm btn-danger" onclick="borrarMonederoAdmin('${m.id}')">🗑️ Borrar (Admin)</button>
      </div>
    </div>
  `).join("");
}

window.alternarPago = async (id, estadoActual) => {
  if (!pedirClaveAdmin()) return;
  const nuevo = estadoActual === "Pagado" ? "Pendiente" : "Pagado";
  ignorarSiguienteEventoLocal = true;
  await db.from("monedero").update({ estado: nuevo }).eq("id", id);
  cargarTodo();
};

window.borrarMonederoAdmin = async (id) => {
  if (!pedirClaveAdmin()) return;
  if (!confirm("¿Seguro que quieres borrar este movimiento del monedero?")) return;
  ignorarSiguienteEventoLocal = true;
  await db.from("monedero").delete().eq("id", id);
  cargarTodo();
};

// =======================================================
// 7B. GASTOS COMPARTIDOS (TIPO SPLITWISE + PERSONAS + BIZUMS)
// =======================================================
const selReparto = document.getElementById("gasto-reparto");
if (selReparto) {
  selReparto.addEventListener("change", () => {
    const wrapFam = document.getElementById("gasto-participantes-wrap");
    const wrapPer = document.getElementById("gasto-personas-wrap");
    if (wrapFam) wrapFam.classList.toggle("hidden", selReparto.value !== "seleccion");
    if (wrapPer) wrapPer.classList.toggle("hidden", selReparto.value !== "personas");
  });
}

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
  if (!selPagador || !contChecks) return;

  const familias = state.familias;
  if (familias.length === 0) {
    selPagador.innerHTML = `<option value="">Apunta primero una familia</option>`;
    contChecks.innerHTML = `<p class="hint">Añade familias en la pestaña Familias para poder repartir gastos.</p>`;
    if (contPersonas) contPersonas.innerHTML = `<p class="hint">Añade familias en la pestaña Familias.</p>`;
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
    .map(
      (f) => `
        <label class="check-item">
          <input type="checkbox" class="gasto-part-check" value="${escapeHtml(f.nombre)}" checked />
          <span>${escapeHtml(f.nombre)}</span>
        </label>
      `
    )
    .join("");

  if (contPersonas) {
    const itemsPersonas = [];
    familias.forEach((f) => {
      const adultos = getAdultosDeFamilia(f);
      adultos.forEach((persona) => {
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
}

const formGasto = document.getElementById("form-gasto");
if (formGasto) {
  formGasto.addEventListener("submit", async (e) => {
    e.preventDefault();
    const pagadoPor = document.getElementById("gasto-pagador").value;
    if (!pagadoPor) {
      alert("Primero debe haber al menos una familia apuntada en la pestaña Familias.");
      return;
    }

    const importe = Number(String(document.getElementById("gasto-importe").value).replace(",", "."));
    if (isNaN(importe) || importe <= 0) {
      alert("Introduce un importe válido mayor que 0.");
      return;
    }

    const concepto = document.getElementById("gasto-concepto").value.trim();
    const categoria = document.getElementById("gasto-categoria").value;
    const tipoReparto = document.getElementById("gasto-reparto").value;

    let participantes = [];
    if (tipoReparto === "seleccion") {
      participantes = Array.from(document.querySelectorAll(".gasto-part-check:checked")).map((c) => c.value);
      if (participantes.length === 0) {
        alert("Marca al menos una familia participante.");
        return;
      }
    } else if (tipoReparto === "personas") {
      participantes = Array.from(document.querySelectorAll(".gasto-pers-check:checked")).map((c) => c.value);
      if (participantes.length === 0) {
        alert("Marca al menos una persona participante.");
        return;
      }
    }

    const btn = document.getElementById("btn-guardar-gasto");
    btn.disabled = true;
    btn.textContent = "Guardando...";

    let ticketUrl = null;
    const fileInput = document.getElementById("gasto-ticket");
    const file = fileInput?.files?.[0];

    if (file) {
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
      const fileName = `ticket_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: upErr } = await db.storage.from("tickets").upload(fileName, file, {
        cacheControl: "3600",
        upsert: false
      });
      if (upErr) {
        alert("No se pudo subir el ticket: " + upErr.message);
        btn.disabled = false;
        btn.textContent = "Añadir gasto";
        return;
      }
      const { data: pubData } = db.storage.from("tickets").getPublicUrl(fileName);
      ticketUrl = pubData?.publicUrl || null;
    }

    ignorarSiguienteEventoLocal = true;
    const { error } = await db.from("gastos_compartidos").insert([
      {
        pagado_por: pagadoPor,
        concepto,
        categoria,
        importe,
        tipo_reparto: tipoReparto,
        participantes,
        ticket_url: ticketUrl
      }
    ]);

    btn.disabled = false;
    btn.textContent = "Añadir gasto";

    if (error) {
      ignorarSiguienteEventoLocal = false;
      alert("Error al guardar el gasto: " + error.message);
      return;
    }

    e.target.reset();
    document.getElementById("gasto-participantes-wrap").classList.add("hidden");
    const wrapPer = document.getElementById("gasto-personas-wrap");
    if (wrapPer) wrapPer.classList.add("hidden");
    cargarTodo();
  });
}

function calcularBalancesYLiquidacion() {
  const activas = getFamiliasActivasGastos();
  const balances = {};
  state.familias.forEach((f) => {
    balances[f.nombre] = { pagado: 0, cuota: 0, neto: 0 };
  });

  const asegurar = (nombre) => {
    if (!balances[nombre]) {
      balances[nombre] = { pagado: 0, cuota: 0, neto: 0 };
    }
  };

  let totalGastos = 0;

  state.gastos.forEach((g) => {
    const imp = Number(g.importe || 0);
    if (imp <= 0) return;

    asegurar(g.pagado_por);
    balances[g.pagado_por].pagado += imp;

    if (g.tipo_reparto !== "liquidacion") {
      totalGastos += imp;
    }

    if (g.tipo_reparto === "liquidacion") {
      const receptor = Array.isArray(g.participantes) ? g.participantes[0] : null;
      if (receptor) {
        asegurar(receptor);
        balances[receptor].cuota += imp;
      }
      return;
    }

    if (g.tipo_reparto === "personas") {
      const lista = Array.isArray(g.participantes) ? g.participantes : [];
      const parte = lista.length > 0 ? imp / lista.length : 0;
      lista.forEach((entrada) => {
        const familia = String(entrada).split("|||")[0];
        asegurar(familia);
        balances[familia].cuota += parte;
      });
      return;
    }

    if (g.tipo_reparto === "seleccion") {
      const lista = Array.isArray(g.participantes) && g.participantes.length > 0
        ? g.participantes
        : activas.map((f) => f.nombre);
      const parte = lista.length > 0 ? imp / lista.length : 0;
      lista.forEach((nombre) => {
        asegurar(nombre);
        balances[nombre].cuota += parte;
      });
      return;
    }

    if (g.tipo_reparto === "familias") {
      const lista = activas.length > 0 ? activas : state.familias;
      const parte = lista.length > 0 ? imp / lista.length : 0;
      lista.forEach((f) => {
        asegurar(f.nombre);
        balances[f.nombre].cuota += parte;
      });
      return;
    }

    const lista = activas.length > 0 ? activas : state.familias;
    const totalAdultos = lista.reduce((acc, f) => acc + Math.max(1, Number(f.adultos || 1)), 0);
    if (totalAdultos > 0) {
      lista.forEach((f) => {
        asegurar(f.nombre);
        const peso = Math.max(1, Number(f.adultos || 1));
        balances[f.nombre].cuota += (imp * peso) / totalAdultos;
      });
    }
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

function renderGastosCompartidos() {
  const contResumen = document.getElementById("resumen-liquidacion");
  const contLista = document.getElementById("lista-gastos");
  if (!contResumen || !contLista) return;

  if (state.gastos.length === 0) {
    contResumen.classList.add("hidden");
    contLista.innerHTML = `<div class="card"><p class="hint">Todavía no hay gastos compartidos. Cuando alguien adelante una compra, añádela arriba.</p></div>`;
    return;
  }

  const { balances, transferencias, totalGastos } = calcularBalancesYLiquidacion();

  contResumen.classList.remove("hidden");
  const filasBalances = Object.entries(balances)
    .filter(([, b]) => b.pagado > 0 || b.cuota > 0)
    .map(([nombre, b]) => {
      const clase = b.neto >= 0 ? "balance-pos" : "balance-neg";
      const signo = b.neto > 0 ? "+" : "";
      return `
        <div class="bizum-row">
          <span><strong>${escapeHtml(nombre)}</strong> (pagó ${formatearEur(b.pagado)})</span>
          <span class="${clase}">${signo}${formatearEur(b.neto)}</span>
        </div>
      `;
    })
    .join("");

  const filasBizums = transferencias.length === 0
    ? `<p class="hint" style="margin-top: 0.5rem;">✅ ¡Todas las cuentas están saldadas a cero!</p>`
    : transferencias
        .map(
          (t) => `
            <div class="bizum-row">
              <span>💸 <strong>${escapeHtml(t.de)}</strong> → <strong>${formatearEur(t.cantidad)}</strong> a <strong>${escapeHtml(t.a)}</strong></span>
              <button class="btn-sm" onclick="saldarBizum('${escapeHtml(t.de).replace(/'/g, "\\'")}', '${escapeHtml(t.a).replace(/'/g, "\\'")}', ${t.cantidad})">
                ✅ Marcar saldado
              </button>
            </div>
          `
        )
        .join("");

  contResumen.innerHTML = `
    <h3>📊 Resumen de cuentas (Total gastado: ${formatearEur(totalGastos)})</h3>
    ${filasBalances}
    <h3 style="margin-top: 1rem;">💸 Quién hace Bizum a quién</h3>
    ${filasBizums}
  `;

  const textoReparto = {
    adultos: "Por adulto",
    familias: "Por familia",
    seleccion: "Solo algunos",
    personas: "Por persona",
    liquidacion: "Liquidación Bizum"
  };

  contLista.innerHTML = state.gastos
    .map((g) => {
      let extraPart = "";
      if (g.tipo_reparto === "seleccion" && Array.isArray(g.participantes) && g.participantes.length) {
        extraPart = ` (${g.participantes.map((p) => escapeHtml(p)).join(", ")})`;
      } else if (g.tipo_reparto === "personas" && Array.isArray(g.participantes) && g.participantes.length) {
        const nombres = g.participantes.map((p) => {
          const partes = String(p).split("|||");
          return escapeHtml(partes[1] || partes[0]);
        });
        extraPart = ` (${nombres.join(", ")})`;
      }
      return `
        <div class="item-card">
          <div class="item-header">
            <span class="item-title">${escapeHtml(g.concepto)} — ${formatearEur(g.importe)}</span>
            <span class="pill cat">${escapeHtml(g.categoria || "Gasto")}</span>
          </div>
          <div class="item-meta">
            Pagado por: <strong>${escapeHtml(g.pagado_por)}</strong> · Reparto: <strong>${textoReparto[g.tipo_reparto] || g.tipo_reparto}</strong>${extraPart} · ${formatearFecha(g.created_at)}
          </div>
          <div class="item-actions">
            ${g.ticket_url ? `<a href="${escapeHtml(g.ticket_url)}" target="_blank" rel="noopener" class="btn-sm" style="text-decoration: none; color: inherit;">📸 Ver ticket</a>` : ""}
            <button class="btn-sm btn-danger" onclick="borrarGastoAdmin('${g.id}')">🗑️ Borrar (Admin)</button>
          </div>
        </div>
      `;
    })
    .join("");
}

window.saldarBizum = async (de, a, cantidad) => {
  if (!verificarPinFamiliaOAdmin(a, `confirmar que has recibido ${formatearEur(cantidad)} de ${de}`)) return;
  if (!confirm(`¿Confirmar que ${de} ya ha pagado ${formatearEur(cantidad)} a ${a}?`)) return;

  ignorarSiguienteEventoLocal = true;
  await db.from("gastos_compartidos").insert([
    {
      pagado_por: de,
      concepto: `Bizum saldado (${de} → ${a})`,
      categoria: "Liquidación",
      importe: cantidad,
      tipo_reparto: "liquidacion",
      participantes: [a],
      ticket_url: null
    }
  ]);
  cargarTodo();
};

window.borrarGastoAdmin = async (id) => {
  if (!pedirClaveAdmin()) return;
  if (!confirm("¿Seguro que quieres borrar este gasto?")) return;
  ignorarSiguienteEventoLocal = true;
  await db.from("gastos_compartidos").delete().eq("id", id);
  cargarTodo();
};

// =======================================================
// 8. MÓDULO IDEAS, COMIDAS Y COCHES
// =======================================================
document.getElementById("form-idea").addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = {
    categoria: document.getElementById("idea-categoria").value,
    autor: document.getElementById("idea-autor").value.trim(),
    titulo: document.getElementById("idea-titulo").value.trim(),
    descripcion: document.getElementById("idea-desc").value.trim()
  };
  ignorarSiguienteEventoLocal = true;
  await db.from("ideas").insert([payload]);
  e.target.reset();
  actualizarLabelUsuario();
  cargarTodo();
});

document.querySelectorAll(".filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.filtroIdea = btn.dataset.cat;
    renderIdeas();
  });
});

function renderIdeas() {
  const cont = document.getElementById("lista-ideas");
  const filtradas = state.filtroIdea === "TODAS"
    ? state.ideas
    : state.ideas.filter((i) => i.categoria === state.filtroIdea);

  if (filtradas.length === 0) {
    cont.innerHTML = `<div class="card"><p class="hint">No hay aportaciones en esta categoría todavía. ¡Propón algo arriba!</p></div>`;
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
          <button class="btn-sm ${apoyado ? 'active-vote' : ''}" onclick="alternarVoto('ideas', 'escapada_apoyos_ideas', '${i.id}', ${i.votos})">
            ${apoyado ? '✅ Apoyado' : '👍 Apoyar / Me apunto'} (${i.votos})
          </button>
          <button class="btn-sm btn-danger" onclick="borrarRegistro('ideas', '${i.id}')">🗑️</button>
        </div>
      </div>
    `;
  }).join("");
}

// =======================================================
// 9. COMENTARIOS POR APARTADO (CON FECHA Y RESPONDER)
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

    ignorarSiguienteEventoLocal = true;
    await db.from("comentarios").insert([{ apartado, autor, texto }]);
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
  const textoInput = form.querySelector(".com-texto");
  textoInput.value = `@${autor}: `;
  textoInput.focus();
  form.scrollIntoView({ behavior: "smooth", block: "center" });
};

function renderComentariosApartado(apartado, contenedorId) {
  const cont = document.getElementById(contenedorId);
  if (!cont) return;

  const lista = state.comentarios.filter((c) => c.apartado === apartado);
  if (lista.length === 0) {
    cont.innerHTML = `<p class="hint">Aún no hay comentarios en este apartado.</p>`;
    return;
  }

  cont.innerHTML = lista.map((c) => `
    <div class="item-card">
      <div class="item-header">
        <span class="item-title">💬 ${escapeHtml(c.autor)}</span>
        <span class="pill">${formatearFecha(c.created_at)}</span>
      </div>
      <div class="item-meta">
        ${escapeHtml(c.texto)}
      </div>
      <div class="item-actions">
        <button class="btn-sm" onclick="responderComentario('${apartado}', '${escapeHtml(c.autor).replace(/'/g, "\\'")}')">↩️ Responder</button>
        <button class="btn-sm btn-danger" onclick="borrarRegistro('comentarios', '${c.id}')">🗑️ Borrar</button>
      </div>
    </div>
  `).join("");
}

function renderTodosComentarios() {
  renderComentariosApartado("familias", "comentarios-familias");
  renderComentariosApartado("fechas", "comentarios-fechas");
  renderComentariosApartado("casas", "comentarios-casas");
  renderComentariosApartado("monedero", "comentarios-monedero");
  renderComentariosApartado("ideas", "comentarios-ideas");
}

// =======================================================
// UTILIDADES COMUNES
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

window.sumarVoto = async (tabla, id, votosActuales) => {
  ignorarSiguienteEventoLocal = true;
  await db.from(tabla).update({ votos: Number(votosActuales || 0) + 1 }).eq("id", id);
  cargarTodo();
};

window.borrarRegistro = async (tabla, id) => {
  if (!confirm("¿Seguro que quieres borrar este elemento?")) return;
  ignorarSiguienteEventoLocal = true;
  await db.from(tabla).delete().eq("id", id);
  cargarTodo();
};

// Arrancar si ya metió la clave antes
const elVer = document.getElementById("app-version");
if (elVer) elVer.textContent = APP_VERSION;
iniciarSesionSiGuardada();