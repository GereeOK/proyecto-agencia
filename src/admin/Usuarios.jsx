import React, { useState, useEffect } from "react";
import { fetchUsuarios, fetchEmpresas, createCompany, updateUsuarioRol, desactivarUsuario, reactivarUsuario, aprobarSeller } from "../firebase/firestore";
import { confirmar } from "../utils/confirmar";
import { toast } from "sonner";

const ROLES = ["user", "seller", "admin"];
const EMPRESA_NUEVA = "__nueva__";

const rolColor = {
  admin: "bg-red-100 text-red-700",
  seller: "bg-celeste-100 text-celeste-700",
  user: "bg-green-100 text-green-700",
};

const UsuariosTable = () => {
  const [usuarios, setUsuarios] = useState([]);
  const [loading, setLoading] = useState(true);

  const [usuarioEditando, setUsuarioEditando] = useState(null);
  const [rolSeleccionado, setRolSeleccionado] = useState("");
  const [empresas, setEmpresas] = useState([]);
  const [empresaSeleccionada, setEmpresaSeleccionada] = useState("");
  const [nombreEmpresaNueva, setNombreEmpresaNueva] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Filtros
  const [busqueda, setBusqueda] = useState("");
  const [filtroRol, setFiltroRol] = useState("todos");
  const [filtroActivo, setFiltroActivo] = useState("todos");

  useEffect(() => {
    cargarUsuarios();
  }, []);

  const cargarUsuarios = async () => {
    try {
      const [data, empresasData] = await Promise.all([fetchUsuarios(), fetchEmpresas()]);
      setUsuarios(data);
      setEmpresas(empresasData);
    } catch (error) {
      console.error("Error cargando usuarios:", error);
    } finally {
      setLoading(false);
    }
  };

  const abrirModalEditar = (usuario) => {
    setUsuarioEditando(usuario);
    setRolSeleccionado(usuario.role || "user");
    setEmpresaSeleccionada(usuario.companyId || "");
    setNombreEmpresaNueva("");
    setFeedback(null);
  };

  const guardarRol = async () => {
    if (!usuarioEditando) return;
    const esSeller = rolSeleccionado === "seller";
    const creaEmpresa = esSeller && empresaSeleccionada === EMPRESA_NUEVA;
    if (creaEmpresa && !nombreEmpresaNueva.trim()) {
      setFeedback({ tipo: "error", mensaje: "Poné el nombre de la empresa." });
      return;
    }
    setGuardando(true);
    try {
      let companyId = empresaSeleccionada || null;
      if (creaEmpresa) {
        const nueva = await createCompany({ name: nombreEmpresaNueva.trim() });
        setEmpresas(prev => [...prev, nueva]);
        // Si falla el paso siguiente, la empresa ya creada queda elegida y no se duplica al reintentar
        setEmpresaSeleccionada(nueva.id);
        companyId = nueva.id;
      }
      // La empresa solo se toca si queda como seller
      const cambios = { role: rolSeleccionado, ...(esSeller && { companyId }) };
      await updateUsuarioRol(usuarioEditando.uid, cambios.role, cambios.companyId);
      setUsuarios(prev =>
        prev.map(u => u.uid === usuarioEditando.uid ? { ...u, ...cambios } : u)
      );
      setFeedback({ tipo: "ok", mensaje: "Usuario actualizado correctamente." });
      setTimeout(() => setUsuarioEditando(null), 1200);
    } catch (err) {
      console.error("Error actualizando rol:", err);
      setFeedback({ tipo: "error", mensaje: "No se pudo actualizar el usuario." });
    } finally {
      setGuardando(false);
    }
  };

  const handleDesactivar = async (usuario) => {
    if (!(await confirmar(`¿Desactivar la cuenta de ${usuario.email}?`, { detalle: "No va a poder iniciar sesión.", accion: "Desactivar", peligro: true }))) return;
    try {
      await desactivarUsuario(usuario.uid);
      setUsuarios(prev => prev.map(u => u.uid === usuario.uid ? { ...u, activo: false } : u));
    } catch (err) {
      console.error("Error desactivando usuario:", err);
      toast.error("No se pudo desactivar el usuario");
    }
  };

  const handleReactivar = async (usuario) => {
    try {
      await reactivarUsuario(usuario.uid);
      setUsuarios(prev => prev.map(u => u.uid === usuario.uid ? { ...u, activo: true } : u));
    } catch (err) {
      console.error("Error reactivando usuario:", err);
      toast.error("No se pudo reactivar el usuario");
    }
  };

  const handleAprobar = async (usuario) => {
    if (!(await confirmar(`¿Aprobar la agencia de ${usuario.email}?`, { detalle: "Va a poder publicar experiencias, armar paquetes y ver sus reservas.", accion: "Aprobar" }))) return;
    try {
      await aprobarSeller(usuario.uid);
      setUsuarios(prev => prev.map(u => u.uid === usuario.uid ? { ...u, sellerAprobado: true } : u));
    } catch (err) {
      console.error("Error aprobando agencia:", err);
      toast.error("No se pudo aprobar la agencia");
    }
  };

  // Usuarios filtrados
  const usuariosFiltrados = usuarios.filter(u => {
    const texto = busqueda.toLowerCase();
    const matchBusqueda = !texto ||
      (u.fullname || "").toLowerCase().includes(texto) ||
      (u.email || "").toLowerCase().includes(texto);
    const matchRol = filtroRol === "todos" || u.role === filtroRol;
    const matchActivo =
      filtroActivo === "todos" ||
      (filtroActivo === "activo" ? u.activo !== false : u.activo === false);
    return matchBusqueda && matchRol && matchActivo;
  });

  const nombreEmpresa = (id) => empresas.find(e => e.id === id)?.name || id;

  if (loading) return <p className="text-center py-10">Cargando usuarios...</p>;

  return (
    <section className="text-gray-600 body-font">
      <div className="container px-4 py-8 mx-auto">
        <div className="flex flex-col text-center w-full mb-6">
          <h1 className="text-3xl font-semibold text-gray-900 mb-2">Usuarios</h1>
          <p className="text-gray-600 text-base">Listado de usuarios. Podés editar roles, asociar sellers a una empresa o desactivar cuentas.</p>
        </div>

        {/* Barra de filtros */}
        <div className="flex flex-wrap gap-3 mb-6 items-center">
          <input
            type="text"
            placeholder="Buscar por nombre o email..."
            aria-label="Buscar por nombre o email"
            className="border rounded-lg px-3 py-2 text-sm flex-1 min-w-[200px] focus:outline-none focus:ring-2 focus:ring-primary-300"
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
          />
          <select
            className="border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-300"
            aria-label="Filtrar por rol"
            value={filtroRol}
            onChange={e => setFiltroRol(e.target.value)}
          >
            <option value="todos">Todos los roles</option>
            <option value="user">Turista</option>
            <option value="seller">Seller</option>
            <option value="admin">Admin</option>
          </select>
          <select
            className="border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-300"
            aria-label="Filtrar por estado"
            value={filtroActivo}
            onChange={e => setFiltroActivo(e.target.value)}
          >
            <option value="todos">Todos los estados</option>
            <option value="activo">Activos</option>
            <option value="inactivo">Inactivos</option>
          </select>
          <span className="text-sm text-gray-500 whitespace-nowrap">
            {usuariosFiltrados.length} resultado/s
          </span>
          {(busqueda || filtroRol !== "todos" || filtroActivo !== "todos") && (
            <button
              className="text-sm text-primary-600 hover:underline"
              onClick={() => { setBusqueda(""); setFiltroRol("todos"); setFiltroActivo("todos"); }}
            >
              Limpiar filtros
            </button>
          )}
        </div>

        <div className="w-full overflow-x-auto">
          <table className="table-auto w-full text-left">
            <thead>
              <tr>
                <th className="px-4 py-2 bg-gray-100 text-sm font-medium text-gray-900">Nombre</th>
                <th className="px-4 py-2 bg-gray-100 text-sm font-medium text-gray-900">Email</th>
                <th className="px-4 py-2 bg-gray-100 text-sm font-medium text-gray-900">Rol</th>
                <th className="px-4 py-2 bg-gray-100 text-sm font-medium text-gray-900">Empresa</th>
                <th className="px-4 py-2 bg-gray-100 text-sm font-medium text-gray-900">Estado</th>
                <th className="px-4 py-2 bg-gray-100 text-sm font-medium text-gray-900 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {usuariosFiltrados.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-gray-500">
                    No hay usuarios que coincidan con los filtros
                  </td>
                </tr>
              )}
              {usuariosFiltrados.map(({ uid, email, role, activo, fullname, sellerAprobado, companyId }) => (
                <tr key={uid} className={`border-t ${activo === false ? "opacity-50" : ""}`}>
                  <td className="px-4 py-2">{fullname || email?.split("@")[0]}</td>
                  <td className="px-4 py-2">{email}</td>
                  <td className="px-4 py-2">
                    <span className={`px-2 py-1 rounded text-xs font-semibold capitalize ${rolColor[role] || "bg-gray-100 text-gray-600"}`}>
                      {role || "user"}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-sm">
                    {companyId
                      ? nombreEmpresa(companyId)
                      : role === "seller"
                        ? <span className="text-xs text-yellow-700 font-medium">Sin empresa</span>
                        : "—"}
                  </td>
                  <td className="px-4 py-2">
                    {activo === false
                      ? <span className="text-xs text-red-500 font-medium">Inactivo</span>
                      : role === "seller" && sellerAprobado === false
                        ? <span className="text-xs text-yellow-700 font-medium">Pendiente de aprobación</span>
                        : <span className="text-xs text-green-700 font-medium">Activo</span>
                    }
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex justify-center space-x-2">
                      {role === "seller" && sellerAprobado === false && activo !== false && (
                        <button
                          className="bg-primary-600 hover:bg-primary-700 text-white text-sm px-3 py-1 rounded"
                          onClick={() => handleAprobar({ uid, email })}
                        >
                          Aprobar
                        </button>
                      )}
                      <button
                        className="bg-primary-600 hover:bg-primary-700 text-white text-sm px-3 py-1 rounded"
                        onClick={() => abrirModalEditar({ uid, email, role, fullname, companyId })}
                        disabled={activo === false}
                      >
                        Editar
                      </button>
                      {activo === false ? (
                        <button
                          className="bg-primary-600 hover:bg-primary-700 text-white text-sm px-3 py-1 rounded"
                          onClick={() => handleReactivar({ uid, email })}
                        >
                          Reactivar
                        </button>
                      ) : (
                        <button
                          className="bg-red-600 hover:bg-red-700 text-white text-sm px-3 py-1 rounded"
                          onClick={() => handleDesactivar({ uid, email })}
                        >
                          Desactivar
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL EDITAR ROL */}
      {usuarioEditando && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 rounded-lg shadow-xl w-full max-w-sm">
            <h2 className="text-lg font-semibold mb-1">Editar usuario</h2>
            <p className="text-sm text-gray-500 mb-4">{usuarioEditando.email}</p>

            <label htmlFor="usuario-rol" className="block text-sm font-medium mb-2">Rol:</label>
            <select
              id="usuario-rol"
              className="border w-full rounded px-3 py-2 mb-4"
              value={rolSeleccionado}
              onChange={e => setRolSeleccionado(e.target.value)}
            >
              {ROLES.map(r => (
                <option key={r} value={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</option>
              ))}
            </select>

            {rolSeleccionado === "seller" && (
              <>
                <label htmlFor="usuario-empresa" className="block text-sm font-medium mb-2">Empresa:</label>
                <select
                  id="usuario-empresa"
                  className="border w-full rounded px-3 py-2 mb-1"
                  value={empresaSeleccionada}
                  onChange={e => setEmpresaSeleccionada(e.target.value)}
                >
                  <option value="">Sin empresa</option>
                  {empresas.map(e => (
                    <option key={e.id} value={e.id}>{e.name || e.id}</option>
                  ))}
                  <option value={EMPRESA_NUEVA}>+ Crear empresa nueva</option>
                </select>
                {empresaSeleccionada === EMPRESA_NUEVA && (
                  <input
                    type="text"
                    aria-label="Nombre de la empresa nueva"
                    placeholder="Nombre de la empresa"
                    className="border w-full rounded px-3 py-2 mt-2 mb-1"
                    value={nombreEmpresaNueva}
                    onChange={e => setNombreEmpresaNueva(e.target.value)}
                  />
                )}
                <p className="text-xs text-gray-500 mb-4">
                  El seller gestiona las experiencias y ve las reservas de esta empresa.
                </p>
              </>
            )}

            {feedback && (
              <p className={`text-sm mb-3 ${feedback.tipo === "ok" ? "text-green-700" : "text-red-600"}`}>
                {feedback.mensaje}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button className="px-4 py-2 bg-gray-200 rounded hover:bg-gray-300" onClick={() => setUsuarioEditando(null)}>
                Cancelar
              </button>
              <button
                className="px-4 py-2 bg-primary-600 text-white rounded hover:bg-primary-700 disabled:opacity-50"
                onClick={guardarRol}
                disabled={guardando}
              >
                {guardando ? "Guardando..." : "Guardar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default UsuariosTable;
