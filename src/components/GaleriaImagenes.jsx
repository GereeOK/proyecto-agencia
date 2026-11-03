import { useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

const PLACEHOLDER = "https://placehold.co/800x256?text=Sin+imagen";

// Carrusel de imágenes con flechas e indicadores. Con una sola imagen se ve como antes.
const GaleriaImagenes = ({ imagenes, alt, className = "w-full h-64 object-cover" }) => {
  const [actual, setActual] = useState(0);
  const total = imagenes.length;
  const indice = total > 0 ? Math.min(actual, total - 1) : 0;

  const ir = (delta) => setActual((indice + delta + total) % total);

  return (
    <div className="relative group">
      <img
        src={imagenes[indice] || PLACEHOLDER}
        alt={total > 1 ? `${alt} (${indice + 1} de ${total})` : alt}
        className={className}
        onError={(e) => { e.target.src = PLACEHOLDER; }}
      />
      {total > 1 && (
        <>
          <button type="button" onClick={() => ir(-1)} aria-label="Imagen anterior"
            className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 shadow flex items-center justify-center hover:bg-white">
            <ChevronLeftIcon className="w-5 h-5 text-gray-700" />
          </button>
          <button type="button" onClick={() => ir(1)} aria-label="Imagen siguiente"
            className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 shadow flex items-center justify-center hover:bg-white">
            <ChevronRightIcon className="w-5 h-5 text-gray-700" />
          </button>
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5">
            {imagenes.map((_, i) => (
              <button key={i} type="button" onClick={() => setActual(i)} aria-label={`Ver imagen ${i + 1}`}
                className={`rounded-full transition-all ${i === indice ? "w-2.5 h-2.5 bg-white" : "w-2 h-2 bg-white/60"}`} />
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default GaleriaImagenes;
