// ==========================================
// FIREBASE – FIRESTORE FUNCTIONS
// Ordenado por tipo: Usuarios / Servicios / Reservas / Consultas / Empresas
// ==========================================

import {
  getFirestore,
  collection,
  addDoc,
  setDoc,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
  deleteDoc,
  updateDoc,
  runTransaction,
} from "firebase/firestore";
import { app } from "./config";
import { yaTermino } from "../utils/fechas";

const db = getFirestore(app);

// ==========================================
// 1. USUARIOS
// ==========================================

// Crear usuario con uid
export const saveUser = (uid, email) => {
  return setDoc(doc(db, "users", uid), { email, role: "user" });
};

// Traer todos los usuarios
export const fetchUsuarios = async () => {
  const snapshot = await getDocs(collection(db, "users"));
  return snapshot.docs.map((d) => ({ uid: d.id, ...d.data() }));
};

// MEJORA (RF-05 – Gestión de Usuarios): Función para actualizar el rol de un
// usuario desde el panel de administración. Antes, los botones de "Editar"
// en Usuarios.jsx solo mostraban un alert() sin funcionalidad real.
// "companyId" (RF-05, asociar un seller a una empresa) solo se escribe si
// viene: null lo deja sin empresa, undefined no toca el campo. De él depende
// qué servicios y reservas ve el seller (ver firestore.rules).
export const updateUsuarioRol = async (uid, nuevoRol, companyId) => {
  const ref = doc(db, "users", uid);
  await updateDoc(ref, { role: nuevoRol, ...(companyId !== undefined && { companyId }) });
};

// MEJORA (RF-05 – Gestión de Usuarios): Función para desactivar una cuenta
// sin eliminarla definitivamente, como indica el requerimiento funcional.
// Se agrega el campo "activo: false" en lugar de borrar el documento.
export const desactivarUsuario = async (uid) => {
  const ref = doc(db, "users", uid);
  await updateDoc(ref, { activo: false });
};

export const reactivarUsuario = async (uid) => {
  await updateDoc(doc(db, "users", uid), { activo: true });
};

// Aprueba una agencia registrada desde la web: recién ahí puede publicar
// servicios y ver sus reservas (ver "sellerAprobado" en firestore.rules).
export const aprobarSeller = async (uid) => {
  await updateDoc(doc(db, "users", uid), { sellerAprobado: true });
};

// ==========================================
// 2. SERVICIOS
// ==========================================

// Crear servicio
export const createServicio = async (servicio) => {
  const ref = await addDoc(collection(db, "servicios"), {
    ...servicio,
    // MEJORA (RF-04): Se agrega el campo "activo" al crear un servicio.
    // Esto permite desactivar experiencias sin eliminarlas (soft delete),
    // tal como indica RF-04: "Desactivar experiencias sin eliminarlas."
    activo: servicio.activo !== undefined ? servicio.activo : true,
    timestamp: serverTimestamp(),
  });
  return ref.id;
};

// Traer TODOS los servicios
export const fetchServicios = async () => {
  const snapshot = await getDocs(collection(db, "servicios"));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
};

// MEJORA (RF-04 – Gestión de Experiencias): Traer solo los servicios activos.
// Se filtra por el campo "activo: true" para que los turistas no vean
// experiencias desactivadas por el seller/admin.
export const fetchServiciosActivos = async () => {
  const ref = collection(db, "servicios");
  const q = query(ref, where("activo", "==", true));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
};

// Traer servicios según COMPANY ID
export const fetchServiciosByCompany = async (companyId) => {
  const serviciosRef = collection(db, "servicios");
  const q = query(serviciosRef, where("companyId", "==", companyId));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
};

// ── Paquetes: "servicios" son ids; "companyId" vacío es un paquete de Baires Essence
export const fetchPaquetesActivos = async () => {
  const snap = await getDocs(query(collection(db, "paquetes"), where("activo", "==", true)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

export const fetchPaquetes = async () => {
  const snap = await getDocs(collection(db, "paquetes"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

export const fetchPaquetesByCompany = async (companyId) => {
  const snap = await getDocs(query(collection(db, "paquetes"), where("companyId", "==", companyId)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

export const savePaquete = async ({ id, ...datos }) => {
  const ref = id ? doc(db, "paquetes", id) : doc(collection(db, "paquetes"));
  await setDoc(ref, { ...datos, timestamp: serverTimestamp() }, { merge: true });
  return ref.id;
};

export const deletePaquete = (id) => deleteDoc(doc(db, "paquetes", id));

// Actualizar un servicio
export const updateServicio = async (id, cambios) => {
  const ref = doc(db, "servicios", id);
  await updateDoc(ref, {
    ...cambios,
    timestamp: serverTimestamp(),
  });
};

// Borrar servicio
export const deleteServicio = async (id) => {
  await deleteDoc(doc(db, "servicios", id));
};

// ==========================================
// 3. RESERVAS
// ==========================================

// ── Lugares por día (RF-03 – Transaccionalidad, CP8 – Concurrencia)
// "servicios/{id}.cupoMaximo" es el tope de personas por día (null: sin límite) y
// "servicios/{id}/cupos/{fecha}.ocupados" lo ya reservado. Se ocupan en la misma
// transacción en que se guarda la reserva, así dos turistas no se llevan el
// mismo lugar. Los libera functions/cupos.js: las reglas no dejan bajarlos acá.
const refCupo = (servicioId, fecha) => doc(db, "servicios", servicioId, "cupos", fecha);

// Lugares libres de un servicio en una fecha, o null si no tiene límite
export const fetchLugares = async (servicio, fecha) => {
  if (servicio.cupoMaximo == null) return null;
  const snap = await getDoc(refCupo(servicio.id, fecha));
  return Math.max(0, servicio.cupoMaximo - (snap.data()?.ocupados || 0));
};

const personasPorDia = (servicios = []) => {
  const lugares = {};
  servicios.forEach((s) => {
    if (!s?.id || !s.fecha) return;
    const clave = `${s.id}/${s.fecha}`;
    lugares[clave] = (lugares[clave] || 0) + (Number(s.personas) || 1);
  });
  return lugares;
};

// Lee y valida los lugares que "despues" suma sobre "antes". Devuelve la función
// que los ocupa: Firestore exige hacer todas las lecturas antes de escribir.
// Con "forzar" (panel de admin) los cuenta aunque se pase del tope.
const prepararCupos = async (transaction, antes, despues, { forzar = false } = {}) => {
  const previos = personasPorDia(antes);
  const sumas = Object.entries(personasPorDia(despues))
    .map(([clave, n]) => ({ clave, n: n - (previos[clave] || 0) }))
    .filter(({ n }) => n > 0);

  const cupos = await Promise.all(sumas.map(async ({ clave, n }) => {
    const [id, fecha] = clave.split("/");
    const [servicio, cupo] = await Promise.all([
      transaction.get(doc(db, "servicios", id)), transaction.get(refCupo(id, fecha)),
    ]);
    const maximo = servicio.data()?.cupoMaximo;
    if (maximo == null) return null; // borrado o sin límite
    const ocupados = (cupo.data()?.ocupados || 0) + n;
    if (ocupados > maximo && !forzar) {
      // "sinCupo" lleva el título para que la pantalla arme el mensaje en su idioma
      const titulo = despues.find((s) => s.id === id)?.title || "—";
      throw Object.assign(new Error("Sin cupo suficiente"), { sinCupo: { id, title: titulo, fecha } });
    }
    return { ref: refCupo(id, fecha), ocupados };
  }));
  return () => cupos.forEach((c) => c && transaction.set(c.ref, { ocupados: c.ocupados }));
};

// Si otro turista ocupa lugares del mismo día en el medio, la escritura sale con
// un número viejo y la rechazan las reglas. Firestore no reintenta ese error:
// se vuelve a leer y a validar.
const conReintento = async (transaccion) => {
  try {
    return await runTransaction(db, transaccion);
  } catch (err) {
    if (err.code !== "permission-denied") throw err;
    return runTransaction(db, transaccion);
  }
};

export const saveReservaTransaccional = async (reserva) => {
  // userId (UID de Firebase Auth) es obligatorio: es el campo que usa la
  // app móvil para encontrar las reservas del usuario en Firestore.
  if (!reserva.userId) {
    throw new Error("No se puede crear una reserva sin userId.");
  }
  const ids = [...new Set((reserva.servicios || []).map((s) => s.id).filter(Boolean))];

  return conReintento(async (transaction) => {
    const snaps = await Promise.all(ids.map((id) => transaction.get(doc(db, "servicios", id))));
    const ocupar = await prepararCupos(transaction, [], reserva.servicios);
    // "companyIds" sale de los servicios leídos (no del carrito): con eso cada
    // seller ve y edita solo las reservas de su empresa (RF-09, ver firestore.rules).
    const companyIds = [...new Set(snaps.map((snap) => snap.data()?.companyId).filter(Boolean))];
    const reservaRef = doc(collection(db, "reservas"));
    ocupar();
    transaction.set(reservaRef, {
      ...reserva,
      companyIds,
      estado: "pendiente", // RF-03: Estado inicial siempre "pendiente"
      timestamp: serverTimestamp(),
    });
    return reservaRef;
  });
};

// Devuelve, de los servicioIds pasados, cuáles ya están en una reserva
// activa (ni cancelada ni terminada) del usuario. Reemplaza a la vieja
// checkReservaDuplicada, que comparaba contra un campo "servicioId" que
// ya no existe desde que las reservas son multi-servicio (array
// "servicios"); acá se filtra client-side contra ese array.
export const checkServiciosYaReservados = async (userId, servicioIds) => {
  const q = query(collection(db, "reservas"), where("userId", "==", userId));
  const snap = await getDocs(q);
  const reservados = new Set();
  snap.docs.forEach((d) => {
    const r = d.data();
    if (["cancelada", "finalizada"].includes(r.estado) || yaTermino(r)) return;
    (r.servicios || []).forEach((s) => { if (s.id) reservados.add(s.id); });
  });
  return servicioIds.filter((id) => reservados.has(id));
};

// Función original mantenida para compatibilidad con el resto del código
export const saveReserva = async (reserva) => {
  // userId (UID de Firebase Auth) es obligatorio: es el campo que usa la
  // app móvil para encontrar las reservas del usuario en Firestore.
  if (!reserva.userId) {
    throw new Error("No se puede crear una reserva sin userId.");
  }

  return addDoc(collection(db, "reservas"), {
    ...reserva,
    estado: reserva.estado || "pendiente",
    timestamp: serverTimestamp(),
  });
};

// Traer reservas por usuario
// En tiempo real: la pantalla cambia sola cuando la agencia confirma o entra el
// pago. Devuelve la función para dejar de escuchar.
export const subscribeToReservasByUser = (userEmail, callback, onError) => {
  const q = query(collection(db, "reservas"), where("email", "==", userEmail));
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) })));
  }, onError);
};

// Admin: traer **todas** las reservas
export const fetchReservas = async () => {
  const snapshot = await getDocs(collection(db, "reservas"));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
};

// Actualizar reserva (panel de admin). Si suma personas o servicios, cuenta los lugares.
export const updateReserva = (reserva) => {
  const { id, ...rest } = reserva;
  const ref = doc(db, "reservas", id);
  return runTransaction(db, async (transaction) => {
    const actual = (await transaction.get(ref)).data();
    const ocupar = rest.estado === "cancelada" || !rest.servicios
      ? () => {}
      : await prepararCupos(transaction, actual.estado === "cancelada" ? [] : actual.servicios, rest.servicios, { forzar: true });
    ocupar();
    transaction.update(ref, { ...rest, timestamp: serverTimestamp() });
  });
};

// Nota interna del seller o el admin (RF-09). Va aparte de updateReserva
// para no mover el "timestamp" de la reserva.
export const guardarNotaInterna = (reservaId, notaInterna) =>
  updateDoc(doc(db, "reservas", reservaId), { notaInterna });

// MEJORA (RF-09 – Gestión de Reservas): Función dedicada para que el
// admin/seller cambie el estado de una reserva (Confirmar/Cancelar),
// separada del update general para mayor claridad semántica.
export const cambiarEstadoReserva = async (reservaId, nuevoEstado) => {
  // nuevoEstado puede ser: "pendiente" | "confirmada" | "cancelada"
  const estadosValidos = ["pendiente", "confirmada_usuario", "confirmada", "cancelada", "pagada", "finalizada"];
  if (!estadosValidos.includes(nuevoEstado)) {
    throw new Error(`Estado inválido: ${nuevoEstado}`);
  }
  await updateDoc(doc(db, "reservas", reservaId), {
    estado: nuevoEstado,
    timestamp: serverTimestamp(),
  });
};

// Borrar reserva
export const deleteReserva = async (reservaId) => {
  await deleteDoc(doc(db, "reservas", reservaId));
};

// ==========================================
// 4. CONSULTAS (CONTACT FORM)
// ==========================================

// Crear consulta
export const sendConsulta = async ({ name, email, message }) => {
  await addDoc(collection(db, "messages"), {
    name,
    email,
    message,
    timestamp: serverTimestamp(),
  });
};

// Traer consultas
export const fetchConsultas = async () => {
  const snapshot = await getDocs(collection(db, "messages"));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
};

// Quejas (RF-10). Las categorías se guardan como clave: las reglas de
// Firestore y la app móvil usan las mismas.
export const CATEGORIAS_QUEJA = {
  experiencia: "Experiencia",
  pago: "Pago",
  atencion: "Atención",
  aplicacion: "Sitio o aplicación",
  otro: "Otro",
};

// "servicio" es opcional: sin él la queja es general.
export const saveQueja = async ({ user, categoria, descripcion, servicio }) => {
  await addDoc(collection(db, "quejas"), {
    userId: user.uid,
    email: user.email || "",
    fullname: user.displayName || user.email || "",
    categoria,
    descripcion,
    servicioId: servicio?.id || null,
    servicioTitle: servicio?.title || null,
    estado: "abierta",
    timestamp: serverTimestamp(),
  });
};

export const fetchQuejas = async () => {
  const snapshot = await getDocs(query(collection(db, "quejas"), orderBy("timestamp", "desc")));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
};

export const cambiarEstadoQueja = (quejaId, estado) =>
  updateDoc(doc(db, "quejas", quejaId), { estado });

// ==========================================
// 5. EMPRESAS
// ==========================================

// Traer todas las empresas
export const fetchEmpresas = async () => {
  const snap = await getDocs(collection(db, "companies"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

// Traer datos de la empresa según companyId
export const getCompanyByUser = async (companyId) => {
  if (!companyId) return null;

  try {
    // MEJORA: Se usa getDoc() con referencia directa en lugar de hacer una
    // query con where("__name__", "==", companyId), que es menos eficiente
    // y más verboso. getDoc() es la forma idiomática de Firestore para
    // obtener un documento por su ID.
    const ref = doc(db, "companies", companyId);
    const snap = await getDoc(ref);
    return snap.exists() ? snap.data() : null;
  } catch (error) {
    console.error("Error fetching company data:", error);
    return null;
  }
};

// Alta de empresa desde el panel de admin (RF-05). Mismos campos que edita
// el seller desde su perfil: name, logo, telefono, social.
export const createCompany = async ({ name, logo = "", telefono = "", social = "" }) => {
  const data = { name, logo, telefono, social };
  const ref = await addDoc(collection(db, "companies"), { ...data, timestamp: serverTimestamp() });
  return { id: ref.id, ...data };
};

// Solo desde el admin, y solo si no le quedan sellers ni servicios (lo
// controla la pantalla Empresas): si no, quedarían apuntando a una empresa
// que no existe.
export const deleteCompany = (companyId) => deleteDoc(doc(db, "companies", companyId));

// Crear empresa de testing para admin (genera companyId y actualiza el user)
export const createTestCompany = async (userId, userEmail) => {
  const companyRef = doc(collection(db, "companies"));
  const companyData = {
    name: `Testing Co. (${userEmail})`,
    logo: "",
    email: userEmail,
    whatsapp: "",
    descripcion: "Empresa de prueba creada desde el panel admin.",
    activo: true,
    timestamp: serverTimestamp(),
  };
  await setDoc(companyRef, companyData);
  await updateDoc(doc(db, "users", userId), { companyId: companyRef.id });
  return companyRef.id;
};

// Update empresa
export const updateCompany = async (companyId, updates) => {
  if (!companyId || !updates) return;

  try {
    const ref = doc(db, "companies", companyId);
    await updateDoc(ref, {
      ...updates,
      timestamp: serverTimestamp(),
    });
  } catch (error) {
    console.error("Error actualizando la empresa:", error);
    throw error;
  }
};

// ==========================================
// FAVORITOS
// Colección: favoritos/{userId}/items/{servicioId}
// ==========================================

export const toggleFavorito = async (userId, servicio) => {
  const ref = doc(db, "favoritos", userId, "items", servicio.id);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    await deleteDoc(ref);
    return false;
  }
  await setDoc(ref, {
    id: servicio.id,
    title: servicio.title,
    title_en: servicio.title_en || "",
    image: servicio.image || "",
    price: servicio.price || "",
    categoria: servicio.categoria || "",
    ubicacion: servicio.ubicacion || "",
    duracion: servicio.duracion || "",
    timestamp: serverTimestamp(),
  });
  return true;
};

export const getFavoritos = async (userId) => {
  const snap = await getDocs(collection(db, "favoritos", userId, "items"));
  return snap.docs.map((d) => d.data());
};

export const isFavorito = async (userId, servicioId) => {
  const snap = await getDoc(doc(db, "favoritos", userId, "items", servicioId));
  return snap.exists();
};

// ==========================================
// 7. MENSAJES DE RESERVA
// Subcolección: reservas/{reservaId}/mensajes/{msgId}
// ==========================================

export const sendMensaje = async (reservaId, { texto, autorId, autorNombre, autorRol, servicioId = null }) => {
  return addDoc(collection(db, "reservas", reservaId, "mensajes"), {
    texto,
    autorId,
    autorNombre,
    autorRol, // "usuario" | "seller"
    servicioId,
    timestamp: serverTimestamp(),
    leido: false,
  });
};

// Retorna la función unsubscribe — llamarla en el cleanup del useEffect
export const subscribeToMensajes = (reservaId, callback) => {
  const q = query(
    collection(db, "reservas", reservaId, "mensajes"),
    orderBy("timestamp", "asc")
  );
  return onSnapshot(q, snap => {
    callback(snap.docs.map(d => ({ id: d.id, ...d.data() })));
  });
};

// ==========================================
// 8. GRUPO FAMILIAR
// Guardado como array en users/{userId}.grupofamiliar
// ==========================================

export const getGrupoFamiliar = async (userId) => {
  const snap = await getDoc(doc(db, "users", userId));
  return snap.exists() ? (snap.data().grupofamiliar || []) : [];
};

export const saveGrupoFamiliar = async (userId, miembros) => {
  return updateDoc(doc(db, "users", userId), { grupofamiliar: miembros });
};

// ==========================================
// DATOS DEL VIAJERO (DNI y fecha de nacimiento del titular)
// users/{uid}/privado/viajero: solo lo lee su dueño
// ==========================================

export const getViajero = async (userId) => {
  const snap = await getDoc(doc(db, "users", userId, "privado", "viajero"));
  return { dni: "", fechaNacimiento: "", ...snap.data() };
};

// Los guarda y completa con ellos las reservas pendientes que no tienen el DNI
// del titular. Devuelve los ids de las que completó.
export const guardarViajero = async (userId, { dni, fechaNacimiento = "" }) => {
  await setDoc(doc(db, "users", userId, "privado", "viajero"), { dni, fechaNacimiento });
  if (!dni) return [];
  const snap = await getDocs(query(collection(db, "reservas"), where("userId", "==", userId)));
  const incompletas = snap.docs.filter((d) => d.data().estado === "pendiente" && !d.data().pasajeros?.[0]?.dni);
  await Promise.all(incompletas.map((d) => {
    const { fullname = "", pasajeros = [] } = d.data();
    return updateDoc(d.ref, { pasajeros: [completarTitular(pasajeros[0], { nombre: fullname, dni, fechaNacimiento }), ...pasajeros.slice(1)] });
  }));
  return incompletas.map((d) => d.id);
};

// Lo que ya cargó en la reserva no se pisa
export const completarTitular = (titular, { nombre, dni, fechaNacimiento }) => ({
  nombre: titular?.nombre || nombre || "",
  dni: titular?.dni || dni || "",
  fechaNacimiento: titular?.fechaNacimiento || fechaNacimiento || "",
});

// ==========================================
// 9. PASAJEROS + FECHAS POR ACTIVIDAD + CONFIRMACIÓN
// ==========================================

// Lo que edita el turista mientras la reserva está pendiente: servicios
// (personas, fecha y horario por ítem), pasajeros y el total que sale de
// ellos. Va en una sola transacción, con los lugares que suma.
export const guardarDatosReserva = (reservaId, { servicios, pasajeros, total }) =>
  conReintento(async (transaction) => {
    const ref = doc(db, "reservas", reservaId);
    const actual = (await transaction.get(ref)).data();
    const ocupar = await prepararCupos(transaction, actual.servicios, servicios);
    ocupar();
    transaction.update(ref, { servicios, pasajeros, total });
  });

// El usuario confirma su parte → bloquea edición, seller puede confirmar
export const confirmarReservaPorUsuario = async (reservaId) => {
  return updateDoc(doc(db, "reservas", reservaId), {
    confirmadoPorUsuario: true,
    estado: "confirmada_usuario",
    timestamp: serverTimestamp(),
  });
};

// El seller confirma → reserva lista para pagar
export const confirmarReservaPorSeller = async (reservaId) => {
  return updateDoc(doc(db, "reservas", reservaId), {
    confirmadoPorSeller: true,
    estado: "confirmada",
    timestamp: serverTimestamp(),
  });
};

// Estado y motivo van en una sola escritura: antes el motivo se guardaba
// después con la reserva entera, que traía el estado viejo y la "descancelaba".
export const cancelarReserva = async (reservaId, motivoCancelacion) => {
  return updateDoc(doc(db, "reservas", reservaId), {
    estado: "cancelada",
    motivoCancelacion,
    timestamp: serverTimestamp(),
  });
};

// ==========================================
// 10. RESEÑAS
// Colección: resenas/{id}
// tipo: "experiencia" | "empresa" | "plataforma"
// ==========================================

export const saveResena = async (resena) => {
  return addDoc(collection(db, "resenas"), {
    ...resena,
    timestamp: serverTimestamp(),
  });
};

// Reseñas ya enviadas para una reserva (para saber qué secciones están completas)
export const getResenasByReserva = async (reservaId) => {
  const q = query(collection(db, "resenas"), where("reservaId", "==", reservaId));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

// Últimas N reseñas VISIBLES para mostrar en el home (se mezclan en el cliente)
// Filtra client-side para no requerir índice compuesto y para incluir
// reseñas antiguas que no tienen el campo "oculto" definido.
export const getResenasRecientes = async (n = 50) => {
  const q = query(collection(db, "resenas"), orderBy("timestamp", "desc"), limit(n * 3));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((r) => !r.oculto)
    .slice(0, n);
};

// Todas las reseñas de tipo "experiencia" visibles para calcular promedios por servicio
export const fetchResenasExperiencias = async () => {
  const q = query(collection(db, "resenas"), where("tipo", "==", "experiencia"));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((r) => !r.oculto);
};

// Admin: traer TODAS las reseñas sin filtro (incluyendo ocultas)
export const fetchResenasAdmin = async () => {
  const snap = await getDocs(collection(db, "resenas"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

// Actualizar campos de una reseña (oculto, respuesta, etc.)
export const updateResena = async (id, updates) => {
  await updateDoc(doc(db, "resenas", id), updates);
};
