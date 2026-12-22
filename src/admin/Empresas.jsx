import { useState, useEffect } from "react";
import { toast } from "sonner";
import {
  fetchEmpresas, fetchUsuarios, fetchServicios,
  createCompany, updateCompany, deleteCompany,
} from "../firebase/firestore";
import { confirmar } from "../utils/confirmar";

const thCls = "px-4 py-2 bg-gray-100 text-sm font-medium text-gray-900";
const campoCls = "border w-full rounded px-3 py-2 mb-3 text-sm";

// Los mismos datos que el seller edita desde su perfil
const CAMPOS = [
  { clave: "name", label: "Nombre", type: "text", required: true },
  { clave: "logo", label: "Logo (URL de la imagen)", type: "url" },
  { clave: "telefono", label: "Teléfono", type: "tel" },
  { clave: "social", label: "Sitio web o red social (URL)", type: "url" },
];
const VACIA = { name: "", logo: "", telefono: "", social: "" };

// Empresas (RF-05): el admin las crea, edita y borra. Para asociarles un
// seller, ir a Usuarios.
const Empresas = () => {
  const [empresas, setEmpresas] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [servicios, setServicios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editando, setEditando] = useState(null); // { id?, ...campos }
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    Promise.all([fetchEmpresas(), fetchUsuarios(), fetchServicios()])
      .then(([e, u, s]) => { setEmpresas(e); setUsuarios(u); setServicios(s); })
      .catch((err) => { console.error("Error cargando empresas:", err); toast.error("No se pudieron cargar las empresas"); })
      .finally(() => setLoading(false));
  }, []);

  const sellersDe = (id) => usuarios.filter((u) => u.companyId === id && u.role === "seller");
  const serviciosDe = (id) => servicios.filter((s) => s.companyId === id);

  const guardar = async (e) => {
    e.preventDefault();
    const datos = Object.fromEntries(CAMPOS.map(({ clave }) => [clave, (editando[clave] || "").trim()]));
    if (!datos.name) { toast.error("Poné el nombre de la empresa"); return; }
    setGuardando(true);
    try {
      if (editando.id) {
        await updateCompany(editando.id, datos);
        setEmpresas((prev) => prev.map((x) => (x.id === editando.id ? { ...x, ...datos } : x)));
      } else {
        const nueva = await createCompany(datos);
        setEmpresas((prev) => [...prev, nueva]);
      }
      toast.success("Empresa guardada");
      setEditando(null);
    } catch (err) {
      console.error("Error guardando empresa:", err);
      toast.error("No se pudo guardar la empresa");
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async (empresa) => {
    if (!(await confirmar(`¿Borrar la empresa "${empresa.name || empresa.id}"?`, { detalle: "No se puede deshacer.", accion: "Borrar", peligro: true }))) return;
    try {
      await deleteCompany(empresa.id);
      setEmpresas((prev) => prev.filter((x) => x.id !== empresa.id));
      toast.success("Empresa borrada");
    } catch (err) {
      console.error("Error borrando empresa:", err);
      toast.error("No se pudo borrar la empresa");
    }
  };

  if (loading) return <p className="text-center py-10">Cargando empresas...</p>;

  return (
    <section className="text-gray-600 body-font">
      <div className="container px-4 py-8 mx-auto">
        <div className="flex flex-col text-center w-full mb-6">
          <h1 className="text-3xl font-semibold text-gray-900 mb-2">Empresas</h1>
          <p className="text-gray-600 text-base">Agencias y prestadores. Para asociarles un seller, editá el usuario en Usuarios.</p>
        </div>

        <div className="flex flex-wrap gap-3 mb-6 items-center justify-between">
          <span className="text-sm text-gray-500">{empresas.length} empresa/s</span>
          <button type="button" onClick={() => setEditando(VACIA)}
            className="bg-primary-600 hover:bg-primary-700 text-white text-sm px-4 py-2 rounded-lg transition-colors">
            Nueva empresa
          </button>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="table-auto w-full text-left border">
            <thead>
              <tr>
                <th className={`${thCls} rounded-tl`}>Empresa</th>
                <th className={thCls}>Contacto</th>
                <th className={thCls}>Sellers</th>
                <th className={thCls}>Experiencias</th>
                <th className={`${thCls} rounded-tr text-center`}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {empresas.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-center py-8 text-gray-500">No hay empresas registradas</td>
                </tr>
              )}
              {empresas.map((empresa) => {
                const sellers = sellersDe(empresa.id);
                const cantServicios = serviciosDe(empresa.id).length;
                const enUso = sellers.length > 0 || cantServicios > 0;
                return (
                  <tr key={empresa.id} className="border-t align-top">
                    <td className="px-4 py-2 text-sm">
                      <div className="flex items-center gap-3">
                        {empresa.logo
                          ? <img src={empresa.logo} alt="" className="w-9 h-9 rounded object-cover border" />
                          : <span className="w-9 h-9 rounded bg-gray-100 border" aria-hidden="true" />}
                        <span className="font-medium text-gray-900">{empresa.name || empresa.id}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2 text-sm">
                      {empresa.telefono || "—"}
                      {empresa.social && (
                        <a href={empresa.social} target="_blank" rel="noopener noreferrer"
                          className="block text-xs text-primary-600 hover:underline break-all">{empresa.social}</a>
                      )}
                    </td>
                    <td className="px-4 py-2 text-sm">
                      {sellers.length === 0
                        ? <span className="text-xs text-yellow-700 font-medium">Sin seller</span>
                        : sellers.map((u) => <span key={u.uid} className="block">{u.email}</span>)}
                    </td>
                    <td className="px-4 py-2 text-sm">{cantServicios}</td>
                    <td className="px-4 py-2">
                      <div className="flex justify-center space-x-2">
                        <button type="button" onClick={() => setEditando({ ...VACIA, ...empresa })}
                          className="bg-primary-600 hover:bg-primary-700 text-white text-sm px-3 py-1 rounded">
                          Editar
                        </button>
                        <button type="button" onClick={() => borrar(empresa)} disabled={enUso}
                          title={enUso ? "Tiene sellers o experiencias asociadas: reasignalos antes de borrarla" : undefined}
                          className="bg-red-600 hover:bg-red-700 text-white text-sm px-3 py-1 rounded disabled:opacity-40">
                          Borrar
                        </button>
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
          <form onSubmit={guardar} className="bg-white p-6 rounded-lg shadow-xl w-full max-w-sm">
            <h2 className="text-lg font-semibold mb-4">{editando.id ? "Editar empresa" : "Nueva empresa"}</h2>
            {CAMPOS.map(({ clave, label, type, required }) => (
              <div key={clave}>
                <label htmlFor={`empresa-${clave}`} className="block text-sm font-medium mb-1">{label}</label>
                <input id={`empresa-${clave}`} type={type} required={required} className={campoCls}
                  value={editando[clave] || ""}
                  onChange={(e) => setEditando((prev) => ({ ...prev, [clave]: e.target.value }))} />
              </div>
            ))}
            <div className="flex justify-end gap-2 mt-2">
              <button type="button" className="px-4 py-2 bg-gray-200 rounded hover:bg-gray-300" onClick={() => setEditando(null)}>
                Cancelar
              </button>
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

export default Empresas;
