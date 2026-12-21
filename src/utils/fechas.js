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

// Checkout de una reserva ("AAAA-MM-DD" o el viejo "DD/MM/AAAA") -> Date local
const parseCheckout = (str) => {
  if (!str) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return new Date(`${str}T00:00:00`);
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(str)) {
    const [d, m, y] = str.split("/");
    return new Date(`${y}-${m}-${d}T00:00:00`);
  }
  return null;
};

// true si el viaje de la reserva terminó antes de hoy
export const yaTermino = (reserva) => {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const checkout = parseCheckout(reserva.checkout);
  return Boolean(checkout && checkout < hoy);
};
