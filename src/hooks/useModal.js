import { useEffect, useRef } from "react";

// Ventana modal: toma el foco al abrirse, se cierra con Escape y al cerrarse
// devuelve el foco adonde estaba. El ref va en el elemento con role="dialog".
export const useModal = (onClose) => {
  const ref = useRef(null);
  const cerrar = useRef(onClose);
  useEffect(() => { cerrar.current = onClose; });

  useEffect(() => {
    const previo = document.activeElement;
    ref.current?.focus();
    const onKey = (e) => { if (e.key === "Escape") cerrar.current(); };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previo?.focus?.();
    };
  }, []);

  return ref;
};
