// Logo de Baires Essence: el Obelisco recortado contra el sol. Es el mismo
// dibujo que usa la app (res/drawable/logo_marca.xml) y public/favicon.svg.
// El color sale de "currentColor", así que se cambia con una clase text-*.
export const Simbolo = ({ className = "w-9 h-9" }) => (
  <svg viewBox="0 0 256 256" className={`flex-shrink-0 ${className}`} fill="currentColor" aria-hidden="true">
    <path d="M128 14A114 114 0 0 0 90 235.5V204h14l9-132 15-28 15 28 9 132h14v31.500A114 114 0 0 0 128 14Z" />
  </svg>
);

const Logo = ({ className = "", simbolo = "w-9 h-9" }) => (
  <span className={`inline-flex items-center gap-2.5 font-bold text-xl leading-none tracking-tight text-white whitespace-nowrap ${className}`}>
    <Simbolo className={`text-primary-300 ${simbolo}`} />
    Baires Essence
  </span>
);

export default Logo;
