import { useCallback, useState } from 'react';
import type { Reporte, TipoReporte } from '@movilidad/shared';
import { pedir } from './api';
import { useMinuto } from './navegador';

export const TIPOS: Record<TipoReporte, { nombre: string; corto: string }> = {
  'bus-pasando': { nombre: 'Bus pasando', corto: 'Pasó' },
  'bus-lleno': { nombre: 'Bus lleno', corto: 'Lleno' },
  desvio: { nombre: 'Ruta desviada', corto: 'Desvío' },
  trancon: { nombre: 'Trancón', corto: 'Trancón' },
};

export function useReportes() {
  const [todos, setTodos] = useState<Reporte[]>([]);
  const minuto = useMinuto();
  const reportes =
    minuto === null ? [] : todos.filter((r) => Date.parse(r.expiraEn) > minuto * 60_000);

  const recargar = useCallback(
    () =>
      pedir<Reporte[]>('/reportes')
        .then(setTodos)
        // Sin conexión no hay reportes que valga la pena mostrar.
        .catch(() => setTodos([])),
    [],
  );
  const poner = (reporte: Reporte) =>
    setTodos((previos) => [reporte, ...previos.filter(({ id }) => id !== reporte.id)]);
  const quitar = (id: string) => setTodos((previos) => previos.filter((r) => r.id !== id));
  return { reportes, recargar, poner, quitar };
}
