// Día, horario y lugares libres de una experiencia. Lo usan el detalle del
// catálogo y Mis Reservas.
import React, { useEffect, useState } from "react";
import { fetchLugares } from "../firebase/firestore";
import { diasPosibles, horariosDe } from "../utils/disponibilidad";
import { formatFecha, formatRango } from "../utils/fechas";
import { tr } from "../utils/tr";

// Lugares libres ese día: null si no hay límite, undefined mientras carga.
// "propios" son los que ya ocupa esta misma reserva.
export const useLugares = (servicio, fecha, propios = 0) => {
  const clave = fecha ? `${servicio.id}/${fecha}` : "";
  const [estado, setEstado] = useState({});
  useEffect(() => {
    if (!clave || servicio.cupoMaximo == null) return;
    let vigente = true;
    fetchLugares(servicio, fecha)
      .then((lugares) => vigente && setEstado({ clave, lugares }))
      .catch(() => vigente && setEstado({ clave, lugares: null }));
    return () => { vigente = false; };
  }, [clave, fecha, servicio]);
  if (servicio.cupoMaximo == null) return null;
  if (!clave || estado.clave !== clave) return undefined;
  return estado.lugares == null ? null : estado.lugares + propios;
};

const campo = "w-full rounded-xl px-3 py-2 text-sm outline-none border-2 border-gray-200 bg-white text-gray-900 focus:border-primary-500 disabled:bg-gray-50 disabled:text-gray-500";

const DiaYHorario = ({ servicio, viaje, fecha, horario, lugares, onFecha, onHorario, disabled = false }) => {
  const dias = diasPosibles(servicio, viaje);
  const horarios = horariosDe(servicio);
  // Un horario viejo que ya no se ofrece se sigue viendo hasta que lo cambien
  const opciones = horario && !horarios.includes(horario) ? [horario, ...horarios] : horarios;
  const id = `actividad-${servicio.id}`;

  if (!disabled && !dias) return <p role="alert" className="text-sm text-red-700">{tr("app.noDisponibleEnEsasFechas")}</p>;
  return (
    <div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={`${id}-dia`} className="block text-xs font-semibold text-gray-600 mb-1">{tr("app.fechaDeLaActividad")}</label>
          <input id={`${id}-dia`} type="date" min={dias?.min} max={dias?.max} value={fecha || ""} disabled={disabled}
            onChange={(e) => onFecha(e.target.value)} className={campo} />
        </div>
        {opciones.length > 0 && (
          <div>
            <label htmlFor={`${id}-hora`} className="block text-xs font-semibold text-gray-600 mb-1">{tr("app.horario")}</label>
            <select id={`${id}-hora`} value={horario || ""} disabled={disabled}
              onChange={(e) => onHorario(e.target.value)} className={campo}>
              <option value="">{tr("app.elegir")}</option>
              {opciones.map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
          </div>
        )}
      </div>
      {!disabled && !fecha && (
        <p className="mt-2 text-sm text-gray-600">
          {dias.min === dias.max ? tr("app.soloElDia", { fecha: formatFecha(dias.min) }) : tr("app.diasPosibles", { rango: formatRango(dias.min, dias.max) })}
        </p>
      )}
      {!disabled && fecha && lugares != null && (
        <p aria-live="polite" className={`mt-2 text-sm font-semibold ${lugares <= 3 ? "text-red-700" : "text-green-800"}`}>
          {lugares <= 0 ? tr("app.sinLugaresEseDia") : tr("app.quedanLugares", { count: lugares })}
        </p>
      )}
    </div>
  );
};

export default DiaYHorario;
