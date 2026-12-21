// Tests del cálculo del cobro (api/_lib/precioReserva.js).
// Correr con: npm test
import { createRequire } from "node:module";
import { test } from "node:test";
import assert from "node:assert";

const { calcularCobro, ErrorReserva } = createRequire(import.meta.url)("../api/_lib/precioReserva.js");

// Firestore mínimo: servicios es { id: datos }
const dbCon = (servicios) => ({
  collection: () => ({
    doc: (id) => ({ get: async () => ({ exists: id in servicios, data: () => servicios[id] }) }),
  }),
});

test("cobra con el precio de servicios, no con el que mandó el cliente", async () => {
  const db = dbCon({ a: { title: "Tour", price: "1500" }, b: { title: "Cena", price: 200.5 } });
  const { items, total, moneda } = await calcularCobro(db, {
    servicios: [{ id: "a", price: 1, personas: 2 }, { id: "b", price: 0 }],
  });
  assert.strictEqual(total, 3200.5);
  assert.strictEqual(moneda, "ARS");
  assert.deepStrictEqual(items.map((i) => [i.unit_price, i.quantity]), [[1500, 2], [200.5, 1]]);
});

test("rechaza reservas que no se pueden cobrar", async () => {
  const db = dbCon({ a: { title: "Tour", price: 100 }, gratis: { title: "X", price: 0 } });
  const casos = [
    { servicios: [] },
    { servicios: [{ title: "sin id" }] },
    { servicios: [{ id: "borrado" }] },
    { servicios: [{ id: "gratis" }] },
    { servicios: [{ id: "a", personas: 0 }] },
    { servicios: [{ id: "a", personas: 1.5 }] },
    { servicios: [{ id: "a", personas: -3 }] },
  ];
  for (const reserva of casos) await assert.rejects(calcularCobro(db, reserva), ErrorReserva);
});
