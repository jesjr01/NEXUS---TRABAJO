/**
 * StructureExtractor.ts
 *
 * EXTRACTOR DE ESTRUCTURA AST USANDO TYPESCRIPT COMPILER API
 * Parsea un archivo .ts y extrae: interfaces, clases, métodos, imports y model_type.
 * Usa StructureCache para no re-parsear archivos que no cambiaron.
 *
 * NOTA: Este módulo corre en el hilo TypeScript principal, NO en AuditWorker.js.
 * El parseo se hace al arrancar (vía initialize()), nunca durante un ciclo de trading.
 *
 * [FASE 1 — 2026-10-13] Creación inicial.
 */

import * as ts from 'typescript';
import {
  FileEntry,
  FileStructure,
  InterfaceDefinition,
  ClassDefinition,
  MethodDefinition,
  ImportDefinition,
  FieldDefinition,
} from './SourceCodeTypes';
import { FileReader }     from './FileReader';
import { StructureCache } from '../cache/StructureCache';

export class StructureExtractor {
  /**
   * Extrae la estructura de un archivo .ts.
   * Usa cache si el hash del archivo no cambió.
   * Retorna null si el archivo no puede leerse o parsearse.
   */
  public static extract(entry: FileEntry): FileStructure | null {
    // Verificar cache primero
    const cached = StructureCache.get(entry.absolutePath, entry.hash);
    if (cached) return cached;

    // Leer contenido físico
    const fc = FileReader.read(entry.absolutePath);
    if (!fc) return null;

    try {
      const sourceFile = ts.createSourceFile(
        entry.absolutePath,
        fc.content,
        ts.ScriptTarget.Latest,
        /* setParentNodes */ true
      );

      const interfaces: InterfaceDefinition[] = [];
      const classes:    ClassDefinition[]     = [];
      const imports:    ImportDefinition[]     = [];
      let   modelType:  string | null          = null;

      const getLine = (node: ts.Node): number =>
        sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;

      const visit = (node: ts.Node): void => {

        // ── INTERFACES ────────────────────────────────────────────────────────
        if (ts.isInterfaceDeclaration(node) && node.name) {
          const fields: FieldDefinition[] = [];

          node.members.forEach(member => {
            if (!ts.isPropertySignature(member) || !member.name) return;

            const name    = member.name.getText(sourceFile);
            const typeStr = member.type ? member.type.getText(sourceFile) : 'unknown';

            const isZScore       = name.startsWith('z_') || name.endsWith('_z') || name.includes('z_score');
            const isPositiveOnly = !isZScore && (
              name.includes('atr')  ||
              name === 'spread'     ||
              (name.includes('volatility') && !name.endsWith('_z')) ||
              name.includes('variance')
            );

            fields.push({
              name,
              type:           typeStr,
              optional:       member.questionToken !== undefined,
              isSigned:       isZScore || typeStr.includes('number') && name.includes('z_'),
              isPositiveOnly,
              isProbability:  name.includes('probability') || name.includes('prob_') || name === 'confidence',
              isZScore,
              sourceLine:     getLine(member),
            });
          });

          interfaces.push({
            name:       node.name.text,
            fields,
            sourceLine: getLine(node),
            sourceFile: entry.absolutePath,
          });
        }

        // ── CLASES ────────────────────────────────────────────────────────────
        if (ts.isClassDeclaration(node) && node.name) {
          const methods: MethodDefinition[] = [];

          node.members.forEach(member => {
            if (!ts.isMethodDeclaration(member) || !member.name) return;
            methods.push({
              name:        member.name.getText(sourceFile),
              returnType:  member.type ? member.type.getText(sourceFile) : 'unknown',
              parameters:  member.parameters.map(p => p.getText(sourceFile)),
              sourceLine:  getLine(member),
            });
          });

          classes.push({
            name:       node.name.text,
            methods,
            sourceLine: getLine(node),
            sourceFile: entry.absolutePath,
          });
        }

        // ── IMPORTS ───────────────────────────────────────────────────────────
        if (ts.isImportDeclaration(node)) {
          const specifier = (node.moduleSpecifier as ts.StringLiteral).text;
          const named: string[] = [];
          const bindings = node.importClause?.namedBindings;
          if (bindings && ts.isNamedImports(bindings)) {
            bindings.elements.forEach(el => named.push(el.name.text));
          }
          imports.push({
            moduleSpecifier: specifier,
            namedImports:    named,
            sourceLine:      getLine(node),
          });
        }

        // ── MODEL_TYPE ────────────────────────────────────────────────────────
        if (ts.isPropertyAssignment(node)) {
          const keyText = node.name.getText(sourceFile);
          if (keyText === 'model_type' && ts.isStringLiteral(node.initializer)) {
            modelType = node.initializer.text;
          }
        }

        ts.forEachChild(node, visit);
      };

      ts.forEachChild(sourceFile, visit);

      const structure: FileStructure = {
        entry,
        interfaces,
        classes,
        imports,
        modelType,
      };

      StructureCache.set(entry.absolutePath, entry.hash, structure);
      return structure;

    } catch {
      return null;
    }
  }
}
