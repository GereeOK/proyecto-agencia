// Qué días y horarios se ofrece una experiencia. Mismo criterio que la app.

const ISO = /^\d{4}-\d{2}-\d{2}/;

// "from"/"until" -> "AAAA-MM-DD" o null. Los paneles guardan un Timestamp a
// medianoche UTC (en hora local se corría un día); en el carrito, que pasa por
// sessionStorage, queda como { seconds }. Los servicios cargados por script
// tienen el texto "AAAA-MM-DD".
export const isoDe = (v) => {
  if (typeof v === "string") return ISO.test(v) ? v.slice(0, 10) : null;
  return v?.seconds == null ? null : new Date(v.seconds * 1000).toISOString().slice(0, 10);
};

export const hoyIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// Llegada y salida cargadas y en orden
export const fechasValidas = (c) => Boolean(c.checkin && c.checkout && c.checkout > c.checkin);

// Primer y último día en que se puede hacer durante el viaje, o null si ninguno
export const diasPosibles = (servicio, { checkin, checkout }) => {
  const min = [checkin, isoDe(servicio.from), hoyIso()].filter(Boolean).sort().at(-1);
  const max = [checkout, isoDe(servicio.until)].filter(Boolean).sort()[0];
  return max && min <= max ? { min, max } : null;
};

export const diaValido = (servicio, viaje, fecha) => {
  const dias = diasPosibles(servicio, viaje);
  return Boolean(fecha && dias && fecha >= dias.min && fecha <= dias.max);
};

const aMinutos = (hora) => {
  const [, h, m] = /^(\d{2}):(\d{2})$/.exec(hora || "") || [];
  return h == null ? null : Number(h) * 60 + Number(m);
};

// Horarios de inicio cada 30 minutos entre "horaDesde" y "horaHasta"; vacío si
// el servicio no tiene horario cargado.
export const horariosDe = (servicio) => {
  const desde = aMinutos(servicio.horaDesde);
  if (desde == null) return [];
  const hasta = Math.max(desde, aMinutos(servicio.horaHasta) ?? desde);
  const horarios = [];
  for (let m = desde; m <= hasta; m += 30) {
    horarios.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  }
  return horarios;
};
