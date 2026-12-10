/**
 * Saudação, nomes e datas, sempre no horário de São Paulo
 * (o servidor roda em UTC).
 */

export const FUSO = 'America/Sao_Paulo';

function horaEm(data: Date, fuso: string): number {
  const partes = new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hourCycle: 'h23', timeZone: fuso }).formatToParts(data);
  return Number(partes.find((parte) => parte.type === 'hour')?.value ?? '0');
}

export function saudacao(data: Date, fuso = FUSO): 'Bom dia' | 'Boa tarde' | 'Boa noite' {
  const hora = horaEm(data, fuso);
  if (hora >= 5 && hora < 12) return 'Bom dia';
  if (hora >= 12 && hora < 18) return 'Boa tarde';
  return 'Boa noite';
}

/** Primeiro nome, para a saudação. */
export function primeiroNome(nome: string | null | undefined): string | null {
  const primeiro = nome?.trim().split(/\s+/)[0];
  return primeiro ? primeiro : null;
}

/** Nome digitado pela pessoa, sem espaços sobrando. Null quando vazio ou longo demais. */
export function limparNome(texto: unknown): string | null {
  if (typeof texto !== 'string') return null;
  const nome = texto.replace(/\s+/g, ' ').trim();
  return nome.length >= 1 && nome.length <= 60 ? nome : null;
}

/** "10 de dezembro de 2026" */
export function dataPorExtenso(iso: string | Date, fuso = FUSO): string {
  return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: fuso }).format(
    typeof iso === 'string' ? new Date(iso) : iso,
  );
}

/** "10/12/2026" */
export function dataCurta(iso: string | Date, fuso = FUSO): string {
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: fuso }).format(
    typeof iso === 'string' ? new Date(iso) : iso,
  );
}

/** "2026-12-10", para nomes de arquivo. */
export function dataDoArquivo(data: Date, fuso = FUSO): string {
  const partes = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: fuso }).format(data);
  return partes;
}

/** Tempo de espera em palavras: "30 segundos", "1 minuto", "12 minutos". */
export function tempoDeEspera(segundos: number): string {
  if (segundos < 60) {
    const s = Math.max(1, Math.ceil(segundos));
    return `${s} ${s === 1 ? 'segundo' : 'segundos'}`;
  }
  const minutos = Math.ceil(segundos / 60);
  return `${minutos} ${minutos === 1 ? 'minuto' : 'minutos'}`;
}

/** "10/12/2026 às 14:05" */
export function dataComHora(iso: string | Date, fuso = FUSO): string {
  const data = typeof iso === 'string' ? new Date(iso) : iso;
  const hora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: fuso }).format(data);
  return `${dataCurta(data, fuso)} às ${hora}`;
}
