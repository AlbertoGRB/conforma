// Limite de chamadas simultâneas por motor.
export class Semaforo {
  private livres: number;
  private readonly fila: (() => void)[] = [];

  constructor(maximo: number) {
    this.livres = maximo;
  }

  async usar<T>(tarefa: () => Promise<T>): Promise<T> {
    if (this.livres > 0) {
      this.livres--;
    } else {
      await new Promise<void>((liberado) => this.fila.push(liberado));
    }
    try {
      return await tarefa();
    } finally {
      const proximo = this.fila.shift();
      if (proximo) proximo();
      else this.livres++;
    }
  }
}
