import React, { useState, useEffect } from "react";
import { XIcon } from "lucide-react";
import {
  fetchReservas,
  deleteReserva,
  updateReserva,
  fetchServicios,
  cambiarEstadoReserva,
} from "../firebase/firestore";
import { precioDe, totalDe } from "../utils/paquetes";
import { useModal } from "../hooks/useModal";
import { toast } from "sonner";

const exportCSV = (rows, filename) => {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const csv = [
    headers.join(","),
    ...rows.map(row =>
      headers.map(h => `"${String(row[h] ?? "").replace(/"/g, '""')}"`).join(",")
    ),
  ].join("\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

// Mismo criterio que "Mis reservas": sin lista cargada, el único pasajero es el titular.
const pasajerosDe = (reserva) =>
  reserva.pasajeros?.length
    ? reserva.pasajeros
    : [{ nombre: reserva.fullname || "", dni: "", fechaNacimiento: "" }];

const Modal = ({ titulo, children, onClose }) => {
  const dialogo = useModal(onClose);
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div ref={dialogo} tabIndex={-1} role="dialog" aria-modal="true" aria-label={titulo}
        className="bg-white p-6 rounded-lg shadow-xl w-full max-w-lg relative max-h-[90vh] overflow-y-auto outline-none">
        <button className="absolute top-2 right-3" onClick={onClose} aria-label="Cerrar"><XIcon className="w-5 h-5" /></button>
        {children}
      </div>
    </div>
  );
};

const EstadoBadge = ({ estado }) => {
  const colores = {
    pendiente:          "bg-yellow-100 text-yellow-800",
    confirmada_usuario: "bg-celeste-100 text-celeste-700",
    confirmada:         "bg-green-100 text-green-700",
    cancelada:          "bg-red-100 text-red-700",
    pagada:             "bg-purple-100 text-purple-700",
    finalizada:         "bg-gray-100 text-gray-600",
  };
  const labels = {
    pendiente:          "Pendiente",
    confirmada_usuario: "Esp. seller",
    confirmada:         "Confirmada",
    cancelada:          "Cancelada",
    pagada:             "Pagada",
    finalizada:         "Finalizada",
  };
  return (
    <span className={`px-2 py-1 rounded text-xs font-semibold ${colores[estado] || "bg-gray-100 text-gray-600"}`}>
      {labels[estado] || estado || "pendiente"}
    </span>
  );
};

const ReservasAdmin = () => {
  const [reservas, setReservas] = useState([]);
  const [servicios, setServicios] = useState([]);
  const [loading, setLoading] = useState(true);

  const [reservaEditando, setReservaEditando] = useState(null);
  const [reservaEliminando, setReservaEliminando] = useState(null);

  // Filtros
  const [filtroEstado, setFiltroEstado] = useState("todos");
  const [busqueda, setBusqueda] = useState("");
  const [filtroDesde, setFiltroDesde] = useState("");
  const [filtroHasta, setFiltroHasta] = useState("");

  useEffect(() => {
    const cargar = async () => {
      try {
        const [r, s] = await Promise.all([fetchReservas(), fetchServicios()]);
        setReservas(r);
        setServicios(s);
      } catch (error) {
        console.error("Error cargando datos:", error);
      } finally {
        setLoading(false);
      }
    };
    cargar();
  }, []);

  const getServiciosNombres = (serviciosArray = []) => {
    if (!Array.isArray(serviciosArray)) return "—";
    return serviciosArray.map(s => s?.title || "Desconocido").join(", ");
  };

  // Filtrado combinado
  const reservasFiltradas = reservas.filter(r => {
    const estado = r.estado || "pendiente";
    const matchEstado = filtroEstado === "todos" || estado === filtroEstado;
    const texto = busqueda.toLowerCase();
    const matchBusqueda = !texto ||
      (r.fullname || "").toLowerCase().includes(texto) ||
      (r.email || "").toLowerCase().includes(texto);
    const matchDesde = !filtroDesde || (r.checkin || "") >= filtroDesde;
    const matchHasta = !filtroHasta || (r.checkin || "") <= filtroHasta;
    return matchEstado && matchBusqueda && matchDesde && matchHasta;
  });

  const hayFiltros = filtroEstado !== "todos" || busqueda || filtroDesde || filtroHasta;

  const limpiarFiltros = () => {
    setFiltroEstado("todos");
    setBusqueda("");
    setFiltroDesde("");
    setFiltroHasta("");
  };

  const handleExport = () => {
    const rows = reservasFiltradas.map(r => ({
      Nombre: r.fullname || "",
      Email: r.email || "",
      "Check-in": r.checkin || "",
      "Check-out": r.checkout || "",
      Estado: r.estado || "pendiente",
      Servicios: (r.servicios || []).map(s => s.title).join(" | "),
      Pasajeros: pasajerosDe(r).map(p => [p.nombre, p.dni].filter(Boolean).join(" ")).join(" | "),
      "Monto estimado ($)": totalDe(r),
      "Nota interna": r.notaInterna || "",
    }));
    exportCSV(rows, `reservas_${new Date().toISOString().split("T")[0]}.csv`);
  };

  const setPasajeros = (pasajeros) => setReservaEditando(prev => ({ ...prev, pasajeros }));

  const guardarEdicion = async () => {
    // Las filas que quedaron vacías no se guardan
    const pasajeros = reservaEditando.pasajeros.filter(p => (p.nombre || "").trim() || (p.dni || "").trim());
    if (pasajeros.length === 0) { toast.error("La reserva necesita al menos un pasajero"); return; }
    // "total" y "companyIds" salen de los servicios que quedaron: si no, el
    // seller de un servicio agregado no vería la reserva (ver firestore.rules).
    const items = reservaEditando.servicios || [];
    const reserva = {
      ...reservaEditando,
      pasajeros,
      total: totalDe(reservaEditando),
      companyIds: [...new Set(
        items.map(s => servicios.find(x => x.id === s.id)?.companyId).filter(Boolean)
      )],
    };
    try {
      await updateReserva(reserva);
      setReservas(prev => prev.map(r => r.id === reserva.id ? reserva : r));
      setReservaEditando(null);
    } catch (error) {
      console.error("Error actualizando reserva:", error);
      toast.error("No se pudo actualizar la reserva");
    }
  };

  const handleCambiarEstado = async (reservaId, nuevoEstado) => {
    try {
      await cambiarEstadoReserva(reservaId, nuevoEstado);
      setReservas(prev => prev.map(r => r.id === reservaId ? { ...r, estado: nuevoEstado } : r));
    } catch (error) {
      console.error("Error cambiando estado:", error);
      toast.error("No se pudo cambiar el estado de la reserva");
    }
  };

  const confirmarEliminacion = async () => {
    try {
      await deleteReserva(reservaEliminando.id);
      setReservas(prev => prev.filter(r => r.id !== reservaEliminando.id));
      setReservaEliminando(null);
    } catch (error) {
      console.error("Error eliminando reserva:", error);
      toast.error("No se pudo eliminar la reserva");
    }
  };

  if (loading) return <p className="text-center py-10">Cargando reservas...</p>;

  return (
    <section className="text-gray-600 body-font">
      <div className="container px-4 py-8 mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-6 gap-4">
          <div>
            <h1 className="text-3xl font-semibold text-gray-900">Reservas</h1>
            <p className="text-gray-500 text-sm mt-1">Listado de reservas registradas.</p>
          </div>
          <button
            onClick={handleExport}
            className="flex items-center gap-1.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors self-start sm:self-auto"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Exportar CSV
          </button>
        </div>

        {/* Filtros */}
        <div className="flex flex-wrap gap-3 mb-6 items-center">
          <input
            type="text"
            placeholder="Buscar por nombre o email..."
            aria-label="Buscar por nombre o email"
            className="border rounded-lg px-3 py-2 text-sm flex-1 min-w-[180px] focus:outline-none focus:ring-2 focus:ring-primary-300"
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
          />
          <select
            className="border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-300"
            aria-label="Filtrar por estado"
            value={filtroEstado}
            onChange={e => setFiltroEstado(e.target.value)}
          >
            <option value="todos">Todos los estados</option>
            <option value="pendiente">Pendiente</option>
            <option value="confirmada_usuario">Esp. seller</option>
            <option value="confirmada">Confirmada</option>
            <option value="pagada">Pagada</option>
            <option value="finalizada">Finalizada</option>
            <option value="cancelada">Cancelada</option>
          </select>
          <div className="flex items-center gap-2">
            <label htmlFor="reservas-desde" className="text-sm text-gray-600 whitespace-nowrap">Check-in desde:</label>
            <input
              id="reservas-desde"
              type="date"
              className="border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-300"
              value={filtroDesde}
              onChange={e => setFiltroDesde(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="reservas-hasta" className="text-sm text-gray-600 whitespace-nowrap">hasta:</label>
            <input
              id="reservas-hasta"
              type="date"
              className="border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-300"
              value={filtroHasta}
              onChange={e => setFiltroHasta(e.target.value)}
            />
          </div>
          <span className="text-sm text-gray-500 whitespace-nowrap">
            {reservasFiltradas.length} resultado/s
          </span>
          {hayFiltros && (
            <button className="text-sm text-primary-600 hover:underline" onClick={limpiarFiltros}>
              Limpiar filtros
            </button>
          )}
        </div>

        <div className="w-full overflow-x-auto">
          <table className="table-auto w-full text-left border">
            <thead>
              <tr>
                <th className="px-4 py-2 bg-gray-100">Nombre</th>
                <th className="px-4 py-2 bg-gray-100">Email</th>
                <th className="px-4 py-2 bg-gray-100">Check-in</th>
                <th className="px-4 py-2 bg-gray-100">Check-out</th>
                <th className="px-4 py-2 bg-gray-100">Servicios</th>
                <th className="px-4 py-2 bg-gray-100">Pasajeros</th>
                <th className="px-4 py-2 bg-gray-100">Estado</th>
                <th className="px-4 py-2 bg-gray-100 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {reservasFiltradas.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-center py-8 text-gray-500">
                    No hay reservas que coincidan con los filtros
                  </td>
                </tr>
              )}
              {reservasFiltradas.map(res => (
                <tr key={res.id} className="border-t">
                  <td className="px-4 py-2">{res.fullname}</td>
                  <td className="px-4 py-2">{res.email}</td>
                  <td className="px-4 py-2">{res.checkin}</td>
                  <td className="px-4 py-2">{res.checkout}</td>
                  <td className="px-4 py-2">{getServiciosNombres(res.servicios)}</td>
                  <td className="px-4 py-2 text-sm">
                    <span className="font-semibold">{pasajerosDe(res).length}</span>
                    {pasajerosDe(res).map((p, i) => (
                      <span key={i} className="block text-xs text-gray-500">{p.nombre || "Sin nombre"}</span>
                    ))}
                  </td>
                  <td className="px-4 py-2"><EstadoBadge estado={res.estado} /></td>
                  <td className="px-4 py-2">
                    <div className="flex justify-center flex-wrap gap-1">
                      <select
                        aria-label={`Estado de la reserva de ${res.fullname || res.email}`}
                        value={res.estado || "pendiente"}
                        onChange={(e) => handleCambiarEstado(res.id, e.target.value)}
                        className="border rounded px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-primary-300 bg-white"
                      >
                        <option value="pendiente">Pendiente</option>
                        <option value="confirmada_usuario">Esp. seller</option>
                        <option value="confirmada">Confirmada</option>
                        <option value="pagada">Pagada</option>
                        <option value="finalizada">Finalizada</option>
                        <option value="cancelada">Cancelada</option>
                      </select>
                      <button className="bg-primary-600 hover:bg-primary-700 text-white px-2 py-1 rounded text-xs"
                        onClick={() => setReservaEditando({ ...res, pasajeros: pasajerosDe(res) })}>
                        Editar
                      </button>
                      <button className="bg-red-600 hover:bg-red-700 text-white px-2 py-1 rounded text-xs"
                        onClick={() => setReservaEliminando(res)}>
                        Eliminar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL EDITAR */}
      {reservaEditando && (
        <Modal titulo="Editar reserva" onClose={() => setReservaEditando(null)}>
          <h2 className="text-xl font-semibold mb-4">Editar Reserva</h2>

          <label htmlFor="reserva-nombre" className="block mb-2">Nombre</label>
          <input id="reserva-nombre" type="text" className="border w-full p-2 mb-3 rounded" value={reservaEditando.fullname}
            onChange={e => setReservaEditando({ ...reservaEditando, fullname: e.target.value })} />

          {reservaEditando.comentario && (
            <p className="text-sm text-gray-700 bg-gray-50 rounded p-2 mb-3 whitespace-pre-line">
              <span className="font-semibold">Comentario del turista:</span> {reservaEditando.comentario}
            </p>
          )}

          <label htmlFor="reserva-nota" className="block mb-2">Nota interna (la ven los admins y el seller)</label>
          <textarea id="reserva-nota" className="border w-full p-2 mb-3 rounded text-sm" rows={2}
            placeholder="Ej: El cliente solicitó horario especial..."
            value={reservaEditando.notaInterna || ""}
            onChange={e => setReservaEditando({ ...reservaEditando, notaInterna: e.target.value })} />

          <p className="mb-2">Pasajeros ({reservaEditando.pasajeros.length})</p>
          {reservaEditando.pasajeros.map((p, i) => (
            <div key={i} className="flex flex-wrap gap-2 items-center bg-gray-100 p-2 mb-2 rounded">
              {[
                { campo: "nombre", label: "Nombre", type: "text", cls: "flex-1 min-w-[140px]" },
                { campo: "dni", label: "DNI o pasaporte", type: "text", cls: "w-32" },
                { campo: "fechaNacimiento", label: "Fecha de nacimiento", type: "text", cls: "w-36" },
              ].map(({ campo, label, type, cls }) => (
                <input key={campo} type={type} placeholder={label}
                  aria-label={`${label} del pasajero ${i + 1}`}
                  className={`border rounded px-2 py-1 text-sm ${cls}`}
                  value={p[campo] || ""}
                  onChange={e => setPasajeros(reservaEditando.pasajeros.map((x, j) => j === i ? { ...x, [campo]: e.target.value } : x))} />
              ))}
              <button type="button" className="text-red-600 hover:text-red-800 text-sm disabled:opacity-40"
                disabled={reservaEditando.pasajeros.length <= 1}
                onClick={() => setPasajeros(reservaEditando.pasajeros.filter((_, j) => j !== i))}>
                Quitar
              </button>
            </div>
          ))}
          <button type="button" className="text-primary-600 hover:underline text-sm mb-1"
            onClick={() => setPasajeros([...reservaEditando.pasajeros, { nombre: "", dni: "", fechaNacimiento: "" }])}>
            + Agregar pasajero
          </button>
          <p className="text-xs text-gray-500 mb-4">
            La lista de pasajeros no cambia el precio: el cobro sale de la cantidad de personas de cada servicio.
          </p>

          <p className="mb-2">Servicios actuales</p>
          {(!reservaEditando.servicios || reservaEditando.servicios.length === 0) && (
            <p className="text-gray-500 mb-3 text-sm">No hay servicios asociados.</p>
          )}
          {reservaEditando.servicios?.map(serv => {
            const personas = serv.personas || reservaEditando.personas || 1;
            const setPersonas = (n) => setReservaEditando({
              ...reservaEditando,
              servicios: reservaEditando.servicios.map(s => s.id === serv.id ? { ...s, personas: Math.max(1, n) } : s),
            });
            return (
              <div key={serv.id} className="flex flex-wrap justify-between items-center gap-2 bg-gray-100 p-2 mb-2 rounded">
                <span className="flex-1 min-w-[140px]">{serv.title}</span>
                <div className="flex items-center gap-1 text-sm">
                  <button type="button" className="w-7 h-7 border rounded bg-white disabled:opacity-40"
                    aria-label={`Quitar una persona de ${serv.title}`}
                    disabled={personas <= 1} onClick={() => setPersonas(personas - 1)}>−</button>
                  <span className="w-16 text-center">{personas} pers.</span>
                  <button type="button" className="w-7 h-7 border rounded bg-white"
                    aria-label={`Sumar una persona a ${serv.title}`}
                    onClick={() => setPersonas(personas + 1)}>+</button>
                </div>
                <span className="text-sm text-gray-600 w-24 text-right">
                  ${(precioDe(serv, reservaEditando) * personas).toLocaleString("es-AR")}
                </span>
                <button className="text-red-600 hover:text-red-800 text-sm"
                  onClick={() => setReservaEditando({ ...reservaEditando, servicios: reservaEditando.servicios.filter(s => s.id !== serv.id) })}>
                  Eliminar
                </button>
              </div>
            );
          })}
          <p className="text-xs text-gray-500 mb-1">
            Cambiar personas o servicios recalcula el total y los lugares ocupados de ese día.
          </p>
          {["pagada", "finalizada"].includes(reservaEditando.estado) && (
            <p className="text-xs text-red-600 font-medium mb-1">
              Esta reserva ya está pagada: el cambio no modifica lo que se cobró.
            </p>
          )}

          <label htmlFor="reserva-agregar" className="block mt-4 mb-2">Agregar servicios</label>
          <select id="reserva-agregar" className="border w-full p-2 mb-4 rounded"
            onChange={e => {
              const id = e.target.value;
              if (!id) return;
              const serv = servicios.find(s => s.id === id);
              if (!serv || reservaEditando.servicios?.some(ex => ex.id === id)) return;
              setReservaEditando({ ...reservaEditando, servicios: [...(reservaEditando.servicios || []), { ...serv, personas: 1 }] });
            }}>
            <option value="">Seleccionar servicio…</option>
            {servicios.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}
          </select>

          <button onClick={guardarEdicion} className="bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded">
            Guardar Cambios
          </button>
        </Modal>
      )}

      {/* MODAL ELIMINAR */}
      {reservaEliminando && (
        <Modal titulo="Eliminar reserva" onClose={() => setReservaEliminando(null)}>
          <h2 className="text-xl font-semibold mb-4 text-center">¿Eliminar esta reserva?</h2>
          <div className="bg-gray-100 p-4 rounded mb-4 text-sm">
            <p><strong>Nombre:</strong> {reservaEliminando.fullname}</p>
            <p><strong>Email:</strong> {reservaEliminando.email}</p>
            <p><strong>Check-in:</strong> {reservaEliminando.checkin}</p>
            <p><strong>Check-out:</strong> {reservaEliminando.checkout}</p>
            <p className="mt-2"><strong>Servicios:</strong></p>
            {Array.isArray(reservaEliminando.servicios) && reservaEliminando.servicios.length > 0 ? (
              <ul className="list-disc ml-5">
                {reservaEliminando.servicios.map(serv => <li key={serv.id}>{serv.title}</li>)}
              </ul>
            ) : (
              <p className="text-gray-500">Sin servicios asociados.</p>
            )}
          </div>
          <p className="text-center mb-4 text-red-600 font-medium">Esta acción no se puede deshacer.</p>
          <div className="flex justify-center space-x-4">
            <button onClick={confirmarEliminacion} className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded">
              Sí, eliminar
            </button>
            <button onClick={() => setReservaEliminando(null)} className="bg-gray-400 hover:bg-gray-500 text-white px-4 py-2 rounded">
              Cancelar
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
};

export default ReservasAdmin;
