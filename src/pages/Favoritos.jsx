import React, { useEffect, useState } from "react";
import { ClockIcon, HeartIcon, MapPinIcon } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import Navbar from "../components/navbar";
import Footer from "../components/footer";
import { useAuth } from "../context/authContext";
import { getFavoritos, toggleFavorito } from "../firebase/firestore";
import { useTranslation } from "react-i18next";
import { tr } from "../utils/tr";
import { getLang } from "../utils/translate";
import { enIngles } from "../utils/glosario";

const formatARS = (n) => Number(n || 0).toLocaleString("es-AR");

const Favoritos = () => {
  const lang = useTranslation().i18n.language;
  const { user } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    getFavoritos(user.uid)
      .then(setItems)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [user]);

  const handleQuitar = async (servicio) => {
    await toggleFavorito(user.uid, servicio);
    setItems((prev) => prev.filter((i) => i.id !== servicio.id));
  };

  return (
    <div className="flex flex-col min-h-screen bg-gray-50">
      <Navbar />

      <div className="bg-primary-900 text-white py-10 px-4 text-center">
        <h1 className="text-3xl font-bold mb-1">{tr("app.misFavoritos")}</h1>
        <p className="text-gray-400 text-sm mt-1">{tr("app.lasExperienciasQueGuardasteParaDespues")}</p>
      </div>

      <main className="flex-grow container mx-auto px-4 py-8 max-w-5xl">
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white rounded-2xl shadow-sm overflow-hidden animate-pulse">
                <div className="w-full h-44 bg-gray-200" />
                <div className="p-4 space-y-2">
                  <div className="h-4 bg-gray-200 rounded w-3/4" />
                  <div className="h-3 bg-gray-200 rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="text-center py-20">
            <HeartIcon className="w-12 h-12 mx-auto mb-4 text-gray-300" />
            <p className="text-gray-600 text-lg font-medium mb-2">{tr("app.todaviaNoGuardasteNada")}</p>
            <p className="text-gray-400 text-sm mb-6">{tr("app.tocaElCorazonEnCualquierExperiencia")}</p>
            <Link
              to="/servicios"
              className="bg-primary-600 hover:bg-primary-700 text-white font-semibold px-6 py-3 rounded-xl transition-colors"
            >
              {tr("app.explorarExperiencias")}
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {items.map((s) => (
              <div key={s.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-lg transition-shadow">
                <div className="relative">
                  <img
                    src={s.image || "https://placehold.co/400x192?text=Sin+imagen"}
                    alt={s.title}
                    className="w-full h-44 object-cover"
                    onError={(e) => { e.target.src = "https://placehold.co/400x192?text=Sin+imagen"; }}
                  />
                  <button
                    onClick={() => handleQuitar(s)}
                    className="absolute top-3 right-3 w-8 h-8 flex items-center justify-center rounded-full bg-white/90 shadow hover:bg-white"
                    title={tr("app.quitarDeFavoritos")}
                  >
                    <svg className="w-4 h-4 text-red-500 fill-red-500" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"/>
                    </svg>
                  </button>
                </div>
                <div className="p-4">
                  <h3 className="font-bold text-gray-900 mb-1 line-clamp-1">{getLang(s, "title", lang)}</h3>
                  <div className="flex gap-3 text-xs text-gray-400 mb-3">
                    {s.duracion && <span className="inline-flex items-center gap-1"><ClockIcon className="w-3.5 h-3.5" />{enIngles(s.duracion, lang)}</span>}
                    {s.ubicacion && <span className="inline-flex items-center gap-1 min-w-0"><MapPinIcon className="w-3.5 h-3.5 flex-shrink-0" /><span className="truncate">{s.ubicacion}</span></span>}
                  </div>
                  {s.price && (
                    <p className="text-sm font-bold text-primary-600 mb-3">
                      {tr("app.desde")}{formatARS(s.price)} <span className="font-normal text-gray-400">{tr("app.persona")}</span>
                    </p>
                  )}
                  <button
                    onClick={() => navigate("/servicios")}
                    className="w-full bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold py-2 rounded-xl transition-colors"
                  >
                    {tr("app.reservar")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
};

export default Favoritos;
