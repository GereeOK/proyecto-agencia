// Formato de fechas legible para el usuario ("18 dic" / "18 dic – 22 dic").
// Las fechas del carrito y de las reservas se guardan como "AAAA-MM-DD".
import { format } from "date-fns";
import { es, enUS, fr, pt, it } from "date-fns/locale";
import i18n from "../i18n";

const LOCALES = { es, en: enUS, fr, pt, it };

const localeActual = () => LOCALES[(i18n.language || "es").slice(0, 2)] || es;

// "2026-12-18" -> Date al mediodía, para que el huso horario no corra el día.
const parse = (iso) => (iso ? new Date(`${iso}T12:00:00`) : null);

export const formatFecha = (iso) => {
  const d = parse(iso);
  if (!d || isNaN(d)) return iso || "";
  return format(d, "d MMM", { locale: localeActual() }).replace(".", "");
};

export const formatRango = (desde, hasta) => {
  if (!desde && !hasta) return "";
  if (!hasta) return formatFecha(desde);
  return `${formatFecha(desde)} – ${formatFecha(hasta)}`;
};
