// carritoContext.jsx
// Contexto global del carrito de reserva. Persiste en sessionStorage para que
// no se pierda si el usuario navega entre páginas durante la misma sesión.
// Se resetea al confirmar la reserva o al cerrar el navegador.

import { createContext, useContext, useState, useEffect } from "react";
import { paqueteCompleto } from "../utils/paquetes";

const CarritoContext = createContext();
export const useCarrito = () => useContext(CarritoContext);

const STORAGE_KEY = "baires_carrito";

const cargarDesdeSession = () => {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : { items: [], checkin: "", checkout: "", personas: 1 };
  } catch {
    return { items: [], checkin: "", checkout: "", personas: 1 };
  }
};

export const CarritoProvider = ({ children }) => {
  const [carrito, setCarrito] = useState(cargarDesdeSession);

  // Sincronizar con sessionStorage cada vez que cambia
  useEffect(() => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(carrito));
  }, [carrito]);

  const setFechas = (checkin, checkout) =>
    setCarrito((prev) => ({ ...prev, checkin, checkout }));

  const setPersonas = (personas) =>
    setCarrito((prev) => ({ ...prev, personas }));

  const agregarItem = (servicio) => {
    setCarrito((prev) => {
      // No duplicar el mismo servicio
      if (prev.items.find((i) => i.id === servicio.id)) return prev;
      return { ...prev, items: [...prev.items, servicio] };
    });
  };

  // Hay un paquete por reserva: si ya había otro, se cambia. Las actividades
  // sueltas quedan.
  const agregarPaquete = (paquete, items) =>
    setCarrito((prev) => {
      const salen = new Set([...(prev.paquete?.servicios || []), ...paquete.servicios]);
      return { ...prev, paquete, items: [...items, ...prev.items.filter((i) => !salen.has(i.id))] };
    });

  // Sin una de sus actividades, el paquete pierde el descuento
  const quitarItem = (servicioId) =>
    setCarrito((prev) => {
      const items = prev.items.filter((i) => i.id !== servicioId);
      return { ...prev, items, paquete: paqueteCompleto(prev.paquete, items) ? prev.paquete : null };
    });

  // Vive en el carrito para no perderse si hay que volver a iniciar sesión
  const setComentario = (comentario) =>
    setCarrito((prev) => ({ ...prev, comentario }));

  const limpiarCarrito = () =>
    setCarrito({ items: [], checkin: "", checkout: "", personas: 1 });

  const estaEnCarrito = (servicioId) =>
    carrito.items.some((i) => i.id === servicioId);

  return (
    <CarritoContext.Provider
      value={{
        carrito,
        setFechas,
        setPersonas,
        agregarItem,
        agregarPaquete,
        quitarItem,
        setComentario,
        limpiarCarrito,
        estaEnCarrito,
      }}
    >
      {children}
    </CarritoContext.Provider>
  );
};
