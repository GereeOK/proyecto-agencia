// Nombres propios y palabras locales que el traductor automático cambia mal
// ("Barracas" salía "Barracks" y "Tigre", "Tiger"). Se reemplazan por una marca
// antes de traducir y se reponen después.

const IGUALES = [
  // Barrios de Buenos Aires
  "Agronomía", "Almagro", "Balvanera", "Barracas", "Belgrano", "Boedo", "Caballito", "Chacarita", "Coghlan",
  "Colegiales", "Constitución", "Flores", "Floresta", "La Boca", "La Paternal", "Liniers", "Mataderos", "Monserrat",
  "Monte Castro", "Montserrat", "Nueva Pompeya", "Núñez", "Palermo Hollywood", "Palermo Soho", "Palermo", "Parque Avellaneda",
  "Parque Chacabuco", "Parque Chas", "Parque Patricios", "Puerto Madero", "Recoleta", "Retiro", "Saavedra",
  "San Cristóbal", "San Nicolás", "San Telmo", "Vélez Sarsfield", "Versalles", "Villa Crespo", "Villa del Parque",
  "Villa Devoto", "Villa General Mitre", "Villa Lugano", "Villa Luro", "Villa Ortúzar", "Villa Pueyrredón",
  "Villa Real", "Villa Riachuelo", "Villa Santa Rita", "Villa Soldati", "Villa Urquiza",
  // Lugares y alrededores
  "Aeroparque", "Buenos Aires", "Café Tortoni", "Caminito", "Costanera Norte", "Costanera Sur", "Costanera",
  "Delta del Tigre", "El Ombú", "Ezeiza", "La Bamba", "La Ventana", "Lobos", "Mendoza", "Paraná", "Pilar",
  "Plaza de Mayo", "Río de la Plata", "Salón Canning", "Teatro Colón", "Tigre", "Tortoni",
  // Comidas y costumbres
  "Malbec", "alfajores", "asado", "dulce de leche", "empanadas", "mate", "medialunas", "milonga",
];

// En español -> en inglés, cuando el traductor elige otro sentido
const CON_TRADUCCION = { facturas: "pastries", porteños: "Buenos Aires", porteñas: "Buenos Aires", porteño: "Buenos Aires", porteña: "Buenos Aires" };

const TERMINOS = [...IGUALES.map((t) => [t, t]), ...Object.entries(CON_TRADUCCION)]
  .sort(([a], [b]) => b.length - a.length); // "Palermo Soho" antes que "Palermo"

const REGEX = new RegExp(`(?<![\\p{L}\\p{N}])(${TERMINOS.map(([t]) => t).join("|")})(?![\\p{L}\\p{N}])`, "gu");
const EN_INGLES = Object.fromEntries(TERMINOS);

export const protegerNombres = (texto) => {
  const terminos = [];
  const protegido = texto.replace(REGEX, (t) => `QX${terminos.push(EN_INGLES[t]) - 1}`);
  // null si el traductor perdió una marca: mejor el español que una frase rota
  const reponer = (traducido) => {
    const vistos = new Set();
    const listo = traducido.replace(/QX(\d+)/gi, (_, i) => { vistos.add(Number(i)); return terminos[i] ?? ""; });
    return vistos.size === terminos.length ? listo : null;
  };
  return { protegido, reponer };
};

// Duración e idiomas se cargan en español y sin traducción aparte: "2 horas",
// "Español, Inglés". Son pocas palabras, así que se cambian acá.
const FICHA = {
  "todo el día": "All day", "medio día": "Half day", horas: "hours", hora: "hour", minutos: "minutes", "días": "days", "día": "day",
  "español": "Spanish", "inglés": "English", "portugués": "Portuguese", "francés": "French",
  italiano: "Italian", "alemán": "German", chino: "Chinese", "japonés": "Japanese",
};
const REGEX_FICHA = new RegExp(`(?<![\\p{L}])(${Object.keys(FICHA).join("|")})(?![\\p{L}])`, "giu");

export const enIngles = (texto, lang) =>
  lang?.startsWith("en") ? (texto || "").replace(REGEX_FICHA, (t) => FICHA[t.toLowerCase()]) : texto || "";
