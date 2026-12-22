// Agrupa las reservas por viaje. Mismo criterio que Viaje.kt de la app.

// Las reservas con fechas que se cruzan son el mismo viaje. Los viajes van de la
// llegada más próxima a la más lejana. Las canceladas y las que no tienen fechas
// legibles van aparte.
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export const agruparPorViaje = (reservas) => {
  const conFechas = reservas.filter((r) => r.estado !== "cancelada" && ISO.test(r.checkin) && ISO.test(r.checkout));
  const viajes = [];
  [...conFechas].sort((a, b) => a.checkin.localeCompare(b.checkin)).forEach((r) => {
    const ultimo = viajes.at(-1);
    if (ultimo && r.checkin <= ultimo.checkout) {
      ultimo.reservas.push(r);
      if (r.checkout > ultimo.checkout) ultimo.checkout = r.checkout;
    } else {
      viajes.push({ id: r.id, checkin: r.checkin, checkout: r.checkout, reservas: [r] });
    }
  });
  return { viajes, sueltas: reservas.filter((r) => !conFechas.includes(r)) };
};

// Las actividades de un viaje por día y horario; "" agrupa las que no tienen día
export const agendaDelViaje = (viaje) => {
  const actividades = viaje.reservas.flatMap((reserva) =>
    (reserva.servicios || []).map((servicio) => ({ servicio, reserva })));
  const porDia = {};
  actividades.forEach((a) => (porDia[a.servicio.fecha || ""] ||= []).push(a));
  return Object.keys(porDia)
    .sort((a, b) => (a === "") - (b === "") || a.localeCompare(b))
    .map((fecha) => ({
      fecha,
      actividades: porDia[fecha].sort((a, b) => (a.servicio.horario || "").localeCompare(b.servicio.horario || "")),
    }));
};
