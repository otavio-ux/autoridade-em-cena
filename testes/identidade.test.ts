import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Regras do briefing conferidas em todo o código da interface:
 * só as cinco cores da marca, nada de rosa, nada de gradiente, nenhuma das
 * expressões vetadas e nenhum travessão longo nos textos.
 */

const RAIZ = join(import.meta.dirname, '..');
const PASTAS = ['app', 'src'];

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return arquivos(caminho);
    return /\.(tsx?|css|svg)$/.test(nome) ? [caminho] : [];
  });
}

const FONTES = PASTAS.flatMap((pasta) => arquivos(join(RAIZ, pasta))).map((caminho) => ({
  nome: relative(RAIZ, caminho),
  texto: readFileSync(caminho, 'utf8'),
}));

const CORES_DA_MARCA = new Set(['741f2a', 'f5f1e8', '181818', '777777', 'e2e2e2']);

describe('identidade visual e nomenclatura', () => {
  it('existem arquivos para conferir', () => {
    expect(FONTES.length).toBeGreaterThan(30);
  });

  it('só usa as cinco cores da marca', () => {
    for (const { nome, texto } of FONTES) {
      for (const [, cor] of texto.matchAll(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g)) {
        expect(CORES_DA_MARCA.has(cor!.toLowerCase()), `${nome}: #${cor}`).toBe(true);
      }
      expect(texto, nome).not.toMatch(/\b(rgba?|hsla?|oklch)\(/);
      expect(texto, nome).not.toMatch(/gradient/i);
      expect(texto, nome).not.toMatch(/\b(pink|rose|fuchsia)\b/i);
    }
  });

  it('não usa as expressões vetadas no briefing', () => {
    for (const { nome, texto } of FONTES) {
      expect(texto, nome).not.toMatch(/capital comunicacional/i);
      expect(texto, nome).not.toMatch(/intelig[eê]ncia comunicacional/i);
    }
  });

  it('não usa travessão longo nos textos', () => {
    for (const { nome, texto } of FONTES) expect(texto.includes('—'), nome).toBe(false);
  });

  it('não chama a IA de Aliny', () => {
    for (const { nome, texto } of FONTES) {
      expect(texto, nome).not.toMatch(/(fale|converse|pergunte) com a aliny/i);
    }
  });
});
