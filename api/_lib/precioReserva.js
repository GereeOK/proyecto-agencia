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

// Descuento del paquete (%), solo si la reserva conserva todas sus actividades.
// "paquete" lo controlan las reglas al crear la reserva (ver firestore.rules).
function descuentosDe({ paquete, servicios = [] }) {
  const ids = paquete?.servicios || [];
  const descuento = Number(paquete?.descuento);
  const completo = ids.length > 0 && ids.every((id) => servicios.some((s) => s.id === id));
  if (!completo || !(descuento > 0 && descuento < 100)) return {};
  return Object.fromEntries(ids.map((id) => [id, descuento]));
}

async function calcularCobro(db, reserva) {
  const servicios = reserva.servicios || [];
  const descuentos = descuentosDe(reserva);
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
      // Con descuento va a pesos enteros, como lo muestran la web y la app
      unit_price: descuentos[s.id] ? Math.round(precio * (100 - descuentos[s.id]) / 100) : redondear(precio),
      currency_id: MONEDA,
    });
  }

  const total = redondear(items.reduce((acc, i) => acc + i.unit_price * i.quantity, 0));
  return { items, total, moneda: MONEDA };
}

module.exports = { calcularCobro, ErrorReserva, MONEDA, redondear };
