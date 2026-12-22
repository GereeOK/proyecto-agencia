import { diaValido } from "./disponibilidad.js";

// Qué falta para poder confirmar una reserva pendiente: "fecha", "nombre", "dni"
// o null si está completa. Mismo criterio que datoFaltante de la app.
export const datoFaltante = (reserva) => {
  if ((reserva.servicios || []).some((s) => !diaValido(s, reserva, s.fecha))) return "fecha";
  const titular = reserva.pasajeros?.[0];
  if (titular && !(titular.nombre || "").trim()) return "nombre";
  if (!(titular?.dni || "").trim()) return "dni";
  return null;
};
