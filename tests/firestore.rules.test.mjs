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
import { doc, setDoc, updateDoc, serverTimestamp } from "firebase/firestore";

let env;

const TURISTA = "turista-1";
const OTRO = "turista-2";
const SELLER = "seller-1";
const ADMIN = "admin-1";

const reservaBase = (extra = {}) => ({
  userId: TURISTA,
  email: "turista@test.com",
  fullname: "Turista Test",
  servicios: [{ id: "srv-1", title: "Tour", personas: 2, price: 100 }],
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
  await sembrar(`users/${ADMIN}`, { email: "admin@test.com", role: "admin", activo: true });
  await sembrar("reservas/pend", reservaBase());
  await sembrar("reservas/conf-usuario", reservaBase({ estado: "confirmada_usuario", confirmadoPorUsuario: true }));
  await sembrar("reservas/pagada", reservaBase({ estado: "pagada", pagoId: "123", montoPagado: 200 }));
  await sembrar("servicios/srv-1", { title: "Tour", cupoMaximo: 10, cupoActual: 10 });
});

describe("users: nadie se sube el rol a sí mismo", () => {
  test("registro como turista", async () => {
    await assertSucceeds(setDoc(doc(db("nuevo"), "users/nuevo"), { email: "n@test.com", role: "user", activo: true }));
  });
  test("registro como seller (la web lo permite)", async () => {
    await assertSucceeds(setDoc(doc(db("nuevo"), "users/nuevo"), { email: "n@test.com", role: "seller", companyId: "c-9" }));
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
  test("el admin la marca pagada a mano", async () => {
    await assertSucceeds(updateDoc(doc(db(ADMIN), "reservas/conf-usuario"), {
      estado: "pagada", metodoPago: "efectivo", montoPagado: 200,
    }));
  });
});

describe("servicios: el descuento de cupo sigue funcionando", () => {
  test("el turista descuenta cupo al reservar", async () => {
    await assertSucceeds(updateDoc(doc(db(TURISTA), "servicios/srv-1"), { cupoActual: 8 }));
  });
  test("el turista sube el cupo: falla", async () => {
    await assertFails(updateDoc(doc(db(TURISTA), "servicios/srv-1"), { cupoActual: 50 }));
  });
});
