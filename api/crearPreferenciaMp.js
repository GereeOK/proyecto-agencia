const { MercadoPagoConfig, Preference } = require("mercadopago");
const { admin, db } = require("./_lib/firebaseAdmin");
const { calcularCobro, ErrorReserva } = require("./_lib/precioReserva");

// Solo se paga una reserva que el seller o el admin ya confirmó.
const ESTADO_PAGABLE = "confirmada";

async function usuarioDesdeToken(req) {
  const header = req.headers.authorization || "";
  const match = header.match(/^Bearer (.+)$/);
  if (!match) throw new ErrorReserva(401, "Falta iniciar sesión.");
  try {
    return await admin.auth().verifyIdToken(match[1]);
  } catch {
    throw new ErrorReserva(401, "La sesión no es válida. Volvé a iniciar sesión.");
  }
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).end();

  try {
    const usuario = await usuarioDesdeToken(req);

    // Del cliente solo se acepta el id de la reserva: items, precios y email
    // se leen de Firestore.
    const { reservaId } = req.body || {};
    if (!reservaId || typeof reservaId !== "string") {
      throw new ErrorReserva(400, "Datos de reserva inválidos.");
    }

    const reservaRef = db.collection("reservas").doc(reservaId);
    const reservaSnap = await reservaRef.get();
    if (!reservaSnap.exists) throw new ErrorReserva(404, "No se encontró la reserva.");

    const reserva = reservaSnap.data();
    if (reserva.userId !== usuario.uid) {
      throw new ErrorReserva(403, "La reserva no te pertenece.");
    }
    if (reserva.estado !== ESTADO_PAGABLE) {
      throw new ErrorReserva(409, "La reserva no está en condiciones de pagarse.");
    }

    const { items, total, moneda } = await calcularCobro(db, reserva);

    const client = new MercadoPagoConfig({ accessToken: process.env.MP_ACCESS_TOKEN });
    const BASE_URL =
      process.env.APP_URL ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:5173");

    const preference = await new Preference(client).create({
      body: {
        items,
        payer: { email: usuario.email || reserva.email },
        back_urls: {
          success: `${BASE_URL}/pago-exitoso`,
          failure: `${BASE_URL}/pago-fallido`,
          pending: `${BASE_URL}/mis-reservas`,
        },
        auto_return: "approved",
        external_reference: reservaId,
        notification_url: `${BASE_URL}/api/webhookMp`,
        statement_descriptor: "BAIRES ESSENCE",
      },
    });

    // Monto esperado para el webhook. La colección `pagos` no tiene regla en
    // firestore.rules, así que ningún cliente puede leerla ni escribirla;
    // solo el Admin SDK.
    await db.collection("pagos").doc(reservaId).set({
      reservaId,
      userId: usuario.uid,
      proveedor: "mercadopago",
      preferenceId: preference.id,
      items: items.map(({ id, quantity, unit_price }) => ({ id, quantity, unit_price })),
      montoEsperado: total,
      moneda,
      estado: "iniciado",
      creado: admin.firestore.FieldValue.serverTimestamp(),
    });

    res.status(200).json({
      sandbox_init_point: preference.sandbox_init_point,
      init_point: preference.init_point,
      preference_id: preference.id,
      total,
    });
  } catch (err) {
    if (err instanceof ErrorReserva) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error("Error creando preferencia MP:", err);
    res.status(500).json({ error: "Error al crear la preferencia de pago." });
  }
};
