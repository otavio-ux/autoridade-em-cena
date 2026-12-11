import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { NOMES_DAS_SITUACOES, type SituacaoDoConteudo } from '../nucleo/conteudo';
import type { NoDoEditor } from '../nucleo/editor-de-conteudo';

/** Situação do item com a marca de palco: cheia quando aprovado, vazada enquanto aguarda. */
export function MarcaDaSituacao({ situacao, comTexto = true }: { situacao: SituacaoDoConteudo; comTexto?: boolean }) {
  const marca =
    situacao === 'aprovado'
      ? 'border-vinho bg-vinho'
      : situacao === 'aguardando_aprovacao'
        ? 'border-vinho bg-marfim'
        : 'border-cinza bg-marfim';
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden="true" className={`size-2.5 flex-none rotate-45 border ${marca}`} />
      {comTexto ? <span>{NOMES_DAS_SITUACOES[situacao]}</span> : <span className="sr-only">{NOMES_DAS_SITUACOES[situacao]}</span>}
    </span>
  );
}

/** Quanto da seção já foi aprovado. Trilho cinza claro, preenchimento vinho (sem transparência). */
export function BarraDeAprovacao({
  aprovados,
  total,
  rotulo = 'Itens aprovados',
}: {
  aprovados: number;
  total: number;
  rotulo?: string;
}) {
  const porcentagem = total ? Math.round((aprovados / total) * 100) : 0;
  return (
    <div
      role="meter"
      aria-label={rotulo}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={aprovados}
      aria-valuetext={rotulo === 'Itens aprovados' ? `${aprovados} de ${total} aprovados` : `${porcentagem}%`}
      className="h-1 w-full bg-cinza-claro"
    >
      <div className="h-1 bg-vinho" style={{ width: `${porcentagem}%` }} />
    </div>
  );
}

export function VoltarPara({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="link inline-flex items-center gap-1 text-[0.9375rem]">
      <ChevronLeft aria-hidden="true" size={16} strokeWidth={1.75} />
      {children}
    </Link>
  );
}

/** Conteúdo só para leitura (versões do histórico), com a mesma estrutura do editor. */
export function VisualizacaoDoConteudo({ nos }: { nos: NoDoEditor[] }) {
  return (
    <dl className="space-y-4">
      {nos.map((no, indice) => (
        <NoParaLeitura key={indice} no={no} />
      ))}
    </dl>
  );
}

function NoParaLeitura({ no }: { no: NoDoEditor }) {
  if (no.tipo === 'texto' || no.tipo === 'fixo') {
    return (
      <div>
        <dt className="text-[0.875rem] font-semibold">{no.rotulo}</dt>
        <dd className="mt-1 whitespace-pre-line">{no.valor || 'Vazio'}</dd>
      </div>
    );
  }
  if (no.tipo === 'lista') {
    return (
      <div>
        <dt className="text-[0.875rem] font-semibold">{no.rotulo}</dt>
        <dd className="mt-1">
          <ul className="list-disc space-y-1 pl-5">
            {no.itens.map((item) => (
              <li key={item.nome}>{item.valor}</li>
            ))}
          </ul>
        </dd>
      </div>
    );
  }
  if (no.tipo === 'tabela') {
    return (
      <div>
        <dt className="text-[0.875rem] font-semibold">{no.rotulo}</dt>
        <dd className="mt-2 space-y-3">
          {no.linhas.map((linha, numero) => (
            <dl key={numero} className="border-l border-cinza-claro pl-4">
              {linha.map((celula, coluna) => (
                <div key={celula.nome} className="mt-1 first:mt-0">
                  <dt className="text-[0.875rem] font-semibold">{no.cabecalho[coluna]?.valor || `Coluna ${coluna + 1}`}</dt>
                  <dd>{celula.valor}</dd>
                </div>
              ))}
            </dl>
          ))}
        </dd>
      </div>
    );
  }
  return (
    <div>
      <dt className="text-[0.875rem] font-semibold">{no.rotulo}</dt>
      <dd className="mt-2 border-l border-cinza-claro pl-4">
        <VisualizacaoDoConteudo nos={no.filhos} />
      </dd>
    </div>
  );
}
