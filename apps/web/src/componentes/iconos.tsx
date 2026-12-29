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
