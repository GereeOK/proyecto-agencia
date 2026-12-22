import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { tr } from "../utils/tr";
import { alConfirmar } from "../utils/confirmar";

// <dialog> atrapa el foco y se cierra con Escape sin código extra
const Confirmacion = () => {
  useTranslation();
  const [pedido, setPedido] = useState(null);
  const ref = useRef(null);

  useEffect(() => alConfirmar(setPedido), []);
  useEffect(() => { if (pedido) ref.current?.showModal(); }, [pedido]);

  if (!pedido) return null;

  const responder = (ok) => {
    pedido.responder(ok);
    setPedido(null);
  };

  return (
    <dialog ref={ref} aria-labelledby="confirmacion-titulo" aria-describedby={pedido.detalle ? "confirmacion-detalle" : undefined}
      onCancel={(e) => { e.preventDefault(); responder(false); }}
      className="w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-white p-6 text-left shadow-2xl backdrop:bg-black/60">
      <h2 id="confirmacion-titulo" className="text-lg font-bold text-gray-900 break-words">{pedido.titulo}</h2>
      {pedido.detalle && <p id="confirmacion-detalle" className="mt-2 text-sm text-gray-600">{pedido.detalle}</p>}
      <div className="mt-6 flex gap-3">
        <button type="button" autoFocus onClick={() => responder(false)}
          className="flex-1 rounded-xl bg-gray-100 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-200">
          {pedido.cancelar || tr("app.cancelar")}
        </button>
        <button type="button" onClick={() => responder(true)}
          className={`flex-1 rounded-xl py-2.5 text-sm font-semibold text-white ${pedido.peligro ? "bg-red-600 hover:bg-red-700" : "bg-primary-600 hover:bg-primary-700"}`}>
          {pedido.accion}
        </button>
      </div>
    </dialog>
  );
};

export default Confirmacion;
