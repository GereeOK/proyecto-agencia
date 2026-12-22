import { useState } from "react";
import { toast } from "sonner";
import { CATEGORIAS_QUEJA, saveQueja } from "../firebase/firestore";
import { useTranslation } from "react-i18next";
import { tr, trDato } from "../utils/tr";
import { useModal } from "../hooks/useModal";

const campoCls = "w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-300";

// Queja o reclamo del turista (RF-10): general o sobre una experiencia que reservó.
const ModalQueja = ({ user, reservas, onClose }) => {
  const dialogo = useModal(onClose);
  useTranslation(); // vuelve a renderizar al cambiar el idioma
  const [categoria, setCategoria] = useState("experiencia");
  const [servicioId, setServicioId] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [enviando, setEnviando] = useState(false);

  const experiencias = [
    ...new Map(reservas.flatMap((r) => r.servicios || []).filter((s) => s.id).map((s) => [s.id, s])).values(),
  ];

  const handleEnviar = async (e) => {
    e.preventDefault();
    if (!descripcion.trim()) { toast.error(tr("app.contanosQuePaso")); return; }
    setEnviando(true);
    try {
      await saveQueja({
        user,
        categoria,
        descripcion: descripcion.trim(),
        servicio: experiencias.find((s) => s.id === servicioId),
      });
      toast.success(tr("app.recibimosTuQuejaLaVaA"));
      onClose();
    } catch (err) {
      console.error("Error enviando queja:", err);
      toast.error(tr("app.noSePudoEnviarLaQueja"));
      setEnviando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60" onClick={onClose}>
      <form ref={dialogo} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="queja-titulo"
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 text-left outline-none" onClick={(e) => e.stopPropagation()} onSubmit={handleEnviar}>
        <h3 id="queja-titulo" className="font-bold text-gray-900 mb-1">{tr("app.enviarUnaQuejaOReclamo")}</h3>
        <p className="text-xs text-gray-500 mb-4">{tr("app.laRecibeElEquipoDeBaires")}</p>

        <label htmlFor="queja-categoria" className="block text-xs font-medium text-gray-600 mb-1">{tr("app.categoria")}</label>
        <select id="queja-categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)} className={`${campoCls} mb-3`}>
          {Object.entries(CATEGORIAS_QUEJA).map(([clave, label]) => (
            <option key={clave} value={clave}>{trDato(label)}</option>
          ))}
        </select>

        <label htmlFor="queja-experiencia" className="block text-xs font-medium text-gray-600 mb-1">{tr("app.experienciaOpcional")}</label>
        <select id="queja-experiencia" value={servicioId} onChange={(e) => setServicioId(e.target.value)} className={`${campoCls} mb-3`}>
          <option value="">{tr("app.quejaGeneral")}</option>
          {experiencias.map((s) => (
            <option key={s.id} value={s.id}>{s.title}</option>
          ))}
        </select>

        <label htmlFor="queja-descripcion" className="block text-xs font-medium text-gray-600 mb-1">{tr("app.descripcion")}</label>
        <textarea id="queja-descripcion" rows={5} maxLength={2000} required value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)} className={`${campoCls} resize-none`} />

        <div className="flex gap-2 mt-4">
          <button type="submit" disabled={enviando}
            className="flex-1 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white font-bold py-2.5 rounded-xl text-sm transition-colors">
            {enviando ? tr("app.enviando") : tr("app.enviar")}
          </button>
          <button type="button" onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-sm text-gray-500 hover:bg-gray-100 transition-colors">
            {tr("app.cancelar")}
          </button>
        </div>
      </form>
    </div>
  );
};

export default ModalQueja;
