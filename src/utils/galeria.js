// Galería de imágenes de una experiencia.
// `imagenes` es la lista ordenada; `image` se mantiene como portada (= imagenes[0])
// porque la usan las cards, favoritos, reservas y la app Android.
// `imagenesCreditos` va alineado con `imagenes` (mismo orden): el crédito de cada foto,
// p. ej. "Foto: Autor · CC BY-SA 4.0". Las licencias Creative Commons exigen mostrarlo.

// Devuelve las URLs a mostrar: la galería si existe, si no la portada sola.
export const getGaleria = (servicio) => {
  const lista = Array.isArray(servicio?.imagenes) && servicio.imagenes.length > 0
    ? servicio.imagenes
    : [servicio?.image];
  return [...new Set(lista.filter((url) => typeof url === "string" && url.trim()))];
};

// Mapa URL → crédito, para conservar los créditos cuando se edita la galería.
export const getCreditosPorUrl = (servicio) => {
  const urls = Array.isArray(servicio?.imagenes) ? servicio.imagenes : [];
  const creditos = Array.isArray(servicio?.imagenesCreditos) ? servicio.imagenesCreditos : [];
  return Object.fromEntries(
    urls.map((url, i) => [url, typeof creditos[i] === "string" ? creditos[i] : ""])
  );
};

// Créditos alineados con getGaleria(servicio) ("" si la foto no tiene).
export const getCreditosGaleria = (servicio) => {
  const porUrl = getCreditosPorUrl(servicio);
  return getGaleria(servicio).map((url) => porUrl[url] || "");
};

// Limpia la lista del editor y deriva la portada, listo para guardar en Firestore.
// Los créditos se reasignan por URL: si se reordena o quita una foto, cada crédito
// sigue a su foto; una URL nueva queda sin crédito.
export const normalizarGaleria = (imagenes, creditosPorUrl = {}) => {
  const limpias = [...new Set((imagenes || []).map((url) => url.trim()).filter(Boolean))];
  return {
    imagenes: limpias,
    image: limpias[0] || "",
    imagenesCreditos: limpias.map((url) => creditosPorUrl[url] || ""),
  };
};
