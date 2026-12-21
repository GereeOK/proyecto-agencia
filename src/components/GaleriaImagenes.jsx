import { useId, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, InfoIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { tr } from "../utils/tr";

const PLACEHOLDER = "https://placehold.co/800x256?text=Sin+imagen";

// Carrusel de imágenes con flechas e indicadores. Con una sola imagen se ve como antes.
// `creditos` va alineado con `imagenes`; si la foto visible tiene crédito, aparece un
// botón de información que lo muestra (lo exigen las licencias Creative Commons).
const GaleriaImagenes = ({ imagenes, creditos = [], alt, className = "w-full h-64 object-cover" }) => {
  useTranslation(); // vuelve a renderizar al cambiar el idioma
  const [actual, setActual] = useState(0);
  const [verCredito, setVerCredito] = useState(false);
  const creditoId = useId();
  const total = imagenes.length;
  const indice = total > 0 ? Math.min(actual, total - 1) : 0;
  const credito = creditos[indice] || "";

  const ir = (delta) => setActual((indice + delta + total) % total);

  return (
    <div className="relative group">
      <img
        src={imagenes[indice] || PLACEHOLDER}
        alt={total > 1 ? tr("app.imagenNDe", { alt, n: indice + 1, total }) : alt}
        className={className}
        onError={(e) => { e.target.src = PLACEHOLDER; }}
      />
      {total > 1 && (
        <>
          <button type="button" onClick={() => ir(-1)} aria-label={tr("app.imagenAnterior")}
            className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 shadow flex items-center justify-center hover:bg-white">
            <ChevronLeftIcon className="w-5 h-5 text-gray-700" />
          </button>
          <button type="button" onClick={() => ir(1)} aria-label={tr("app.imagenSiguiente")}
            className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 shadow flex items-center justify-center hover:bg-white">
            <ChevronRightIcon className="w-5 h-5 text-gray-700" />
          </button>
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5">
            {imagenes.map((_, i) => (
              <button key={i} type="button" onClick={() => setActual(i)} aria-label={tr("app.verImagen", { n: i + 1 })}
                className={`rounded-full transition-all ${i === indice ? "w-2.5 h-2.5 bg-white" : "w-2 h-2 bg-white/60"}`} />
            ))}
          </div>
        </>
      )}
      {credito && (
        // El globo va arriba del botón para no tapar los puntos indicadores
        <div className="absolute bottom-3 right-3 flex flex-col items-end gap-2">
          {verCredito && (
            <p id={creditoId} role="note"
              className="max-w-[16rem] rounded-lg bg-black/75 px-2.5 py-1.5 text-xs text-white shadow">
              {credito}
            </p>
          )}
          <button type="button" onClick={() => setVerCredito((v) => !v)}
            aria-label={verCredito ? tr("app.ocultarCreditoDeLaFoto") : tr("app.verCreditoDeLaFoto")}
            aria-expanded={verCredito} aria-controls={verCredito ? creditoId : undefined}
            className="w-8 h-8 shrink-0 rounded-full bg-white/90 shadow flex items-center justify-center hover:bg-white">
            <InfoIcon className="w-4 h-4 text-gray-700" />
          </button>
        </div>
      )}
    </div>
  );
};

export default GaleriaImagenes;
