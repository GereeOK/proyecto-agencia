import { useState, useEffect, useMemo } from "react";
import { toast } from "sonner";
import { useAuth } from "../context/authContext";
import {
  subscribeToReservasByUser,
  fetchServicios,
  deleteReserva,
} from "../firebase/firestore";
import { yaTermino } from "../utils/fechas";
import { tr } from "../utils/tr";

// Suma a cada servicio reservado su ficha del catálogo y resuelve el estado visible
const completar = (reserva, serviciosMap) => {
  const servicios = (reserva.servicios || []).map((srv) => {
    if (typeof srv === "string") return serviciosMap[srv] || { id: srv };
    const ficha = serviciosMap[srv.id] || {};
    return { ...ficha, ...srv, id: srv.id || ficha.id };
  });

  // "finalizada" solo se muestra: las reglas no dejan al turista escribir ese estado
  let estado = reserva.estado || "pendiente";
  if (yaTermino(reserva) && (estado === "confirmada" || estado === "pagada")) {
    estado = "finalizada";
  }

  // Las reglas solo aceptan reseñas de reservas guardadas como pagada o finalizada
  const puedeResenar = ["pagada", "finalizada"].includes(reserva.estado);

  return { ...reserva, estado, puedeResenar, servicios };
};

const fechaDe = (r) => r.timestamp?.toDate?.() ?? new Date(0);

export const useMisReservas = () => {
  const { user, loading: authLoading } = useAuth();
  const email = user?.email;
  const [guardadas, setGuardadas] = useState(null);
  const [serviciosMap, setServiciosMap] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!email) return;
    const fallo = (err) => {
      console.error("Error al traer reservas:", err);
      setError(tr("app.errorAlCargarTusReservas"));
    };
    fetchServicios()
      .then((lista) => setServiciosMap(Object.fromEntries(lista.map((s) => [s.id, s]))))
      .catch(fallo);
    const dejarDeEscuchar = subscribeToReservasByUser(email, (lista) => { setGuardadas(lista); setError(null); }, fallo);
    return () => { dejarDeEscuchar(); setGuardadas(null); setError(null); };
  }, [email]);

  const reservas = useMemo(() => {
    if (!guardadas || !serviciosMap) return [];
    return guardadas.map((r) => completar(r, serviciosMap)).sort((a, b) => fechaDe(b) - fechaDe(a));
  }, [guardadas, serviciosMap]);

  const loading = authLoading || Boolean(email && !error && (!guardadas || !serviciosMap));

  const handleDelete = async (reservaId) => {
    try {
      await deleteReserva(reservaId);
      toast.success(tr("app.reservaEliminada"));
    } catch (err) {
      console.error("Error eliminando reserva:", err);
      toast.error(tr("app.noSePudoEliminarLaReserva"));
    }
  };

  return { reservas, loading, error, handleDelete };
};
