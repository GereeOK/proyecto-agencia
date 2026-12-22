// Reemplaza a window.confirm con una ventana propia:
//   if (!(await confirmar("¿Borrar el paquete?", { accion: "Borrar", peligro: true }))) return;
// La ventana la dibuja <Confirmacion />, que está una sola vez en App.
let mostrar = null;

export const alConfirmar = (fn) => {
  mostrar = fn;
  return () => { if (mostrar === fn) mostrar = null; };
};

export const confirmar = (titulo, opciones = {}) =>
  new Promise((responder) => {
    if (!mostrar) { responder(false); return; }
    mostrar({ titulo, ...opciones, responder });
  });
