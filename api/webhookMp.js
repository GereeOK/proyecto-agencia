const { MercadoPagoConfig, Payment } = require("mercadopago");
const { admin, db } = require("./_lib/firebaseAdmin");
const { redondear } = require("./_lib/precioReserva");

// El webhook no confía en el cuerpo de la notificación: con el id consulta
// el pago a la API de Mercado Pago y compara el monto cobrado con el que
// guardó crearPreferenciaMp en `pagos/{reservaId}`.
module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).end();

  const { type, data } = req.body || {};
  if (type !== "payment" || !data?.id) return res.status(200).end();

  try {
    const client = new MercadoPagoConfig({ accessToken: process.env.MP_ACCESS_TOKEN });
    const pago = await new Payment(client).get({ id: data.id });

    if (pago.status !== "approved" || !pago.external_reference) {
      return res.status(200).end();
    }

    const reservaId = String(pago.external_reference);
    const pagoRef = db.collection("pagos").doc(reservaId);
    const reservaRef = db.collection("reservas").doc(reservaId);

    await db.runTransaction(async (tx) => {
      const [pagoSnap, reservaSnap] = await Promise.all([tx.get(pagoRef), tx.get(reservaRef)]);

      const registro = {
        pagoId: String(pago.id),
        montoCobrado: Number(pago.transaction_amount),
        monedaCobrada: pago.currency_id || null,
        actualizado: admin.firestore.FieldValue.serverTimestamp(),
      };

      if (!pagoSnap.exists || !reservaSnap.exists) {
        console.error(`Pago ${pago.id} sin registro de cobro o sin reserva (${reservaId}).`);
        tx.set(pagoRef, { ...registro, reservaId, estado: "sin_registro" }, { merge: true });
        return;
      }

      const esperado = pagoSnap.data();
      const reserva = reservaSnap.data();

      if (reserva.estado === "pagada") return; // notificación repetida

      const montoOk =
        redondear(Number(pago.transaction_amount)) === redondear(Number(esperado.montoEsperado)) &&
        pago.currency_id === esperado.moneda;

      if (!montoOk) {
        console.error(
          `Monto no coincide en reserva ${reservaId}: cobrado ${pago.transaction_amount} ${pago.currency_id}, ` +
            `esperado ${esperado.montoEsperado} ${esperado.moneda}.`
        );
        tx.update(pagoRef, { ...registro, estado: "monto_no_coincide" });
        return;
      }

      tx.update(pagoRef, { ...registro, estado: "aprobado" });
      tx.update(reservaRef, {
        estado: "pagada",
        pagoId: String(pago.id),
        metodoPago: "mercadopago",
        montoPagado: Number(pago.transaction_amount),
        fechaPago: admin.firestore.FieldValue.serverTimestamp(),
      });
    });

    res.status(200).end();
  } catch (err) {
    console.error("Error en webhook MP:", err);
    res.status(500).end();
  }
};
