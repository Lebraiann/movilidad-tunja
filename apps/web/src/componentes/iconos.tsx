import type { ReactNode } from 'react';

const Icono = ({ children }: { children: ReactNode }) => (
  <svg
    aria-hidden
    viewBox="0 0 24 24"
    className="size-5"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {children}
  </svg>
);

export const IconoBus = () => (
  <Icono>
    <rect x="5" y="3" width="14" height="15" rx="3" />
    <path d="M5 11h14M8.5 14.5h.01M15.5 14.5h.01M7.5 18v2.5M16.5 18v2.5" />
  </Icono>
);

export const IconoPausa = () => (
  <Icono>
    <path d="M8.5 5v14M15.5 5v14" />
  </Icono>
);

export const IconoReproducir = () => (
  <Icono>
    <path d="M7 4.5v15l12-7.5z" />
  </Icono>
);

export const IconoSol = () => (
  <Icono>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
  </Icono>
);

export const IconoLuna = () => (
  <Icono>
    <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />
  </Icono>
);

export const IconoAtras = () => (
  <Icono>
    <path d="M15 5l-7 7 7 7" />
  </Icono>
);

export const IconoCerrar = () => (
  <Icono>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icono>
);

export const IconoCambiar = () => (
  <Icono>
    <path d="M8 4v15M8 19l-3.5-3.5M8 19l3.5-3.5M16 20V5M16 5l-3.5 3.5M16 5l3.5 3.5" />
  </Icono>
);

export const IconoCaminar = () => (
  <Icono>
    <circle cx="13" cy="4" r="1.6" />
    <path d="M9 21l2.5-6L9.5 12l1-5 4 1 2 3 2.5 1M11.5 15l3.5 2 1 4M10.5 7L7 9.5V13" />
  </Icono>
);

export const IconoTaxi = () => (
  <Icono>
    <path d="M4 16v-3l2-5h12l2 5v3a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16zM4.5 12.5h15M9.5 8V5h5v3M7.5 15h.01M16.5 15h.01" />
  </Icono>
);

export const IconoPersona = () => (
  <Icono>
    <circle cx="12" cy="8" r="4" />
    <path d="M4.5 20.5c1-4 4-5.5 7.5-5.5s6.5 1.5 7.5 5.5" />
  </Icono>
);

export const IconoPunto = () => (
  <Icono>
    <path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z" />
    <circle cx="12" cy="10" r="2.2" />
  </Icono>
);

export const IconoMira = () => (
  <Icono>
    <circle cx="12" cy="12" r="6" />
    <path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" />
  </Icono>
);
