import Navbar from "../components/navbar";
import Footer from "../components/footer";
import { Link, useLocation } from "react-router-dom";
import { formatViaje } from "../utils/fechas";
import { useTranslation } from "react-i18next";
import { tr } from "../utils/tr";
import { CheckIcon, MessageCircleIcon } from "lucide-react";

const formatARS = (n) => Number(n).toLocaleString("es-AR");

// CP9: WhatsApp con el mensaje armado con los datos de la reserva
const linkWhatsapp = (s, resumen) => {
  const fechas = formatViaje(resumen.checkin, resumen.checkout);
  const texto = tr("app.waReserva", { titulo: s.title, personas: tr("app.nPersonas", { count: s.personas }), fechas });
  return `https://wa.me/${s.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(texto)}`;
};

const Paso = ({ numero, titulo, texto, listo, actual }) => (
  <li aria-current={actual ? "step" : undefined}
    className={`flex gap-4 rounded-2xl px-4 sm:px-5 py-4 ${actual ? "bg-primary-800" : ""}`}>
    <span className={`flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center font-bold ${
      listo ? "bg-white text-primary-700" : actual ? "bg-sol-400 text-primary-900" : "bg-white/10 text-white"}`}>
      {listo ? <CheckIcon className="w-5 h-5" aria-label={tr("app.pasoListo")} /> : numero}
    </span>
    <div>
      <h2 className="text-lg font-semibold text-white leading-9">{titulo}</h2>
      {texto && <p className="text-gray-300">{texto}</p>}
    </div>
  </li>
);

const ReservaExitosa = () => {
  useTranslation(); // vuelve a renderizar al cambiar el idioma
  const resumen = useLocation().state?.resumen;
  const servicios = resumen?.servicios || [];
  const completa = resumen?.faltanDatos === false; // ya tenía sus datos en el perfil

  return (
    <div className="flex flex-col min-h-screen bg-primary-900">
      <Navbar />

      <main className="flex-grow w-full max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <h1 className="text-3xl sm:text-4xl font-bold text-white">{tr("app.recibimosTuReserva")}</h1>
        <p className="mt-3 text-lg text-gray-300">{tr("app.teGuardamosLosLugares")}</p>

        <div className="mt-8 flex flex-col lg:flex-row gap-10 lg:items-start">
          <section className="flex-1">
            <ol className="space-y-1">
              <Paso listo titulo={tr("app.pasoReservaste")}
                texto={resumen && formatViaje(resumen.checkin, resumen.checkout)} />
              <Paso actual numero={2} titulo={tr(completa ? "viaje.pasoRevisa" : "app.pasoCompleta")} texto={tr(completa ? "viaje.pasoRevisaTexto" : "app.pasoCompletaTexto")} />
              <Paso numero={3} titulo={tr("app.pasoGuia")} texto={tr("app.pasoGuiaTexto")} />
              <Paso numero={4} titulo={tr("app.pasoPagas")} texto={tr("app.pasoPagasTexto")} />
            </ol>

            <div className="mt-6 flex flex-col sm:flex-row sm:items-center gap-3 sm:pl-5">
              <Link to={resumen?.id ? `/mis-reservas?reserva=${resumen.id}` : "/mis-reservas"}
                className="bg-sol-400 hover:bg-sol-500 text-primary-900 font-bold text-lg px-8 py-3.5 rounded-xl text-center transition-colors">
                {tr(completa ? "viaje.revisar" : "app.completarMisDatos")}
              </Link>
              <Link to="/servicios"
                className="text-gray-200 hover:text-white underline font-medium px-4 py-3 text-center">
                {tr("app.agregarOtraExperiencia")}
              </Link>
            </div>
          </section>

          {servicios.length > 0 && (
            <aside className="lg:w-96 bg-white rounded-2xl overflow-hidden">
              <ul className="divide-y divide-gray-200">
                {servicios.map((s) => (
                  <li key={s.id} className="p-5">
                    <div className="flex gap-4">
                      {s.image && (
                        <img src={s.image} alt="" className="w-20 h-20 rounded-xl object-cover flex-shrink-0"
                          onError={(e) => { e.target.style.display = "none"; }} />
                      )}
                      <div className="min-w-0">
                        <h2 className="font-bold text-gray-900">{s.title}</h2>
                        <p className="mt-1 text-sm text-gray-600">{tr("app.nPersonas", { count: s.personas })}</p>
                      </div>
                    </div>
                    {s.whatsapp && (
                      <a href={linkWhatsapp(s, resumen)} target="_blank" rel="noopener noreferrer"
                        className="mt-4 min-h-11 flex items-center justify-center gap-2 border border-green-700 text-green-800 hover:bg-green-50 font-semibold rounded-xl px-4 py-2 text-sm transition-colors">
                        <MessageCircleIcon className="w-5 h-5" aria-hidden="true" />
                        {tr("app.escribirleAlGuia")}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
              <dl className="grid grid-cols-2 gap-y-2 bg-gray-50 border-t border-gray-200 p-5">
                <dt className="text-gray-600">{tr("app.viaje")}</dt>
                <dd className="text-right text-gray-900">{formatViaje(resumen.checkin, resumen.checkout)}</dd>
                {resumen.total > 0 && (
                  <>
                    <dt className="text-gray-600">{tr("app.total")}</dt>
                    <dd className="text-right font-bold text-gray-900">${formatARS(resumen.total)}</dd>
                  </>
                )}
              </dl>
            </aside>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default ReservaExitosa;
