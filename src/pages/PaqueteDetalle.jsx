// Un paquete: se eligen las fechas y la cantidad de personas, y la página
// propone día y horario para cada actividad. Se puede cambiar cualquiera.
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ClockIcon, LanguagesIcon, MapPinIcon } from "lucide-react";
import Navbar from "../components/navbar";
import Footer from "../components/footer";
import FechasViaje from "../components/FechasViaje";
import DiaYHorario, { useLugares } from "../components/DiaYHorario";
import PanelCarrito from "../components/PanelCarrito";
import PrecioPaquete from "../components/PrecioPaquete";
import { useAuth } from "../context/authContext";
import { useCarrito } from "../context/carritoContext";
import { usePaquetes } from "../hooks/usePaquetes";
import { diaValido, fechasValidas, horariosDe } from "../utils/disponibilidad";
import { enIngles } from "../utils/glosario";
import { armarAgenda, diasNecesarios, paqueteParaReserva } from "../utils/paquetes";
import { getLang, useLang } from "../utils/translate";
import { tr } from "../utils/tr";

const formatARS = (n) => Number(n).toLocaleString("es-AR");

const Actividad = ({ servicio, viaje, elegido, personas, onCambio, onLugares }) => {
  const lang = useLang();
  const lugares = useLugares(servicio, elegido?.fecha);
  const faltan = lugares != null && lugares < personas;
  useEffect(() => { onLugares(servicio.id, faltan); }, [servicio.id, faltan, onLugares]);
  return (
    <li className="bg-white rounded-2xl shadow-sm p-4 sm:p-5">
      <div className="flex gap-4">
        <img src={servicio.image} alt="" className="w-24 h-20 rounded-xl object-cover flex-shrink-0" />
        <div className="min-w-0">
          <h3 className="font-bold text-gray-900">{getLang(servicio, "title", lang)}</h3>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-600">
            {servicio.duracion && <span className="inline-flex items-center gap-1"><ClockIcon className="w-3.5 h-3.5" aria-hidden="true" />{enIngles(servicio.duracion, lang)}</span>}
            {servicio.ubicacion && <span className="inline-flex items-center gap-1"><MapPinIcon className="w-3.5 h-3.5" aria-hidden="true" />{servicio.ubicacion}</span>}
            {servicio.idioma && <span className="inline-flex items-center gap-1"><LanguagesIcon className="w-3.5 h-3.5" aria-hidden="true" />{enIngles(servicio.idioma, lang)}</span>}
            <span>${formatARS(servicio.price)}</span>
          </p>
          <Link to={`/servicios?id=${servicio.id}`} className="mt-1 inline-block text-sm text-primary-700 underline">{tr("app.verDetalle")}</Link>
        </div>
      </div>
      {elegido && (
        <div className="mt-4 border-t border-gray-100 pt-4">
          <DiaYHorario servicio={servicio} viaje={viaje} fecha={elegido.fecha} horario={elegido.horario} lugares={lugares}
            onFecha={(fecha) => onCambio(servicio.id, { ...elegido, fecha })}
            onHorario={(horario) => onCambio(servicio.id, { ...elegido, horario })} />
        </div>
      )}
    </li>
  );
};

const Detalle = ({ paquete }) => {
  const lang = useLang();
  const { user } = useAuth();
  const { carrito, agregarPaquete } = useCarrito();
  const { actividades } = paquete;
  const [personas, setPersonas] = useState(Math.max(1, carrito.personas || 1));
  const [cambios, setCambios] = useState({});
  const [sinLugar, setSinLugar] = useState({});
  const [carritoOpen, setCarritoOpen] = useState(false);
  const { checkin, checkout } = carrito;
  const conFechas = fechasValidas(carrito);
  const enCarrito = carrito.paquete?.id === paquete.id;

  const sugerida = useMemo(() => armarAgenda(actividades, { checkin, checkout }), [actividades, checkin, checkout]);
  // Lo que cambió el turista, mientras siga dentro del viaje
  const elegidoDe = (s) => {
    const cambio = cambios[s.id];
    return cambio && (!cambio.fecha || diaValido(s, carrito, cambio.fecha)) ? cambio : sugerida[s.id];
  };
  const listo = (s) => diaValido(s, carrito, elegidoDe(s).fecha) && (horariosDe(s).length === 0 || elegidoDe(s).horario);
  const faltan = conFechas ? actividades.filter((s) => !listo(s)).length : 0;
  const completos = conFechas ? actividades.filter((s) => sinLugar[s.id]).length : 0;

  const avisarLugares = useMemo(() => (id, falta) =>
    setSinLugar((prev) => (Boolean(prev[id]) === falta ? prev : { ...prev, [id]: falta })), []);

  const agregar = () => {
    if (!conFechas) { document.getElementById(checkin ? "checkout-claro" : "checkin-claro")?.focus(); return; }
    agregarPaquete(paqueteParaReserva(paquete), actividades.map((s) => ({ ...s, personasSeleccionadas: personas, ...elegidoDe(s) })));
    setCarritoOpen(true);
  };

  return (
    <>
      <div className="bg-primary-900 text-white">
        <div className="container mx-auto px-4 py-8 md:flex md:items-center md:gap-8">
          <img src={paquete.imagen || actividades[0].image} alt="" className="w-full md:w-80 h-52 object-cover rounded-2xl" />
          <div className="mt-5 md:mt-0">
            <Link to="/paquetes" className="text-sm text-gray-300 underline hover:text-white">{tr("paquetes.volver")}</Link>
            <h1 className="mt-2 text-3xl font-bold">{getLang(paquete, "nombre", lang)}</h1>
            <p className="mt-1 text-gray-300">{tr("paquetes.por", { agencia: paquete.agencia || "Baires Essence" })}</p>
            <p className="mt-3 max-w-prose text-gray-200">{getLang(paquete, "descripcion", lang)}</p>
          </div>
        </div>
      </div>

      <main className="flex-grow container mx-auto px-4 py-8 lg:flex lg:gap-8 lg:items-start">
        <section className="flex-1 min-w-0" aria-labelledby="paquete-actividades">
          <h2 id="paquete-actividades" className="text-xl font-bold text-gray-900">
            {tr("paquetes.nActividades", { count: actividades.length })}
          </h2>
          <p className="mt-1 mb-4 text-gray-600">{conFechas ? tr("paquetes.agendaTexto") : tr("paquetes.elegiFechas")}</p>
          <ul className="space-y-4">
            {actividades.map((s) => (
              <Actividad key={s.id} servicio={s} viaje={carrito} personas={personas} elegido={conFechas ? elegidoDe(s) : null}
                onCambio={(id, valor) => setCambios((prev) => ({ ...prev, [id]: valor }))} onLugares={avisarLugares} />
            ))}
          </ul>
        </section>

        <aside className="mt-8 lg:mt-0 lg:w-96 lg:sticky lg:top-4 bg-white rounded-2xl shadow-sm p-5 space-y-5">
          <div>
            <span className="inline-block mb-2 bg-sol-400 text-primary-900 text-sm font-bold px-3 py-1 rounded-full">
              {tr("paquetes.descuento", { n: paquete.descuento })}
            </span>
            <PrecioPaquete paquete={paquete} personas={personas} grande />
          </div>
          <div>
            <p className="font-bold text-gray-900 mb-2">{tr("app.cuandoViajas")}</p>
            <FechasViaje />
            <p className="mt-2 text-sm text-gray-600">{tr("paquetes.diasRecomendados", { count: diasNecesarios(actividades) })}</p>
          </div>
          <div className="flex items-center justify-between gap-3">
            <p className="font-bold text-gray-900">{tr("app.cuantosSon")}</p>
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => setPersonas((p) => Math.max(1, p - 1))} disabled={personas <= 1} aria-label={tr("app.unaPersonaMenos")}
                className="w-11 h-11 rounded-xl border border-gray-400 bg-white text-xl text-gray-900 hover:bg-gray-100 disabled:opacity-40">−</button>
              <span aria-live="polite" className="min-w-6 text-center text-lg font-semibold text-gray-900">{personas}</span>
              <button type="button" onClick={() => setPersonas((p) => p + 1)} aria-label={tr("app.unaPersonaMas")}
                className="w-11 h-11 rounded-xl border border-gray-400 bg-white text-xl text-gray-900 hover:bg-gray-100">+</button>
            </div>
          </div>
          {(faltan > 0 || completos > 0) && (
            <p role="alert" className="text-sm text-red-700">
              {faltan > 0 ? tr("paquetes.faltaDia", { count: faltan }) : tr("paquetes.sinLugar", { count: completos })}
            </p>
          )}
          {!user ? (
            <Link to="/login" className="block w-full bg-primary-600 hover:bg-primary-700 text-white font-bold py-3.5 rounded-xl text-center">
              {tr("servicios.iniciaSesionParaReservar")}
            </Link>
          ) : (
            <button type="button" onClick={agregar} disabled={conFechas && (faltan > 0 || completos > 0)}
              className="w-full bg-primary-600 hover:bg-primary-700 text-white font-bold py-3.5 rounded-xl disabled:bg-gray-200 disabled:text-gray-600 disabled:cursor-not-allowed">
              {!conFechas ? tr("app.elegirFechas") : enCarrito ? tr("paquetes.actualizar") : tr("paquetes.reservar")}
            </button>
          )}
          <p className="text-sm text-gray-600 text-center">{tr("app.noPagasAhora")}</p>
        </aside>
      </main>
      <PanelCarrito open={carritoOpen} onClose={() => setCarritoOpen(false)} />
    </>
  );
};

const PaqueteDetalle = () => {
  const { id } = useParams();
  useLang(); // vuelve a renderizar al cambiar el idioma
  const { paquetes, loading, error } = usePaquetes();
  const paquete = paquetes.find((p) => p.id === id);
  return (
    <div className="flex flex-col min-h-screen bg-gray-50">
      <Navbar />
      {paquete ? <Detalle key={paquete.id} paquete={paquete} /> : (
        <main className="flex-grow text-center py-24 px-4 text-gray-700">
          {loading ? <p>{tr("paquetes.cargando")}</p> : (
            <>
              <p>{error ? tr("paquetes.error") : tr("paquetes.noEsta")}</p>
              <Link to="/paquetes" className="mt-3 inline-block text-primary-700 underline">{tr("paquetes.volver")}</Link>
            </>
          )}
        </main>
      )}
      <Footer />
    </div>
  );
};

export default PaqueteDetalle;
