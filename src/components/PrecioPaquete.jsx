import { totalDe } from "../utils/paquetes";
import { tr } from "../utils/tr";

const formatARS = (n) => Number(n).toLocaleString("es-AR");

// Precio del paquete con el de lista tachado al lado
const PrecioPaquete = ({ paquete, personas = 1, grande = false }) => {
  const servicios = paquete.actividades.map((s) => ({ ...s, personas }));
  const lista = totalDe({ servicios });
  const final = totalDe({ servicios, paquete });
  return (
    <p className="text-sm text-gray-600">
      {final < lista && <><span className="sr-only">{tr("paquetes.antes")} </span><s>${formatARS(lista)}</s>{" "}</>}
      <strong className={`text-gray-900 ${grande ? "text-3xl" : "text-xl"}`}>${formatARS(final)}</strong>{" "}
      {personas === 1 ? tr("servicios.porPersona") : tr("app.totalPor", { personas: tr("app.nPersonas", { count: personas }) })}
    </p>
  );
};

export default PrecioPaquete;
