/**
 * StructureCache.ts
 *
 * CACHÉ AST POR HASH SHA-256
 * Almacena en memoria la estructura extraída de cada archivo .ts.
 * Invalida automáticamente si el hash del archivo cambió (archivo modificado).
 * Operación de lectura O(1) — no bloquea el hilo durante ciclos de auditoría.
 *
 * [FASE 1 — 2026-10-13] Creación inicial.
 */

import { FileStructure } from '../core/SourceCodeTypes';

interface CacheEntry {
  hash:      string;
  structure: FileStructure;
}

export class StructureCache {
  private static cache: Map<string, CacheEntry> = new Map();

  /**
   * Retorna la estructura cacheada si el hash coincide.
   * Retorna null si no existe o si el archivo fue modificado.
   */
  public static get(absolutePath: string, currentHash: string): FileStructure | null {
    const entry = this.cache.get(absolutePath);
    if (!entry) return null;
    if (entry.hash !== currentHash) {
      this.cache.delete(absolutePath);
      return null;
    }
    return entry.structure;
  }

  /**
   * Almacena la estructura junto a su hash.
   */
  public static set(absolutePath: string, hash: string, structure: FileStructure): void {
    this.cache.set(absolutePath, { hash, structure });
  }

  /**
   * Verifica si la entrada está desactualizada respecto al hash actual.
   */
  public static isStale(absolutePath: string, currentHash: string): boolean {
    const entry = this.cache.get(absolutePath);
    if (!entry) return true;
    return entry.hash !== currentHash;
  }

  public static clear(): void {
    this.cache.clear();
  }

  public static size(): number {
    return this.cache.size;
  }

  public static getAllPaths(): string[] {
    return Array.from(this.cache.keys());
  }
}
