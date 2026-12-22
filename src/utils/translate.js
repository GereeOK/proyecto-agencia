import { useTranslation } from "react-i18next";
import { protegerNombres } from "./glosario";

const TARGET_LANGS = ["en"];
const TRANSLATABLE = ["title", "description", "incluye"];

// Cuando se acaba la cuota gratis o el texto es muy largo, MyMemory manda el
// error en el lugar de la traducción, y así quedó guardado en varios servicios.
const ES_ERROR = /MYMEMORY WARNING|QUERY LENGTH LIMIT|INVALID LANGUAGE PAIR/i;
export const traduccionValida = (texto) => Boolean(texto?.trim()) && !ES_ERROR.test(texto);

export const translateServicio = async (form) => {
  const calls = [];
  for (const lang of TARGET_LANGS) {
    for (const field of TRANSLATABLE) {
      const text = form[field];
      if (!text?.trim()) continue;
      calls.push({ lang, field, text });
    }
  }

  const results = {};
  // Limpia las traducciones que en realidad son un error guardado
  for (const lang of TARGET_LANGS) {
    for (const field of TRANSLATABLE) {
      const clave = `${field}_${lang}`;
      if (form[clave] && !traduccionValida(form[clave])) results[clave] = "";
    }
  }
  await Promise.all(
    calls.map(async ({ lang, field, text }) => {
      try {
        const { protegido, reponer } = protegerNombres(text);
        const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(protegido)}&langpair=es|${lang}`;
        const res = await fetch(url);
        const data = await res.json();
        const translated = data.responseData?.translatedText;
        const final = Number(data.responseStatus) === 200 && traduccionValida(translated) ? reponer(translated) : null;
        if (final && final !== text) results[`${field}_${lang}`] = final;
      } catch {
        // silently skip — display will fallback to ES
      }
    })
  );

  return results;
};

export const getLang = (obj, field, lang) => {
  if (!obj) return "";
  const code = lang?.slice(0, 2);
  if (!code || code === "es") return obj[field] ?? "";
  const traducido = obj[`${field}_${code}`];
  return traduccionValida(traducido) ? traducido : obj[field] || "";
};

// Hook que garantiza re-render al cambiar idioma
export const useLang = () => {
  const { i18n } = useTranslation();
  return i18n.language;
};
