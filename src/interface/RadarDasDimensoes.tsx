/**
 * Mapa das cinco dimensões da Inteligência de Comunicação (briefing, seção 9).
 * Sem notas, mostra só a grade: as notas chegam com o diagnóstico (fase 2).
 * Só vinho e cinzas, sem preenchimento transparente.
 */

export const DIMENSOES = ['Identidade', 'Narrativa', 'Performance', 'Influência', 'Autoridade'] as const;
export type Dimensao = (typeof DIMENSOES)[number];

const CENTRO = 150;
const RAIO = 92;

function ponto(indice: number, proporcao: number): [number, number] {
  const angulo = -Math.PI / 2 + (indice * 2 * Math.PI) / DIMENSOES.length;
  return [CENTRO + Math.cos(angulo) * RAIO * proporcao, CENTRO + Math.sin(angulo) * RAIO * proporcao];
}

function poligono(proporcoes: readonly number[]): string {
  return proporcoes.map((proporcao, indice) => ponto(indice, proporcao).map((valor) => valor.toFixed(1)).join(',')).join(' ');
}

export function RadarDasDimensoes({ notas }: { notas?: Partial<Record<Dimensao, number>> }) {
  const temNotas = notas !== undefined && DIMENSOES.every((dimensao) => typeof notas[dimensao] === 'number');
  const descricao = temNotas
    ? DIMENSOES.map((dimensao) => `${dimensao}: ${notas?.[dimensao]}`).join(', ')
    : 'Mapa das cinco dimensões, ainda sem notas: Identidade, Narrativa, Performance, Influência e Autoridade.';

  return (
    <svg viewBox="-34 8 368 284" role="img" aria-label={descricao} className="h-auto w-full max-w-[18rem]">
      {[1, 2 / 3, 1 / 3].map((anel) => (
        <polygon
          key={anel}
          points={poligono(DIMENSOES.map(() => anel))}
          fill="none"
          stroke={anel === 1 ? '#777777' : '#E2E2E2'}
          strokeWidth="1"
        />
      ))}
      {DIMENSOES.map((dimensao, indice) => {
        const [x, y] = ponto(indice, 1);
        return <line key={dimensao} x1={CENTRO} y1={CENTRO} x2={x} y2={y} stroke="#E2E2E2" strokeWidth="1" />;
      })}
      {temNotas ? (
        <polygon
          points={poligono(DIMENSOES.map((dimensao) => Math.max(0, Math.min(100, notas?.[dimensao] ?? 0)) / 100))}
          fill="none"
          stroke="#741F2A"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      ) : null}
      {DIMENSOES.map((dimensao, indice) => {
        const [x, y] = ponto(indice, 1.24);
        const ancora = Math.abs(x - CENTRO) < 4 ? 'middle' : x > CENTRO ? 'start' : 'end';
        return (
          <text
            key={dimensao}
            x={x}
            y={y}
            textAnchor={ancora}
            dominantBaseline="middle"
            fontSize="13"
            fill="#181818"
            fontFamily="var(--font-texto)"
          >
            {dimensao}
          </text>
        );
      })}
    </svg>
  );
}
