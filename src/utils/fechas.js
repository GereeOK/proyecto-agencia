// Formato de fechas legible para el usuario ("18 dic" / "18 dic – 22 dic").
// Las fechas del carrito y de las reservas se guardan como "AAAA-MM-DD".
import { format } from "date-fns";
import { es, enUS } from "date-fns/locale";
import i18n from "../i18n";
import { hoyIso, isoDe } from "./disponibilidad";

const LOCALES = { es, en: enUS };

const localeActual = () => LOCALES[(i18n.language || "es").slice(0, 2)] || es;

// "2026-12-18" -> Date al mediodía, para que el huso horario no corra el día.
const parse = (iso) => (iso ? new Date(`${iso}T12:00:00`) : null);

export const formatFecha = (iso) => {
  const d = parse(iso);
  if (!d || isNaN(d)) return iso || "";
  return format(d, localeActual() === enUS ? "MMM d" : "d MMM", { locale: localeActual() }).replace(".", "");
};

export const formatRango = (desde, hasta) => {
  if (!desde && !hasta) return "";
  if (!hasta) return formatFecha(desde);
  return `${formatFecha(desde)} – ${formatFecha(hasta)}`;
};

// "martes 29 de diciembre" / "Tuesday, December 29"
export const formatDia = (iso) => {
  const d = parse(iso);
  if (!d || isNaN(d)) return iso || "";
  const texto = format(d, localeActual() === enUS ? "EEEE, MMMM d" : "EEEE d 'de' MMMM", { locale: localeActual() });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};

const formatConAnio = (iso) => {
  const patron = localeActual() === enUS ? "MMM d, yyyy" : "d MMM yyyy";
  return format(parse(iso), patron, { locale: localeActual() }).replace(".", "");
};

// Fechas de un viaje, con el año: "28 dic – 31 dic 2026" o "30 dic 2026 – 2 ene 2027"
export const formatViaje = (desde, hasta) => {
  if (!desde && !hasta) return "";
  if (!hasta || !desde || isNaN(parse(desde)) || isNaN(parse(hasta))) return formatRango(desde, hasta);
  const inicio = desde.slice(0, 4) === hasta.slice(0, 4) ? formatFecha(desde) : formatConAnio(desde);
  return `${inicio} – ${formatConAnio(hasta)}`;
};

// Hasta cuándo se ofrece un servicio ("hasta el 2 dic 2027"). Va con el año
// porque puede durar más de uno. Si ya empezó, no se dice desde cuándo.
export const formatVigencia = (servicio) => {
  const desde = isoDe(servicio.from);
  const hasta = isoDe(servicio.until);
  const falta = desde && desde > hoyIso();
  if (falta && hasta) return `${formatConAnio(desde)} – ${formatConAnio(hasta)}`;
  if (hasta) return i18n.t("app.hastaFecha", { fecha: formatConAnio(hasta) });
  return falta ? i18n.t("app.desdeFecha", { fecha: formatConAnio(desde) }) : "";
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
