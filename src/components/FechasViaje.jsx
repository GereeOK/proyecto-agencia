import { useCarrito } from "../context/carritoContext";
import { tr } from "../utils/tr";

// Fechas del viaje como filtro en línea (antes era una pantalla completa
// obligatoria). Se puede ver el catálogo sin elegir fechas; se piden recién
// al agregar algo al carrito.
const FechasViaje = ({ variante = "claro" }) => {
  const { carrito, setFechas } = useCarrito();
  const hoy = new Date().toISOString().split("T")[0];
  const oscuro = variante === "oscuro";

  const cambiarCheckin = (v) => {
    // Si la salida queda antes de la llegada, se limpia
    const checkout = carrito.checkout && carrito.checkout <= v ? "" : carrito.checkout;
    setFechas(v, checkout);
  };

  const labelCls = `block text-xs font-semibold uppercase tracking-wide mb-1 ${oscuro ? "text-gray-300" : "text-gray-600"}`;
  const inputCls = `w-full rounded-xl px-3 py-2 text-sm outline-none border-2 transition-colors ${
    oscuro ? "bg-white text-gray-900 border-transparent focus:border-primary-400" : "bg-white text-gray-900 border-gray-200 focus:border-primary-500"}`;

  return (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <label htmlFor={`checkin-${variante}`} className={labelCls}>{tr("servicios.llegada")}</label>
        <input id={`checkin-${variante}`} type="date" min={hoy} value={carrito.checkin}
          onChange={(e) => cambiarCheckin(e.target.value)} className={inputCls} />
      </div>
      <div>
        <label htmlFor={`checkout-${variante}`} className={labelCls}>{tr("servicios.salida")}</label>
        <input id={`checkout-${variante}`} type="date" min={carrito.checkin || hoy} value={carrito.checkout}
          onChange={(e) => setFechas(carrito.checkin, e.target.value)} className={inputCls} />
      </div>
    </div>
  );
};

export default FechasViaje;
