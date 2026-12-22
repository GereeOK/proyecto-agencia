// Descuento y agenda de los paquetes. Mismas cuentas que Paquete.kt de la app;
// el cobro hace la suya en api/_lib/precioReserva.js y en functions/cobro.js.
import { diasPosibles, horariosDe } from "./disponibilidad.js";

// A pesos enteros y por persona, para que coincidan la pantalla y el cobro
export const conDescuento = (precio, descuento) =>
  Math.round((Number(precio) || 0) * (100 - (Number(descuento) || 0)) / 100);

// El descuento vale solo si la reserva tiene todas las actividades del paquete
export const paqueteCompleto = (paquete, servicios = []) =>
  Boolean(paquete?.servicios?.length) && paquete.servicios.every((id) => servicios.some((s) => s?.id === id));

// Precio por persona de un servicio de la reserva o del carrito
export const precioDe = (servicio, { paquete, servicios }, precioLista = servicio.price) =>
  paqueteCompleto(paquete, servicios) && paquete.servicios.includes(servicio.id)
    ? conDescuento(precioLista, paquete.descuento)
    : Number(precioLista) || 0;

const personasDe = (servicio, reserva) => Number(servicio.personas ?? reserva.personas) || 1;

export const totalDe = (reserva) => (reserva?.servicios || []).reduce(
  (acc, s) => acc + precioDe(s, reserva) * personasDe(s, reserva), 0
);

// Lo que se guarda en la reserva; las reglas controlan que coincida con el paquete
export const paqueteParaReserva = ({ id, nombre, nombre_en = "", descuento, servicios }) =>
  ({ id, nombre, nombre_en, descuento, servicios });

// ── Agenda sugerida ─────────────────────────────────────

// "2.5 horas" -> 2.5, "4-8 horas" -> 8, "Todo el día" -> 10
export const horasDe = (duracion = "") => {
  if (/todo el d[ií]a/i.test(duracion)) return 10;
  const numeros = (duracion.match(/\d+(?:[.,]\d+)?/g) || []).map((n) => Number(n.replace(",", ".")));
  return numeros.length ? Math.max(...numeros) : 1;
};

const aMinutos = (hora) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3));
const TRASLADO = 60; // entre una actividad y la siguiente

const rangoDeDias = ({ min, max }) => {
  const dias = [];
  for (const d = new Date(`${min}T00:00:00Z`); dias.length < 60; d.setUTCDate(d.getUTCDate() + 1)) {
    const iso = d.toISOString().slice(0, 10);
    if (iso > max) break;
    dias.push(iso);
  }
  return dias;
};

// Reparte las actividades sin que se pisen: primero las largas y las de horario más
// justo, cada una en el día más libre. Los traslados van al final y al primer día
// con lugar. Devuelve { [id]: { fecha, horario } }, con fecha "" en las que no entran.
const repartir = (servicios, diasDe) => {
  const ocupado = {}; // día -> [[inicio, fin]]
  const agenda = {};
  const esTraslado = (s) => s.categoria === "Traslados";
  const orden = servicios
    .map((s, i) => ({ s, i, horas: horasDe(s.duracion), horarios: horariosDe(s) }))
    .sort((a, b) => esTraslado(a.s) - esTraslado(b.s) || b.horas - a.horas || a.horarios.length - b.horarios.length || a.i - b.i);

  for (const { s, horas, horarios } of orden) {
    const carga = (dia) => (ocupado[dia] || []).reduce((acc, [ini, fin]) => acc + fin - ini, 0);
    const dias = [...diasDe(s)];
    if (!esTraslado(s)) dias.sort((a, b) => carga(a) - carga(b) || a.localeCompare(b));
    // De 8 en adelante, salvo que solo se ofrezca más temprano
    const comodos = horarios.filter((h) => h >= "08:00");
    const opciones = comodos.length ? comodos : horarios;
    const largo = horas * 60;

    agenda[s.id] = { fecha: "", horario: "" };
    for (const dia of dias) {
      const libre = (h) => (ocupado[dia] || []).every(([ini, fin]) =>
        aMinutos(h) >= fin + TRASLADO || aMinutos(h) + largo + TRASLADO <= ini);
      const horario = opciones.find(libre);
      if (horario === undefined && opciones.length) continue;
      agenda[s.id] = { fecha: dia, horario: horario || "" };
      if (horario) (ocupado[dia] ||= []).push([aMinutos(horario), aMinutos(horario) + largo]);
      break;
    }
  }
  return agenda;
};

export const armarAgenda = (servicios, viaje) => repartir(servicios, (s) => {
  const dias = diasPosibles(s, viaje);
  return dias ? rangoDeDias(dias) : [];
});

// Cuántos días de viaje hacen falta para que entren todas
export const diasNecesarios = (servicios) => {
  for (let n = 1; n < servicios.length; n++) {
    const dias = rangoDeDias({ min: "2000-01-01", max: `2000-01-${String(n).padStart(2, "0")}` });
    if (Object.values(repartir(servicios, () => dias)).every((a) => a.fecha)) return n;
  }
  return Math.max(1, servicios.length);
};
