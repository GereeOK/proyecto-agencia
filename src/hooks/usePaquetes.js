import { useEffect, useState } from "react";
import { fetchPaquetesActivos, fetchServiciosActivos } from "../firebase/firestore";

// Paquetes publicados con las fichas de sus actividades. Si una actividad se
// despublicó, el paquete no se muestra: no se podría reservar completo.
export const usePaquetes = () => {
  const [estado, setEstado] = useState({ paquetes: [], loading: true, error: false });
  useEffect(() => {
    Promise.all([fetchPaquetesActivos(), fetchServiciosActivos()])
      .then(([paquetes, servicios]) => {
        const porId = Object.fromEntries(servicios.map((s) => [s.id, s]));
        const completos = paquetes
          .map((p) => ({ ...p, actividades: (p.servicios || []).map((id) => porId[id]) }))
          .filter((p) => p.actividades.length > 0 && p.actividades.every(Boolean))
          .sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99) || (a.nombre || "").localeCompare(b.nombre || ""));
        setEstado({ paquetes: completos, loading: false, error: false });
      })
      .catch((err) => {
        console.error("Error al cargar los paquetes:", err);
        setEstado({ paquetes: [], loading: false, error: true });
      });
  }, []);
  return estado;
};
