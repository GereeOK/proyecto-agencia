import Navbar from "../components/navbar";
import Footer from "../components/footer";
import { Link, useLocation } from "react-router-dom";
import { formatRango } from "../utils/fechas";

// CP9: WhatsApp con el mensaje armado con los datos de la reserva
const linkWhatsapp = (s, resumen) => {
  const fechas = formatRango(resumen.checkin, resumen.checkout);
  const texto = `Hola, acabo de reservar "${s.title}" en Baires Essence para ${s.personas} persona${s.personas > 1 ? "s" : ""} (${fechas}).`;
  return `https://wa.me/${s.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(texto)}`;
};

const ReservaExitosa = () => {
  const resumen = useLocation().state?.resumen;
  const conWhatsapp = (resumen?.servicios || []).filter((s) => s.whatsapp);

  return (
    <div className="flex flex-col min-h-screen bg-gray-900">
      <Navbar />

      <main className="flex-grow flex flex-col items-center justify-center text-center px-6 py-20">
        {/* Ícono animado */}
        <div className="w-24 h-24 bg-green-500 rounded-full flex items-center justify-center mb-8 shadow-lg shadow-green-500/30">
          <svg className="w-12 h-12 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>

        <h1 className="text-4xl sm:text-5xl font-bold text-white mb-4">
          ¡Recibimos tu reserva!
        </h1>
        <p className="text-gray-400 text-lg max-w-xl mb-3">
          Gracias por elegir <span className="text-primary-400 font-semibold">Baires Essence</span>.
          Tu reserva quedó pendiente de confirmación.
        </p>
        <p className="text-gray-500 text-sm mb-10">
          Entrá a Mis Reservas, completá las fechas y los pasajeros y confirmá tu parte para que el guía la apruebe.
        </p>

        {conWhatsapp.length > 0 && (
          <div className="mb-10 flex flex-col items-center gap-3">
            <p className="text-gray-400 text-sm">¿Querés coordinar ahora? Escribile al guía:</p>
            {conWhatsapp.map((s) => (
              <a key={s.id} href={linkWhatsapp(s, resumen)} target="_blank" rel="noopener noreferrer"
                className="bg-green-600 hover:bg-green-700 text-white font-semibold px-6 py-3 rounded-xl transition-colors text-sm">
                WhatsApp · {s.title}
              </a>
            ))}
          </div>
        )}

        {/* Dos acciones */}
        <div className="flex flex-col sm:flex-row gap-4">
          <Link
            to="/mis-reservas"
            className="bg-primary-600 hover:bg-primary-700 text-white font-bold px-8 py-4 rounded-xl transition-colors shadow-lg text-base"
          >
            Ver mis reservas
          </Link>
          <Link
            to="/servicios"
            className="bg-white/10 hover:bg-white/20 text-white font-semibold px-8 py-4 rounded-xl transition-colors border border-white/20 text-base"
          >
            Agregar más experiencias
          </Link>
          <Link
            to="/"
            className="text-gray-500 hover:text-gray-300 font-medium px-8 py-4 rounded-xl transition-colors text-base"
          >
            Volver al inicio
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default ReservaExitosa;
