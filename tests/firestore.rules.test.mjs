// Tests de firestore.rules contra el emulador de Firestore.
// Correr con: npm run test:rules
// (levanta el emulador con `firebase emulators:exec`; necesita Java).
import { readFileSync } from "node:fs";
import { after, before, beforeEach, describe, test } from "node:test";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import { addDoc, collection, doc, setDoc, updateDoc, deleteDoc, getDoc, getDocs, query, where, serverTimestamp } from "firebase/firestore";

let env;

const TURISTA = "turista-1";
const OTRO = "turista-2";
const SELLER = "seller-1";
const SELLER_AJENO = "seller-2";
const ADMIN = "admin-1";

const reservaBase = (extra = {}) => ({
  userId: TURISTA,
  email: "turista@test.com",
  fullname: "Turista Test",
  servicios: [{ id: "srv-1", title: "Tour", personas: 2, price: 100 }],
  companyIds: ["c-1"],
  pasajeros: [],
  total: 200,
  estado: "pendiente",
  ...extra,
});

const db = (uid, email) =>
  (uid ? env.authenticatedContext(uid, { email }) : env.unauthenticatedContext()).firestore();

const sembrar = (ruta, datos) =>
  env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), ruta), datos));

before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-baires",
    firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") },
  });
});

after(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await sembrar(`users/${TURISTA}`, { email: "turista@test.com", role: "user", activo: true, companyId: null });
  await sembrar(`users/${SELLER}`, { email: "seller@test.com", role: "seller", activo: true, companyId: "c-1" });
  await sembrar(`users/${SELLER_AJENO}`, { email: "seller2@test.com", role: "seller", activo: true, companyId: "c-2" });
  await sembrar(`users/${ADMIN}`, { email: "admin@test.com", role: "admin", activo: true });
  await sembrar("reservas/pend", reservaBase());
  await sembrar("reservas/conf-usuario", reservaBase({ estado: "confirmada_usuario", confirmadoPorUsuario: true }));
  await sembrar("reservas/pagada", reservaBase({ estado: "pagada", pagoId: "123", montoPagado: 200 }));
  await sembrar("servicios/srv-1", { title: "Tour", cupoMaximo: 10 });
});

describe("users: nadie se sube el rol a sí mismo", () => {
  test("registro como turista", async () => {
    await assertSucceeds(setDoc(doc(db("nuevo"), "users/nuevo"), { email: "n@test.com", role: "user", activo: true }));
  });
  test("registro como agencia pendiente, con su empresa", async () => {
    await assertSucceeds(setDoc(doc(db("nuevo"), "users/nuevo"),
      { email: "n@test.com", role: "seller", sellerAprobado: false, companyId: "nuevo" }));
    await assertSucceeds(setDoc(doc(db("nuevo"), "companies/nuevo"), { name: "Agencia" }));
  });
  test("registro como seller ya aprobado o sin el campo: falla", async () => {
    await assertFails(setDoc(doc(db("nuevo"), "users/nuevo"), { email: "n@test.com", role: "seller", sellerAprobado: true }));
    await assertFails(setDoc(doc(db("nuevo"), "users/nuevo"), { email: "n@test.com", role: "seller" }));
  });
  test("registro con la empresa de otro: falla", async () => {
    await assertFails(setDoc(doc(db("nuevo"), "users/nuevo"),
      { email: "n@test.com", role: "seller", sellerAprobado: false, companyId: "c-1" }));
  });
  test("aprobarse a sí mismo: falla", async () => {
    await sembrar("users/pend", { email: "p@test.com", role: "seller", sellerAprobado: false, companyId: "pend" });
    await assertFails(updateDoc(doc(db("pend"), "users/pend"), { sellerAprobado: true }));
  });
  test("el admin aprueba una agencia", async () => {
    await sembrar("users/pend", { email: "p@test.com", role: "seller", sellerAprobado: false, companyId: "pend" });
    await assertSucceeds(updateDoc(doc(db(ADMIN), "users/pend"), { sellerAprobado: true }));
  });
  test("registro sin rol", async () => {
    await assertSucceeds(setDoc(doc(db("nuevo"), "users/nuevo"), { email: "n@test.com" }));
  });
  test("registro como admin: falla", async () => {
    await assertFails(setDoc(doc(db("nuevo"), "users/nuevo"), { email: "n@test.com", role: "admin" }));
  });
  test("crear el doc de otro usuario: falla", async () => {
    await assertFails(setDoc(doc(db(OTRO), "users/nuevo"), { email: "n@test.com", role: "user" }));
  });
  test("editar nombre y foto propios", async () => {
    await assertSucceeds(updateDoc(doc(db(TURISTA), `users/${TURISTA}`), { fullname: "Nuevo", photoUrl: "x" }));
  });
  test("guardar grupo familiar propio", async () => {
    await assertSucceeds(updateDoc(doc(db(TURISTA), `users/${TURISTA}`), { grupofamiliar: [{ nombre: "A" }] }));
  });
  test("cambiarse el rol a admin: falla", async () => {
    await assertFails(updateDoc(doc(db(TURISTA), `users/${TURISTA}`), { role: "admin" }));
  });
  test("edita su nombre y su idioma preferido", async () => {
    await assertSucceeds(setDoc(doc(db(TURISTA), `users/${TURISTA}`), { fullname: "Nuevo Nombre", idioma: "en" }, { merge: true }));
  });
  test("cambiarse el rol a seller: falla", async () => {
    await assertFails(updateDoc(doc(db(TURISTA), `users/${TURISTA}`), { role: "seller" }));
  });
  test("cambiarse la empresa: falla", async () => {
    await assertFails(updateDoc(doc(db(SELLER), `users/${SELLER}`), { companyId: "c-2" }));
  });
  test("reactivarse la cuenta: falla", async () => {
    await sembrar(`users/${OTRO}`, { email: "o@test.com", role: "user", activo: false });
    await assertFails(updateDoc(doc(db(OTRO), `users/${OTRO}`), { activo: true }));
  });
  test("el admin cambia roles", async () => {
    await assertSucceeds(updateDoc(doc(db(ADMIN), `users/${TURISTA}`), { role: "seller" }));
  });
});

describe("users: el admin asocia un seller a una empresa", () => {
  test("el admin le cambia la empresa y el seller pasa a ver las reservas de la nueva", async () => {
    await sembrar("reservas/de-c2", reservaBase({ companyIds: ["c-2"] }));
    await assertFails(getDoc(doc(db(SELLER), "reservas/de-c2")));
    await assertSucceeds(updateDoc(doc(db(ADMIN), `users/${SELLER}`), { role: "seller", companyId: "c-2" }));
    await assertSucceeds(getDoc(doc(db(SELLER), "reservas/de-c2")));
    await assertFails(getDoc(doc(db(SELLER), "reservas/pend")));
  });
  test("el admin edita y borra una empresa; un seller de otra empresa no", async () => {
    await sembrar("companies/c-9", { name: "Agencia" });
    await sembrar("companies/c-1", { name: "La del seller" });
    await assertSucceeds(updateDoc(doc(db(ADMIN), "companies/c-9"), { telefono: "11 5555 5555" }));
    await assertFails(updateDoc(doc(db(SELLER), "companies/c-9"), { name: "Robada" }));
    await assertFails(deleteDoc(doc(db(SELLER), "companies/c-9")));
    await assertSucceeds(updateDoc(doc(db(SELLER), "companies/c-1"), { telefono: "11 4444 4444" }));
    await assertFails(deleteDoc(doc(db(SELLER), "companies/c-1")));
    await assertSucceeds(deleteDoc(doc(db(ADMIN), "companies/c-9")));
  });
  test("el admin crea una empresa; un turista no", async () => {
    const empresa = { name: "Agencia Nueva", activo: true };
    await assertSucceeds(addDoc(collection(db(ADMIN), "companies"), empresa));
    await assertFails(addDoc(collection(db(TURISTA), "companies"), empresa));
  });
  test("el admin lo deja sin empresa y el seller no ve ninguna reserva", async () => {
    await assertSucceeds(updateDoc(doc(db(ADMIN), `users/${SELLER}`), { role: "seller", companyId: null }));
    await assertFails(getDoc(doc(db(SELLER), "reservas/pend")));
  });
});

describe("reservas: creación", () => {
  test("el turista crea su reserva pendiente", async () => {
    await assertSucceeds(setDoc(doc(db(TURISTA), "reservas/nueva"), { ...reservaBase(), timestamp: serverTimestamp() }));
  });
  test("crearla ya pagada: falla", async () => {
    await assertFails(setDoc(doc(db(TURISTA), "reservas/nueva"), reservaBase({ estado: "pagada" })));
  });
  test("crearla confirmada: falla", async () => {
    await assertFails(setDoc(doc(db(TURISTA), "reservas/nueva"), reservaBase({ estado: "confirmada" })));
  });
  test("crearla sin estado: falla", async () => {
    const { estado, ...sinEstado } = reservaBase();
    await assertFails(setDoc(doc(db(TURISTA), "reservas/nueva"), sinEstado));
  });
  test("crearla con datos de pago: falla", async () => {
    await assertFails(setDoc(doc(db(TURISTA), "reservas/nueva"), reservaBase({ pagoId: "x", montoPagado: 1 })));
  });
  test("crearla confirmada por el seller: falla", async () => {
    await assertFails(setDoc(doc(db(TURISTA), "reservas/nueva"), reservaBase({ confirmadoPorSeller: true })));
  });
  test("crear una reserva a nombre de otro: falla", async () => {
    await assertFails(setDoc(doc(db(OTRO), "reservas/nueva"), reservaBase()));
  });
  test("sin sesión: falla", async () => {
    await assertFails(setDoc(doc(db(null), "reservas/nueva"), reservaBase()));
  });
});

describe("reservas: el turista con su reserva pendiente", () => {
  const ref = () => doc(db(TURISTA, "turista@test.com"), "reservas/pend");

  test("edita pasajeros, servicios, total y fechas", async () => {
    await assertSucceeds(updateDoc(ref(), {
      pasajeros: [{ nombre: "A", dni: "1" }],
      servicios: [{ id: "srv-1", title: "Tour", personas: 3, fecha: "2026-12-01" }],
      total: 300, checkin: "2026-12-01", checkout: "2026-12-03", timestamp: serverTimestamp(),
    }));
  });
  test("confirma su parte", async () => {
    await assertSucceeds(updateDoc(ref(), {
      confirmadoPorUsuario: true, estado: "confirmada_usuario", timestamp: serverTimestamp(),
    }));
  });
  test("la cancela (app: con motivo)", async () => {
    await assertSucceeds(updateDoc(ref(), { estado: "cancelada", motivoCancelacion: "Cancelada por el usuario" }));
  });
  test("la marca pagada: falla", async () => {
    await assertFails(updateDoc(ref(), { estado: "pagada" }));
  });
  test("la marca confirmada por el seller: falla", async () => {
    await assertFails(updateDoc(ref(), { estado: "confirmada" }));
  });
  test("se pone confirmadoPorSeller: falla", async () => {
    await assertFails(updateDoc(ref(), { confirmadoPorSeller: true }));
  });
  test("escribe datos de pago: falla", async () => {
    await assertFails(updateDoc(ref(), { pagoId: "x", montoPagado: 1 }));
  });
  test("cambia el dueño o el email: falla", async () => {
    await assertFails(updateDoc(ref(), { userId: OTRO }));
    await assertFails(updateDoc(ref(), { email: "otro@test.com" }));
  });
  test("edita la reserva de otro: falla", async () => {
    await assertFails(updateDoc(doc(db(OTRO), "reservas/pend"), { total: 1 }));
  });
  test("ya confirmada, la pasa a pagada: falla", async () => {
    await assertFails(updateDoc(doc(db(TURISTA), "reservas/conf-usuario"), { estado: "pagada" }));
  });
  test("lee su reserva", async () => {
    const { getDoc } = await import("firebase/firestore");
    await assertSucceeds(getDoc(ref()));
  });
});

describe("reservas: seller y admin", () => {
  test("el seller confirma", async () => {
    await assertSucceeds(updateDoc(doc(db(SELLER), "reservas/conf-usuario"), {
      confirmadoPorSeller: true, estado: "confirmada", timestamp: serverTimestamp(),
    }));
  });
  test("el seller cancela con motivo", async () => {
    await assertSucceeds(updateDoc(doc(db(SELLER), "reservas/pend"), { estado: "cancelada", motivoCancelacion: "Sin cupo" }));
  });
  test("el seller la marca pagada: falla", async () => {
    await assertFails(updateDoc(doc(db(SELLER), "reservas/conf-usuario"), { estado: "pagada" }));
  });
  test("el seller escribe datos de pago: falla", async () => {
    await assertFails(updateDoc(doc(db(SELLER), "reservas/conf-usuario"), { montoPagado: 200 }));
  });
  test("el seller edita una reserva ya pagada sin tocar el pago", async () => {
    await assertSucceeds(updateDoc(doc(db(SELLER), "reservas/pagada"), { notaInterna: "ok" }));
  });
  test("el turista borra su reserva cancelada; otro turista y el seller no", async () => {
    await sembrar("reservas/cancelada", reservaBase({ estado: "cancelada" }));
    await assertFails(deleteDoc(doc(db(OTRO), "reservas/cancelada")));
    await assertFails(deleteDoc(doc(db(SELLER), "reservas/cancelada")));
    await assertSucceeds(deleteDoc(doc(db(TURISTA, "turista@test.com"), "reservas/cancelada")));
  });
  test("el turista no borra una reserva pagada", async () => {
    await assertFails(deleteDoc(doc(db(TURISTA, "turista@test.com"), "reservas/pagada")));
  });
  test("solo el admin borra una reserva", async () => {
    await assertFails(deleteDoc(doc(db(TURISTA, "turista@test.com"), "reservas/pend")));
    await assertFails(deleteDoc(doc(db(SELLER), "reservas/pend")));
    await assertSucceeds(deleteDoc(doc(db(ADMIN), "reservas/pend")));
  });
  test("el admin la marca pagada a mano", async () => {
    await assertSucceeds(updateDoc(doc(db(ADMIN), "reservas/conf-usuario"), {
      estado: "pagada", metodoPago: "efectivo", montoPagado: 200,
    }));
  });
});

describe("reservas: el seller solo llega a las de su empresa", () => {
  const propias = (uid, companyId) =>
    getDocs(query(collection(db(uid), "reservas"), where("companyIds", "array-contains", companyId)));

  test("lista las de su empresa", async () => {
    const snap = await assertSucceeds(propias(SELLER, "c-1"));
    if (snap.size !== 3) throw new Error(`esperaba 3 reservas, llegaron ${snap.size}`);
  });
  test("lista las de otra empresa: falla", async () => {
    await assertFails(propias(SELLER, "c-2"));
  });
  test("lista todas sin filtrar: falla", async () => {
    await assertFails(getDocs(collection(db(SELLER), "reservas")));
  });
  test("lee una reserva de otra empresa: falla", async () => {
    await assertFails(getDoc(doc(db(SELLER_AJENO), "reservas/pend")));
  });
  test("confirma una reserva de otra empresa: falla", async () => {
    await assertFails(updateDoc(doc(db(SELLER_AJENO), "reservas/conf-usuario"), {
      confirmadoPorSeller: true, estado: "confirmada",
    }));
  });
  test("escribe en el chat de una reserva de otra empresa: falla", async () => {
    await assertFails(addDoc(collection(db(SELLER_AJENO), "reservas/pend/mensajes"),
      { texto: "Hola", autorId: SELLER_AJENO, autorRol: "seller" }));
  });
  test("una reserva sin companyIds no la ve ningún seller", async () => {
    const { companyIds, ...sinEmpresa } = reservaBase();
    await sembrar("reservas/vieja", sinEmpresa);
    await assertFails(getDoc(doc(db(SELLER), "reservas/vieja")));
    await assertSucceeds(getDoc(doc(db(ADMIN), "reservas/vieja")));
    await assertSucceeds(getDoc(doc(db(TURISTA, "turista@test.com"), "reservas/vieja")));
  });
  test("el seller se suma a una reserva cambiando companyIds: falla", async () => {
    await assertFails(updateDoc(doc(db(SELLER), "reservas/pend"), { companyIds: ["c-1", "c-2"] }));
  });
  test("el turista cambia companyIds de su reserva: falla", async () => {
    await assertFails(updateDoc(doc(db(TURISTA, "turista@test.com"), "reservas/pend"), { companyIds: [] }));
  });
  test("reserva con servicios de dos empresas: la ven los dos sellers", async () => {
    await sembrar("reservas/mixta", reservaBase({ companyIds: ["c-1", "c-2"] }));
    await assertSucceeds(getDoc(doc(db(SELLER), "reservas/mixta")));
    await assertSucceeds(getDoc(doc(db(SELLER_AJENO), "reservas/mixta")));
  });
});

describe("quejas", () => {
  const queja = (extra = {}) => ({
    userId: TURISTA, email: "turista@test.com", fullname: "Turista Test",
    categoria: "experiencia", descripcion: "El guía no apareció",
    servicioId: "srv-1", servicioTitle: "Tour", estado: "abierta", ...extra,
  });
  const nueva = (uid, datos) => addDoc(collection(db(uid), "quejas"), datos);

  test("el turista envía una queja sobre una experiencia", async () => {
    await assertSucceeds(nueva(TURISTA, queja()));
  });
  test("el turista envía una queja general", async () => {
    await assertSucceeds(nueva(TURISTA, queja({ categoria: "otro", servicioId: null, servicioTitle: null })));
  });
  test("sin sesión: falla", async () => {
    await assertFails(nueva(null, queja()));
  });
  test("a nombre de otro: falla", async () => {
    await assertFails(nueva(OTRO, queja()));
  });
  test("ya resuelta, con categoría inventada o sin descripción: falla", async () => {
    await assertFails(nueva(TURISTA, queja({ estado: "resuelta" })));
    await assertFails(nueva(TURISTA, queja({ categoria: "spam" })));
    await assertFails(nueva(TURISTA, queja({ descripcion: "" })));
    await assertFails(nueva(TURISTA, queja({ descripcion: "x".repeat(2001) })));
  });
  test("la leen su autor y el admin; otro turista y el seller no", async () => {
    await sembrar("quejas/q-1", queja());
    await assertSucceeds(getDoc(doc(db(TURISTA), "quejas/q-1")));
    await assertSucceeds(getDoc(doc(db(ADMIN), "quejas/q-1")));
    await assertFails(getDoc(doc(db(OTRO), "quejas/q-1")));
    await assertFails(getDoc(doc(db(SELLER), "quejas/q-1")));
  });
  test("el admin lista todas; el turista no", async () => {
    await sembrar("quejas/q-1", queja());
    await assertSucceeds(getDocs(collection(db(ADMIN), "quejas")));
    await assertFails(getDocs(collection(db(TURISTA), "quejas")));
  });
  test("solo el admin la marca resuelta", async () => {
    await sembrar("quejas/q-1", queja());
    await assertFails(updateDoc(doc(db(TURISTA), "quejas/q-1"), { estado: "resuelta" }));
    await assertSucceeds(updateDoc(doc(db(ADMIN), "quejas/q-1"), { estado: "resuelta" }));
  });
  test("nadie la borra", async () => {
    await sembrar("quejas/q-1", queja());
    await assertFails(deleteDoc(doc(db(ADMIN), "quejas/q-1")));
  });
});

describe("chat de una reserva", () => {
  const msg = (autorId) => ({ texto: "Hola", autorId, autorRol: "usuario" });
  test("el turista escribe en su reserva", async () => {
    await assertSucceeds(addDoc(collection(db(TURISTA, "turista@test.com"), "reservas/pend/mensajes"), msg(TURISTA)));
  });
  test("el seller escribe en la reserva", async () => {
    await assertSucceeds(addDoc(collection(db(SELLER), "reservas/pend/mensajes"), msg(SELLER)));
  });
  test("otro usuario escribe en una reserva ajena: falla", async () => {
    await assertFails(addDoc(collection(db(OTRO), "reservas/pend/mensajes"), msg(OTRO)));
  });
  test("escribir a nombre de otro: falla", async () => {
    await assertFails(addDoc(collection(db(TURISTA, "turista@test.com"), "reservas/pend/mensajes"), msg(SELLER)));
  });
});

describe("reseñas", () => {
  const resena = (extra = {}) => ({
    tipo: "experiencia", referenciaId: "srv-1", reservaId: "pagada",
    userId: TURISTA, estrellas: 5, texto: "Muy bueno", ...extra,
  });
  test("el turista reseña su reserva pagada o finalizada", async () => {
    await sembrar("reservas/fin", reservaBase({ estado: "finalizada" }));
    await assertSucceeds(addDoc(collection(db(TURISTA), "resenas"), resena()));
    await assertSucceeds(addDoc(collection(db(TURISTA), "resenas"), resena({ reservaId: "fin", tipo: "plataforma" })));
  });
  test("reseñar una reserva pendiente: falla", async () => {
    await assertFails(addDoc(collection(db(TURISTA), "resenas"), resena({ reservaId: "pend" })));
  });
  test("reseñar la reserva de otro: falla", async () => {
    await assertFails(addDoc(collection(db(OTRO), "resenas"), resena({ userId: OTRO })));
  });
  test("reseñar a nombre de otro: falla", async () => {
    await assertFails(addDoc(collection(db(OTRO), "resenas"), resena()));
  });
  test("sin reserva o con estrellas fuera de rango: falla", async () => {
    await assertFails(addDoc(collection(db(TURISTA), "resenas"), resena({ reservaId: "no-existe" })));
    await assertFails(addDoc(collection(db(TURISTA), "resenas"), resena({ estrellas: 0 })));
    await assertFails(addDoc(collection(db(TURISTA), "resenas"), resena({ estrellas: 6 })));
    await assertFails(addDoc(collection(db(TURISTA), "resenas"), resena({ estrellas: 4.5 })));
  });
});

describe("agencia sin aprobar: solo borradores propios", () => {
  const PEND = "pend";
  const borrador = (extra = {}) => ({ title: "Borrador", companyId: PEND, activo: false, ...extra });
  beforeEach(async () => {
    await sembrar(`users/${PEND}`, { email: "p@test.com", role: "seller", sellerAprobado: false, companyId: PEND });
    await sembrar("servicios/borr", borrador());
  });

  test("crea, edita y borra un borrador propio", async () => {
    await assertSucceeds(setDoc(doc(db(PEND), "servicios/nuevo"), borrador()));
    await assertSucceeds(updateDoc(doc(db(PEND), "servicios/borr"), { title: "Otro" }));
    await assertSucceeds(deleteDoc(doc(db(PEND), "servicios/borr")));
  });
  test("publica un servicio: falla", async () => {
    await assertFails(setDoc(doc(db(PEND), "servicios/nuevo"), borrador({ activo: true })));
    await assertFails(updateDoc(doc(db(PEND), "servicios/borr"), { activo: true }));
  });
  test("crea un servicio a nombre de otra empresa: falla", async () => {
    await assertFails(setDoc(doc(db(PEND), "servicios/nuevo"), borrador({ companyId: "c-1" })));
  });
  test("edita un servicio ajeno: falla", async () => {
    await assertFails(updateDoc(doc(db(PEND), "servicios/srv-1"), { title: "Hackeado" }));
  });
  test("lee reservas o perfiles ajenos: falla", async () => {
    await assertFails(getDoc(doc(db(PEND), "reservas/pend")));
    await assertFails(getDoc(doc(db(PEND), `users/${TURISTA}`)));
  });
  test("toca otra empresa: falla", async () => {
    await assertFails(setDoc(doc(db(PEND), "companies/c-1"), { name: "Mía" }));
  });
  test("el seller viejo sin el campo sigue siendo seller", async () => {
    await assertSucceeds(getDoc(doc(db(SELLER), "reservas/pend")));
  });
});

describe("servicios: lugares por día", () => {
  const cupo = (uid, fecha = "2026-12-28") => doc(db(uid), `servicios/srv-1/cupos/${fecha}`);
  test("el turista ocupa lugares hasta el tope", async () => {
    await assertSucceeds(setDoc(cupo(TURISTA), { ocupados: 4 }));
    await assertSucceeds(setDoc(cupo(TURISTA), { ocupados: 10 }));
  });
  test("se pasa del tope, libera lugares o suma otros campos: falla", async () => {
    await assertFails(setDoc(cupo(TURISTA), { ocupados: 11 }));
    await sembrar("servicios/srv-1/cupos/2026-12-28", { ocupados: 5 });
    await assertFails(setDoc(cupo(TURISTA), { ocupados: 2 }));
    await assertFails(deleteDoc(cupo(TURISTA)));
    await assertFails(setDoc(cupo(TURISTA), { ocupados: 6, nota: "x" }));
    await assertFails(setDoc(cupo(TURISTA), { ocupados: "6" }));
  });
  test("con una fecha mal escrita o sin sesión: falla", async () => {
    await assertFails(setDoc(cupo(TURISTA, "mañana"), { ocupados: 1 }));
    await assertFails(setDoc(cupo(null), { ocupados: 1 }));
  });
  test("cualquiera ve los lugares; el turista no cambia el tope", async () => {
    await assertSucceeds(getDoc(cupo(null)));
    await assertFails(updateDoc(doc(db(TURISTA), "servicios/srv-1"), { cupoMaximo: 99 }));
  });
});

describe("paquetes: los lee cualquiera; el admin carga los de Baires Essence", () => {
  test("un visitante sin sesión lee los paquetes", async () => {
    await sembrar("paquetes/p-1", { titulo: "Buenos Aires en 3 días" });
    await assertSucceeds(getDoc(doc(db(null), "paquetes/p-1")));
  });
  test("el admin crea un paquete", async () => {
    await assertSucceeds(setDoc(doc(db(ADMIN), "paquetes/p-2"), { titulo: "Nuevo" }));
  });
  test("un turista crea un paquete: falla", async () => {
    await assertFails(setDoc(doc(db(TURISTA), "paquetes/p-3"), { titulo: "Mío" }));
  });
});

describe("paquetes: cada agencia arma los suyos", () => {
  const paquete = (extra = {}) => ({
    nombre: "Fin de semana", nombre_en: "", descripcion: "", descripcion_en: "", companyId: "c-1", agencia: "Agencia Uno",
    servicios: ["a-0", "a-1"], descuento: 15, activo: true, timestamp: serverTimestamp(), ...extra,
  });
  const ref = (uid, id = "p-1") => doc(db(uid), `paquetes/${id}`);
  const propias = (n) => Array.from({ length: n }, (_, i) => `a-${i}`);

  beforeEach(async () => {
    await sembrar("companies/c-1", { name: "Agencia Uno" });
    await sembrar("companies/c-2", { name: "Agencia Dos" });
    for (const id of propias(9)) await sembrar(`servicios/${id}`, { title: id, companyId: "c-1", activo: true });
    await sembrar("servicios/ajena", { title: "Ajena", companyId: "c-2", activo: true });
  });

  test("crea, cambia el descuento, oculta y borra el suyo", async () => {
    await assertSucceeds(setDoc(ref(SELLER), paquete()));
    await assertSucceeds(updateDoc(ref(SELLER), { descuento: 30 }));
    await assertSucceeds(updateDoc(ref(SELLER), { servicios: propias(8) }));
    await assertSucceeds(updateDoc(ref(SELLER), { activo: false }));
    await assertSucceeds(deleteDoc(ref(SELLER)));
  });
  test("con experiencias de otra agencia: falla, en cualquier lugar de la lista", async () => {
    await assertFails(setDoc(ref(SELLER), paquete({ servicios: ["a-0", "ajena"] })));
    await assertFails(setDoc(ref(SELLER), paquete({ servicios: [...propias(7), "ajena"] })));
    await assertFails(setDoc(ref(SELLER), paquete({ servicios: ["a-0", "no-existe"] })));
  });
  test("con una sola experiencia o con más de ocho: falla", async () => {
    await assertFails(setDoc(ref(SELLER), paquete({ servicios: ["a-0"] })));
    await assertFails(setDoc(ref(SELLER), paquete({ servicios: propias(9) })));
  });
  test("con un descuento fuera de 1 a 50, o con decimales: falla", async () => {
    for (const descuento of [0, 51, -5, 10.5, "10"]) await assertFails(setDoc(ref(SELLER), paquete({ descuento })));
  });
  test("a nombre de otra empresa o de Baires Essence, o primero en la lista: falla", async () => {
    await assertFails(setDoc(ref(SELLER), paquete({ companyId: "c-2", agencia: "Agencia Dos" })));
    await assertFails(setDoc(ref(SELLER), paquete({ companyId: "" })));
    await assertFails(setDoc(ref(SELLER), paquete({ agencia: "Baires Essence" })));
    await assertFails(setDoc(ref(SELLER), paquete({ orden: 0 })));
  });
  test("el de otra agencia o el de Baires Essence no se toca", async () => {
    await sembrar("paquetes/p-1", paquete({ timestamp: null }));
    await sembrar("paquetes/be", paquete({ companyId: "", agencia: "", timestamp: null }));
    await assertFails(updateDoc(ref(SELLER_AJENO), { descuento: 50 }));
    await assertFails(updateDoc(ref(SELLER_AJENO), { activo: false }));
    await assertFails(updateDoc(ref(SELLER_AJENO), { companyId: "c-2" }));
    await assertFails(deleteDoc(ref(SELLER_AJENO)));
    await assertFails(updateDoc(ref(SELLER, "be"), { companyId: "c-1", agencia: "Agencia Uno" }));
    await assertFails(deleteDoc(ref(SELLER, "be")));
  });
  test("se puede ocultar aunque una experiencia ya no exista", async () => {
    await sembrar("paquetes/p-1", paquete({ servicios: ["a-0", "borrada"], timestamp: null }));
    await assertSucceeds(updateDoc(ref(SELLER), { activo: false, timestamp: serverTimestamp() }));
    await assertFails(updateDoc(ref(SELLER), { descuento: 20 }));
  });
  test("la agencia sin aprobar no arma paquetes", async () => {
    await sembrar("users/pendiente", { email: "p@test.com", role: "seller", sellerAprobado: false, companyId: "c-1" });
    await assertFails(setDoc(ref("pendiente"), paquete()));
  });
});

describe("reservas con paquete: el descuento es el publicado", () => {
  const publicado = { nombre: "Clásico", descuento: 10, servicios: ["srv-1", "srv-2"], activo: true };
  const paquete = (extra = {}) => ({ id: "p-1", nombre: "Clásico", nombre_en: "", descuento: 10, servicios: ["srv-1", "srv-2"], ...extra });
  const crear = (p) => setDoc(doc(db(TURISTA), "reservas/nueva"), reservaBase({ paquete: p }));
  beforeEach(() => sembrar("paquetes/p-1", publicado));

  test("con los datos del paquete publicado", async () => {
    await assertSucceeds(crear(paquete()));
  });
  test("con más descuento, con otras actividades o con datos de más: falla", async () => {
    await assertFails(crear(paquete({ descuento: 90 })));
    await assertFails(crear(paquete({ servicios: ["srv-1"] })));
    await assertFails(crear(paquete({ precio: 1 })));
  });
  test("con un paquete que no existe o que está dado de baja: falla", async () => {
    await assertFails(crear(paquete({ id: "otro" })));
    await assertFails(crear({ descuento: 90, servicios: ["srv-1"] }));
    await sembrar("paquetes/p-1", { ...publicado, activo: false });
    await assertFails(crear(paquete()));
  });
  test("el turista no lo agrega ni lo cambia después", async () => {
    await assertFails(updateDoc(doc(db(TURISTA), "reservas/pend"), { paquete: paquete() }));
  });
});

describe("datos privados del turista", () => {
  const ref = (uid) => doc(db(uid), `users/${TURISTA}/privado/viajero`);
  test("los lee y los guarda solo su dueño", async () => {
    await assertSucceeds(setDoc(ref(TURISTA), { dni: "30123456", fechaNacimiento: "1990-05-01" }));
    await assertSucceeds(getDoc(ref(TURISTA)));
    for (const uid of [OTRO, SELLER, ADMIN, null]) await assertFails(getDoc(ref(uid)));
    await assertFails(setDoc(ref(SELLER), { dni: "1" }));
  });
});
