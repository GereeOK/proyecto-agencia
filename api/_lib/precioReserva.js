// Calcula el cobro de una reserva con los precios guardados en `servicios`.
// Nunca usa el `price` que trae la reserva, porque el cliente lo escribe
// al crearla y puede venir alterado.

const MONEDA = "ARS";

class ErrorReserva extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const redondear = (n) => Math.round(n * 100) / 100;

const personasValidas = (valor) => {
  const n = Number(valor);
  return Number.isInteger(n) && n >= 1 && n <= 100 ? n : null;
};

async function calcularCobro(db, reserva) {
  const servicios = reserva.servicios || [];
  if (servicios.length === 0) {
    throw new ErrorReserva(400, "La reserva no tiene experiencias.");
  }

  const items = [];
  for (const s of servicios) {
    if (!s.id) throw new ErrorReserva(400, "La reserva tiene una experiencia sin identificar.");

    const snap = await db.collection("servicios").doc(s.id).get();
    if (!snap.exists) throw new ErrorReserva(409, "Una de las experiencias ya no existe.");

    const servicio = snap.data();
    const precio = Number(servicio.price);
    if (!Number.isFinite(precio) || precio <= 0) {
      throw new ErrorReserva(409, `La experiencia "${servicio.title || s.id}" no tiene precio.`);
    }

    const personas = personasValidas(s.personas ?? reserva.personas ?? 1);
    if (!personas) throw new ErrorReserva(400, "Cantidad de personas inválida.");

    items.push({
      id: s.id,
      title: String(servicio.title || "Experiencia").slice(0, 250),
      quantity: personas,
      unit_price: redondear(precio),
      currency_id: MONEDA,
    });
  }

  const total = redondear(items.reduce((acc, i) => acc + i.unit_price * i.quantity, 0));
  return { items, total, moneda: MONEDA };
}

module.exports = { calcularCobro, ErrorReserva, MONEDA, redondear };
