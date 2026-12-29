import { Explorador } from '@/componentes/explorador';
import { cargarRutas } from '@/lib/rutas';

export const dynamic = 'force-static';

export default async function Pagina() {
  return <Explorador rutas={await cargarRutas()} />;
}
