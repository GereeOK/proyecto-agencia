// Carrito: panel lateral con lo elegido y la confirmación de la reserva.
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { LuggageIcon, TagIcon } from "lucide-react";
import { useAuth } from "../context/authContext";
import { useCarrito } from "../context/carritoContext";
import { checkServiciosYaReservados, completarTitular, getViajero, saveReservaTransaccional } from "../firebase/firestore";
import { diaValido, fechasValidas } from "../utils/disponibilidad";
import { formatFecha, formatRango } from "../utils/fechas";
import { paqueteParaReserva, precioDe, totalDe } from "../utils/paquetes";
import { getLang, useLang } from "../utils/translate";
import { tr } from "../utils/tr";

const formatARS = (n) => Number(n).toLocaleString("es-AR");

const PanelCarrito = ({ open, onClose }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const lang = useLang();
  const { carrito, quitarItem, limpiarCarrito, setComentario } = useCarrito();
  const comentario = carrito.comentario || "";
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const personasDe = (s) => s.personasSeleccionadas || carrito.personas || 1;
  const { paquete } = carrito;
  const servicios = carrito.items.map((s) => ({ ...s, personas: personasDe(s) }));
  const total = totalDe({ servicios, paquete });
  const ahorro = totalDe({ servicios }) - total;

  const confirmar = async () => {
    if (!user) { navigate("/login"); return; }
    if (carrito.items.length === 0) return;
    if (!fechasValidas(carrito)) { setError(tr("app.elegiLasFechasDeLlegadaY")); return; }
    const fueraDeFecha = carrito.items.filter((s) => !diaValido(s, carrito, s.fecha));
    if (fueraDeFecha.length > 0) {
      setError(tr("app.fechaNoDisponible", { titulos: fueraDeFecha.map((s) => getLang(s, "title", lang)).join(", ") }));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const yaReservados = await checkServiciosYaReservados(user.uid, carrito.items.map((s) => s.id));
      if (yaReservados.length > 0) {
        const nombres = carrito.items.filter((s) => yaReservados.includes(s.id)).map((s) => getLang(s, "title", lang)).join(", ");
        setError(tr("app.yaReservado", { nombres }));
        setLoading(false);
        return;
      }
      // Sin los datos del perfil se reserva igual: se piden después en Mis Reservas
      const viajero = await getViajero(user.uid).catch(() => ({}));
      const fullname = user.displayName || user.email;
      const ref = await saveReservaTransaccional({
        userId: user.uid,
        fullname,
        email: user.email,
        checkin: carrito.checkin,
        checkout: carrito.checkout,
        personas: carrito.personas,
        servicios: carrito.items.map((s) => ({
          id: s.id,
          title: s.title,
          image: s.image,
          price: s.price,
          lat: s.lat || null,
          lng: s.lng || null,
          personas: personasDe(s),
          fecha: s.fecha,
          ...(s.horario && { horario: s.horario }),
        })),
        pasajeros: [completarTitular(null, { ...viajero, nombre: fullname })],
        ...(paquete && { paquete: paqueteParaReserva(paquete) }),
        total,
        idioma: lang?.startsWith("en") ? "en" : "es", // el de los emails
        ...(comentario.trim() && { comentario: comentario.trim() }),
      });
      // Lo que muestra la pantalla de éxito (resumen, próximo paso y WhatsApp)
      const resumen = {
        id: ref.id,
        total,
        faltanDatos: !viajero.dni,
        checkin: carrito.checkin,
        checkout: carrito.checkout,
        servicios: carrito.items.map((s) => ({
          id: s.id,
          title: getLang(s, "title", lang),
          image: s.image || "",
          whatsapp: s.whatsapp || "",
          personas: personasDe(s),
        })),
      };
      limpiarCarrito();
      navigate("/reserva-exitosa", { state: { resumen } });
    } catch (err) {
      console.error(err);
      setError(err.sinCupo ? tr("app.sinCupo", { titulo: getLang(carrito.items.find((s) => s.id === err.sinCupo.id) || err.sinCupo, "title", lang) }) : tr("app.noSePudoConfirmarLaReserva"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Overlay */}
      {open && <div className="fixed inset-0 bg-black/40 z-40" onClick={onClose}/>}

      {/* Panel */}
      <div className={`fixed top-0 right-0 h-full w-full max-w-sm bg-white shadow-2xl z-50 flex flex-col transition-transform duration-300 ${open ? "translate-x-0" : "translate-x-full"}`}>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h2 className="text-lg font-bold text-gray-900">
            {tr("servicios.miReserva")}
            {carrito.items.length > 0 && (
              <span className="ml-2 bg-primary-600 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                {carrito.items.length}
              </span>
            )}
          </h2>
          <button onClick={onClose} aria-label={tr("app.cerrar")} className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-gray-100">
            <svg className="w-5 h-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>

        {/* Fechas */}
        <div className="px-5 py-3 bg-primary-50 border-b border-primary-100 text-sm text-primary-800">
          {fechasValidas(carrito) ? formatRango(carrito.checkin, carrito.checkout) : tr("app.sinFechas")}
        </div>

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {carrito.items.length === 0 ? (
            <div className="text-center py-16">
              <LuggageIcon className="w-9 h-9 mx-auto mb-3 text-gray-300" />
              <p className="text-gray-500">{tr("servicios.carritoVacio")}</p>
              <p className="text-gray-400 text-sm mt-1">{tr("servicios.carritoVacioSub")}</p>
            </div>
          ) : (
            <>
            {paquete && (
              <p className="mb-3 flex items-start gap-2 rounded-xl bg-primary-50 px-3 py-2 text-sm text-primary-900">
                <TagIcon className="mt-0.5 w-4 h-4 flex-shrink-0 text-primary-600" aria-hidden="true" />
                <span><strong>{getLang(paquete, "nombre", lang)}</strong> · {tr("paquetes.descuento", { n: paquete.descuento })}. {tr("paquetes.siQuitas")}</span>
              </p>
            )}
            <ul className="space-y-3">
              {carrito.items.map((s) => {
                const personas = personasDe(s);
                const subtotal = precioDe(s, { paquete, servicios }) * personas;
                return (
                  <li key={s.id} className="flex gap-3 bg-gray-50 rounded-xl p-3">
                    <img src={s.image} alt={getLang(s, "title", lang)}
                      className="w-20 h-16 object-cover rounded-lg flex-shrink-0"
                      onError={(e) => { e.target.src = "https://placehold.co/80x64?text=img"; }}/>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-gray-800 text-sm truncate">{getLang(s, "title", lang)}</p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {[tr("app.nPersonas", { count: personas }), s.fecha && formatFecha(s.fecha), s.horario].filter(Boolean).join(" · ")}
                      </p>
                      {subtotal > 0 && (
                        <p className="text-sm font-bold text-primary-600 mt-0.5">${formatARS(subtotal)}</p>
                      )}
                    </div>
                    <button onClick={() => quitarItem(s.id)} aria-label={`${tr("servicios.quitarDelCarrito")}: ${getLang(s, "title", lang)}`}
                      className="p-2 -m-2 text-gray-500 hover:text-red-600 transition-colors flex-shrink-0 self-start mt-1">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/>
                      </svg>
                    </button>
                  </li>
                );
              })}
            </ul>
            </>
          )}
        </div>

        {/* Footer con total y confirmar */}
        {carrito.items.length > 0 && (
          <div className="px-5 py-4 border-t border-gray-100 space-y-3">
            {ahorro > 0 && (
              <div className="flex justify-between text-sm text-green-800">
                <span>{tr("paquetes.ahorras")}</span>
                <span>−${formatARS(ahorro)}</span>
              </div>
            )}
            {total > 0 && (
              <div className="flex justify-between text-gray-900 font-bold text-base">
                <span>{tr("servicios.totalEstimado")}</span>
                <span>${formatARS(total)}</span>
              </div>
            )}
            <div>
              <label htmlFor="carrito-comentario" className="block text-xs font-semibold text-gray-600 mb-1">{tr("app.comentarioOpcional")}</label>
              <textarea id="carrito-comentario" rows={2} maxLength={500} value={comentario}
                onChange={(e) => setComentario(e.target.value)}
                placeholder={tr("app.ejViajamosConUnBebeSomos")}
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none focus:border-primary-400 resize-none" />
            </div>
            {error && <p role="alert" className="text-red-700 text-sm">{error}</p>}
            <button onClick={confirmar} disabled={loading}
              className="w-full bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white font-bold py-4 rounded-xl text-sm transition-colors shadow-md">
              {loading ? tr("servicios.procesando") : tr("servicios.confirmarReserva")}
            </button>
            <button onClick={limpiarCarrito}
              className="w-full text-gray-600 hover:text-red-600 text-sm text-center transition-colors py-1">
              {tr("servicios.vaciarCarrito")}
            </button>
          </div>
        )}
      </div>
    </>
  );
};

export default PanelCarrito;
