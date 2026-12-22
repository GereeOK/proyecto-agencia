import { useState } from "react";
import { ArrowUpIcon, PlusIcon, Trash2Icon } from "lucide-react";

const MAX_IMAGENES = 8;

// Editor de la galería: lista de URLs con miniatura. La primera es la portada.
const EditorGaleria = ({ imagenes, onChange }) => {
  const [nueva, setNueva] = useState("");

  const agregar = () => {
    const url = nueva.trim();
    if (!url || imagenes.includes(url) || imagenes.length >= MAX_IMAGENES) return;
    onChange([...imagenes, url]);
    setNueva("");
  };

  const quitar = (i) => onChange(imagenes.filter((_, j) => j !== i));

  const hacerPortada = (i) => onChange([imagenes[i], ...imagenes.filter((_, j) => j !== i)]);

  return (
    <div className="space-y-2">
      {imagenes.length > 0 && (
        <ul className="space-y-2">
          {imagenes.map((url, i) => (
            <li key={url} className="flex items-center gap-2 border border-gray-200 rounded-lg p-1.5">
              <img src={url} alt="" className="w-14 h-10 object-cover rounded flex-shrink-0 bg-gray-100"
                onError={(e) => { e.target.style.visibility = "hidden"; }} />
              <span className="flex-1 min-w-0 truncate text-xs text-gray-500" title={url}>{url}</span>
              {i === 0 ? (
                <span className="text-[10px] font-semibold uppercase text-primary-600 bg-primary-50 px-1.5 py-0.5 rounded">Portada</span>
              ) : (
                <button type="button" onClick={() => hacerPortada(i)} title="Usar como portada"
                  className="p-1 text-gray-500 hover:text-primary-600">
                  <ArrowUpIcon className="w-4 h-4" />
                </button>
              )}
              <button type="button" onClick={() => quitar(i)} title="Quitar imagen"
                className="p-1 text-gray-500 hover:text-red-600">
                <Trash2Icon className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {imagenes.length < MAX_IMAGENES && (
        <div className="flex gap-2">
          <input
            type="url"
            value={nueva}
            onChange={(e) => setNueva(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); agregar(); } }}
            placeholder="https://..."
            className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-300"
          />
          <button type="button" onClick={agregar}
            className="inline-flex items-center gap-1 px-3 py-2 text-sm font-semibold rounded-lg bg-primary-50 text-primary-700 hover:bg-primary-100">
            <PlusIcon className="w-4 h-4" />Agregar
          </button>
        </div>
      )}
      <p className="text-xs text-gray-500">
        Hasta {MAX_IMAGENES} imágenes. La primera es la portada que se ve en las tarjetas.
      </p>
    </div>
  );
};

export default EditorGaleria;
