import { useState, useEffect } from "react";
import { toast } from "sonner";
import { CATEGORIAS_QUEJA, fetchQuejas, cambiarEstadoQueja } from "../firebase/firestore";

const thCls = "px-4 py-2 bg-gray-100 text-sm font-medium text-gray-900";

// Quejas y reclamos de los turistas (RF-10).
const Quejas = () => {
  const [quejas, setQuejas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [soloAbiertas, setSoloAbiertas] = useState(true);

  useEffect(() => {
    fetchQuejas()
      .then(setQuejas)
      .catch((err) => { console.error("Error cargando quejas:", err); toast.error("No se pudieron cargar las quejas"); })
      .finally(() => setLoading(false));
  }, []);

  const cambiarEstado = async (queja, estado) => {
    try {
      await cambiarEstadoQueja(queja.id, estado);
      setQuejas((prev) => prev.map((q) => (q.id === queja.id ? { ...q, estado } : q)));
    } catch (err) {
      console.error("Error actualizando queja:", err);
      toast.error("No se pudo actualizar la queja");
    }
  };

  const visibles = quejas.filter((q) => !soloAbiertas || q.estado !== "resuelta");

  if (loading) return <p className="text-center py-10">Cargando quejas...</p>;

  return (
    <section className="text-gray-600 body-font">
      <div className="container px-4 py-8 mx-auto">
        <div className="flex flex-col text-center w-full mb-6">
          <h1 className="text-3xl font-semibold text-gray-900 mb-2">Quejas</h1>
          <p className="text-gray-600 text-base">Quejas y reclamos enviados por los turistas desde la web y la app.</p>
        </div>

        <div className="flex flex-wrap gap-3 mb-6 items-center">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={soloAbiertas} onChange={(e) => setSoloAbiertas(e.target.checked)} />
            Solo las abiertas
          </label>
          <span className="text-sm text-gray-500 whitespace-nowrap">{visibles.length} resultado/s</span>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="table-auto w-full text-left border">
            <thead>
              <tr>
                <th className={`${thCls} rounded-tl`}>Fecha</th>
                <th className={thCls}>Turista</th>
                <th className={thCls}>Categoría</th>
                <th className={thCls}>Experiencia</th>
                <th className={thCls}>Descripción</th>
                <th className={`${thCls} rounded-tr text-center`}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {visibles.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-gray-400">
                    {soloAbiertas ? "No hay quejas abiertas" : "No hay quejas registradas"}
                  </td>
                </tr>
              )}
              {visibles.map((q) => (
                <tr key={q.id} className="border-t align-top">
                  <td className="px-4 py-2 text-sm whitespace-nowrap">{q.timestamp?.toDate?.().toLocaleDateString("es-AR") ?? "—"}</td>
                  <td className="px-4 py-2 text-sm">
                    {q.fullname}
                    <a href={`mailto:${q.email}`} className="block text-xs text-primary-600 hover:underline">{q.email}</a>
                  </td>
                  <td className="px-4 py-2 text-sm">{CATEGORIAS_QUEJA[q.categoria] ?? q.categoria}</td>
                  <td className="px-4 py-2 text-sm">{q.servicioTitle || "General"}</td>
                  <td className="px-4 py-2 text-sm max-w-md whitespace-pre-wrap">{q.descripcion}</td>
                  <td className="px-4 py-2 text-center whitespace-nowrap">
                    {q.estado === "resuelta" ? (
                      <button type="button" onClick={() => cambiarEstado(q, "abierta")}
                        className="text-sm text-gray-500 hover:underline">
                        Resuelta · Reabrir
                      </button>
                    ) : (
                      <button type="button" onClick={() => cambiarEstado(q, "resuelta")}
                        className="bg-primary-500 hover:bg-primary-600 text-white text-sm px-4 py-1.5 rounded-lg transition-colors">
                        Marcar resuelta
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};

export default Quejas;
