import React, { useEffect, useState, lazy, Suspense, useRef, useCallback } from "react";
import { CalendarIcon, ChevronRightIcon, CircleCheckIcon, CircleXIcon, ClipboardListIcon, ClockIcon, CreditCardIcon, DownloadIcon, DramaIcon, FlagIcon, HourglassIcon, MessageCircleIcon, StoreIcon, TargetIcon, Trash2Icon, UserIcon } from "lucide-react";
import { Calendar, dateFnsLocalizer } from "react-big-calendar";
import { format, parse, startOfWeek, getDay } from "date-fns";
import { es } from "date-fns/locale";
import "react-big-calendar/lib/css/react-big-calendar.css";
import { toast } from "sonner";
import { useAuth } from "../context/authContext";
import {
  fetchServiciosByCompany,
  createServicio,
  updateServicio,
  deleteServicio,
  cambiarEstadoReserva,
  guardarNotaInterna,
  sendMensaje,
  subscribeToMensajes,
  confirmarReservaPorSeller,
  cancelarReserva,
  createTestCompany,
} from "../firebase/firestore";
import {
  getFirestore,
  collection,
  query,
  where,
  onSnapshot,
} from "firebase/firestore";
import { app } from "../firebase/config";
import { Timestamp } from "firebase/firestore";
import Navbar from "../components/navbar";
import Footer from "../components/footer";
import { translateServicio } from "../utils/translate";
import EditorGaleria from "../components/EditorGaleria";
import Paquetes from "../admin/Paquetes";
import { getGaleria, getCreditosPorUrl, normalizarGaleria } from "../utils/galeria";
import { isoDe } from "../utils/disponibilidad";
import { precioDe } from "../utils/paquetes";
import { confirmar } from "../utils/confirmar";
import { useModal } from "../hooks/useModal";

const db = getFirestore(app);
const MapaServicio = lazy(() => import("../components/MapaServicio"));

const locales = { es };
const localizer = dateFnsLocalizer({ format, parse, startOfWeek, getDay, locales });

const formatARS = (n) => Number(n || 0).toLocaleString("es-AR");
const CATEGORIAS = ["Tours", "Gastronomia", "Traslados", "Experiencias"];

const ESTADO_CFG = {
  pendiente:          { cls: "bg-yellow-100 text-yellow-700", label: "Pendiente", icon: HourglassIcon },
  confirmada_usuario: { cls: "bg-celeste-100 text-celeste-700",    label: "Esp. confirmación", icon: UserIcon },
  confirmada:         { cls: "bg-green-100 text-green-700",  label: "Confirmada", icon: CircleCheckIcon },
  cancelada:          { cls: "bg-red-100 text-red-700",      label: "Cancelada", icon: CircleXIcon },
  pagada:             { cls: "bg-purple-100 text-purple-700",label: "Pagada", icon: CreditCardIcon },
  finalizada:         { cls: "bg-gray-100 text-gray-600",    label: "Finalizada", icon: FlagIcon },
};

const ReservaEstadoBadge = ({ estado }) => {
  const cfg = ESTADO_CFG[estado] || ESTADO_CFG.pendiente;
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full ${cfg.cls}`}>
      <cfg.icon className="w-3.5 h-3.5" />{cfg.label}
    </span>
  );
};

const StatCard = ({ icon, label, value }) => (
  <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm text-center">
    <div className="mb-1 flex justify-center text-primary-600">{icon}</div>
    <p className="text-2xl font-bold text-gray-900">{value}</p>
    <p className="text-sm text-gray-500 mt-0.5">{label}</p>
  </div>
);

const EstadoBadge = ({ activo }) => (
  <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
    activo !== false ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"
  }`}>
    {activo !== false ? "Activo" : "Inactivo"}
  </span>
);

// ── Chat tab inside the reservation modal
const TabChatSeller = ({ reserva, user }) => {
  const [mensajes, setMensajes] = useState([]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    const unsub = subscribeToMensajes(reserva.id, setMensajes);
    return unsub;
  }, [reserva.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [mensajes]);

  const handleEnviar = async (e) => {
    e.preventDefault();
    if (!texto.trim() || enviando) return;
    setEnviando(true);
    try {
      await sendMensaje(reserva.id, {
        texto: texto.trim(),
        autorId: user.uid,
        autorNombre: user.fullname || user.email,
        autorRol: "seller",
      });
      setTexto("");
    } catch {
      toast.error("No se pudo enviar el mensaje");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="flex flex-col h-72">
      <div className="flex-1 overflow-y-auto space-y-2 p-3 bg-gray-50 rounded-xl mb-2">
        {mensajes.length === 0 && (
          <p className="text-xs text-gray-500 text-center py-6">No hay mensajes todavía.</p>
        )}
        {mensajes.map((msg) => (
          <div key={msg.id} className={`flex ${msg.autorRol === "seller" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-xs px-3 py-2 rounded-2xl text-sm shadow-sm ${
              msg.autorRol === "seller"
                ? "bg-primary-600 text-white"
                : "bg-white border border-gray-200 text-gray-800"
            }`}>
              <p className="text-xs font-semibold mb-0.5 opacity-70">{msg.autorNombre}</p>
              <p className="leading-relaxed">{msg.texto}</p>
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
      <form onSubmit={handleEnviar} className="flex gap-2">
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Escribí tu respuesta..."
          className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none focus:border-primary-400 transition-colors"
        />
        <button
          type="submit"
          disabled={!texto.trim() || enviando}
          className="bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-xl text-sm font-semibold disabled:opacity-50 transition-colors"
        >
          Enviar
        </button>
      </form>
    </div>
  );
};

// ── Reservation management modal with tabs
const ModalGestionReserva = ({ reserva, onClose, initialTab = "detalle" }) => {
  const dialogo = useModal(onClose);
  const { user } = useAuth();
  const [tab, setTab] = useState(initialTab);
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [loading, setLoading] = useState(false);
  const [nota, setNota] = useState(reserva.notaInterna || "");
  const [notaGuardada, setNotaGuardada] = useState(reserva.notaInterna || "");
  const [guardandoNota, setGuardandoNota] = useState(false);

  const handleGuardarNota = async () => {
    setGuardandoNota(true);
    try {
      await guardarNotaInterna(reserva.id, nota.trim());
      setNotaGuardada(nota.trim());
      toast.success("Nota guardada");
    } catch {
      toast.error("No se pudo guardar la nota");
    } finally {
      setGuardandoNota(false);
    }
  };

  const canConfirm = reserva.estado === "confirmada_usuario";
  const canCancel = !["cancelada", "pagada"].includes(reserva.estado);

  const handleConfirmar = async () => {
    setLoading(true);
    try {
      await confirmarReservaPorSeller(reserva.id);
      toast.success("Reserva confirmada");
      onClose();
    } catch {
      toast.error("No se pudo confirmar la reserva");
    } finally {
      setLoading(false);
    }
  };

  const handleCancelar = async () => {
    if (!motivo.trim()) return;
    setLoading(true);
    try {
      await cancelarReserva(reserva.id, motivo.trim());
      toast.success("Reserva cancelada");
      onClose();
    } catch {
      toast.error("No se pudo cancelar la reserva");
    } finally {
      setLoading(false);
    }
  };

  const TABS = [
    { id: "detalle",   label: "Detalle" },
    { id: "chat",      label: "Chat" },
    { id: "pasajeros", label: "Pasajeros" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        ref={dialogo} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Reserva de ${reserva.fullname}`}
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div>
            <h2 className="text-lg font-bold text-gray-900">{reserva.fullname}</h2>
            <p className="text-sm text-gray-500">{reserva.email}</p>
          </div>
          <div className="flex items-center gap-3">
            <ReservaEstadoBadge estado={reserva.estado} />
            <button
              onClick={onClose}
              aria-label="Cerrar"
              className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100"
            >
              <svg className="w-5 h-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 px-6 border-b border-gray-100">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-4 py-3 text-sm font-semibold transition-colors border-b-2 -mb-px ${
                tab === t.id
                  ? "text-primary-700 border-primary-600"
                  : "text-gray-500 border-transparent hover:text-gray-700"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4">

          {/* ── Detalle tab */}
          {tab === "detalle" && (
            <div className="space-y-4">
              {/* Services list */}
              <div className="bg-gray-50 rounded-xl p-3 space-y-2">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Actividades</p>
                {(reserva.servicios || []).map((s, i) => (
                  <div key={i} className="flex items-center gap-2 text-sm">
                    <span className="w-2 h-2 bg-primary-400 rounded-full flex-shrink-0" />
                    <span className="flex-1 font-medium text-gray-800">{s.title || s}</span>
                    {s.fecha && <span className="text-xs text-gray-500 inline-flex items-center gap-1"><CalendarIcon className="w-3.5 h-3.5" />{s.fecha}</span>}
                    {s.horario && <span className="text-xs text-gray-500 inline-flex items-center gap-1"><ClockIcon className="w-3.5 h-3.5" />{s.horario}</span>}
                    <span className="text-xs bg-primary-50 text-primary-700 px-2 py-0.5 rounded-full">
                      {s.personas || 1} pax
                    </span>
                  </div>
                ))}
              </div>

              {/* Nota interna (RF-09) */}
              <div>
                <label htmlFor="nota-interna" className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
                  Nota interna
                </label>
                <textarea id="nota-interna" rows={2} value={nota} onChange={(e) => setNota(e.target.value)}
                  placeholder="Ej: pidió punto de encuentro en el hotel"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none focus:border-primary-400" />
                <div className="flex items-center justify-between gap-2 mt-1">
                  <p className="text-xs text-gray-500">No se le muestra al turista. La ve también el administrador.</p>
                  <button type="button" onClick={handleGuardarNota}
                    disabled={guardandoNota || nota.trim() === notaGuardada}
                    className="text-xs border border-gray-200 hover:bg-gray-50 text-gray-700 font-semibold px-3 py-1.5 rounded-xl disabled:opacity-40 flex-shrink-0">
                    {guardandoNota ? "Guardando..." : "Guardar nota"}
                  </button>
                </div>
              </div>

              {reserva.comentario && (
                <div className="bg-gray-50 rounded-xl p-3">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Comentario del turista</p>
                  <p className="text-sm text-gray-700 whitespace-pre-line">{reserva.comentario}</p>
                </div>
              )}

              {/* Confirmation / status section */}
              {canConfirm && (
                <div className="bg-celeste-50 border border-celeste-100 rounded-xl p-4 space-y-3">
                  <p className="text-sm text-celeste-700 font-medium">
                    El turista ya confirmó su parte. Confirmá vos para finalizar.
                  </p>
                  <button
                    onClick={handleConfirmar}
                    disabled={loading}
                    className="w-full bg-primary-600 hover:bg-primary-700 text-white font-bold py-2.5 rounded-xl text-sm disabled:opacity-50 transition-colors"
                  >
                    {loading ? "Confirmando..." : "Confirmar reserva"}
                  </button>
                </div>
              )}

              {reserva.estado === "pendiente" && (
                <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-3 text-sm text-yellow-800">
                  Esperando que el turista complete y confirme los datos.
                </div>
              )}

              {reserva.estado === "confirmada" && (
                <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-sm text-green-800 font-medium">
                  Reserva confirmada. Esperando el pago del turista.
                </div>
              )}

              {reserva.estado === "pagada" && (
                <div className="bg-purple-50 border border-purple-200 rounded-xl p-3 text-sm text-purple-800 font-medium">
                  Reserva pagada. ¡Todo listo!
                </div>
              )}

              {/* Cancel */}
              {canCancel && !showCancelForm && (
                <button
                  onClick={() => setShowCancelForm(true)}
                  className="w-full text-red-600 border border-red-200 hover:bg-red-50 font-semibold py-2.5 rounded-xl text-sm transition-colors"
                >
                  Cancelar reserva
                </button>
              )}

              {canCancel && showCancelForm && (
                <div className="space-y-3">
                  <p className="text-sm font-medium text-gray-700">Motivo de la cancelación:</p>
                  <textarea
                    rows={3}
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value)}
                    placeholder="Ej: No hay disponibilidad para las fechas seleccionadas..."
                    className="w-full border-2 border-gray-200 focus:border-red-400 rounded-xl px-3 py-2 text-sm outline-none transition-colors resize-none"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => setShowCancelForm(false)}
                      className="flex-1 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold text-sm"
                    >
                      Volver
                    </button>
                    <button
                      onClick={handleCancelar}
                      disabled={loading || !motivo.trim()}
                      className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm disabled:opacity-50"
                    >
                      {loading ? "Cancelando..." : "Confirmar cancelación"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── Chat tab */}
          {tab === "chat" && <TabChatSeller reserva={reserva} user={user} />}

          {/* ── Pasajeros tab */}
          {tab === "pasajeros" && (
            <div className="space-y-2">
              {(reserva.pasajeros || []).length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-8">
                  El turista aún no cargó los pasajeros.
                </p>
              ) : (
                (reserva.pasajeros || []).map((p, i) => (
                  <div key={i} className="bg-gray-50 rounded-xl p-3 text-sm">
                    <p className="font-semibold text-gray-800">{p.nombre}</p>
                    {p.dni && <p className="text-gray-500 text-xs mt-0.5">DNI: {p.dni}</p>}
                    {p.fechaNacimiento && (
                      <p className="text-gray-500 text-xs mt-0.5">Nacimiento: {p.fechaNacimiento}</p>
                    )}
                    {i === 0 && <span className="inline-block mt-1 text-xs bg-primary-100 text-primary-700 px-2 py-0.5 rounded-full">Titular</span>}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ── Service create/edit modal
const ModalServicio = ({ servicio, onClose, onSave }) => {
  const dialogo = useModal(onClose);
  const { user } = useAuth();
  const [form, setForm] = useState({
    title: "", description: "", image: "", price: "", cupoMaximo: "",
    categoria: "", duracion: "", idioma: "", ubicacion: "",
    incluye: "", lat: "", lng: "",
    from: null, until: null, horaDesde: "", horaHasta: "", activo: true,
    whatsapp: "", emailContacto: "",
    ...servicio,
    imagenes: getGaleria(servicio),
  });
  const [guardando, setGuardando] = useState(false);
  const [traduciendo, setTraduciendo] = useState(false);
  const [error, setError] = useState(null);

  const set = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) { setError("El título es obligatorio."); return; }
    setGuardando(true);
    setTraduciendo(true);
    setError(null);
    try {
      const traducciones = await translateServicio(form);
      setTraduciendo(false);
      const dataToSave = {
        ...form,
        ...traducciones,
        ...normalizarGaleria(form.imagenes, getCreditosPorUrl(servicio)),
        cupoMaximo: form.cupoMaximo === "" || form.cupoMaximo == null ? null : Number(form.cupoMaximo),
        // Agencia sin aprobar: solo borradores (las reglas rechazan activo: true)
        ...(!user.sellerAprobado && { activo: false }),
      };
      if (form.id) {
        await updateServicio(form.id, dataToSave);
        onSave(dataToSave);
      } else {
        const id = await createServicio({ ...dataToSave, companyId: user.companyId });
        onSave({ ...dataToSave, id });
      }
      onClose();
    } catch {
      setError("No se pudo guardar. Intentá de nuevo.");
    } finally {
      setGuardando(false);
    }
  };

  const inputCls = "w-full border-2 border-gray-200 focus:border-primary-400 rounded-xl px-3 py-2 text-sm outline-none transition-colors";

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={onClose}>
      <form
        onSubmit={handleSubmit}
        ref={dialogo} tabIndex={-1} role="dialog" aria-modal="true" aria-label={form.id ? "Editar experiencia" : "Nueva experiencia"}
        className="bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto p-6 outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-bold text-gray-900">
            {form.id ? "Editar experiencia" : "Nueva experiencia"}
          </h2>
          <button type="button" onClick={onClose} aria-label="Cerrar"
            className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100">
            <svg className="w-5 h-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label htmlFor="exp-titulo" className="block text-xs font-semibold text-gray-600 mb-1">Título *</label>
            <input id="exp-titulo" type="text" value={form.title} onChange={(e) => set("title", e.target.value)}
              placeholder="Ej: Tour de Grafitis en Barracas" className={inputCls} required />
          </div>
          <div>
            <label htmlFor="exp-descripcion" className="block text-xs font-semibold text-gray-600 mb-1">Descripción *</label>
            <textarea id="exp-descripcion" rows={3} value={form.description} onChange={(e) => set("description", e.target.value)}
              placeholder="Describí la experiencia..." className={inputCls} required />
          </div>
          <div>
            <p className="block text-xs font-semibold text-gray-600 mb-1">Galería de imágenes</p>
            <EditorGaleria imagenes={form.imagenes} onChange={(imagenes) => set("imagenes", imagenes)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="exp-precio-ars" className="block text-xs font-semibold text-gray-600 mb-1">Precio (ARS)</label>
              <input id="exp-precio-ars" type="number" min="0" value={form.price} onChange={(e) => set("price", e.target.value)}
                placeholder="15000" className={inputCls} />
            </div>
            <div>
              <label htmlFor="exp-categoria" className="block text-xs font-semibold text-gray-600 mb-1">Categoría</label>
              <select id="exp-categoria" value={form.categoria} onChange={(e) => set("categoria", e.target.value)} className={inputCls}>
                <option value="">Sin categoría</option>
                {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="exp-lugares-por-dia" className="block text-xs font-semibold text-gray-600 mb-1">Lugares por día</label>
            <input id="exp-lugares-por-dia" type="number" min="0" value={form.cupoMaximo ?? ""} onChange={(e) => set("cupoMaximo", e.target.value)}
              placeholder="Vacío: sin límite" className={inputCls} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="exp-duracion" className="block text-xs font-semibold text-gray-600 mb-1">Duración</label>
              <input id="exp-duracion" type="text" value={form.duracion} onChange={(e) => set("duracion", e.target.value)}
                placeholder="3 horas" className={inputCls} />
            </div>
            <div>
              <label htmlFor="exp-idioma" className="block text-xs font-semibold text-gray-600 mb-1">Idioma</label>
              <input id="exp-idioma" type="text" value={form.idioma} onChange={(e) => set("idioma", e.target.value)}
                placeholder="Español, Inglés" className={inputCls} />
            </div>
          </div>
          <div>
            <label htmlFor="exp-ubicacion-texto" className="block text-xs font-semibold text-gray-600 mb-1">Ubicación (texto)</label>
            <input id="exp-ubicacion-texto" type="text" value={form.ubicacion} onChange={(e) => set("ubicacion", e.target.value)}
              placeholder="Barracas, CABA" className={inputCls} />
          </div>
          <div>
            <label htmlFor="exp-que-incluye" className="block text-xs font-semibold text-gray-600 mb-1">¿Qué incluye?</label>
            <textarea id="exp-que-incluye" rows={2} value={form.incluye} onChange={(e) => set("incluye", e.target.value)}
              placeholder="Guía local, traslado, entrada..." className={inputCls} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="exp-whatsapp-de-contacto" className="block text-xs font-semibold text-gray-600 mb-1">WhatsApp de contacto</label>
              <input id="exp-whatsapp-de-contacto" type="text" value={form.whatsapp} onChange={(e) => set("whatsapp", e.target.value)}
                placeholder="5491112345678" className={inputCls} />
            </div>
            <div>
              <label htmlFor="exp-email-de-contacto" className="block text-xs font-semibold text-gray-600 mb-1">Email de contacto</label>
              <input id="exp-email-de-contacto" type="email" value={form.emailContacto} onChange={(e) => set("emailContacto", e.target.value)}
                placeholder="guia@email.com" className={inputCls} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="exp-disponible-desde" className="block text-xs font-semibold text-gray-600 mb-1">Disponible desde</label>
              <input id="exp-disponible-desde" type="date" value={isoDe(form.from) || ""}
                onChange={(e) => set("from", e.target.value ? Timestamp.fromDate(new Date(e.target.value)) : null)}
                className={inputCls} />
            </div>
            <div>
              <label htmlFor="exp-hasta" className="block text-xs font-semibold text-gray-600 mb-1">Hasta</label>
              <input id="exp-hasta" type="date" value={isoDe(form.until) || ""}
                onChange={(e) => set("until", e.target.value ? Timestamp.fromDate(new Date(e.target.value)) : null)}
                className={inputCls} />
            </div>
            <div>
              <label htmlFor="exp-horaDesde" className="block text-xs font-semibold text-gray-600 mb-1">Primer horario de inicio</label>
              <input id="exp-horaDesde" type="time" step="1800" value={form.horaDesde || ""}
                onChange={(e) => set("horaDesde", e.target.value)} className={inputCls} />
            </div>
            <div>
              <label htmlFor="exp-horaHasta" className="block text-xs font-semibold text-gray-600 mb-1">Último horario de inicio</label>
              <input id="exp-horaHasta" type="time" step="1800" value={form.horaHasta || ""}
                onChange={(e) => set("horaHasta", e.target.value)} className={inputCls} />
            </div>
          </div>

          <div>
            <p className="block text-xs font-semibold text-gray-600 mb-1">Ubicación en el mapa</p>
            <div className="grid grid-cols-2 gap-2 mb-2">
              <input type="number" step="any" aria-label="Latitud" value={form.lat} onChange={(e) => set("lat", e.target.value)}
                placeholder="Latitud: -34.6037" className={inputCls} />
              <input type="number" step="any" aria-label="Longitud" value={form.lng} onChange={(e) => set("lng", e.target.value)}
                placeholder="Longitud: -58.3816" className={inputCls} />
            </div>
            <Suspense fallback={<div className="w-full h-40 bg-gray-100 rounded-xl animate-pulse" />}>
              <MapaServicio
                lat={form.lat} lng={form.lng}
                titulo={form.title || "Nueva experiencia"}
                editable height="180px"
                onChangeCoords={(lat, lng) => setForm((p) => ({
                  ...p, lat: lat.toFixed(6), lng: lng.toFixed(6),
                }))}
              />
            </Suspense>
          </div>

          {form.id && user.sellerAprobado && (
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.activo !== false}
                onChange={(e) => set("activo", e.target.checked)}
                className="w-4 h-4 accent-primary-600" />
              <span className="text-sm text-gray-700">Servicio activo (visible para turistas)</span>
            </label>
          )}
        </div>

        {error && <p className="text-red-500 text-sm mt-3">{error}</p>}

        <div className="flex gap-3 mt-5">
          <button type="button" onClick={onClose}
            className="flex-1 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold text-sm">
            Cancelar
          </button>
          <button type="submit" disabled={guardando}
            className="flex-1 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-semibold text-sm disabled:opacity-50">
            {traduciendo ? "Traduciendo..." : guardando ? "Guardando..." : form.id ? "Guardar cambios" : "Crear experiencia"}
          </button>
        </div>
      </form>
    </div>
  );
};

// ────────────────────────────────────────────────────────────
// MAIN PAGE
// ────────────────────────────────────────────────────────────
const HomeSeller = () => {
  const { user } = useAuth();
  const [servicios, setServicios] = useState([]);
  const [reservas, setReservas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingReservas, setLoadingReservas] = useState(true);
  const [modalServicio, setModalServicio] = useState(null);
  const [modalReserva, setModalReserva] = useState(null);
  const [modalTab, setModalTab] = useState("detalle");
  const [tab, setTab] = useState("servicios");

  useEffect(() => {
    if (!user?.companyId) { setLoading(false); return; }
    fetchServiciosByCompany(user.companyId)
      .then(setServicios)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [user]);

  useEffect(() => {
    // Sin aprobar las reglas no le dejan leer reservas
    if (!user?.companyId || !user.sellerAprobado) {
      setLoadingReservas(false);
      return;
    }

    // Solo las reservas de la empresa: las reglas rechazan cualquier otra consulta.
    const q = query(collection(db, "reservas"), where("companyIds", "array-contains", user.companyId));
    return onSnapshot(q, (snapshot) => {
      setReservas(snapshot.docs.map((d) => ({ id: d.id, ...d.data(), estado: d.data().estado || "pendiente" })));
      setLoadingReservas(false);
    }, (err) => {
      console.error("Error en onSnapshot reservas:", err);
      setLoadingReservas(false);
    });
  }, [user]);

  // Filtros de la pestaña Reservas (RF-09): experiencia, fecha y estado
  const [filtroServicio, setFiltroServicio] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("");
  const [filtroFecha, setFiltroFecha] = useState("");
  const hayFiltros = filtroServicio || filtroEstado || filtroFecha;

  // En una reserva con servicios de varias empresas, solo los de esta
  const idDe = (s) => (typeof s === "string" ? s : s?.id);
  const idsPropios = new Set(servicios.map((s) => s.id));
  const serviciosPropios = (r) => (r.servicios || []).filter((s) => idsPropios.has(idDe(s)));

  const reservasVisibles = reservas.filter((r) =>
    (!filtroEstado || r.estado === filtroEstado) &&
    (!filtroServicio || (r.servicios || []).some((s) => idDe(s) === filtroServicio)) &&
    (!filtroFecha || r.checkin === filtroFecha || (r.servicios || []).some((s) => s?.fecha === filtroFecha))
  );

  const openModal = (reserva, tabName = "detalle") => {
    setModalReserva(reserva);
    setModalTab(tabName);
  };

  const handleToggle = async (s) => {
    await updateServicio(s.id, { activo: s.activo === false ? true : false });
    setServicios((prev) => prev.map((x) => x.id === s.id ? { ...x, activo: s.activo === false } : x));
  };

  const handleDelete = async (s) => {
    if (!(await confirmar(`¿Eliminar "${s.title}"?`, { detalle: "No se puede deshacer. Si solo querés que no se vea, desactivala.", accion: "Eliminar", peligro: true }))) return;
    try {
      await deleteServicio(s.id);
      setServicios((prev) => prev.filter((x) => x.id !== s.id));
      toast.success("Experiencia eliminada");
    } catch (err) {
      console.error("Error eliminando la experiencia:", err);
      toast.error("No se pudo eliminar la experiencia");
    }
  };

  const exportCSV = () => {
    if (reservasVisibles.length === 0) { toast.error("No hay reservas para exportar"); return; }
    const rows = reservasVisibles.map((r) => ({
      Nombre: r.fullname || "",
      Email: r.email || "",
      Estado: r.estado || "",
      Actividades: serviciosPropios(r).map((s) => s.title || s).join(" | "),
      Personas: serviciosPropios(r).reduce((a, s) => a + (s.personas || 1), 0),
      "Ingreso estimado": serviciosPropios(r).reduce((a, s) => a + precioDe(s, r) * (s.personas || 1), 0),
      "Fecha checkin": r.checkin || "",
      "Nota interna": r.notaInterna || "",
    }));
    const headers = Object.keys(rows[0]);
    const csv = [
      headers.join(","),
      ...rows.map((row) => headers.map((h) => `"${String(row[h]).replace(/"/g, '""')}"`).join(",")),
    ].join("\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `reservas-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("CSV exportado");
  };

  // Calendar events
  const parseLocalDate = (fechaStr) => {
    if (!fechaStr) return null;
    const parts = fechaStr.split("-").map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  };

  const calendarEvents = reservas.flatMap((r) =>
    (r.servicios || [])
      .filter((s) => s.fecha)
      .map((s) => ({
        id: `${r.id}-${s.title}`,
        title: `${s.title} — ${r.fullname}`,
        start: parseLocalDate(s.fecha),
        end: parseLocalDate(s.fecha),
        allDay: true,
        resource: r,
      }))
  );

  // Stats
  const activos = servicios.filter((s) => s.activo !== false).length;
  const pendientes = reservas.filter((r) => r.estado === "pendiente").length;
  const esperandoConfirmar = reservas.filter((r) => r.estado === "confirmada_usuario").length;
  const confirmadas = reservas.filter((r) => r.estado === "confirmada" || r.estado === "pagada").length;

  if (!loading && !user?.companyId) {
    const handleCrearEmpresaTesting = async () => {
      try {
        await createTestCompany(user.uid, user.email);
        window.location.reload();
      } catch (e) {
        toast.error("No se pudo crear la empresa. Intentá de nuevo.");
      }
    };

    return (
      <div className="flex flex-col min-h-screen">
        <Navbar />
        <main className="flex-grow flex items-center justify-center px-4">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 max-w-sm w-full text-center space-y-4">
            <StoreIcon className="w-7 h-7 mx-auto text-gray-500" />
            <h2 className="text-lg font-bold text-gray-800">Sin empresa asociada</h2>
            <p className="text-sm text-gray-500">
              Tu cuenta no tiene empresa asociada.{" "}
              {user?.role === "admin" ? (
                <span>Podés crear una empresa de testing para explorar el panel.</span>
              ) : (
                <span>Contactá al administrador.</span>
              )}
            </p>
            {user?.role === "admin" && (
              <button
                onClick={handleCrearEmpresaTesting}
                className="w-full py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-semibold text-sm transition-colors"
              >
                Crear empresa de testing
              </button>
            )}
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-gray-50">
      <Navbar />

      <div className="bg-primary-900 text-white px-4 py-10">
        <div className="container mx-auto">
          <h1 className="text-3xl font-bold mb-1">Panel de Vendedor</h1>
          <p className="text-gray-400 text-sm">Gestioná tus experiencias y reservas</p>
        </div>
      </div>

      <main className="flex-grow container mx-auto px-4 py-8 space-y-6">
        {!user.sellerAprobado && (
          <div role="status" className="bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-2xl px-5 py-4 text-sm">
            <p className="font-semibold">Tu cuenta de agencia está en revisión.</p>
            <p>Podés cargar tus experiencias como borrador. Vas a poder publicarlas y ver tus reservas cuando un administrador apruebe la cuenta.</p>
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard icon={<TargetIcon className="w-7 h-7" />} label="Experiencias" value={servicios.length} />
          <StatCard icon={<HourglassIcon className="w-7 h-7" />} label="Pendientes" value={pendientes} />
          <StatCard icon={<UserIcon className="w-7 h-7" />} label="Esperando tu OK" value={esperandoConfirmar} />
          <StatCard icon={<CircleCheckIcon className="w-7 h-7" />} label="Confirmadas" value={confirmadas} />
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-gray-100 p-1 rounded-xl w-fit flex-wrap">
          {[
            { id: "servicios",  label: "Mis Experiencias" },
            ...(user.sellerAprobado ? [{ id: "paquetes", label: "Paquetes" }] : []),
            { id: "reservas",   label: "Reservas" },
            { id: "mensajes",   label: "Mensajes" },
            { id: "calendario", label: "Calendario" },
          ].map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`px-5 py-2 rounded-lg text-sm font-semibold transition-colors relative ${
                tab === t.id ? "bg-white shadow text-gray-900" : "text-gray-600 hover:text-gray-800"
              }`}>
              {t.label}
              {t.id === "reservas" && pendientes > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white text-xs font-bold rounded-full flex items-center justify-center">
                  {pendientes}
                </span>
              )}
              {t.id === "mensajes" && esperandoConfirmar > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 bg-celeste-600 text-white text-xs font-bold rounded-full flex items-center justify-center">
                  {esperandoConfirmar}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* ── TAB: Servicios */}
        {tab === "servicios" && (
          <section>
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm text-gray-500">{servicios.length} experiencia{servicios.length !== 1 ? "s" : ""}</p>
              <button onClick={() => setModalServicio({})}
                className="bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors">
                + Nueva experiencia
              </button>
            </div>

            {loading ? (
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
                {[1, 2, 3].map((i) => <div key={i} className="bg-white rounded-2xl h-64 animate-pulse border border-gray-100" />)}
              </div>
            ) : servicios.length === 0 ? (
              <div className="text-center py-16 bg-white rounded-2xl border border-gray-100">
                <DramaIcon className="w-9 h-9 mx-auto mb-3 text-gray-300" />
                <p className="text-gray-600 font-medium mb-1">Todavía no cargaste experiencias</p>
                <p className="text-gray-500 text-sm mb-4">Creá tu primera experiencia para comenzar a recibir reservas</p>
                <button onClick={() => setModalServicio({})}
                  className="bg-primary-600 hover:bg-primary-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold">
                  Crear experiencia
                </button>
              </div>
            ) : (
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
                {servicios.map((s) => (
                  <div key={s.id}
                    className={`bg-white rounded-2xl border-2 shadow-sm overflow-hidden transition-all ${
                      s.activo !== false ? "border-transparent" : "border-gray-200 opacity-60"
                    }`}>
                    <div className="relative">
                      <img src={s.image} alt={s.title} className="w-full h-40 object-cover"
                        onError={(e) => { e.target.src = "https://placehold.co/400x160?text=Sin+imagen"; }} />
                      <div className="absolute top-2 right-2"><EstadoBadge activo={s.activo} /></div>
                      {s.price && (
                        <div className="absolute bottom-2 left-2 bg-white/90 rounded-full px-2.5 py-0.5 text-xs font-bold text-primary-700">
                          ${formatARS(s.price)}
                        </div>
                      )}
                    </div>
                    <div className="p-4">
                      <p className="font-bold text-gray-900 truncate mb-1">{s.title}</p>
                      {s.categoria && <p className="text-xs text-gray-500 mb-1">{s.categoria}</p>}
                      <p className="text-xs text-gray-500 line-clamp-2 mb-3">{s.description}</p>
                      <div className="flex gap-2">
                        <button onClick={() => setModalServicio(s)}
                          className="flex-1 bg-primary-50 hover:bg-primary-100 text-primary-700 text-xs font-semibold py-2 rounded-xl transition-colors">
                          Editar
                        </button>
                        {user.sellerAprobado && (
                        <button onClick={() => handleToggle(s)}
                          className={`flex-1 text-xs font-semibold py-2 rounded-xl transition-colors ${
                            s.activo !== false
                              ? "bg-yellow-50 hover:bg-yellow-100 text-yellow-700"
                              : "bg-green-50 hover:bg-green-100 text-green-700"
                          }`}>
                          {s.activo !== false ? "Desactivar" : "Activar"}
                        </button>
                        )}
                        <button onClick={() => handleDelete(s)}
                          className="px-3 py-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl transition-colors text-xs" title="Eliminar experiencia" aria-label="Eliminar experiencia">
                          <Trash2Icon className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ── TAB: Paquetes */}
        {tab === "paquetes" && <Paquetes companyId={user.companyId} />}

        {/* ── TAB: Reservas */}
        {tab === "reservas" && (
          <section>
            <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
              <p className="text-sm text-gray-500">
                {reservasVisibles.length} reserva{reservasVisibles.length !== 1 ? "s" : ""}
                {hayFiltros && ` de ${reservas.length}`}
                {loadingReservas && " · actualizando..."}
              </p>
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1.5 text-xs text-green-700 font-medium">
                  <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                  Tiempo real
                </span>
                <button
                  onClick={exportCSV}
                  className="bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 text-sm font-semibold px-4 py-2 rounded-xl transition-colors"
                >
                  <DownloadIcon className="w-4 h-4 inline -mt-0.5 mr-1.5" />Exportar CSV
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 mb-4 items-center">
              <select aria-label="Filtrar por experiencia" value={filtroServicio} onChange={(e) => setFiltroServicio(e.target.value)}
                className="border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white">
                <option value="">Todas las experiencias</option>
                {servicios.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
              </select>
              <select aria-label="Filtrar por estado" value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}
                className="border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white">
                <option value="">Todos los estados</option>
                <option value="pendiente">Pendiente</option>
                <option value="confirmada_usuario">Esperan tu confirmación</option>
                <option value="confirmada">Confirmada</option>
                <option value="pagada">Pagada</option>
                <option value="finalizada">Finalizada</option>
                <option value="cancelada">Cancelada</option>
              </select>
              <input type="date" aria-label="Filtrar por fecha de la actividad o del check-in" value={filtroFecha}
                onChange={(e) => setFiltroFecha(e.target.value)}
                className="border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white" />
              {hayFiltros && (
                <button type="button" className="text-sm text-primary-600 hover:underline"
                  onClick={() => { setFiltroServicio(""); setFiltroEstado(""); setFiltroFecha(""); }}>
                  Limpiar filtros
                </button>
              )}
            </div>

            {loadingReservas ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => <div key={i} className="bg-white rounded-2xl h-24 animate-pulse border border-gray-100" />)}
              </div>
            ) : reservas.length > 0 && reservasVisibles.length === 0 ? (
              <div className="text-center py-16 bg-white rounded-2xl border border-gray-100">
                <p className="text-gray-600 font-medium">Ninguna reserva coincide con los filtros</p>
              </div>
            ) : reservas.length === 0 ? (
              <div className="text-center py-16 bg-white rounded-2xl border border-gray-100">
                <ClipboardListIcon className="w-9 h-9 mx-auto mb-3 text-gray-300" />
                <p className="text-gray-600 font-medium">No hay reservas todavía</p>
                <p className="text-gray-500 text-sm mt-1">
                  Cuando los turistas reserven tus experiencias, aparecerán aquí automáticamente
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {reservasVisibles
                  .slice()
                  .sort((a, b) => {
                    const order = { confirmada_usuario: 0, pendiente: 1, confirmada: 2, pagada: 3, cancelada: 4 };
                    return (order[a.estado] ?? 5) - (order[b.estado] ?? 5);
                  })
                  .map((r) => (
                    <div key={r.id} className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-gray-900">{r.fullname}</p>
                          <p className="text-sm text-gray-500">{r.email}</p>
                          <div className="mt-2 flex flex-wrap gap-1">
                            {(r.servicios || []).map((s, i) => (
                              <span key={i} className="text-xs bg-primary-50 text-primary-700 px-2 py-0.5 rounded-full">
                                {s.title || s} × {s.personas || r.personas || 1}
                                {s.fecha ? ` · ${s.fecha}` : ""}
                              </span>
                            ))}
                          </div>
                          {r.notaInterna && (
                            <p className="text-xs text-gray-600 mt-2 bg-yellow-50 rounded-lg px-2 py-1">
                              Nota: {r.notaInterna}
                            </p>
                          )}
                          {r.estado === "cancelada" && r.motivoCancelacion && (
                            <p className="text-xs text-red-500 mt-2 bg-red-50 rounded-lg px-2 py-1">
                              {r.motivoCancelacion}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-col items-end gap-2 flex-shrink-0">
                          <ReservaEstadoBadge estado={r.estado} />
                          <div className="flex gap-1.5">
                            {r.estado !== "cancelada" && (
                              <button
                                onClick={() => openModal(r, "chat")}
                                className="text-xs border border-gray-200 hover:bg-gray-50 text-gray-600 font-semibold px-2.5 py-1.5 rounded-xl transition-colors"
                                title="Ver chat"
                              >
                                <MessageCircleIcon className="w-4 h-4" />
                              </button>
                            )}
                            {r.estado !== "cancelada" && r.estado !== "pagada" && (
                              <button
                                onClick={() => openModal(r, "detalle")}
                                className="text-xs bg-primary-600 hover:bg-primary-700 text-white font-semibold px-3 py-1.5 rounded-xl transition-colors"
                              >
                                Gestionar
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </section>
        )}

        {/* ── TAB: Mensajes */}
        {tab === "mensajes" && (
          <section>
            <p className="text-sm text-gray-500 mb-4">
              Hacé clic en una reserva para ver el chat con el turista
            </p>
            {reservas.length === 0 ? (
              <div className="text-center py-16 bg-white rounded-2xl border border-gray-100">
                <MessageCircleIcon className="w-9 h-9 mx-auto mb-3 text-gray-300" />
                <p className="text-gray-600 font-medium">No hay conversaciones todavía</p>
              </div>
            ) : (
              <div className="space-y-2">
                {reservas
                  .filter((r) => r.estado !== "cancelada")
                  .map((r) => (
                    <button
                      key={r.id}
                      onClick={() => openModal(r, "chat")}
                      className="w-full text-left bg-white rounded-2xl border border-gray-100 p-4 shadow-sm hover:border-primary-200 hover:shadow-md transition-all"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-gray-900">{r.fullname}</p>
                          <p className="text-xs text-gray-500 mt-0.5">
                            {(r.servicios || []).map((s) => s.title || s).join(", ")}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <ReservaEstadoBadge estado={r.estado} />
                          <ChevronRightIcon className="w-4 h-4 text-primary-600" />
                        </div>
                      </div>
                    </button>
                  ))}
              </div>
            )}
          </section>
        )}

        {/* ── TAB: Calendario */}
        {tab === "calendario" && (
          <section>
            <p className="text-sm text-gray-500 mb-4">
              Actividades con fecha confirmada por los turistas
            </p>
            <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm"
              style={{ height: "600px" }}>
              <Calendar
                localizer={localizer}
                events={calendarEvents}
                startAccessor="start"
                endAccessor="end"
                culture="es"
                messages={{
                  next: "Sig",
                  previous: "Ant",
                  today: "Hoy",
                  month: "Mes",
                  week: "Semana",
                  day: "Día",
                  agenda: "Agenda",
                  noEventsInRange: "Sin actividades en este período",
                  showMore: (total) => `+${total} más`,
                }}
                eventPropGetter={() => ({
                  style: { backgroundColor: "#007a4d", borderRadius: "6px", border: "none", fontSize: "12px" },
                })}
                onSelectEvent={(event) => openModal(event.resource, "detalle")}
              />
            </div>
          </section>
        )}
      </main>

      <Footer />

      {/* Modal gestionar reserva */}
      {modalReserva && (
        <ModalGestionReserva
          reserva={modalReserva}
          initialTab={modalTab}
          onClose={() => setModalReserva(null)}
        />
      )}

      {/* Modal crear/editar servicio */}
      {modalServicio !== null && (
        <ModalServicio
          servicio={modalServicio.id ? modalServicio : null}
          onClose={() => setModalServicio(null)}
          onSave={(s) => {
            setServicios((prev) =>
              prev.find((x) => x.id === s.id)
                ? prev.map((x) => x.id === s.id ? s : x)
                : [s, ...prev]
            );
          }}
        />
      )}
    </div>
  );
};

export default HomeSeller;
