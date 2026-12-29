import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Movilidad Tunja',
    short_name: 'Movilidad',
    description: 'Cómo llegar en bus por Tunja, con mapa 3D y consulta sin conexión.',
    lang: 'es-CO',
    start_url: '/',
    display: 'standalone',
    background_color: '#e4ebe2',
    theme_color: '#e4ebe2',
    icons: [
      { src: '/iconos/icono-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/iconos/icono-512.png', sizes: '512x512', type: 'image/png' },
      {
        src: '/iconos/icono-recortable.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
