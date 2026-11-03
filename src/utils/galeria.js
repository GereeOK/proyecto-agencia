// Galería de imágenes de una experiencia.
// `imagenes` es la lista ordenada; `image` se mantiene como portada (= imagenes[0])
// porque la usan las cards, favoritos, reservas y la app Android.

// Devuelve las URLs a mostrar: la galería si existe, si no la portada sola.
export const getGaleria = (servicio) => {
  const lista = Array.isArray(servicio?.imagenes) && servicio.imagenes.length > 0
    ? servicio.imagenes
    : [servicio?.image];
  return [...new Set(lista.filter((url) => typeof url === "string" && url.trim()))];
};

// Limpia la lista del editor y deriva la portada, listo para guardar en Firestore.
export const normalizarGaleria = (imagenes) => {
  const limpias = [...new Set((imagenes || []).map((url) => url.trim()).filter(Boolean))];
  return { imagenes: limpias, image: limpias[0] || "" };
};
