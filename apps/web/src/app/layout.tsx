import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Movilidad Tunja: cómo llegar en bus',
  description:
    'Planea tu viaje en bus por Tunja, mira las rutas en 3D y avisa trancones y desvíos.',
  appleWebApp: { title: 'Movilidad', statusBarStyle: 'default' },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

// Se aplica antes de pintar para que no haya un destello del tema equivocado.
const TEMA_INICIAL = `
try { var t = localStorage.getItem('tema') } catch (e) {}
document.documentElement.dataset.tema =
  t === 'claro' || t === 'oscuro' ? t : matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro';
`;

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-CO" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: TEMA_INICIAL }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
