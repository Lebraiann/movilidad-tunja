/** Montículo mínimo de estados numéricos, para Dijkstra y A*. */
export class Cola {
  private costos: number[] = [];
  private estados: number[] = [];
  get vacia() {
    return this.costos.length === 0;
  }
  agregar(costo: number, estado: number) {
    const { costos, estados } = this;
    let i = costos.push(costo) - 1;
    estados.push(estado);
    while (i > 0) {
      const padre = (i - 1) >> 1;
      if (costos[padre]! <= costo) break;
      costos[i] = costos[padre]!;
      estados[i] = estados[padre]!;
      i = padre;
    }
    costos[i] = costo;
    estados[i] = estado;
  }
  /** No llamar si está vacía. */
  sacar(): [costo: number, estado: number] {
    const { costos, estados } = this;
    const primero: [number, number] = [costos[0]!, estados[0]!];
    const costo = costos.pop()!;
    const estado = estados.pop()!;
    const n = costos.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let hijo = 2 * i + 1;
        if (hijo >= n) break;
        if (hijo + 1 < n && costos[hijo + 1]! < costos[hijo]!) hijo++;
        if (costos[hijo]! >= costo) break;
        costos[i] = costos[hijo]!;
        estados[i] = estados[hijo]!;
        i = hijo;
      }
      costos[i] = costo;
      estados[i] = estado;
    }
    return primero;
  }
}
