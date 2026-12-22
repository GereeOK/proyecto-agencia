import { useState, useEffect } from "react";
import { Building2Icon, CircleCheckIcon, HourglassIcon, LinkIcon, LuggageIcon, PhoneIcon, SettingsIcon, TargetIcon, UsersIcon } from "lucide-react";
import { toast } from "sonner";
import Navbar from "../components/navbar";
import Footer from "../components/footer";
import { useAuth } from "../context/authContext";
import SelectorIdioma from "../components/SelectorIdioma";
import usePerfil from "../hooks/usePerfil";
import { useMisReservas } from "../hooks/useMisReservas";
import { getGrupoFamiliar, getViajero, guardarViajero, saveGrupoFamiliar } from "../firebase/firestore";
import { ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, Tooltip } from "recharts";
import { formatViaje } from "../utils/fechas";
import { totalDe } from "../utils/paquetes";
import { getLang, useLang } from "../utils/translate";
import { tr, trDato, nombreEstado } from "../utils/tr";

const COLORS = ["#6366f1","#10b981","#f59e0b","#ef4444","#8b5cf6","#06b6d4"];
const formatARS = (n) => Number(n || 0).toLocaleString("es-AR");

const RELACIONES = ["Cónyuge / Pareja", "Hijo/a", "Padre / Madre", "Hermano/a", "Abuelo/a", "Amigo/a", "Otro"];

const MIEMBRO_VACIO = { nombre: "", dni: "", fechaNacimiento: "", relacion: "" };

const Avatar = ({ name, size = "lg" }) => {
  const letra = name?.charAt(0).toUpperCase() || "U";
  const sz = size === "lg" ? "w-20 h-20 text-3xl" : "w-10 h-10 text-lg";
  return (
    <div className={`${sz} bg-primary-600 rounded-full flex items-center justify-center text-white font-bold flex-shrink-0`}>
      {letra}
    </div>
  );
};

const StatCard = ({ icon, label, value, sub }) => (
  <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
    <div className="mb-2 text-primary-600">{icon}</div>
    <p className="text-2xl font-bold text-gray-900">{value}</p>
    <p className="text-sm font-medium text-gray-700 mt-0.5">{label}</p>
    {sub && <p className="text-xs text-gray-500 mt-0.5">{sub}</p>}
  </div>
);

// ── Input genérico reutilizable
const Field = ({ label, required, children }) => (
  <div>
    <label className="block text-xs font-semibold text-gray-600 mb-1">
      {label}{required && <span className="text-red-500 ml-0.5">*</span>}
    </label>
    {children}
  </div>
);

const inputCls = "w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-300";

// ── Modal para agregar / editar miembro
const ModalMiembro = ({ miembro, onSave, onClose }) => {
  const [form, setForm] = useState(miembro || MIEMBRO_VACIO);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.nombre.trim()) return;
    onSave(form);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm flex flex-col">
        <div className="bg-primary-900 text-white px-5 py-4 rounded-t-2xl flex items-center justify-between">
          <h2 className="text-sm font-semibold">{miembro?.id ? tr("app.editarIntegrante") : tr("app.agregarIntegrante")}</h2>
          <button onClick={onClose} aria-label={tr("app.cerrar")} className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/10 text-gray-300 hover:text-white transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3">
          <Field label={tr("app.nombreYApellido2")} required>
            <input className={inputCls} value={form.nombre} onChange={e => set("nombre", e.target.value)} placeholder={tr("app.ejMariaGarcia")} required />
          </Field>
          <Field label={tr("app.dni")}>
            <input className={inputCls} value={form.dni} onChange={e => set("dni", e.target.value)} placeholder={tr("app.ej30123456")} />
          </Field>
          <Field label={tr("app.fechaDeNacimiento")}>
            <input type="date" className={inputCls} value={form.fechaNacimiento} onChange={e => set("fechaNacimiento", e.target.value)} />
          </Field>
          <Field label={tr("app.relacion")}>
            <select className={inputCls} value={form.relacion} onChange={e => set("relacion", e.target.value)}>
              <option value="">{tr("app.sinEspecificar")}</option>
              {RELACIONES.map(r => <option key={r} value={r}>{trDato(r)}</option>)}
            </select>
          </Field>

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose}
              className="flex-1 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold text-sm transition-colors">
              {tr("app.cancelar")}
            </button>
            <button type="submit"
              className="flex-1 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-semibold text-sm transition-colors">
              {miembro?.id ? tr("app.guardar") : tr("app.agregar")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ── Sección Grupo Familiar (solo turistas)
const GrupoFamiliar = ({ userId }) => {
  const [miembros, setMiembros] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editando, setEditando] = useState(null);

  useEffect(() => {
    getGrupoFamiliar(userId).then(data => {
      setMiembros(data);
      setLoading(false);
    });
  }, [userId]);

  const persist = async (nuevos) => {
    setMiembros(nuevos);
    await saveGrupoFamiliar(userId, nuevos);
  };

  const handleSave = async (form) => {
    let nuevos;
    if (form.id) {
      // editar existente
      nuevos = miembros.map(m => m.id === form.id ? form : m);
      toast.success(tr("app.integranteActualizado"));
    } else {
      // agregar nuevo
      const nuevo = { ...form, id: `${Date.now()}` };
      nuevos = [...miembros, nuevo];
      toast.success(tr("app.integranteAgregadoAlGrupoFamiliar"), { description: form.nombre });
    }
    await persist(nuevos);
    setModalOpen(false);
    setEditando(null);
  };

  const handleEliminar = async (id) => {
    const nuevos = miembros.filter(m => m.id !== id);
    await persist(nuevos);
    toast.info(tr("app.integranteEliminadoDelGrupoFamiliar"));
  };

  const calcularEdad = (fechaNacimiento) => {
    if (!fechaNacimiento) return null;
    const hoy = new Date();
    const nac = new Date(fechaNacimiento);
    let edad = hoy.getFullYear() - nac.getFullYear();
    const m = hoy.getMonth() - nac.getMonth();
    if (m < 0 || (m === 0 && hoy.getDate() < nac.getDate())) edad--;
    return edad;
  };

  return (
    <section>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-bold text-gray-900">{tr("app.grupoFamiliarAcompanantes")}</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            {tr("app.cargaLosDatosDeTusAcompanantes")}
          </p>
        </div>
        <button
          onClick={() => { setEditando(null); setModalOpen(true); }}
          className="flex items-center gap-1.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          {tr("app.agregar")}
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[1,2].map(i => <div key={i} className="h-20 bg-gray-100 rounded-2xl animate-pulse" />)}
        </div>
      ) : miembros.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-gray-200 p-8 text-center">
          <UsersIcon className="w-8 h-8 mx-auto mb-2 text-gray-300" />
          <p className="text-sm font-medium text-gray-700">{tr("app.noHayIntegrantesCargados")}</p>
          <p className="text-xs text-gray-500 mt-1">{tr("app.podesAgregarlosAcaODirectamenteAl")}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {miembros.map(m => {
            const edad = calcularEdad(m.fechaNacimiento);
            return (
              <div key={m.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex items-center gap-3">
                <div className="w-10 h-10 bg-primary-50 text-primary-600 rounded-full flex items-center justify-center font-bold text-base flex-shrink-0">
                  {m.nombre.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-gray-900 text-sm truncate">{m.nombre}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {[trDato(m.relacion), m.dni && `DNI ${m.dni}`, edad != null && tr("app.nAnios", { count: edad })].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className="flex gap-1 flex-shrink-0">
                  <button
                    onClick={() => { setEditando(m); setModalOpen(true); }}
                    className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-primary-50 text-gray-500 hover:text-primary-600 transition-colors"
                    title={tr("app.editar")}
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536M9 13l6.071-6.071a2 2 0 112.828 2.828L11.828 15.828a2 2 0 01-1.414.586H9v-2a2 2 0 01.586-1.414z" />
                    </svg>
                  </button>
                  <button
                    onClick={() => handleEliminar(m.id)}
                    className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-red-50 text-gray-500 hover:text-red-500 transition-colors"
                    title={tr("app.eliminar")}
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <ModalMiembro
          miembro={editando}
          onSave={handleSave}
          onClose={() => { setModalOpen(false); setEditando(null); }}
        />
      )}
    </section>
  );
};

// ── Componente principal
// RF-02: datos del perfil. El DNI y la fecha de nacimiento completan las reservas.
const MisDatos = ({ conViajero }) => {
  const { user, actualizarPerfil } = useAuth();
  const [fullname, setFullname] = useState(user?.displayName || "");
  const [viajero, setViajero] = useState({ dni: "", fechaNacimiento: "" });
  const [cargando, setCargando] = useState(conViajero);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!conViajero) return;
    getViajero(user.uid)
      .then(setViajero)
      .catch((err) => console.error("Error al traer los datos del viajero:", err))
      .finally(() => setCargando(false));
  }, [conViajero, user.uid]);

  const guardar = async (e) => {
    e.preventDefault();
    if (!fullname.trim()) { toast.error(tr("app.poneTuNombre")); return; }
    setGuardando(true);
    try {
      await actualizarPerfil({ fullname: fullname.trim() });
      const completadas = conViajero ? await guardarViajero(user.uid, { ...viajero, dni: viajero.dni.trim() }) : [];
      toast.success(tr("app.datosGuardados"), completadas.length > 0
        ? { description: tr("viaje.completamos", { count: completadas.length }) } : undefined);
    } catch (err) {
      console.error("Error guardando el perfil:", err);
      toast.error(tr("app.noSePudieronGuardarLosDatos"));
    } finally {
      setGuardando(false);
    }
  };

  const campoCls = "w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-300";
  const labelCls = "block text-xs font-medium text-gray-600 mb-1";

  return (
    <section className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="text-lg font-bold text-gray-900">{tr("app.misDatos")}</h2>
        <SelectorIdioma />
      </div>
      <form onSubmit={guardar}>
        <div className={`grid gap-4 ${conViajero ? "md:grid-cols-3" : ""}`}>
          <div>
            <label htmlFor="perfil-nombre" className={labelCls}>{tr("app.nombreCompleto")}</label>
            <input id="perfil-nombre" type="text" required autoComplete="name" value={fullname}
              onChange={(e) => setFullname(e.target.value)} className={campoCls} />
          </div>
          {conViajero && (
            <>
              <div>
                <label htmlFor="perfil-dni" className={labelCls}>{tr("viaje.documento")}</label>
                <input id="perfil-dni" type="text" autoComplete="off" disabled={cargando} value={viajero.dni}
                  onChange={(e) => setViajero((v) => ({ ...v, dni: e.target.value }))} className={campoCls} />
              </div>
              <div>
                <label htmlFor="perfil-nacimiento" className={labelCls}>{tr("app.fechaDeNacimiento")}</label>
                <input id="perfil-nacimiento" type="date" autoComplete="bday" disabled={cargando} value={viajero.fechaNacimiento}
                  onChange={(e) => setViajero((v) => ({ ...v, fechaNacimiento: e.target.value }))} className={campoCls} />
              </div>
            </>
          )}
        </div>
        {conViajero && <p className="mt-3 text-sm text-gray-600">{tr("viaje.ayudaPerfil")}</p>}
        <button type="submit" disabled={guardando || cargando}
          className="mt-4 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white font-semibold px-5 py-2.5 rounded-xl text-sm transition-colors">
          {guardando ? tr("app.guardando") : tr("app.guardar")}
        </button>
      </form>
    </section>
  );
};

const Perfil = () => {
  const lang = useLang();
  const { user } = useAuth();
  const {
    companyData, loadingCompany,
    showModal, setShowModal,
    editedName, setEditedName,
    editedLogo, setEditedLogo,
    editedTelefono, setEditedTelefono,
    editedSocial, setEditedSocial,
    openModal, handleSaveChanges,
    servicesCount, reservationsCount,
  } = usePerfil(user);

  const { reservas, loading: loadingReservas } = useMisReservas();

  const totalGastado = reservas.filter(r => ["pagada", "finalizada"].includes(r.estado)).reduce((acc, r) => acc + totalDe(r), 0);

  const totalExperiencias = reservas.reduce((acc, r) => acc + (r.servicios || []).length, 0);
  const reservasConfirmadas = reservas.filter(r => r.estado === "confirmada").length;
  const reservasPendientes  = reservas.filter(r => r.estado === "pendiente").length;

  const isSeller = user?.role === "seller";
  const isAdmin  = user?.role === "admin";
  const isTurista = !isSeller && !isAdmin;

  return (
    <div className="flex flex-col min-h-screen bg-gray-50">
      <Navbar />

      {/* Hero */}
      <div className="bg-primary-900 px-4 py-10">
        <div className="container mx-auto max-w-4xl flex items-center gap-5">
          <Avatar name={user?.displayName || user?.email} />
          <div>
            <h1 className="text-2xl font-bold text-white">
              {user?.displayName || user?.email?.split("@")[0]}
            </h1>
            <p className="text-gray-400 text-sm mt-0.5">{user?.email}</p>
            <span className={`inline-block mt-2 text-xs font-semibold px-2.5 py-0.5 rounded-full ${
              isAdmin  ? "bg-red-500 text-white"    :
              isSeller ? "bg-sol-400 text-primary-900"   :
                         "bg-sol-400 text-primary-900"
            }`}>
              {isAdmin ? tr("app.administrador") : isSeller ? tr("app.sellerAgencia") : tr("app.turista")}
            </span>
          </div>
        </div>
      </div>

      <main className="flex-grow container mx-auto max-w-4xl px-4 py-8 space-y-8">

        {user && <MisDatos conViajero={isTurista} />}

        {/* ── TURISTA */}
        {isTurista && (
          <>
            <section>
              <h2 className="text-lg font-bold text-gray-900 mb-4">{tr("app.resumenDeTuActividad")}</h2>
              {loadingReservas ? (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[1,2,3,4].map(i => <div key={i} className="bg-white rounded-2xl h-28 animate-pulse border border-gray-100" />)}
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <StatCard icon={<LuggageIcon className="w-6 h-6" />} label={tr("app.reservasTotales")} value={reservas.length} />
                  <StatCard icon={<CircleCheckIcon className="w-6 h-6" />} label={tr("app.confirmadas")} value={reservasConfirmadas} />
                  <StatCard icon={<HourglassIcon className="w-6 h-6" />} label={tr("app.pendientes")} value={reservasPendientes} />
                  <StatCard icon={<TargetIcon className="w-6 h-6" />} label={tr("app.experiencias")} value={totalExperiencias}
                    sub={totalGastado > 0 ? tr("app.invertidos", { monto: formatARS(totalGastado) }) : undefined} />
                </div>
              )}
            </section>

            {reservas.length > 0 && (
              <section>
                <h2 className="text-lg font-bold text-gray-900 mb-4">{tr("app.ultimasReservas")}</h2>
                <div className="space-y-3">
                  {reservas.slice(0, 3).map(r => (
                    <div key={r.id} className="bg-white rounded-2xl border border-gray-100 p-4 flex items-center gap-4">
                      {r.servicios?.[0]?.image && (
                        <img src={r.servicios[0].image} alt=""
                          className="w-14 h-14 rounded-xl object-cover flex-shrink-0"
                          onError={e => { e.target.style.display = "none"; }} />
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-gray-900 truncate">
                          {(r.servicios || []).map(s => getLang(s, "title", lang)).join(", ") || tr("app.reserva")}
                        </p>
                        <p className="text-xs text-gray-500 mt-0.5">{formatViaje(r.checkin, r.checkout)}</p>
                      </div>
                      <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                        r.estado === "confirmada"         ? "bg-green-100 text-green-700"  :
                        r.estado === "confirmada_usuario" ? "bg-celeste-100 text-celeste-700"    :
                        r.estado === "cancelada"          ? "bg-red-100 text-red-700"       :
                        r.estado === "pagada"             ? "bg-purple-100 text-purple-700" :
                                                            "bg-yellow-100 text-yellow-700"
                      }`}>
                        {nombreEstado(r.estado)}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Grupo familiar */}
            <GrupoFamiliar userId={user.uid} />
          </>
        )}

        {/* ── SELLER */}
        {isSeller && (
          <>
            <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
              <div className="flex items-start justify-between mb-4">
                <h2 className="text-lg font-bold text-gray-900">{tr("perfil.miEmpresa")}</h2>
                <button onClick={openModal}
                  className="text-sm bg-primary-600 hover:bg-primary-700 text-white px-4 py-1.5 rounded-xl transition-colors">
                  {tr("app.editar")}
                </button>
              </div>

              {loadingCompany ? (
                <div className="animate-pulse space-y-2">
                  <div className="h-4 bg-gray-200 rounded w-1/2" />
                  <div className="h-3 bg-gray-200 rounded w-1/3" />
                </div>
              ) : companyData ? (
                <div className="flex items-center gap-5">
                  {companyData.logo ? (
                    <img src={companyData.logo} alt="Logo"
                      className="w-20 h-20 object-contain rounded-xl border border-gray-200" />
                  ) : (
                    <div className="w-20 h-20 bg-primary-50 rounded-xl flex items-center justify-center"><Building2Icon className="w-8 h-8 text-primary-400" /></div>
                  )}
                  <div className="space-y-1">
                    <p className="text-xl font-bold text-gray-900">{companyData.name}</p>
                    {companyData.telefono && <p className="text-sm text-gray-600 flex items-center gap-1.5"><PhoneIcon className="w-4 h-4" />{companyData.telefono}</p>}
                    {companyData.social && (
                      <a href={companyData.social} target="_blank" rel="noopener noreferrer"
                        className="text-sm text-primary-600 hover:underline flex items-center gap-1.5">
                        <LinkIcon className="w-4 h-4 flex-shrink-0" />{companyData.social}
                      </a>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-gray-500 text-sm">{tr("perfil.sinEmpresa")}</p>
              )}
            </section>

            {(servicesCount.length > 0 || reservationsCount.length > 0) && (
              <section className="grid md:grid-cols-2 gap-6">
                {servicesCount.length > 0 && (
                  <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                    <h3 className="font-bold text-gray-900 mb-4">{tr("perfil.serviciosMasReservados")}</h3>
                    <ResponsiveContainer width="100%" height={200}>
                      <PieChart>
                        <Pie data={servicesCount} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                          {servicesCount.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}
                {reservationsCount.length > 0 && (
                  <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                    <h3 className="font-bold text-gray-900 mb-4">{tr("perfil.reservasPorMes")}</h3>
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart data={reservationsCount}>
                        <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#007a4d" radius={[4,4,0,0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>
            )}
          </>
        )}

        {/* ── ADMIN */}
        {isAdmin && (
          <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 text-center">
            <SettingsIcon className="w-9 h-9 mx-auto mb-3 text-gray-500" />
            <h2 className="text-lg font-bold text-gray-900 mb-1">{tr("perfil.panelAdminTitulo")}</h2>
            <p className="text-gray-500 text-sm mb-4">
              {tr("perfil.panelAdminDesc")}
            </p>
            <a href="/admin"
              className="inline-block bg-primary-600 hover:bg-primary-700 text-white font-semibold px-6 py-2.5 rounded-xl transition-colors">
              {tr("perfil.irPanel")}
            </a>
          </section>
        )}
      </main>

      <Footer />

      {/* Modal editar empresa (seller) */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-4">{tr("perfil.editarEmpresa")}</h2>
            <div className="space-y-3">
              {[
                { label: tr("app.nombre"),          val: editedName,     set: setEditedName,     type: "text" },
                { label: tr("perfil.logoUrl"),       val: editedLogo,     set: setEditedLogo,     type: "text" },
                { label: tr("perfil.telefono"),         val: editedTelefono, set: setEditedTelefono, type: "tel"  },
                { label: tr("perfil.redSocial"), val: editedSocial,   set: setEditedSocial,   type: "url"  },
              ].map(({ label, val, set, type }, i) => (
                <div key={label}>
                  <label htmlFor={`empresa-dato-${i}`} className="block text-xs font-semibold text-gray-600 mb-1">{label}</label>
                  <input id={`empresa-dato-${i}`} type={type} value={val} onChange={e => set(e.target.value)}
                    className="w-full border-2 border-gray-200 focus:border-primary-400 rounded-xl px-3 py-2 text-sm outline-none transition-colors" />
                </div>
              ))}
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setShowModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold text-sm">
                {tr("app.cancelar")}
              </button>
              <button onClick={handleSaveChanges}
                className="flex-1 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-semibold text-sm">
                {tr("app.guardar")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Perfil;
