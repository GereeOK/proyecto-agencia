// Un viaje de Mis Reservas: se abre y muestra la agenda día por día y, abajo,
// las reservas que lo forman.
import { ChevronDownIcon } from "lucide-react";
import { formatDia, formatViaje } from "../utils/fechas";
import { getLang, useLang } from "../utils/translate";
import { nombreEstado, tr } from "../utils/tr";
import { agendaDelViaje } from "../utils/viajes";

const Viaje = ({ viaje, abierto, onAbrirReserva, children }) => {
  const lang = useLang();
  const agenda = agendaDelViaje(viaje);
  const cantidad = agenda.reduce((n, d) => n + d.actividades.length, 0);
  const foto = agenda[0]?.actividades[0]?.servicio.image;
  return (
    <details open={abierto} className="group bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      <summary className="flex items-center gap-4 p-4 sm:p-5 cursor-pointer list-none [&::-webkit-details-marker]:hidden hover:bg-gray-50">
        {foto && <img src={foto} alt="" className="w-20 h-16 rounded-xl object-cover flex-shrink-0" />}
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-bold text-gray-900">{tr("viaje.titulo", { fechas: formatViaje(viaje.checkin, viaje.checkout) })}</span>
          <span className="block text-sm text-gray-600">
            {tr("paquetes.nActividades", { count: cantidad })} · {tr("viaje.nReservas", { count: viaje.reservas.length })}
          </span>
        </span>
        <ChevronDownIcon className="w-6 h-6 text-gray-500 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="border-t border-gray-100 p-4 sm:p-5 space-y-6">
        <ol className="space-y-5">
          {agenda.map(({ fecha, actividades }) => (
            <li key={fecha || "sin-dia"}>
              <h3 className={`font-bold ${fecha ? "text-gray-900" : "text-amber-900"}`}>{fecha ? formatDia(fecha) : tr("viaje.sinDia")}</h3>
              <ul className="mt-1 divide-y divide-gray-100">
                {actividades.map(({ servicio, reserva }) => (
                  <li key={`${reserva.id}-${servicio.id}`}>
                    <button type="button" onClick={() => onAbrirReserva(reserva)}
                      className="w-full flex items-baseline gap-4 py-2.5 text-left hover:bg-gray-50 rounded-lg">
                      <span className="w-12 flex-shrink-0 font-semibold text-primary-700">{servicio.horario || "—"}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-gray-900">{getLang(servicio, "title", lang) || tr("app.experiencia")}</span>
                        <span className="block text-sm text-gray-600">{[servicio.ubicacion, nombreEstado(reserva.estado)].filter(Boolean).join(" · ")}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
        <div className="grid gap-5 md:grid-cols-2">{children}</div>
      </div>
    </details>
  );
};

export default Viaje;
