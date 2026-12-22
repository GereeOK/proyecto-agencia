import { test } from "node:test";
import assert from "node:assert";
import { diasPosibles, diaValido, horariosDe, isoDe } from "../src/utils/disponibilidad.js";
import { enIngles, protegerNombres } from "../src/utils/glosario.js";

const viaje = { checkin: "2099-12-28", checkout: "2099-12-30" };

test("lee fechas guardadas como texto, Timestamp o del carrito", () => {
  assert.equal(isoDe("2026-12-14"), "2026-12-14");
  assert.equal(isoDe({ seconds: Date.UTC(2026, 11, 14) / 1000 }), "2026-12-14");
  assert.equal(isoDe(null), null);
  assert.equal(isoDe("pronto"), null);
});

test("los días posibles son los del viaje en que se ofrece", () => {
  assert.deepEqual(diasPosibles({}, viaje), { min: "2099-12-28", max: "2099-12-30" });
  assert.deepEqual(diasPosibles({ from: "2099-12-29", until: "2100-01-10" }, viaje), { min: "2099-12-29", max: "2099-12-30" });
  assert.equal(diasPosibles({ until: "2099-12-03" }, viaje), null);
  assert.equal(diasPosibles({}, { checkin: "2020-01-01", checkout: "2020-01-03" }), null);
  assert.equal(diaValido({ until: "2099-12-28" }, viaje, "2099-12-29"), false);
  assert.equal(diaValido({}, viaje, ""), false);
});

test("los horarios van cada 30 minutos dentro del rango", () => {
  assert.deepEqual(horariosDe({ horaDesde: "09:00", horaHasta: "10:15" }), ["09:00", "09:30", "10:00"]);
  assert.deepEqual(horariosDe({ horaDesde: "21:00", horaHasta: "" }), ["21:00"]);
  assert.deepEqual(horariosDe({}), []);
});

test("los nombres propios no se traducen", () => {
  const { protegido, reponer } = protegerNombres("Tour por Barracas y Palermo Soho, con mate y facturas");
  assert.equal(protegido, "Tour por QX0 y QX1, con QX2 y QX3");
  assert.equal(reponer("Tour of QX0 and QX1, with QX2 and QX3"), "Tour of Barracas and Palermo Soho, with mate and pastries");
  assert.equal(reponer("Tour of QX0"), null);
  assert.equal(protegerNombres("Mateada en Tigrecito").protegido, "Mateada en Tigrecito");
});

test("la duración y los idiomas se leen en el idioma elegido", () => {
  assert.equal(enIngles("2.5 horas", "en"), "2.5 hours");
  assert.equal(enIngles("Todo el día", "en-US"), "All day");
  assert.equal(enIngles("Español, Inglés, Portugués", "en"), "Spanish, English, Portuguese");
  assert.equal(enIngles("2 horas", "es"), "2 horas");
  assert.equal(enIngles(undefined, "en"), "");
});
