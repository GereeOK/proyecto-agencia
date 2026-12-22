import { useTranslation } from "react-i18next";

// Mientras se resuelve la sesión o se descarga una pantalla
const Cargando = () => {
  const { t } = useTranslation();
  return <p role="status" className="flex h-screen items-center justify-center text-xl text-gray-600">{t("app.cargando")}</p>;
};

export default Cargando;
