// Paquetes: los que recomienda Baires Essence y uno por agencia con todas sus
// actividades. Cada uno se paga con descuento si se reserva completo.
import { Link } from "react-router-dom";
import { TagIcon } from "lucide-react";
import Navbar from "../components/navbar";
import Footer from "../components/footer";
import PrecioPaquete from "../components/PrecioPaquete";
import { usePaquetes } from "../hooks/usePaquetes";
import { diasNecesarios } from "../utils/paquetes";
import { getLang, useLang } from "../utils/translate";
import { tr } from "../utils/tr";

const TarjetaPaquete = ({ paquete }) => {
  const lang = useLang();
  const { actividades } = paquete;
  return (
    <Link to={`/paquetes/${paquete.id}`}
      className="group flex flex-col bg-white rounded-2xl shadow-sm hover:shadow-xl transition-shadow overflow-hidden">
      <div className="relative overflow-hidden">
        <img src={paquete.imagen || actividades[0].image} alt=""
          className="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-500" />
        <span className="absolute top-3 left-3 bg-sol-400 text-primary-900 text-sm font-bold px-3 py-1 rounded-full">
          −{paquete.descuento}%
        </span>
      </div>
      <div className="p-5 flex flex-col flex-1">
        <h3 className="text-lg font-bold text-gray-900 group-hover:text-primary-700">{getLang(paquete, "nombre", lang)}</h3>
        {paquete.agencia && <p className="text-sm text-gray-600">{tr("paquetes.por", { agencia: paquete.agencia })}</p>}
        <p className="mt-2 text-sm text-gray-600">
          {tr("paquetes.nActividades", { count: actividades.length })} · {tr("paquetes.desdeDias", { count: diasNecesarios(actividades) })}
        </p>
        <ul className="mt-3 mb-5 space-y-1 text-sm text-gray-700 list-disc pl-5">
          {actividades.map((s) => <li key={s.id}>{getLang(s, "title", lang)}</li>)}
        </ul>
        <div className="mt-auto flex flex-wrap items-end justify-between gap-3">
          <PrecioPaquete paquete={paquete} />
          <span className="bg-primary-600 group-hover:bg-primary-700 text-white text-sm font-semibold px-4 py-2 rounded-xl">{tr("paquetes.ver")}</span>
        </div>
      </div>
    </Link>
  );
};

const Paquetes = () => {
  useLang(); // vuelve a renderizar al cambiar el idioma
  const { paquetes, loading, error } = usePaquetes();
  const secciones = [
    { id: "nuestros", titulo: tr("paquetes.recomendados"), texto: tr("paquetes.recomendadosTexto"), lista: paquetes.filter((p) => !p.companyId) },
    { id: "agencias", titulo: tr("paquetes.porAgencia"), texto: tr("paquetes.porAgenciaTexto"), lista: paquetes.filter((p) => p.companyId) },
  ].filter((s) => s.lista.length > 0);

  return (
    <div className="flex flex-col min-h-screen bg-gray-50">
      <Navbar />
      <div className="bg-primary-900 text-white py-10 px-4 text-center">
        <h1 className="text-3xl font-bold">{tr("paquetes.titulo")}</h1>
        <p className="mt-2 text-gray-300">{tr("paquetes.subtitulo")}</p>
      </div>
      <main className="flex-grow container mx-auto px-4 py-8 space-y-12">
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" aria-busy="true">
            {[1, 2, 3].map((i) => <div key={i} className="h-96 bg-gray-200 rounded-2xl animate-pulse" />)}
          </div>
        ) : secciones.length === 0 ? (
          <div className="text-center py-20">
            <TagIcon className="w-12 h-12 mx-auto mb-4 text-gray-300" aria-hidden="true" />
            <p className="text-gray-700">{error ? tr("paquetes.error") : tr("paquetes.vacio")}</p>
            <Link to="/servicios" className="mt-3 inline-block text-primary-700 underline">{tr("app.verExperiencias")}</Link>
          </div>
        ) : secciones.map((s) => (
          <section key={s.id} aria-labelledby={`paquetes-${s.id}`}>
            <h2 id={`paquetes-${s.id}`} className="text-2xl font-bold text-gray-900">{s.titulo}</h2>
            <p className="mt-1 mb-5 text-gray-600">{s.texto}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {s.lista.map((p) => <TarjetaPaquete key={p.id} paquete={p} />)}
            </div>
          </section>
        ))}
      </main>
      <Footer />
    </div>
  );
};

export default Paquetes;
