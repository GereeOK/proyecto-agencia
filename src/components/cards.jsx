import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchServiciosActivos } from "../firebase/firestore";
import { useTranslation } from "react-i18next";
import { getLang, useLang } from "../utils/translate";

const Cards = () => {
  const [cards, setCards] = useState([]);
  const navigate = useNavigate();
  const { t } = useTranslation();
  const lang = useLang();

  useEffect(() => {
    const cargarServicios = async () => {
      const data = await fetchServiciosActivos();
      setCards(data.slice(0, 9));
    };
    cargarServicios();
  }, []);

  // Abre el catálogo con esta experiencia ya seleccionada
  const handleReservarClick = (id) => {
    navigate(`/servicios?id=${encodeURIComponent(id)}`);
  };

  return (
    <section id="servicios" className="text-gray-600 body-font">
      <div className="container px-5 py-24 mx-auto">
        <div className="w-full text-center mb-10">
          <h1 className="sm:text-3xl text-2xl font-medium title-font mb-2 text-gray-900">
            {t("cards.titulo")}
          </h1>
          <p className="text-gray-500">{t("cards.subtitulo")}</p>
          <div className="h-1 w-20 bg-primary-500 rounded mx-auto mt-4"></div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {cards.map((card) => (
            <div key={card.id} className="bg-gray-100 p-6 rounded-lg">
              <img className="h-40 rounded w-full object-cover object-center mb-6" src={card.image} loading="lazy" alt={getLang(card, "title", lang)} />
              <h2 className="text-lg text-gray-900 font-medium title-font mb-2">{getLang(card, "title", lang)}</h2>
              <p className="leading-relaxed text-base mb-4">{getLang(card, "description", lang)}</p>
              <div className="flex justify-end">
                <button
                  onClick={() => handleReservarClick(card.id)}
                  className="text-white bg-primary-600 hover:bg-primary-700 py-2 px-4 rounded text-sm"
                >
                  {t("cards.reservar")}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Cards;
