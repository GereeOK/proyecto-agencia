import React, { useState, useEffect, useRef, lazy, Suspense } from "react";
import { CalendarIcon, CircleCheckIcon, CircleXIcon, ClockIcon, CreditCardIcon, FlagIcon, HourglassIcon, LuggageIcon, MapPinIcon, MessageCircleIcon, SparklesIcon, StarIcon, Trash2Icon, UserIcon } from "lucide-react";
import { toast } from "sonner";
import Navbar from "../components/navbar";
import Footer from "../components/footer";
import { useAuth } from "../context/authContext";
import { useMisReservas } from "../hooks/useMisReservas";
import {
  guardarDatosReserva,
  confirmarReservaPorUsuario,
  cancelarReserva,
  sendMensaje,
  subscribeToMensajes,
  getGrupoFamiliar,
  saveGrupoFamiliar,
  saveResena,
  getResenasByReserva,
  getViajero,
  guardarViajero,
  completarTitular,
} from "../firebase/firestore";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { formatFecha, formatViaje, yaTermino } from "../utils/fechas";
import { useModal } from "../hooks/useModal";
import { datoFaltante } from "../utils/reservas";
import ModalQueja from "../components/ModalQueja";
import i18n from "../i18n";
import { tr, trDato } from "../utils/tr";
import { diaValido } from "../utils/disponibilidad";
import { precioDe, totalDe } from "../utils/paquetes";
import { getLang, useLang } from "../utils/translate";
import { agruparPorViaje } from "../utils/viajes";
import Viaje from "../components/Viaje";
import { confirmar } from "../utils/confirmar";
import DiaYHorario, { useLugares } from "../components/DiaYHorario";

const MapaServicio = lazy(() => import("../components/MapaServicio"));

const formatARS = (n) => Number(n || 0).toLocaleString("es-AR");

const ESTADO_CFG = {
  pendiente:          { cls: "bg-yellow-100 text-yellow-800 border-yellow-200", icon: HourglassIcon, bar: "bg-yellow-400", label: "app.pendiente" },
  confirmada_usuario: { cls: "bg-celeste-100 text-celeste-700 border-celeste-100",       icon: ClockIcon, bar: "bg-celeste-600",   label: "app.esperandoSeller" },
  confirmada:         { cls: "bg-green-100 text-green-700 border-green-200",    icon: CircleCheckIcon, bar: "bg-green-400",  label: "app.confirmada" },
  cancelada:          { cls: "bg-red-100 text-red-700 border-red-200",          icon: CircleXIcon, bar: "bg-red-400",    label: "app.cancelada" },
  pagada:             { cls: "bg-purple-100 text-purple-700 border-purple-200", icon: CreditCardIcon, bar: "bg-purple-400", label: "app.pagada" },
  finalizada:         { cls: "bg-gray-100 text-gray-600 border-gray-200",       icon: FlagIcon, bar: "bg-gray-400",   label: "app.finalizada" },
};

// Qué tiene que hacer el turista en cada reserva, y con qué color se lo decimos
const AVISO = {
  falta:  "text-amber-900 bg-amber-50",
  espera: "text-gray-700 bg-gray-100",
  listo:  "text-green-800 bg-green-50",
};
const FALTANTE = { fecha: "app.faltaDiaActividad", nombre: "app.faltaNombreTitular", dni: "app.faltaDniTitular" };
const avisoDe = (reserva) => {
  const vencida = yaTermino(reserva);
  if (reserva.estado === "pendiente") {
    if (vencida) return [AVISO.falta, "app.fechaYaPasoElegiOtra"];
    return [AVISO.falta, FALTANTE[datoFaltante(reserva)] || "app.datosCompletosFaltaConfirmar"];
  }
  if (reserva.estado === "confirmada_usuario") return [AVISO.espera, vencida ? "app.fechaYaPaso" : "app.esperandoQueElGuiaConfirme"];
  if (reserva.estado === "confirmada") return [AVISO.listo, "app.yaPodesPagarla"];
  return null;
};

const EstadoBadge = ({ estado }) => {
  const cfg = ESTADO_CFG[estado] || { cls: "bg-gray-100 text-gray-600 border-gray-200", icon: null, label: estado || "pendiente" };
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full border ${cfg.cls}`}>
      {cfg.icon && <cfg.icon className="w-3.5 h-3.5" />}{ESTADO_CFG[estado] ? tr(cfg.label) : cfg.label}
    </span>
  );
};

const SkeletonCard = () => (
  <div className="bg-white rounded-2xl shadow-sm overflow-hidden animate-pulse border border-gray-100">
    <div className="h-1.5 bg-gray-200 w-full" />
    <div className="p-5 space-y-3">
      <div className="h-4 bg-gray-200 rounded w-3/4" />
      <div className="h-3 bg-gray-200 rounded w-1/2" />
      <div className="h-3 bg-gray-200 rounded w-full" />
    </div>
  </div>
);

// Los lugares que ya ocupa esta reserva cuentan como libres para ella
const ActividadEditable = ({ servicio, reserva, bloqueado, onCambio }) => {
  const guardado = (reserva.servicios || []).find((s) => s.id === servicio.id);
  const propios = guardado?.fecha === servicio.fecha ? Number(guardado.personas) || 1 : 0;
  const lugares = useLugares(servicio, bloqueado ? "" : servicio.fecha, propios);
  return (
    <DiaYHorario servicio={servicio} viaje={reserva} fecha={servicio.fecha} horario={servicio.horario}
      lugares={lugares} disabled={bloqueado}
      onFecha={(v) => onCambio("fecha", v)} onHorario={(v) => onCambio("horario", v)} />
  );
};

// ─── Mini calendario de eventos ──────────────────────────────────────────────
const CalendarioEventos = ({ servicios, checkin, checkout }) => {
  const eventos = [...servicios]
    .filter(s => s.fecha)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));

  const fmtFecha = (f) => {
    const d = new Date(f + "T12:00:00");
    return {
      dia:  d.getDate(),
      mes:  d.toLocaleString(i18n.language, { month: "short" }).toUpperCase(),
      dow:  d.toLocaleString(i18n.language, { weekday: "short" }),
    };
  };

  if (eventos.length === 0) {
    return (
      <div className="text-center py-12">
        <CalendarIcon className="w-9 h-9 mx-auto mb-3 text-gray-300" />
        <p className="text-sm font-medium text-gray-600">{tr("app.sinFechasAsignadas")}</p>
        <p className="text-xs text-gray-500 mt-1">{tr("app.asignaUnaFechaACadaActividad")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-4">
        {tr("app.nActividades", { count: eventos.length })}
      </p>
      {eventos.map((s, i) => {
        const { dia, mes, dow } = fmtFecha(s.fecha);
        return (
          <div key={i} className="flex items-center gap-4 bg-primary-50 border border-primary-100 rounded-xl p-3">
            <div className="flex-shrink-0 w-12 text-center">
              <p className="text-xs font-semibold text-primary-600">{mes}</p>
              <p className="text-2xl font-bold text-primary-700 leading-none">{dia}</p>
              <p className="text-xs text-primary-600">{dow}</p>
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-gray-900 text-sm truncate">{getLang(s, "title", i18n.language)}</p>
              <div className="flex gap-3 mt-0.5">
                {s.horario && <span className="text-xs text-gray-500 inline-flex items-center gap-1"><ClockIcon className="w-3.5 h-3.5" />{s.horario}</span>}
                {s.ubicacion && <span className="text-xs text-gray-500 inline-flex items-center gap-1 min-w-0"><MapPinIcon className="w-3.5 h-3.5 flex-shrink-0" /><span className="truncate">{s.ubicacion}</span></span>}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

// ─── Tab de consultas (chat) ──────────────────────────────────────────────────
const TabConsultas = ({ reservaId, user }) => {
  const [mensajes, setMensajes] = useState([]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    const unsub = subscribeToMensajes(reservaId, setMensajes);
    return unsub;
  }, [reservaId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [mensajes]);

  const handleEnviar = async (e) => {
    e.preventDefault();
    if (!texto.trim()) return;
    setEnviando(true);
    try {
      await sendMensaje(reservaId, {
        texto: texto.trim(),
        autorId: user.uid,
        autorNombre: user.displayName || user.email?.split("@")[0] || tr("app.tu"),
        autorRol: "usuario",
      });
      setTexto("");
    } catch {
      toast.error(tr("app.noSePudoEnviarElMensaje"));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      {mensajes.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-10">
          <MessageCircleIcon className="w-9 h-9 mx-auto mb-3 text-gray-300" />
          <p className="text-sm font-medium text-gray-600">{tr("app.sinMensajesTodavia")}</p>
          <p className="text-xs text-gray-500 mt-1">{tr("app.hacePreguntasAlSellerSobreTus")}</p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto space-y-3 pb-3 pr-1" style={{ maxHeight: 280 }}>
          {mensajes.map(m => {
            const esPropio = m.autorRol === "usuario";
            const fecha = m.timestamp?.toDate?.();
            return (
              <div key={m.id} className={`flex ${esPropio ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm ${
                  esPropio
                    ? "bg-primary-600 text-white rounded-br-sm"
                    : "bg-gray-100 text-gray-800 rounded-bl-sm"
                }`}>
                  {!esPropio && (
                    <p className="text-xs font-semibold text-primary-600 mb-0.5">{m.autorNombre}</p>
                  )}
                  <p className="leading-snug">{m.texto}</p>
                  {fecha && (
                    <p className={`text-xs mt-1 ${esPropio ? "text-primary-200" : "text-gray-500"}`}>
                      {fecha.toLocaleString(i18n.language, { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" })}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>
      )}

      <form onSubmit={handleEnviar} className="flex gap-2 mt-3 pt-3 border-t border-gray-100">
        <input
          value={texto}
          onChange={e => setTexto(e.target.value)}
          placeholder={tr("app.escribiTuConsulta")}
          aria-label={tr("app.escribiTuConsulta")}
          className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-300"
        />
        <button
          type="submit"
          disabled={enviando || !texto.trim()}
          className="bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-xl text-sm font-semibold disabled:opacity-40 transition-colors"
        >
          {enviando ? "..." : tr("app.enviar")}
        </button>
      </form>
    </div>
  );
};

// ─── Tab de pasajeros ─────────────────────────────────────────────────────────
const TabPasajeros = ({ pasajeros, onChange, bloqueado, userId }) => {
  const [grupoFamiliar, setGrupoFamiliar] = useState([]);
  const [mostrarGrupo, setMostrarGrupo] = useState(false);

  useEffect(() => {
    if (userId) getGrupoFamiliar(userId).then(setGrupoFamiliar);
  }, [userId]);

  const setPasajero = (idx, campo, valor) => {
    const nuevo = pasajeros.map((p, i) => i === idx ? { ...p, [campo]: valor } : p);
    onChange(nuevo);
  };

  const agregarPasajero = () => {
    onChange([...pasajeros, { nombre: "", dni: "", fechaNacimiento: "" }]);
  };

  const quitarPasajero = (idx) => {
    if (pasajeros.length <= 1) return;
    onChange(pasajeros.filter((_, i) => i !== idx));
  };

  const cargarDesdeFamiliar = (miembro) => {
    const yaEsta = pasajeros.some(p => p.dni && p.dni === miembro.dni);
    if (yaEsta) { toast.info(tr("app.yaEnLista", { nombre: miembro.nombre })); return; }
    onChange([...pasajeros, { nombre: miembro.nombre, dni: miembro.dni || "", fechaNacimiento: miembro.fechaNacimiento || "" }]);
    toast.success(tr("app.pasajeroAgregado"), { description: miembro.nombre });
    setMostrarGrupo(false);
  };

  const guardarEnFamiliar = async (pasajero) => {
    if (!userId || !pasajero.nombre) return;
    const yaEsta = grupoFamiliar.some(m => m.dni && m.dni === pasajero.dni);
    if (yaEsta) { toast.info(tr("app.yaEnGrupo", { nombre: pasajero.nombre })); return; }
    const nuevo = { ...pasajero, id: `${Date.now()}`, relacion: "" };
    const nuevos = [...grupoFamiliar, nuevo];
    await saveGrupoFamiliar(userId, nuevos);
    setGrupoFamiliar(nuevos);
    toast.success(tr("app.guardadoEnGrupoFamiliar"), { description: pasajero.nombre });
  };

  const disponiblesEnFamiliar = grupoFamiliar.filter(
    m => !pasajeros.some(p => p.dni && p.dni === m.dni)
  );

  return (
    <div className="space-y-4">
      {/* Cargar del grupo familiar */}
      {!bloqueado && grupoFamiliar.length > 0 && (
        <div>
          <button
            onClick={() => setMostrarGrupo(v => !v)}
            className="flex items-center gap-2 text-sm text-primary-600 font-semibold hover:underline"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0" />
            </svg>
            {tr("app.cargarDelGrupoFamiliar")}
          </button>
          {mostrarGrupo && (
            <div className="mt-2 bg-primary-50 rounded-xl p-3 space-y-1.5">
              {disponiblesEnFamiliar.length === 0 ? (
                <p className="text-xs text-gray-500">{tr("app.todosLosIntegrantesYaEstanEn")}</p>
              ) : (
                disponiblesEnFamiliar.map(m => (
                  <button
                    key={m.id}
                    onClick={() => cargarDesdeFamiliar(m)}
                    className="w-full flex items-center justify-between bg-white rounded-lg px-3 py-2 text-sm hover:bg-primary-100 transition-colors"
                  >
                    <span className="font-medium text-gray-800">{m.nombre}</span>
                    <span className="text-xs text-gray-500">{trDato(m.relacion) || (m.dni ? `DNI ${m.dni}` : "")}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Lista de pasajeros */}
      <div className="space-y-3">
        {pasajeros.map((p, i) => (
          <div key={i} className={`rounded-xl border p-3 ${i === 0 ? "border-primary-200 bg-primary-50/40" : "border-gray-200 bg-gray-50"}`}>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-gray-500">{tr("app.pasajero")} {i + 1}</span>
                {i === 0 && <span className="text-xs bg-primary-100 text-primary-700 px-2 py-0.5 rounded-full">{tr("app.titular")}</span>}
              </div>
              <div className="flex gap-1">
                {!bloqueado && p.nombre && (
                  <button
                    onClick={() => guardarEnFamiliar(p)}
                    title={tr("app.guardarEnGrupoFamiliar")}
                    aria-label={tr("app.guardarEnGrupoFamiliar")}
                    className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-primary-100 text-gray-500 hover:text-primary-600 transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0" />
                    </svg>
                  </button>
                )}
                {!bloqueado && i > 0 && (
                  <button
                    onClick={() => quitarPasajero(i)}
                    aria-label={tr("app.quitarPasajero", { n: i + 1 })}
                    className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-red-50 text-gray-500 hover:text-red-500 transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor={`pasajero-nombre-${i}`} className="block text-xs text-gray-600 mb-0.5">{tr("app.nombreYApellido")}</label>
                <input
                  id={`pasajero-nombre-${i}`}
                  value={p.nombre || ""}
                  onChange={e => setPasajero(i, "nombre", e.target.value)}
                  disabled={bloqueado}
                  placeholder="Juan García"
                  className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-primary-300 outline-none disabled:bg-gray-100 disabled:text-gray-600"
                />
              </div>
              <div>
                <label htmlFor={`pasajero-dni-${i}`} className="block text-xs text-gray-600 mb-0.5">{tr("app.dniPasaporte")}</label>
                <input
                  id={`pasajero-dni-${i}`}
                  value={p.dni || ""}
                  onChange={e => setPasajero(i, "dni", e.target.value)}
                  disabled={bloqueado}
                  placeholder="30.123.456"
                  className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-primary-300 outline-none disabled:bg-gray-100 disabled:text-gray-600"
                />
              </div>
              <div className="col-span-2">
                <label htmlFor={`pasajero-nacimiento-${i}`} className="block text-xs text-gray-600 mb-0.5">{tr("app.fechaDeNacimiento")}</label>
                <input
                  id={`pasajero-nacimiento-${i}`}
                  type="date"
                  value={p.fechaNacimiento || ""}
                  onChange={e => setPasajero(i, "fechaNacimiento", e.target.value)}
                  disabled={bloqueado}
                  className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-primary-300 outline-none disabled:bg-gray-100 disabled:text-gray-600"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {!bloqueado && (
        <button
          onClick={agregarPasajero}
          className="w-full border-2 border-dashed border-gray-200 hover:border-primary-300 text-gray-500 hover:text-primary-600 rounded-xl py-2.5 text-sm font-medium transition-colors"
        >
          {tr("app.agregarPasajero")}
        </button>
      )}
    </div>
  );
};

// ─── MODAL PRINCIPAL ──────────────────────────────────────────────────────────
const ModalDetalleReserva = ({ reserva: inicial, onClose, onGuardada }) => {
  const dialogo = useModal(onClose);
  const { user } = useAuth();
  const [tab, setTab] = useState("detalle");
  const [servicios, setServicios] = useState(inicial.servicios || []);
  const [pasajeros, setPasajeros] = useState(
    inicial.pasajeros?.length
      ? inicial.pasajeros
      : [{ nombre: inicial.fullname || "", dni: "", fechaNacimiento: "" }]
  );
  const lang = useLang();
  const [viajero, setViajero] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

  const [cancelando, setCancelando] = useState(false);
  const [pideCancelar, setPideCancelar] = useState(false);

  const bloqueado = inicial.estado !== "pendiente";

  // El titular se completa con los datos del perfil
  useEffect(() => {
    if (bloqueado || !user?.uid) return;
    getViajero(user.uid).then((datos) => {
      setViajero(datos);
      setPasajeros((prev) => [completarTitular(prev[0], datos), ...prev.slice(1)]);
    }).catch((err) => console.error("Error al traer los datos del viajero:", err));
  }, [bloqueado, user?.uid]);

  // Y al revés: si el perfil no los tiene, quedan los que cargó acá
  const guardarEnPerfil = async () => {
    const { dni = "", fechaNacimiento = "" } = pasajeros[0] || {};
    if (!viajero || viajero.dni || !dni.trim()) return;
    const datos = { dni: dni.trim(), fechaNacimiento };
    try {
      const otras = (await guardarViajero(user.uid, datos)).filter((id) => id !== inicial.id);
      setViajero(datos);
      toast.success(tr("viaje.guardadosEnPerfil"), otras.length > 0
        ? { description: tr("viaje.completamos", { count: otras.length }) } : undefined);
    } catch (err) {
      console.error("Error al guardar los datos en el perfil:", err);
    }
  };

  // Para mostrar, cada servicio viene completado con su ficha del catálogo; en
  // la reserva se guardan solo estos campos.
  const datosAGuardar = () => ({
    servicios: servicios.map((s) => Object.fromEntries(
      ["id", "title", "image", "price", "lat", "lng", "personas", "fecha", "horario"]
        .filter((k) => s[k] !== undefined)
        .map((k) => [k, s[k]])
    )),
    pasajeros,
    total: totalDe({ ...inicial, servicios }),
  });

  const handleCancelar = async () => {
    setCancelando(true);
    try {
      const motivo = "Cancelada por el usuario";
      await cancelarReserva(inicial.id, motivo);
      toast.success(tr("app.reservaCancelada"));
      onGuardada();
    } catch {
      toast.error(tr("app.noSePudoCancelarLaReserva"));
      setCancelando(false);
    }
  };

  const setServicioField = (idx, campo, valor) =>
    setServicios(prev => prev.map((s, i) => i === idx ? { ...s, [campo]: valor } : s));

  const handleGuardar = async () => {
    setGuardando(true);
    try {
      const datos = datosAGuardar();
      await guardarDatosReserva(inicial.id, datos);
      await guardarEnPerfil();
      onGuardada();
      toast.success(tr("app.cambiosGuardados"));
    } catch (err) {
      toast.error(err.sinCupo ? tr("app.sinCupo", { titulo: err.sinCupo.title }) : tr("app.noSePudieronGuardarLosCambios"));
    } finally {
      setGuardando(false);
    }
  };

  const handleConfirmar = async () => {
    const sinFecha = servicios.filter(s => !diaValido(s, inicial, s.fecha));
    if (sinFecha.length > 0) {
      toast.error(tr("app.faltaFecha", { titulos: sinFecha.map(s => s.title).join(", ") }));
      setTab("detalle");
      return;
    }
    if (!pasajeros[0]?.nombre || !pasajeros[0]?.dni) {
      toast.error(tr("app.completaNombreYDniDelTitular"));
      setTab("pasajeros");
      return;
    }
    setConfirmando(true);
    try {
      const datos = datosAGuardar();
      await guardarDatosReserva(inicial.id, datos);
      await guardarEnPerfil();
      await confirmarReservaPorUsuario(inicial.id);
      onGuardada();
      toast.success(tr("app.reservaConfirmadaElSellerVerificaraY"));
    } catch (err) {
      toast.error(err.sinCupo ? tr("app.sinCupo", { titulo: err.sinCupo.title }) : tr("app.errorAlConfirmarLaReserva"));
    } finally {
      setConfirmando(false);
    }
  };

  const TABS = [
    { id: "detalle",    label: tr("app.detalle") },
    { id: "pasajeros",  label: tr("app.pasajeros") },
    { id: "consultas",  label: tr("app.consultas") },
    { id: "calendario", label: tr("app.calendario") },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
      <div
        ref={dialogo} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="reserva-titulo"
        className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col outline-none"
        style={{ maxHeight: "92vh" }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-primary-900 text-white px-6 py-4 rounded-t-2xl flex items-center justify-between flex-shrink-0">
          <div>
            <h2 id="reserva-titulo" className="text-base font-bold">{tr("app.detalleDeReserva")}</h2>
            <p className="text-xs text-gray-400 mt-0.5">{formatViaje(inicial.checkin, inicial.checkout)}</p>
          </div>
          <div className="flex items-center gap-3">
            <EstadoBadge estado={inicial.estado} />
            <button
              onClick={onClose}
              aria-label={tr("app.cerrar")}
              className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/10 text-gray-300 hover:text-white transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-100 flex-shrink-0 bg-white">
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              aria-current={tab === t.id ? "true" : undefined}
              className={`flex-1 py-3 text-xs font-semibold transition-colors ${
                tab === t.id
                  ? "text-primary-600 border-b-2 border-primary-600"
                  : "text-gray-500 hover:text-gray-700"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5">

          {/* ── DETALLE ── */}
          {tab === "detalle" && (
            <div className="space-y-4">
              <div className="bg-gray-50 rounded-xl px-4 py-3 text-sm text-gray-600 flex items-center gap-2">
                <span className="font-semibold text-gray-800 inline-flex items-center gap-1"><UserIcon className="w-4 h-4" />{inicial.fullname}</span>
                <span className="text-gray-300">|</span>
                <span>{inicial.email}</span>
              </div>

              {inicial.paquete && (
                <p className="bg-primary-50 rounded-xl px-4 py-3 text-sm text-primary-900">
                  <strong>{getLang(inicial.paquete, "nombre", lang)}</strong> · {tr("paquetes.descuento", { n: inicial.paquete.descuento })}. {tr("paquetes.siQuitas")}
                </p>
              )}

              {servicios.map((s, idx) => (
                <div key={s.id || idx} className="border border-gray-200 rounded-2xl overflow-hidden">
                  {/* Card servicio */}
                  <div className="flex gap-3 p-4 bg-gray-50 border-b border-gray-100">
                    {s.image && (
                      <img src={s.image} alt={s.title}
                        className="w-20 h-16 object-cover rounded-xl flex-shrink-0"
                        onError={e => { e.target.style.display = "none"; }} />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-gray-900 truncate">{getLang(s, "title", lang)}</p>
                      {s.ubicacion && <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-1"><MapPinIcon className="w-3.5 h-3.5 flex-shrink-0" />{s.ubicacion}</p>}
                      {s.price && (
                        <p className="text-sm font-bold text-primary-600 mt-1">
                          ${formatARS(precioDe(s, { ...inicial, servicios }))} × {s.personas || 1} = ${formatARS(precioDe(s, { ...inicial, servicios }) * (s.personas || 1))}
                        </p>
                      )}
                    </div>
                    {/* Contador personas inline */}
                    {!bloqueado && (
                      <div className="flex items-center border border-gray-200 rounded-xl overflow-hidden h-8 self-center flex-shrink-0">
                        <button aria-label={tr("app.unaPersonaMenos")} onClick={() => setServicioField(idx, "personas", Math.max(1, (s.personas || 1) - 1))}
                          className="px-2 text-gray-500 hover:bg-gray-100 h-full">−</button>
                        <span className="px-2 text-sm font-bold text-gray-900">{s.personas || 1}</span>
                        <button aria-label={tr("app.unaPersonaMas")} onClick={() => setServicioField(idx, "personas", (s.personas || 1) + 1)}
                          className="px-2 text-gray-500 hover:bg-gray-100 h-full">+</button>
                      </div>
                    )}
                  </div>

                  {/* Fecha + horario */}
                  <div className="px-4 py-3">
                    <ActividadEditable servicio={s} reserva={inicial} bloqueado={bloqueado}
                      onCambio={(campo, valor) => setServicioField(idx, campo, valor)} />
                  </div>

                  {/* Contacto guía */}
                  {(inicial.estado === "confirmada" || inicial.estado === "pagada") &&
                    (s.whatsapp || s.emailContacto) && (
                    <div className="px-4 pb-3 flex gap-2 flex-wrap">
                      {s.whatsapp && (
                        <a href={`https://wa.me/${s.whatsapp}?text=Hola%2C+tengo+una+reserva+para+${encodeURIComponent(s.title)}`}
                          target="_blank" rel="noopener noreferrer"
                          className="flex items-center gap-1.5 border border-primary-600 text-primary-700 hover:bg-primary-50 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors">
                          <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
                            <path d="M11.999 2C6.477 2 2 6.484 2 12.017c0 1.987.537 3.84 1.473 5.426L2.05 22l4.646-1.37A9.96 9.96 0 0012 22.034C17.522 22.034 22 17.55 22 12.017 22 6.484 17.522 2 12 2h-.001z"/>
                          </svg>
                          WhatsApp
                        </a>
                      )}
                      {s.emailContacto && (
                        <a href={`mailto:${s.emailContacto}?subject=Reserva%20${encodeURIComponent(s.title)}`}
                          className="flex items-center gap-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors">
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/>
                          </svg>
                          Email
                        </a>
                      )}
                    </div>
                  )}

                  {/* Mapa */}
                  {s.lat && s.lng && (
                    <div className="px-4 pb-4">
                      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">{tr("servicios.puntoEncuentro")}</p>
                      <div style={{ isolation: "isolate" }}>
                        <Suspense fallback={<div className="w-full h-36 bg-gray-100 rounded-xl animate-pulse" />}>
                          <MapaServicio lat={s.lat} lng={s.lng} titulo={s.title} height="144px" />
                        </Suspense>
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {inicial.comentario && (
                <div className="bg-gray-50 border border-gray-100 rounded-xl p-4">
                  <p className="text-xs font-semibold text-gray-500 mb-1">{tr("app.tuComentario")}</p>
                  <p className="text-sm text-gray-700 whitespace-pre-line">{inicial.comentario}</p>
                </div>
              )}

              {inicial.estado === "cancelada" && inicial.motivoCancelacion && (
                <div className="bg-red-50 border border-red-100 rounded-xl p-4">
                  <p className="text-xs font-semibold text-red-600 mb-1">{tr("app.motivoDeCancelacion")}</p>
                  <p className="text-sm text-red-700">{inicial.motivoCancelacion}</p>
                </div>
              )}

              {inicial.estado === "confirmada_usuario" && (
                <div className="bg-celeste-50 border border-celeste-100 rounded-xl p-4 text-sm text-celeste-700">
                  {tr("app.confirmasteTuParteEstamosEsperandoQue")}
                </div>
              )}
            </div>
          )}

          {/* ── PASAJEROS ── */}
          {tab === "pasajeros" && (
            <TabPasajeros
              pasajeros={pasajeros}
              onChange={setPasajeros}
              bloqueado={bloqueado}
              userId={user?.uid}
            />
          )}

          {/* ── CONSULTAS ── */}
          {tab === "consultas" && (
            <TabConsultas reservaId={inicial.id} user={user} />
          )}

          {/* ── CALENDARIO ── */}
          {tab === "calendario" && (
            <CalendarioEventos
              servicios={servicios}
              checkin={inicial.checkin}
              checkout={inicial.checkout}
            />
          )}
        </div>

        {/* Footer */}
        {!bloqueado && pideCancelar && (
          <div className="px-6 pt-4 bg-gray-50 border-t border-gray-100 flex-shrink-0">
            <p className="text-sm text-gray-700 mb-3">{tr("app.cancelarEstaReservaNoSePuede")}</p>
            <div className="flex gap-3">
              <button onClick={() => setPideCancelar(false)}
                className="flex-1 py-2 rounded-xl bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 font-semibold text-sm">
                {tr("app.noVolver")}
              </button>
              <button onClick={handleCancelar} disabled={cancelando}
                className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm disabled:opacity-50">
                {cancelando ? tr("app.cancelando") : tr("app.siCancelar")}
              </button>
            </div>
          </div>
        )}
        {!bloqueado && (
          <div className="px-6 py-4 bg-gray-50 rounded-b-2xl border-t border-gray-100 flex flex-wrap gap-3 flex-shrink-0">
            {!pideCancelar && (
              <button onClick={() => setPideCancelar(true)}
                className="w-full text-red-600 hover:text-red-700 text-sm font-semibold order-last">
                {tr("app.cancelarReserva")}
              </button>
            )}
            <button
              onClick={handleGuardar}
              disabled={guardando}
              className="flex-1 py-2.5 rounded-xl bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 font-semibold text-sm transition-colors disabled:opacity-50"
            >
              {guardando ? tr("app.guardando") : tr("app.guardarCambios")}
            </button>
            <button
              onClick={handleConfirmar}
              disabled={confirmando}
              className="flex-1 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-semibold text-sm transition-colors disabled:opacity-50"
            >
              {confirmando ? tr("app.confirmando") : tr("app.confirmarMiParte")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

// ─── Estrellas clickeables ────────────────────────────────────────────────────
const StarPicker = ({ value, onChange }) => (
  <div className="flex gap-1">
    {[1, 2, 3, 4, 5].map((n) => (
      <button
        key={n}
        type="button"
        onClick={() => onChange(n)}
        className={`transition-colors ${n <= value ? "text-yellow-400" : "text-gray-200 hover:text-yellow-300"}`}
        aria-label={tr("app.nEstrellas", { count: n })}
      >
        <StarIcon className="w-6 h-6" fill="currentColor" />
      </button>
    ))}
  </div>
);

// ─── Modal de reseñas ─────────────────────────────────────────────────────────
const ModalResena = ({ reserva, user, onClose }) => {
  const dialogo = useModal(onClose);
  const [existentes, setExistentes] = useState([]);
  const [ratings, setRatings] = useState({});
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);

  const servicios = reserva.servicios || [];
  const companyId = servicios.find((s) => s.companyId)?.companyId || null;

  const secciones = [
    ...servicios.map((s) => ({
      key:    `exp-${s.id || s.title}`,
      tipo:   "experiencia",
      refId:  s.id || s.title,
      nombre: s.title || tr("app.experiencia"),
    })),
    ...(companyId ? [{
      key:    `emp-${companyId}`,
      tipo:   "empresa",
      refId:  companyId,
      nombre: tr("app.empresaOrganizadora"),
    }] : []),
    {
      key:    "plataforma",
      tipo:   "plataforma",
      refId:  "baires-essence",
      nombre: tr("app.bairesEssencePlataforma"),
    },
  ];

  useEffect(() => {
    getResenasByReserva(reserva.id).then(setExistentes).catch(console.error);
  }, [reserva.id]);

  const yaReseno = (sec) =>
    existentes.some((r) => r.tipo === sec.tipo && r.referenciaId === sec.refId);

  const setRating = (key, field, val) =>
    setRatings((prev) => ({ ...prev, [key]: { ...(prev[key] || {}), [field]: val } }));

  const handleEnviar = async () => {
    const pendientes = secciones.filter(
      (sec) => !yaReseno(sec) && (ratings[sec.key]?.estrellas || 0) > 0
    );
    if (pendientes.length === 0) {
      toast.error(tr("app.asignaAlMenosUnaEstrellaEn"));
      return;
    }
    setEnviando(true);
    try {
      await Promise.all(
        pendientes.map((sec) =>
          saveResena({
            tipo:             sec.tipo,
            referenciaId:     sec.refId,
            referenciaNombre: sec.nombre,
            reservaId:        reserva.id,
            userId:           user?.uid,
            userName:         user?.displayName || user?.email?.split("@")[0] || "Anónimo",
            userEmail:        user?.email || "",
            estrellas:        ratings[sec.key].estrellas,
            texto:            (ratings[sec.key].texto || "").slice(0, 140),
          })
        )
      );
      setEnviado(true);
      toast.success(tr("app.graciasPorTuResena"));
      setTimeout(onClose, 1800);
    } catch (err) {
      console.error("Error guardando reseña:", err);
      toast.error(tr("app.noSePudieronGuardarLasResenas"));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
      <div
        ref={dialogo} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="resena-titulo"
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 flex-shrink-0">
          <div>
            <h2 id="resena-titulo" className="text-lg font-bold text-gray-900">{tr("app.calificaTuExperiencia")}</h2>
            <p className="text-sm text-gray-500">
              {tr("app.reservaDe", { fechas: formatViaje(reserva.checkin, reserva.checkout) })}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label={tr("app.cerrar")}
            className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100">
            <svg className="w-5 h-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
          {enviado ? (
            <div className="text-center py-10">
              <SparklesIcon className="w-12 h-12 mx-auto mb-3 text-yellow-400" />
              <p className="font-bold text-gray-900 text-lg">{tr("app.graciasPorTuOpinion")}</p>
              <p className="text-gray-500 text-sm mt-1">{tr("app.tuResenaAyudaAOtrosViajeros")}</p>
            </div>
          ) : (
            secciones.map((sec) => {
              const done = yaReseno(sec);
              const existing = existentes.find((r) => r.tipo === sec.tipo && r.referenciaId === sec.refId);
              const r = ratings[sec.key] || {};

              return (
                <div key={sec.key} className={`rounded-xl border p-4 ${done ? "bg-gray-50 border-gray-100" : "border-gray-200"}`}>
                  <p className="text-sm font-semibold text-gray-700 mb-2">{sec.nombre}</p>

                  {done ? (
                    <div className="space-y-1">
                      <div className="flex gap-0.5">
                        {[1, 2, 3, 4, 5].map((i) => (
                          <StarIcon key={i} className={`w-5 h-5 ${i <= existing.estrellas ? "text-yellow-400" : "text-gray-200"}`} fill="currentColor" />
                        ))}
                      </div>
                      {existing.texto && (
                        <p className="text-xs text-gray-500 italic">"{existing.texto}"</p>
                      )}
                      <p className="text-xs text-green-700 font-medium">{tr("app.yaCalificasteEsto")}</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <StarPicker
                        value={r.estrellas || 0}
                        onChange={(v) => setRating(sec.key, "estrellas", v)}
                      />
                      <div className="relative">
                        <textarea
                          rows={2}
                          maxLength={140}
                          placeholder={tr("app.contaTuExperienciaOpcional")}
                          aria-label={`${sec.nombre}: ${tr("app.contaTuExperienciaOpcional")}`}
                          value={r.texto || ""}
                          onChange={(e) => setRating(sec.key, "texto", e.target.value)}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none focus:border-primary-400 transition-colors resize-none"
                        />
                        <span className="absolute bottom-2 right-3 text-xs text-gray-500">
                          {(r.texto || "").length}/140
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer fijo fuera del scroll */}
        {!enviado && (
          <div className="px-6 py-4 border-t border-gray-100 flex-shrink-0">
            <button
              type="button"
              onClick={handleEnviar}
              disabled={enviando}
              className="w-full bg-primary-600 hover:bg-primary-700 text-white font-bold py-3 rounded-xl text-sm disabled:opacity-50 transition-colors"
            >
              {enviando ? tr("app.enviando") : tr("app.enviarResenas")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

// ─── PÁGINA PRINCIPAL ─────────────────────────────────────────────────────────
const MisReservas = () => {
  const { user } = useAuth();
  const { reservas, loading, error, handleDelete } = useMisReservas();
  const [idAbierta, setIdAbierta] = useState(null);
  const reservaAbierta = reservas.find((r) => r.id === idAbierta);
  const [reservaParaResena, setReservaParaResena] = useState(null);
  const [quejaAbierta, setQuejaAbierta] = useState(false);
  const navigate = useNavigate();
  const lang = useLang();
  const { viajes, sueltas } = agruparPorViaje(reservas);
  const porVenir = viajes.filter((v) => !yaTermino(v));
  const anteriores = viajes.filter(yaTermino).reverse();
  const [searchParams, setSearchParams] = useSearchParams();
  const idPedido = searchParams.get("reserva");

  // Desde la pantalla posterior a la reserva se llega con ?reserva=ID: se abre
  // directo y se limpia la URL para que no se vuelva a abrir al recargar.
  useEffect(() => {
    if (!idPedido || loading) return;
    setIdAbierta(idPedido);
    setSearchParams({}, { replace: true });
  }, [idPedido, loading, setSearchParams]);

  const borrar = async (id) => {
    const ok = await confirmar(tr("app.eliminarEstaReserva"), {
      detalle: tr("app.estaAccionNoSePuedeDeshacer"), accion: tr("app.eliminar"), peligro: true,
    });
    if (ok) handleDelete(id);
  };

  const tarjeta = (reserva) => {
    const total = totalDe(reserva);
    const barColor = ESTADO_CFG[reserva.estado]?.bar || "bg-yellow-400";
    const aviso = avisoDe(reserva);
    const pendiente = reserva.estado === "pendiente";

    return (
      <div key={reserva.id} className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
        <div className={`h-1.5 w-full ${barColor}`} />
        <div className="p-5">
          <div className="flex items-start justify-between mb-3">
            <div>
              <p className="font-bold text-gray-900">{formatViaje(reserva.checkin, reserva.checkout)}</p>
              <p className="text-xs text-gray-500 mt-0.5">{reserva.email}</p>
            </div>
            <EstadoBadge estado={reserva.estado} />
          </div>

          <div className="flex gap-2 mb-4 flex-wrap">
            {(reserva.servicios || []).map((s, i) => (
              <div key={i} className="flex items-center gap-1.5 bg-gray-50 rounded-lg px-2 py-1">
                {s.image && (
                  <img src={s.image} alt="" className="w-6 h-6 rounded object-cover"
                    onError={e => { e.target.style.display = "none"; }} />
                )}
                <span className="text-xs text-gray-700 font-medium">{getLang(s, "title", lang) || tr("app.experiencia")}</span>
                <span className="text-xs text-gray-500">× {s.personas || reserva.personas || 1}</span>
                {s.fecha && <span className="text-xs text-primary-600 font-medium">{formatFecha(s.fecha)}</span>}
              </div>
            ))}
          </div>

          {total > 0 && (
            <p className="text-sm font-bold text-primary-600 mb-4">{tr("app.totalMonto", { monto: formatARS(total) })}</p>
          )}

          {aviso && <p className={`mb-4 text-sm rounded-lg px-3 py-2 ${aviso[0]}`}>{tr(aviso[1])}</p>}

          <div className="flex gap-2">
            <button
              onClick={() => setIdAbierta(reserva.id)}
              className={`flex-1 text-sm font-semibold py-2 rounded-xl border transition-colors ${pendiente
                ? "bg-primary-600 hover:bg-primary-700 border-primary-600 text-white"
                : "bg-white hover:bg-gray-50 border-gray-300 text-gray-800"}`}
            >
              {!pendiente || yaTermino(reserva) ? tr("app.verDetalle")
                : tr(datoFaltante(reserva) ? "app.completarDatos" : "viaje.revisar")}
            </button>
            {reserva.estado === "confirmada" && (
              <button
                onClick={() => navigate("/pagar", { state: { reserva } })}
                className="flex-1 bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold py-2 rounded-xl transition-colors"
              >
                {tr("app.pagar")}
              </button>
            )}
            {reserva.estado === "finalizada" && reserva.puedeResenar && (
              <button
                onClick={() => setReservaParaResena(reserva)}
                className="px-4 py-2 bg-yellow-50 hover:bg-yellow-100 text-yellow-700 rounded-xl text-sm font-semibold transition-colors"
                title={tr("app.dejarResena")}
                aria-label={tr("app.dejarResena")}
              >
                <StarIcon className="w-4 h-4" />
              </button>
            )}
            {reserva.estado === "cancelada" && (
              <button
                onClick={() => borrar(reserva.id)}
                aria-label={tr("app.eliminar")}
                className="px-4 py-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl text-sm font-semibold"
              >
                <Trash2Icon className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  // El próximo viaje arranca abierto
  const tarjetaViaje = (viaje, i) => (
    <Viaje key={viaje.id} viaje={viaje} abierto={i === 0} onAbrirReserva={(r) => setIdAbierta(r.id)}>
      {viaje.reservas.map(tarjeta)}
    </Viaje>
  );

  return (
    <div className="flex flex-col min-h-screen bg-gray-50">
      <Navbar />

      <div className="bg-primary-900 text-white py-10 px-4 text-center">
        <h1 className="text-3xl font-bold mb-1">{tr("app.misReservas")}</h1>
        <p className="text-gray-400 text-sm mt-1">{tr("app.revisaElEstadoCargaPasajerosY")}</p>
        <button type="button" onClick={() => setQuejaAbierta(true)}
          className="mt-3 text-sm text-gray-300 underline hover:text-white">
          {tr("app.tuvisteUnProblemaEnviaUnaQueja")}
        </button>
      </div>

      <main className="flex-grow container mx-auto px-4 py-8 max-w-5xl">
        {loading ? (
          <div className="grid gap-5 md:grid-cols-2">
            {[1,2,3,4].map(i => <SkeletonCard key={i} />)}
          </div>
        ) : error ? (
          <div className="text-center py-20"><p className="text-red-500">{error}</p></div>
        ) : reservas.length === 0 ? (
          <div className="text-center py-20">
            <LuggageIcon className="w-12 h-12 mx-auto mb-4 text-gray-300" />
            <p className="text-gray-600 text-lg font-medium mb-2">{tr("app.noHayReservasTodavia")}</p>
            <p className="text-gray-500 text-sm mb-6">{tr("app.exploraNuestrasExperienciasYArmaTu")}</p>
            <Link to="/servicios" className="bg-primary-600 hover:bg-primary-700 text-white font-semibold px-6 py-3 rounded-xl transition-colors">
              {tr("app.verExperiencias")}
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {porVenir.map(tarjetaViaje)}
            {anteriores.length > 0 && <h2 className="pt-3 text-lg font-bold text-gray-900">{tr("viaje.anteriores")}</h2>}
            {anteriores.map((viaje) => tarjetaViaje(viaje))}
            {sueltas.length > 0 && (
              <section>
                <h2 className="mb-3 text-lg font-bold text-gray-900">{tr("viaje.canceladas")}</h2>
                <div className="grid gap-5 md:grid-cols-2">{sueltas.map(tarjeta)}</div>
              </section>
            )}
          </div>
        )}
      </main>

      <Footer />

      {reservaAbierta && (
        <ModalDetalleReserva
          reserva={reservaAbierta}
          key={reservaAbierta.id}
          onClose={() => setIdAbierta(null)}
          onGuardada={() => setIdAbierta(null)}
        />
      )}

      {quejaAbierta && (
        <ModalQueja user={user} reservas={reservas} onClose={() => setQuejaAbierta(false)} />
      )}

      {reservaParaResena && (
        <ModalResena
          reserva={reservaParaResena}
          user={user}
          onClose={() => setReservaParaResena(null)}
        />
      )}
    </div>
  );
};

export default MisReservas;
