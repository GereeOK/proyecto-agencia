import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { useAuth } from "../context/authContext";
import {
  fetchReservasByUser,
  fetchServicios,
  deleteReserva,
} from "../firebase/firestore";
import { yaTermino } from "../utils/fechas";
import { tr } from "../utils/tr";

export const useMisReservas = () => {
  const { user, loading: authLoading } = useAuth();
  const [reservas, setReservas] = useState([]);
  const [serviciosDisponibles, setServiciosDisponibles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [reservasData, serviciosData] = await Promise.all([
        fetchReservasByUser(user.email),
        fetchServicios(),
      ]);

      const serviciosMap = {};
      serviciosData.forEach((s) => { serviciosMap[s.id] = s; });

      const reservasConServicios = reservasData.map((reserva) => {
        const serviciosCompletos = (reserva.servicios || []).map((srv) => {
          if (typeof srv === "string") return serviciosMap[srv] || { id: srv };
          const fromFirestore = serviciosMap[srv.id] || {};
          return {
            ...fromFirestore,
            ...srv,
            id: srv.id || fromFirestore.id,
          };
        });

        // "finalizada" solo se muestra: las reglas no dejan al turista escribir ese estado
        let estado = reserva.estado || "pendiente";
        if (yaTermino(reserva) && (estado === "confirmada" || estado === "pagada")) {
          estado = "finalizada";
        }

        // Las reglas solo aceptan reseñas de reservas guardadas como pagada o finalizada
        const puedeResenar = ["pagada", "finalizada"].includes(reserva.estado);

        return { ...reserva, estado, puedeResenar, servicios: serviciosCompletos };
      });

      reservasConServicios.sort((a, b) => {
        const fechaA = a.timestamp?.toDate?.() ?? new Date(0);
        const fechaB = b.timestamp?.toDate?.() ?? new Date(0);
        return fechaB - fechaA;
      });

      setReservas(reservasConServicios);
      setServiciosDisponibles(serviciosData);
    } catch (err) {
      console.error("Error al traer reservas:", err);
      setError(tr("app.errorAlCargarTusReservas"));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading && user) loadData();
    else if (!user && !authLoading) { setReservas([]); setLoading(false); }
  }, [authLoading, user, loadData]);

  // Solo refresca la lista: quien llama ya guardó en Firestore. Reescribir acá
  // la reserva entera choca con las reglas (el turista no puede tocar todos los
  // campos, ni nada si ya la confirmó) y la lista quedaba con los datos viejos.
  const handleUpdate = (reservaActualizada) =>
    setReservas((prev) =>
      prev.map((r) => r.id === reservaActualizada.id ? { ...r, ...reservaActualizada } : r)
    );

  const handleDelete = async (reservaId) => {
    try {
      await deleteReserva(reservaId);
      setReservas((prev) => prev.filter((r) => r.id !== reservaId));
      toast.success(tr("app.reservaEliminada"));
    } catch (err) {
      console.error("Error eliminando reserva:", err);
      toast.error(tr("app.noSePudoEliminarLaReserva"));
    }
  };

  return { reservas, serviciosDisponibles, loading, error, handleUpdate, handleDelete };
};
