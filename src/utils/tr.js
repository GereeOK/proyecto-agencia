import i18n from "../i18n";

// Traducción fuera de un hook (constantes, funciones sueltas, hooks propios).
// La página que lo usa tiene que llamar a useTranslation() para volver a
// renderizarse cuando cambia el idioma.
export const tr = (clave, valores) => i18n.t(clave, valores);

// Nombre visible de cada estado de una reserva
const ESTADOS = {
  pendiente: "app.pendiente",
  confirmada_usuario: "app.esperandoSeller",
  confirmada: "app.confirmada",
  cancelada: "app.cancelada",
  pagada: "app.pagada",
  finalizada: "app.finalizada",
};
export const nombreEstado = (estado) => tr(ESTADOS[estado] || ESTADOS.pendiente);

// Valores que se guardan en Firestore en español y se muestran traducidos:
// categorías de servicios, parentescos y categorías de quejas.
const DATOS = {
  Todas: "app.todas",
  Tours: "app.tours",
  Gastronomia: "app.gastronomia",
  "Gastronomía": "app.gastronomia",
  Traslados: "app.traslados",
  Experiencias: "app.experiencias",
  "Cónyuge / Pareja": "app.conyugePareja",
  "Hijo/a": "app.hijoA",
  "Padre / Madre": "app.padreMadre",
  "Hermano/a": "app.hermanoA",
  "Abuelo/a": "app.abueloA",
  "Amigo/a": "app.amigoA",
  "Otro": "app.otro",
  Experiencia: "app.experiencia",
  Pago: "app.pago",
  "Atención": "app.atencion",
  "Sitio o aplicación": "app.sitioOAplicacion",
};
export const trDato = (valor) => (DATOS[valor] ? tr(DATOS[valor]) : valor);
