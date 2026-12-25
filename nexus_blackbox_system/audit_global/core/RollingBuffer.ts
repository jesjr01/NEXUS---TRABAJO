/**
 * RollingBuffer.ts
 *
 * Buffer circular en memoria para almacenar histórico móvil de métricas
 * Usado por ZScoreDetector para calcular media y desviación estándar rolling.
 */

export class RollingBuffer {
  private buffer: number[] = [];
  private maxSize: number;

  constructor(maxSize: number = 100) {
    this.maxSize = maxSize;
  }

  public push(value: number): void {
    if (!Number.isFinite(value)) return;
    this.buffer.push(value);
    if (this.buffer.length > this.maxSize) {
      this.buffer.shift();
    }
  }

  public getValues(): number[] {
    return [...this.buffer];
  }

  public get length(): number {
    return this.buffer.length;
  }

  public getMean(): number | null {
    if (this.buffer.length === 0) return null;
    const sum = this.buffer.reduce((acc, val) => acc + val, 0);
    return sum / this.buffer.length;
  }

  public getStd(): number | null {
    if (this.buffer.length < 2) return null;
    const mean = this.getMean();
    if (mean === null) return null;
    const variance = this.buffer.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / this.buffer.length;
    return Math.sqrt(variance);
  }
}
