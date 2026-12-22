import { useState, useEffect } from "react";
import { toast } from "sonner";
import {
  deletePaquete, fetchEmpresas, fetchPaquetes, fetchPaquetesByCompany, fetchServicios, fetchServiciosByCompany, getCompanyByUser, savePaquete,
} from "../firebase/firestore";
import { totalDe } from "../utils/paquetes";
import { confirmar } from "../utils/confirmar";

const thCls = "px-4 py-2 bg-gray-100 text-sm font-medium text-gray-900";
const campoCls = "border w-full rounded px-3 py-2 text-sm";
const formatARS = (n) => Number(n).toLocaleString("es-AR");

const CAMPOS = [
  { clave: "nombre", label: "Nombre", required: true },
  { clave: "nombre_en", label: "Nombre en inglés" },
  { clave: "descripcion", label: "Descripción", largo: true },
  { clave: "descripcion_en", label: "Descripción en inglés", largo: true },
];
const VACIO = { nombre: "", nombre_en: "", descripcion: "", descripcion_en: "", companyId: "", descuento: 10, servicios: [], activo: true };

const MAX_AGENCIA = 8; // tope de experiencias que controlan las reglas de Firestore

// Paquetes. En el panel de admin (sin "companyId") se ven todos y se arman los
// de Baires Essence, que mezclan agencias. En el panel de vendedor, cada agencia
// arma los suyos con sus experiencias y decide el descuento. Lo que cambia acá
// vale para las reservas nuevas: las hechas conservan el descuento que tenían.
const Paquetes = ({ companyId = "" }) => {
  const esAgencia = Boolean(companyId);
  const [paquetes, setPaquetes] = useState([]);
  const [servicios, setServicios] = useState([]);
  const [empresas, setEmpresas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editando, setEditando] = useState(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    (esAgencia
      ? Promise.all([fetchPaquetesByCompany(companyId), fetchServiciosByCompany(companyId),
          getCompanyByUser(companyId).then((e) => [{ id: companyId, ...e }])])
      : Promise.all([fetchPaquetes(), fetchServicios(), fetchEmpresas()]))
      .then(([p, s, e]) => { setPaquetes(p); setServicios(s.filter((x) => x.activo !== false)); setEmpresas(e); })
      .catch((err) => { console.error("Error cargando paquetes:", err); toast.error("No se pudieron cargar los paquetes"); })
      .finally(() => setLoading(false));
  }, [companyId, esAgencia]);

  const nombreEmpresa = (id) => empresas.find((e) => e.id === id)?.name || id;
  const fichas = (p) => p.servicios.map((id) => servicios.find((s) => s.id === id)).filter(Boolean);
  const deLaEmpresa = (id) => servicios.filter((s) => s.companyId === id).map((s) => s.id);
  // Al elegir una agencia entran todas sus actividades
  const elegirEmpresa = (id) => setEditando((p) => ({ ...p, companyId: id, servicios: id ? deLaEmpresa(id) : p.servicios }));
  const alternar = (id) => setEditando((p) => ({
    ...p, servicios: p.servicios.includes(id) ? p.servicios.filter((x) => x !== id) : [...p.servicios, id],
  }));

  const persistir = async (datos) => {
    const id = await savePaquete(datos);
    setPaquetes((prev) => [...prev.filter((p) => p.id !== id), { ...datos, id }]);
  };

  const guardar = async (e) => {
    e.preventDefault();
    const datos = {
      ...editando,
      ...Object.fromEntries(CAMPOS.map(({ clave }) => [clave, (editando[clave] || "").trim()])),
      descuento: Number(editando.descuento),
      agencia: editando.companyId ? nombreEmpresa(editando.companyId) : "",
      servicios: fichas(editando).map((s) => s.id),
    };
    if (!datos.nombre) { toast.error("Poné el nombre del paquete"); return; }
    if (datos.servicios.length < 2) { toast.error("Elegí al menos dos actividades"); return; }
    if (datos.companyId && datos.servicios.length > MAX_AGENCIA) { toast.error(`Un paquete de agencia lleva hasta ${MAX_AGENCIA} actividades`); return; }
    if (!Number.isInteger(datos.descuento) || datos.descuento < 1 || datos.descuento > 50) {
      toast.error("El descuento va de 1 a 50, sin decimales"); return;
    }
    setGuardando(true);
    try {
      await persistir(datos);
      toast.success("Paquete guardado");
      setEditando(null);
    } catch (err) {
      console.error("Error guardando el paquete:", err);
      toast.error("No se pudo guardar el paquete");
    } finally {
      setGuardando(false);
    }
  };

  const publicar = (p) => persistir({ ...p, activo: !p.activo })
    .catch((err) => { console.error("Error publicando el paquete:", err); toast.error("No se pudo cambiar el paquete"); });

  const borrar = async (p) => {
    if (!(await confirmar(`¿Borrar el paquete "${p.nombre}"?`, { detalle: "No se puede deshacer.", accion: "Borrar", peligro: true }))) return;
    try {
      await deletePaquete(p.id);
      setPaquetes((prev) => prev.filter((x) => x.id !== p.id));
      toast.success("Paquete borrado");
    } catch (err) {
      console.error("Error borrando el paquete:", err);
      toast.error("No se pudo borrar el paquete");
    }
  };

  if (loading) return <p className="text-center py-10">Cargando paquetes...</p>;

  const ordenados = [...paquetes].sort((a, b) => Boolean(a.companyId) - Boolean(b.companyId) || a.nombre.localeCompare(b.nombre));
  const descuentoDeLaAgencia = !esAgencia && Boolean(editando?.id && editando.companyId);
  const itemsEditados = editando ? fichas(editando).map((s) => ({ ...s, personas: 1 })) : [];
  const precioEditado = totalDe({ servicios: itemsEditados });
  const precioConDescuento = totalDe({
    servicios: itemsEditados,
    paquete: { servicios: itemsEditados.map((s) => s.id), descuento: Number(editando?.descuento) || 0 },
  });
  // En el paquete de una agencia se ven solo las suyas
  const elegibles = editando ? servicios.filter((s) => !editando.companyId || s.companyId === editando.companyId) : [];

  return (
    <section className="text-gray-600 body-font">
      <div className="container px-4 py-8 mx-auto">
        <div className="flex flex-col text-center w-full mb-6">
          <h1 className="text-3xl font-semibold text-gray-900 mb-2">Paquetes</h1>
          <p className="text-gray-600 text-base">
            {esAgencia
              ? "Juntá varias de tus experiencias en una sola reserva. Vos decidís el descuento y se aplica sobre tus precios."
              : "Los de Baires Essence mezclan agencias. Los de cada agencia los arma ella, y decide el descuento."}
          </p>
        </div>

        <div className="flex flex-wrap gap-3 mb-6 items-center justify-between">
          <span className="text-sm text-gray-500">{paquetes.length} paquete/s</span>
          <button type="button" onClick={() => setEditando({ ...VACIO, companyId })}
            className="bg-primary-600 hover:bg-primary-700 text-white text-sm px-4 py-2 rounded-lg transition-colors">
            Nuevo paquete
          </button>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="table-auto w-full text-left border">
            <thead>
              <tr>
                <th className={thCls}>Paquete</th>
                {!esAgencia && <th className={thCls}>De</th>}
                <th className={thCls}>Actividades</th>
                <th className={thCls}>Precio por persona</th>
                <th className={`${thCls} text-center`}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {ordenados.length === 0 && (
                <tr><td colSpan={5} className="text-center py-8 text-gray-500">
                  {esAgencia && servicios.length < 2 ? "Para armar un paquete necesitás al menos dos experiencias activas." : "No hay paquetes cargados"}
                </td></tr>
              )}
              {ordenados.map((p) => {
                const items = fichas(p).map((s) => ({ ...s, personas: 1 }));
                const faltan = p.servicios.length - items.length;
                return (
                  <tr key={p.id} className="border-t align-top">
                    <td className="px-4 py-2 text-sm">
                      <span className="font-medium text-gray-900">{p.nombre}</span>
                      {!p.activo && <span className="block text-xs text-gray-500">Sin publicar</span>}
                    </td>
                    {!esAgencia && <td className="px-4 py-2 text-sm">{p.companyId ? nombreEmpresa(p.companyId) : "Baires Essence"}</td>}
                    <td className="px-4 py-2 text-sm">
                      {items.length}
                      {faltan > 0 && <span className="block text-xs text-red-700">{faltan} ya no está publicada: el paquete no se muestra</span>}
                    </td>
                    <td className="px-4 py-2 text-sm whitespace-nowrap">
                      <s>${formatARS(totalDe({ servicios: items }))}</s>{" "}
                      <strong className="text-gray-900">${formatARS(totalDe({ servicios: items, paquete: p }))}</strong> (−{p.descuento}%)
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex justify-center gap-2">
                        <button type="button" onClick={() => setEditando({ ...VACIO, ...p })}
                          className="bg-primary-600 hover:bg-primary-700 text-white text-sm px-3 py-1 rounded">Editar</button>
                        <button type="button" onClick={() => publicar(p)}
                          className="bg-gray-200 hover:bg-gray-300 text-gray-900 text-sm px-3 py-1 rounded">{p.activo ? "Ocultar" : "Publicar"}</button>
                        <button type="button" onClick={() => borrar(p)}
                          className="bg-red-600 hover:bg-red-700 text-white text-sm px-3 py-1 rounded">Borrar</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {editando && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <form onSubmit={guardar} className="bg-white p-6 rounded-lg shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto space-y-3">
            <h2 className="text-lg font-semibold text-gray-900">{editando.id ? "Editar paquete" : "Nuevo paquete"}</h2>
            {!esAgencia && <div>
              <label htmlFor="paquete-empresa" className="block text-sm font-medium mb-1">De quién es</label>
              <select id="paquete-empresa" value={editando.companyId} onChange={(e) => elegirEmpresa(e.target.value)} className={campoCls}>
                <option value="">Baires Essence</option>
                {empresas.map((e) => <option key={e.id} value={e.id}>{e.name || e.id}</option>)}
              </select>
            </div>}
            {CAMPOS.map(({ clave, label, required, largo }) => {
              const Campo = largo ? "textarea" : "input";
              return (
                <div key={clave}>
                  <label htmlFor={`paquete-${clave}`} className="block text-sm font-medium mb-1">{label}</label>
                  <Campo id={`paquete-${clave}`} required={required} className={campoCls} value={editando[clave] || ""}
                    onChange={(e) => setEditando((prev) => ({ ...prev, [clave]: e.target.value }))} />
                </div>
              );
            })}
            <div>
              <label htmlFor="paquete-descuento" className="block text-sm font-medium mb-1">Descuento (%)</label>
              <input id="paquete-descuento" type="number" min={1} max={50} step={1} required className={campoCls} value={editando.descuento}
                disabled={descuentoDeLaAgencia} aria-describedby="paquete-descuento-ayuda"
                onChange={(e) => setEditando((prev) => ({ ...prev, descuento: e.target.value }))} />
              <p id="paquete-descuento-ayuda" className="mt-1 text-xs text-gray-600">
                {descuentoDeLaAgencia
                  ? "Lo decide la agencia desde su panel."
                  : precioEditado > 0 && `Por persona: de $${formatARS(precioEditado)} a $${formatARS(precioConDescuento)}`}
              </p>
            </div>
            <fieldset>
              <legend className="text-sm font-medium mb-1">Actividades ({fichas(editando).length})</legend>
              <div className="max-h-56 overflow-y-auto border rounded p-2 space-y-1">
                {elegibles.map((s) => (
                  <label key={s.id} className="flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-1 disabled:opacity-40"
                      disabled={Boolean(editando.companyId) && !editando.servicios.includes(s.id) && fichas(editando).length >= MAX_AGENCIA} checked={editando.servicios.includes(s.id)} onChange={() => alternar(s.id)} />
                    <span>{s.title} <span className="text-gray-500">(${formatARS(s.price || 0)})</span></span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex justify-end gap-2">
              <button type="button" className="px-4 py-2 bg-gray-200 rounded hover:bg-gray-300" onClick={() => setEditando(null)}>Cancelar</button>
              <button type="submit" disabled={guardando}
                className="px-4 py-2 bg-primary-600 text-white rounded hover:bg-primary-700 disabled:opacity-50">
                {guardando ? "Guardando..." : "Guardar"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};

export default Paquetes;
