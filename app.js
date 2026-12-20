// =======================================================
// CONFIGURACIÓN DE TU PROYECTO (CAMBIA SOLO LAS CLAVES)
// =======================================================
const SUPABASE_URL = "https://rzorlcsjkfhhtqpvehin.supabase.co";
const SUPABASE_KEY = "sb_publishable_6hguXUk0zhIMKEMcMiiZHg_pFqR6drU";
const CLAVE_GRUPO = "RURAL2027"; // Clave para tus amigos
const CLAVE_ADMIN = "ADMIN2027"; // Clave solo para ti (botón Ajustes)

let OBJETIVO_BOTE = 600;
let FASE_ACTUAL = 1;
let CONFIG_FASE_2 = {
  fechaDefinitiva: "2027-05-01",
  casaNombre: "Por confirmar",
  horarios: "Entrada 17:00 · Salida 12:00",
  mapsUrl: "https://maps.google.com",
  habitaciones: [
    { cuarto: "Habitación 1 (Matrimonio)", asignado: "Por asignar" },
    { cuarto: "Habitación 2 (Familiar + cuna)", asignado: "Por asignar" }
  ],
  menu: [
    { turno: "Viernes cena", encargado: "Por asignar" },
    { turno: "Sábado comida / barbacoa", encargado: "Por asignar" },
    { turno: "Domingo desayuno", encargado: "Por asignar" }
  ]
};

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Estado global en memoria
let state = {
  familias: [],
  fechas: [],
  votosFechas: [],
  casas: [],
  monedero: [],
  ideas: [],
  comentarios: [],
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
  ideas: "Ideas",
  comentarios: "Comentarios",
  config_viaje: "Ajustes del viaje"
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

  document.getElementById("f2-habitaciones").innerHTML = CONFIG_FASE_2.habitaciones
    .map((h) => `<div class="item-card"><strong>${escapeHtml(h.cuarto)}</strong>: ${escapeHtml(h.asignado)}</div>`)
    .join("");

  document.getElementById("f2-menu").innerHTML = CONFIG_FASE_2.menu
    .map((m) => `<div class="item-card"><strong>${escapeHtml(m.turno)}</strong>: ${escapeHtml(m.encargado)}</div>`)
    .join("");
}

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

// Botón de Ajustes de organizador (cambiar Fase 1 <-> Fase 2 en vivo)
const btnAjustes = document.getElementById("btn-ajustes");
if (btnAjustes) {
  btnAjustes.addEventListener("click", async () => {
    const clave = prompt("Clave de organizador para editar ajustes:");
    if (!clave || clave.trim().toUpperCase() !== CLAVE_ADMIN.toUpperCase()) {
      if (clave !== null) alert("Clave de organizador incorrecta.");
      return;
    }

    const nuevaFase = prompt("Fase actual (escribe 1 o 2):", String(FASE_ACTUAL));
    if (nuevaFase === null) return;
    const faseNum = Number(nuevaFase) === 2 ? 2 : 1;

    const nuevaFecha = prompt("Fecha definitiva (AAAA-MM-DD):", CONFIG_FASE_2.fechaDefinitiva) ?? CONFIG_FASE_2.fechaDefinitiva;
    const nuevaCasa = prompt("Nombre de la casa:", CONFIG_FASE_2.casaNombre) ?? CONFIG_FASE_2.casaNombre;
    const nuevosHorarios = prompt("Horarios:", CONFIG_FASE_2.horarios) ?? CONFIG_FASE_2.horarios;
    const nuevoMaps = prompt("Enlace de Google Maps:", CONFIG_FASE_2.mapsUrl) ?? CONFIG_FASE_2.mapsUrl;
    const nuevoBote = prompt("Objetivo del monedero (€):", String(OBJETIVO_BOTE));

    const payload = {
      id: "principal",
      fase: faseNum,
      fecha_definitiva: nuevaFecha.trim(),
      casa_nombre: nuevaCasa.trim(),
      horarios: nuevosHorarios.trim(),
      maps_url: nuevoMaps.trim(),
      objetivo_bote: Number(nuevoBote) > 0 ? Number(nuevoBote) : OBJETIVO_BOTE,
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
  const [resFam, resFec, resVot, resCas, resMon, resIde, resCom, resCfg] = await Promise.all([
    db.from("familias").select("*").order("created_at", { ascending: true }),
    db.from("fechas").select("*").order("created_at", { ascending: true }),
    db.from("votos_fechas").select("*"),
    db.from("casas").select("*").order("votos", { ascending: false }),
    db.from("monedero").select("*").order("created_at", { ascending: false }),
    db.from("ideas").select("*").order("votos", { ascending: false }),
    db.from("comentarios").select("*").order("created_at", { ascending: false }),
    db.from("config_viaje").select("*").eq("id", "principal").maybeSingle()
  ]);

  if (resCfg && resCfg.data) {
    FASE_ACTUAL = Number(resCfg.data.fase || 1);
    OBJETIVO_BOTE = Number(resCfg.data.objetivo_bote || 600);
    CONFIG_FASE_2.fechaDefinitiva = resCfg.data.fecha_definitiva || CONFIG_FASE_2.fechaDefinitiva;
    CONFIG_FASE_2.casaNombre = resCfg.data.casa_nombre || CONFIG_FASE_2.casaNombre;
    CONFIG_FASE_2.horarios = resCfg.data.horarios || CONFIG_FASE_2.horarios;
    CONFIG_FASE_2.mapsUrl = resCfg.data.maps_url || CONFIG_FASE_2.mapsUrl;
  }

  state.familias = resFam.data || [];
  state.fechas = resFec.data || [];
  state.votosFechas = resVot.data || [];
  state.casas = resCas.data || [];
  state.monedero = resMon.data || [];
  state.ideas = resIde.data || [];
  state.comentarios = resCom.data || [];

  inicializarFase2();
  renderResumenGlobal();
  renderFamilias();
  renderFechas();
  renderCasas();
  renderMonedero();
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
  document.getElementById("stat-camas").textContent = `${tot.camas} (${tot.adultos}A + ${tot.ninos}N)`;
  document.getElementById("stat-extras").textContent = `${tot.bebes} 👶 · ${tot.mascotas} 🐶`;
  document.getElementById("stat-bote").textContent = `${totalPagado} €`;
}

// =======================================================
// 4. MÓDULO FAMILIAS Y AMIGOS
// =======================================================
document.getElementById("form-familia").addEventListener("submit", async (e) => {
  e.preventDefault();
  const nombre = document.getElementById("fam-nombre").value.trim();
  const payload = {
    nombre,
    adultos: Number(document.getElementById("fam-adultos").value),
    ninos: Number(document.getElementById("fam-ninos").value),
    bebes: Number(document.getElementById("fam-bebes").value),
    mascotas: Number(document.getElementById("fam-mascotas").value),
    estado: document.getElementById("fam-estado").value,
    alergias: document.getElementById("fam-alergias").value.trim()
  };

  ignorarSiguienteEventoLocal = true;
  await db.from("familias").insert([payload]);
  if (!state.usuarioActivo) {
    state.usuarioActivo = nombre;
    localStorage.setItem("escapada_usuario", nombre);
    actualizarLabelUsuario();
  }
  e.target.reset();
  document.getElementById("fam-adultos").value = 2;
  cargarTodo();
});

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
        ${f.alergias ? `<br>📝 <em>${escapeHtml(f.alergias)}</em>` : ""}
      </div>
      <div class="item-actions">
        <button class="btn-sm" onclick="seleccionarComoYo('${escapeHtml(f.nombre).replace(/'/g, "\\'")}')">
          ${state.usuarioActivo === f.nombre ? "✅ Soy yo" : "👤 Soy yo"}
        </button>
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
// 6. MÓDULO CASAS RURALES
// =======================================================
document.getElementById("form-casa").addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = {
    nombre: document.getElementById("casa-nombre").value.trim(),
    zona: document.getElementById("casa-zona").value.trim(),
    url: document.getElementById("casa-url").value.trim(),
    precio_total: Number(document.getElementById("casa-precio").value),
    capacidad: Number(document.getElementById("casa-capacidad").value),
    extras: document.getElementById("casa-extras").value.trim(),
    propuesto_por: state.usuarioActivo
  };
  ignorarSiguienteEventoLocal = true;
  await db.from("casas").insert([payload]);
  e.target.reset();
  cargarTodo();
});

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

    return `
      <div class="item-card">
        <div class="item-header">
          <span class="item-title">🏠 ${escapeHtml(c.nombre)} (${escapeHtml(c.zona)})</span>
          <span class="pill ${cabe ? '' : 'warn'}">${cabe ? `✅ Cabemos (${c.capacidad} plazas)` : `⚠️ Faltan ${tot.camas - c.capacidad} plazas`}</span>
        </div>
        <div class="item-meta">
          💶 <strong>Total: ${c.precio_total} €</strong> → ~<strong>${porAdulto} €/adulto</strong> (o ~${porAdultoConNinos50} €/adulto si niños pagan 50%)<br>
          ${c.extras ? `✨ ${escapeHtml(c.extras)}<br>` : ""}
          ${c.url ? `🔗 <a href="${escapeHtml(c.url)}" target="_blank" rel="noopener">Ver ficha de la casa</a>` : ""}
        </div>
        <div class="item-actions">
          <button class="btn-sm ${marcado ? 'active-vote' : ''}" onclick="alternarVoto('casas', 'escapada_likes_casas', '${c.id}', ${c.votos})">
            ${marcado ? '💚 Te gusta' : '❤️ Me gusta'} (${c.votos})
          </button>
          <button class="btn-sm btn-danger" onclick="borrarRegistro('casas', '${c.id}')">🗑️</button>
        </div>
      </div>
    `;
  }).join("");
}

// =======================================================
// 7. MÓDULO MONEDERO
// =======================================================
document.getElementById("form-monedero").addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = {
    familia_nombre: document.getElementById("mon-familia").value.trim(),
    cantidad: Number(document.getElementById("mon-cantidad").value),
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

  document.getElementById("monedero-total").textContent = `${totalPagado} €`;
  document.getElementById("monedero-objetivo").textContent = `${OBJETIVO_BOTE} €`;
  const pct = Math.min(100, Math.round((totalPagado / OBJETIVO_BOTE) * 100));
  document.getElementById("monedero-barra").style.width = `${pct}%`;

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
          ${m.estado === 'Pagado' ? 'Marcar pendiente' : '✅ Confirmar pago'}
        </button>
        <button class="btn-sm btn-danger" onclick="borrarRegistro('monedero', '${m.id}')">🗑️</button>
      </div>
    </div>
  `).join("");
}

window.alternarPago = async (id, estadoActual) => {
  const nuevo = estadoActual === "Pagado" ? "Pendiente" : "Pagado";
  ignorarSiguienteEventoLocal = true;
  await db.from("monedero").update({ estado: nuevo }).eq("id", id);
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
iniciarSesionSiGuardada();