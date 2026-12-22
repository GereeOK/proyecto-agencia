import { test } from "node:test";
import assert from "node:assert";
import { armarAgenda, conDescuento, diasNecesarios, horasDe, precioDe, totalDe } from "../src/utils/paquetes.js";
import { agendaDelViaje, agruparPorViaje } from "../src/utils/viajes.js";
import { datoFaltante } from "../src/utils/reservas.js";

const s = (id, duracion, horaDesde, horaHasta, extra = {}) => ({ id, duracion, horaDesde, horaHasta, price: 1000, ...extra });
const viaje = (dias) => ({ checkin: "2099-03-01", checkout: `2099-03-0${dias}` });

test("el descuento vale solo con el paquete completo", () => {
  const paquete = { servicios: ["a", "b"], descuento: 10 };
  const reserva = { paquete, servicios: [{ id: "a", price: "7500", personas: 2 }, { id: "b", price: 9995 }, { id: "c", price: 100 }] };
  assert.equal(conDescuento("7500", 10), 6750);
  assert.equal(totalDe(reserva), 6750 * 2 + 8996 + 100);
  assert.equal(precioDe({ id: "c", price: 100 }, reserva), 100);
  assert.equal(totalDe({ ...reserva, servicios: reserva.servicios.slice(1) }), 10095);
  assert.equal(totalDe({ servicios: [{ id: "a", price: 100 }], personas: 3 }), 300);
});

test("entiende las duraciones del catálogo", () => {
  assert.deepEqual(["2 horas", "2.5 horas", "4-8 horas", "Todo el día", "Variable", undefined].map(horasDe), [2, 2.5, 8, 10, 1, 1]);
});

test("la agenda no pisa actividades y aprovecha los días", () => {
  const servicios = [
    s("noche", "2 horas", "20:00", "21:30"), s("dia", "Todo el día", "08:00", "09:00"),
    s("tarde", "3 horas", "10:00", "17:00"), s("traslado", "Variable", "00:00", "23:30", { categoria: "Traslados" }),
  ];
  assert.deepEqual(armarAgenda(servicios, viaje(2)), {
    dia: { fecha: "2099-03-01", horario: "08:00" },
    tarde: { fecha: "2099-03-02", horario: "10:00" },
    noche: { fecha: "2099-03-02", horario: "20:00" },
    traslado: { fecha: "2099-03-01", horario: "19:00" },
  });
  assert.equal(diasNecesarios(servicios), 2);
});

test("lo que no entra queda sin día para elegirlo a mano", () => {
  const servicios = [s("a", "Todo el día", "08:00", "09:00"), s("b", "Todo el día", "08:00", "08:30"), s("c", "2 horas", null, null)];
  const agenda = armarAgenda(servicios, viaje(1));
  assert.deepEqual([agenda.b.fecha, agenda.a.fecha, agenda.c], ["2099-03-01", "", { fecha: "2099-03-01", horario: "" }]);
  assert.equal(armarAgenda([s("v", "1 hora", "10:00", "11:00", { until: "2098-01-01" })], viaje(2)).v.fecha, "");
});

test("las reservas que se cruzan son un viaje", () => {
  const r = (id, checkin, checkout, servicios = [], estado = "pendiente") => ({ id, checkin, checkout, servicios, estado });
  const { viajes, sueltas } = agruparPorViaje([
    r("b", "2026-12-28", "2026-12-30", [{ id: "x", fecha: "2026-12-29", horario: "21:00" }, { id: "y" }]),
    r("c", "2026-12-30", "2027-01-02", [{ id: "z", fecha: "2026-12-29", horario: "11:00" }]),
    r("a", "2026-12-22", "2026-12-24"), r("d", "2026-12-22", "2026-12-24", [], "cancelada"), r("e", "03/01/2026", ""),
  ]);
  assert.deepEqual(viajes.map((v) => [v.checkin, v.checkout, v.reservas.map((x) => x.id)]),
    [["2026-12-22", "2026-12-24", ["a"]], ["2026-12-28", "2027-01-02", ["b", "c"]]]);
  assert.deepEqual(sueltas.map((x) => x.id), ["d", "e"]);
  assert.deepEqual(agendaDelViaje(viajes[1]).map((d) => [d.fecha, d.actividades.map((a) => a.servicio.id)]),
    [["2026-12-29", ["z", "x"]], ["", ["y"]]]);
});

test("dice qué falta para confirmar una reserva", () => {
  const servicio = { id: "a", fecha: "2099-03-02" };
  const reserva = { checkin: "2099-03-01", checkout: "2099-03-03", servicios: [servicio] };
  const titular = { nombre: "Ana Torres", dni: "30111222" };
  assert.equal(datoFaltante({ ...reserva, servicios: [{ id: "a" }], pasajeros: [titular] }), "fecha");
  assert.equal(datoFaltante({ ...reserva, servicios: [{ ...servicio, fecha: "2099-03-09" }], pasajeros: [titular] }), "fecha");
  assert.equal(datoFaltante({ ...reserva, pasajeros: [{ ...titular, nombre: " " }] }), "nombre");
  assert.equal(datoFaltante({ ...reserva, pasajeros: [{ ...titular, dni: "" }] }), "dni");
  assert.equal(datoFaltante(reserva), "dni");
  assert.equal(datoFaltante({ ...reserva, pasajeros: [titular] }), null);
});
