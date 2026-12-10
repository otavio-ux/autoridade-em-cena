import { DIMENSOES, type Dimensao } from '../nucleo/indice';

/**
 * Mapa das cinco dimensões da Inteligência de Comunicação (briefing, seção 9).
 * Sem notas, mostra só a grade. Com notas, o contorno em vinho e o valor de
 * cada dimensão no rótulo; o contorno só aparece com as cinco notas (uma
 * dimensão sem nota deixaria o desenho enganoso). Sem preenchimento
 * transparente: só vinho e cinzas.
 */

export { DIMENSOES, type Dimensao };

const CENTRO = 150;
const RAIO = 92;

function ponto(indice: number, proporcao: number): [number, number] {
  const angulo = -Math.PI / 2 + (indice * 2 * Math.PI) / DIMENSOES.length;
  return [CENTRO + Math.cos(angulo) * RAIO * proporcao, CENTRO + Math.sin(angulo) * RAIO * proporcao];
}

function poligono(proporcoes: readonly number[]): string {
  return proporcoes
    .map((proporcao, indice) =>
      ponto(indice, proporcao)
        .map((valor) => valor.toFixed(1))
        .join(','),
    )
    .join(' ');
}

export function RadarDasDimensoes({ notas }: { notas?: Partial<Record<Dimensao, number | null>> }) {
  const comValores = notas !== undefined;
  const completas = comValores && DIMENSOES.every((dimensao) => typeof notas?.[dimensao] === 'number');
  const descricao = comValores
    ? DIMENSOES.map((dimensao) => {
        const nota = notas?.[dimensao];
        return `${dimensao}: ${typeof nota === 'number' ? nota : 'sem nota'}`;
      }).join(', ')
    : 'Mapa das cinco dimensões, ainda sem notas: Identidade, Narrativa, Performance, Influência e Autoridade.';

  return (
    <svg viewBox="-40 0 380 300" role="img" aria-label={descricao} className="h-auto w-full max-w-[19rem]">
      {[1, 0.75, 0.5, 0.25].map((anel) => (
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
      {completas ? (
        <>
          <polygon
            points={poligono(DIMENSOES.map((dimensao) => Math.max(0, Math.min(100, notas?.[dimensao] ?? 0)) / 100))}
            fill="none"
            stroke="#741F2A"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {DIMENSOES.map((dimensao, indice) => {
            const [x, y] = ponto(indice, Math.max(0, Math.min(100, notas?.[dimensao] ?? 0)) / 100);
            return (
              <rect
                key={dimensao}
                x={x - 3.5}
                y={y - 3.5}
                width="7"
                height="7"
                fill="#741F2A"
                transform={`rotate(45 ${x} ${y})`}
              />
            );
          })}
        </>
      ) : null}
      {DIMENSOES.map((dimensao, indice) => {
        const [x, y] = ponto(indice, 1.22);
        const ancora = Math.abs(x - CENTRO) < 4 ? 'middle' : x > CENTRO ? 'start' : 'end';
        const nota = notas?.[dimensao];
        const deslocamento = comValores ? (y < CENTRO - 40 ? -8 : 0) : 0;
        return (
          <text
            key={dimensao}
            x={x}
            y={y + deslocamento}
            textAnchor={ancora}
            dominantBaseline="middle"
            fontSize="13"
            fill="#181818"
            fontFamily="var(--font-texto)"
          >
            <tspan x={x}>{dimensao}</tspan>
            {comValores ? (
              <tspan x={x} dy="17" fontWeight="600" fontSize="14">
                {typeof nota === 'number' ? nota : 'sem nota'}
              </tspan>
            ) : null}
          </text>
        );
      })}
    </svg>
  );
}
