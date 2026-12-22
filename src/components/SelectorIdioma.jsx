import { useTranslation } from "react-i18next";
import { useAuth } from "../context/authContext";

export const IDIOMAS = [
  { code: "es", label: "Español" },
  { code: "en", label: "English" },
];

// Español o inglés, a un toque. Con sesión iniciada queda en el perfil; antes de
// entrar se recuerda y se guarda en el perfil al iniciar sesión.
const SelectorIdioma = ({ oscuro = false }) => {
  const { t, i18n } = useTranslation();
  const { cambiarIdioma } = useAuth();
  const actual = i18n.language?.startsWith("en") ? "en" : "es";
  return (
    <div role="group" aria-label={t("nav.idioma")}
      className={`inline-flex rounded-xl p-1 ${oscuro ? "bg-black/20" : "bg-gray-100"}`}>
      {IDIOMAS.map(({ code, label }) => (
        <button key={code} type="button" lang={code} aria-pressed={actual === code} onClick={() => cambiarIdioma(code)}
          className={`min-h-9 px-4 rounded-lg text-sm font-semibold transition-colors ${
            actual === code ? "bg-white text-primary-800 shadow-sm" : oscuro ? "text-white hover:bg-white/10" : "text-gray-700 hover:bg-gray-200"}`}>
          {label}
        </button>
      ))}
    </div>
  );
};

export default SelectorIdioma;
