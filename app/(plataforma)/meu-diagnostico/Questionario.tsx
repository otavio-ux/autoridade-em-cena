'use client';

import { useCallback } from 'react';
import { BarraDoQuestionario } from '@/src/interface/BarraDoQuestionario';
import { useSalvamentoAutomatico } from '@/src/interface/useSalvamentoAutomatico';
import type { RespostaDeContexto, RespostaDoItem } from '@/src/nucleo/indice';
import { salvarRespostaAcao } from './acoes';

/**
 * Questionário do diagnóstico, uma parte por página. Cada resposta é salva
 * na hora (escolhas) ou ao sair do campo e depois de uma pausa na digitação
 * (textos), para a pessoa poder parar e continuar depois.
 */

export type PerguntaDoQuestionario =
  | {
      tipo: 'contexto';
      codigo: string;
      pergunta: string;
      resposta: 'aberta' | 'unica' | 'multipla';
      opcoes: string[];
      dica: string | null;
      opcional: boolean;
    }
  | { tipo: 'item'; codigo: string; texto: string };

type Valor = RespostaDoItem | RespostaDeContexto;

const primeiraMaiuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

export function Questionario({
  id,
  perguntas,
  escala,
  iniciais,
  anterior,
  proxima,
}: {
  id: string;
  perguntas: PerguntaDoQuestionario[];
  escala: { niveis: { valor: 1 | 2 | 3 | 4 | 5; texto: string }[]; naoSeAplica: string } | null;
  iniciais: Record<string, Valor>;
  anterior: { href: string; rotulo: string } | null;
  proxima: { href: string; rotulo: string };
}) {
  const enviar = useCallback((codigo: string, valor: unknown) => salvarRespostaAcao(id, codigo, valor), [id]);
  const { valores, mudar, salvar, irPara, status, mensagem, saindo } = useSalvamentoAutomatico<Valor>(iniciais, enviar);

  return (
    <div>
      <ol className="space-y-10">
        {perguntas.map((pergunta) => (
          <li key={pergunta.codigo}>
            {pergunta.tipo === 'item' ? (
              <ItemDaEscala
                codigo={pergunta.codigo}
                texto={pergunta.texto}
                escala={escala}
                valor={valores[pergunta.codigo] as RespostaDoItem | undefined}
                aoMudar={(valor) => mudar(pergunta.codigo, valor, true)}
              />
            ) : (
              <PerguntaDeContexto
                pergunta={pergunta}
                valor={valores[pergunta.codigo] as RespostaDeContexto | undefined}
                aoMudar={(valor, imediato) => mudar(pergunta.codigo, valor, imediato)}
                aoSair={() => void salvar(pergunta.codigo)}
              />
            )}
          </li>
        ))}
      </ol>
      <BarraDoQuestionario
        status={status}
        mensagem={mensagem}
        saindo={saindo}
        anterior={anterior}
        proxima={proxima}
        irPara={(destino) => void irPara(destino)}
      />
    </div>
  );
}

function ItemDaEscala({
  codigo,
  texto,
  escala,
  valor,
  aoMudar,
}: {
  codigo: string;
  texto: string;
  escala: { niveis: { valor: 1 | 2 | 3 | 4 | 5; texto: string }[]; naoSeAplica: string } | null;
  valor: RespostaDoItem | undefined;
  aoMudar: (valor: RespostaDoItem) => void;
}) {
  const opcoes: { valor: RespostaDoItem; rotulo: string }[] = [
    ...(escala?.niveis ?? []).map((nivel) => ({
      valor: nivel.valor,
      rotulo: `${nivel.valor}. ${primeiraMaiuscula(nivel.texto)}`,
    })),
    { valor: 'na', rotulo: escala?.naoSeAplica ?? 'Ainda não tive oportunidade / não se aplica' },
  ];
  return (
    <fieldset>
      <legend className="text-[1.0625rem] font-semibold">{texto}</legend>
      <div className="mt-4 grid gap-2">
        {opcoes.map((opcao) => (
          <label key={opcao.valor} className={`opcao ${opcao.valor === 'na' ? 'mt-2' : ''}`}>
            <input
              type="radio"
              className="losango"
              name={codigo}
              value={opcao.valor}
              checked={valor === opcao.valor}
              onChange={() => aoMudar(opcao.valor)}
            />
            <span>{opcao.rotulo}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function PerguntaDeContexto({
  pergunta,
  valor,
  aoMudar,
  aoSair,
}: {
  pergunta: Extract<PerguntaDoQuestionario, { tipo: 'contexto' }>;
  valor: RespostaDeContexto | undefined;
  aoMudar: (valor: RespostaDeContexto | undefined, imediato: boolean) => void;
  aoSair: () => void;
}) {
  const idDaDica = `dica-${pergunta.codigo}`;
  const titulo = (
    <>
      {pergunta.pergunta}
      {pergunta.opcional ? <span className="font-normal"> (opcional)</span> : null}
    </>
  );
  const dica = pergunta.dica ? (
    <p id={idDaDica} className="mt-1 text-[0.9375rem]">
      Dica: {pergunta.dica}.
    </p>
  ) : null;

  if (pergunta.resposta === 'aberta') {
    return (
      <div>
        <label htmlFor={`campo-${pergunta.codigo}`} className="block text-[1.0625rem] font-semibold">
          {titulo}
        </label>
        {dica}
        <textarea
          id={`campo-${pergunta.codigo}`}
          name={pergunta.codigo}
          rows={3}
          maxLength={3000}
          aria-describedby={pergunta.dica ? idDaDica : undefined}
          className="campo campo-que-cresce mt-3 resize-y"
          value={typeof valor === 'string' ? valor : ''}
          onChange={(evento) => aoMudar(evento.target.value, false)}
          onBlur={aoSair}
        />
      </div>
    );
  }

  const marcadas = Array.isArray(valor) ? valor : typeof valor === 'string' ? [valor] : [];
  return (
    <fieldset aria-describedby={pergunta.dica ? idDaDica : undefined}>
      <legend className="text-[1.0625rem] font-semibold">{titulo}</legend>
      {dica}
      {pergunta.resposta === 'multipla' ? <p className="mt-1 text-[0.9375rem]">Marque todas as que valem para você.</p> : null}
      <div className="mt-4 grid gap-2">
        {pergunta.opcoes.map((opcao) => {
          const marcada = marcadas.includes(opcao);
          return (
            <label key={opcao} className="opcao">
              {pergunta.resposta === 'multipla' ? (
                <input
                  type="checkbox"
                  className="marcador mt-0.5"
                  name={pergunta.codigo}
                  value={opcao}
                  checked={marcada}
                  onChange={() => {
                    const novas = marcada ? marcadas.filter((item) => item !== opcao) : [...marcadas, opcao];
                    aoMudar(novas.length ? pergunta.opcoes.filter((item) => novas.includes(item)) : undefined, true);
                  }}
                />
              ) : (
                <input
                  type="radio"
                  className="losango"
                  name={pergunta.codigo}
                  value={opcao}
                  checked={marcada}
                  onChange={() => aoMudar(opcao, true)}
                />
              )}
              <span>{primeiraMaiuscula(opcao)}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
