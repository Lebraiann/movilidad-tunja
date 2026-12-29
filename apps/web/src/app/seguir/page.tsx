import type { Metadata } from 'next';
import { Seguimiento } from '@/componentes/seguimiento';

export const metadata: Metadata = {
  title: 'Sigue el viaje | Movilidad Tunja',
  robots: { index: false, follow: false },
};

export default function Pagina() {
  return <Seguimiento />;
}
