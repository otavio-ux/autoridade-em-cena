'use client';

import { Lock } from 'lucide-react';
import { useActionState, useState } from 'react';
import { FORMULARIO_INICIAL, MensagemDeErro } from '@/src/interface/Formulario';
import { useEnvioSemLimpar } from '@/src/interface/useEnvioSemLimpar';
import {
  AVISO_DE_AUTORIZACAO,
  EXPLICACOES_DAS_SITUACOES,
  GRUPOS_DA_FICHA,
  LIMITE_DO_CAMPO,
  LIMITE_DO_TITULO,
  NOMES_DAS_SITUACOES_DA_NARRATIVA,
  SITUACOES_DA_NARRATIVA,
  type CategoriaDeNarrativa,
  type Narrativa,
  type SituacaoDaNarrativa,
} from '@/src/nucleo/narrativas';
import { concluirEtapaDasNarrativasAcao, excluirNarrativaAcao, salvarNarrativaAcao } from './acoes';

export function FormularioDaNarrativa({
  categorias,
  estrutura,
  exemploFicticio,
  narrativa,
  categoriaInicial,
}: {
  categorias: CategoriaDeNarrativa[];
  estrutura: string;
  exemploFicticio: string;
  narrativa: Narrativa | null;
  categoriaInicial: string;
}) {
  const [estado, salvar, salvando] = useEnvioSemLimpar(salvarNarrativaAcao, FORMULARIO_INICIAL);
  const [categoria, setCategoria] = useState(narrativa?.categoria ?? categoriaInicial);
  const [situacao, setSituacao] = useState<SituacaoDaNarrativa>(narrativa?.situacao ?? 'rascunho');
  const [envolvidos, setEnvolvidos] = useState(narrativa?.campos.envolvidos ?? '');
  const [limites, setLimites] = useState(narrativa?.campos.limites ?? '');
  const perguntas = categorias.find((item) => item.codigo === categoria)?.perguntas ?? [];
  const faltaAutorizacao = situacao === 'aprovado_para_publicacao' && envolvidos.trim() !== '' && limites.trim() === '';

  return (
    <form onSubmit={salvar} method="post" noValidate className="mt-8">
      <input type="hidden" name="id" value={narrativa?.id ?? ''} />
      <input type="hidden" name="versao" value={narrativa?.versao ?? 1} />
      <div className="max-w-[40rem] space-y-10">
        <div>
          <label htmlFor="categoria" className="rotulo">
            Categoria
          </label>
          <select
            id="categoria"
            name="categoria"
            value={categoria}
            onChange={(evento) => setCategoria(evento.target.value)}
            className="campo mt-2"
          >
            <option value="" disabled>
              Escolha uma categoria
            </option>
            {categorias.map((item) => (
              <option key={item.codigo} value={item.codigo}>
                {item.nome}
              </option>
            ))}
          </select>
          {perguntas.length ? (
            <div className="mt-4 border-l-2 border-vinho py-1 pl-5" aria-live="polite">
              <p className="font-semibold">Perguntas para puxar a memória</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {perguntas.map((pergunta) => (
                  <li key={pergunta}>{pergunta}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div>
          <label htmlFor="titulo" className="rotulo">
            Título
          </label>
          <p id="dica-titulo" className="mt-1 text-[0.9375rem]">
            Um nome curto, para você achar a história depois.
          </p>
          <input
            id="titulo"
            name="titulo"
            type="text"
            maxLength={LIMITE_DO_TITULO}
            defaultValue={narrativa?.titulo ?? ''}
            aria-describedby="dica-titulo"
            className="campo mt-2"
          />
        </div>

        {estrutura || exemploFicticio ? (
          <details className="border-y border-cinza-claro py-4">
            <summary className="cursor-pointer font-semibold">Como contar a história em seis linhas</summary>
            {estrutura ? <p className="mt-3">{estrutura}</p> : null}
            {exemploFicticio ? (
              <>
                <p className="mt-4 font-semibold">Exemplo fictício</p>
                <p className="mt-1">{exemploFicticio}</p>
              </>
            ) : null}
          </details>
        ) : null}

        {GRUPOS_DA_FICHA.map((grupo) => (
          <fieldset key={grupo.titulo} className="space-y-7">
            <legend className="font-titulo text-[1.5rem]">{grupo.titulo}</legend>
            {grupo.campos.map((campo) => {
              const controlado =
                campo.campo === 'envolvidos'
                  ? { value: envolvidos, onChange: (valor: string) => setEnvolvidos(valor) }
                  : campo.campo === 'limites'
                    ? { value: limites, onChange: (valor: string) => setLimites(valor) }
                    : null;
              return (
                <div key={campo.campo}>
                  <label htmlFor={`campo-${campo.campo}`} className="rotulo flex items-center gap-2">
                    {campo.rotulo}
                    {campo.campo === 'envolvidos' ? (
                      <span className="inline-flex items-center gap-1 text-[0.875rem] font-normal">
                        <Lock aria-hidden="true" size={14} strokeWidth={1.75} />
                        privado
                      </span>
                    ) : null}
                  </label>
                  <p id={`dica-${campo.campo}`} className="mt-1 text-[0.9375rem]">
                    {campo.dica}
                  </p>
                  <textarea
                    id={`campo-${campo.campo}`}
                    name={campo.campo}
                    rows={campo.campo === 'fato' ? 4 : 2}
                    maxLength={LIMITE_DO_CAMPO}
                    aria-describedby={`dica-${campo.campo}`}
                    className="campo campo-que-cresce mt-2 resize-y"
                    {...(controlado
                      ? { value: controlado.value, onChange: (evento) => controlado.onChange(evento.target.value) }
                      : { defaultValue: narrativa?.campos[campo.campo] ?? '' })}
                  />
                </div>
              );
            })}
          </fieldset>
        ))}

        <fieldset>
          <legend className="font-titulo text-[1.5rem]">Situação</legend>
          <div className="mt-4 space-y-2">
            {SITUACOES_DA_NARRATIVA.map((opcao) => (
              <label key={opcao} className="opcao">
                <input
                  type="radio"
                  name="situacao"
                  value={opcao}
                  checked={situacao === opcao}
                  onChange={() => setSituacao(opcao)}
                  className="losango"
                />
                <span>
                  <span className="font-semibold">{NOMES_DAS_SITUACOES_DA_NARRATIVA[opcao]}</span>
                  <span className="block text-[0.9375rem]">{EXPLICACOES_DAS_SITUACOES[opcao]}</span>
                </span>
              </label>
            ))}
          </div>
          {faltaAutorizacao ? <MensagemDeErro>{AVISO_DE_AUTORIZACAO}</MensagemDeErro> : null}
        </fieldset>
      </div>

      <div className="sticky bottom-0 -mx-5 mt-10 border-t border-cinza-claro bg-marfim px-5 py-4 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
        <button type="submit" className="botao-principal w-full sm:w-auto" disabled={salvando}>
          {salvando ? 'Salvando...' : 'Salvar história'}
        </button>
        {estado.situacao === 'erro' ? <MensagemDeErro>{estado.mensagem}</MensagemDeErro> : null}
      </div>
    </form>
  );
}

export function ExcluirNarrativa({ id }: { id: string }) {
  const [estado, excluir, excluindo] = useActionState(excluirNarrativaAcao, FORMULARIO_INICIAL);
  return (
    <form action={excluir} noValidate className="mt-4 max-w-[34rem]">
      <input type="hidden" name="id" value={id} />
      <label className="flex items-start gap-3">
        <input type="checkbox" name="confirmar" value="sim" className="marcador" />
        <span>Quero excluir esta história. Ela some do banco e não volta.</span>
      </label>
      <button type="submit" className="botao-perigo mt-4" disabled={excluindo}>
        {excluindo ? 'Excluindo...' : 'Excluir história'}
      </button>
      {estado.situacao === 'erro' ? <MensagemDeErro>{estado.mensagem}</MensagemDeErro> : null}
    </form>
  );
}

export function ConcluirEtapaDasNarrativas() {
  const [estado, concluir, concluindo] = useActionState(concluirEtapaDasNarrativasAcao, FORMULARIO_INICIAL);
  return (
    <form action={concluir} className="mt-4">
      <button type="submit" className="botao-secundario" disabled={concluindo}>
        {concluindo ? 'Concluindo...' : 'Concluir esta etapa'}
      </button>
      {estado.situacao === 'erro' ? <MensagemDeErro>{estado.mensagem}</MensagemDeErro> : null}
    </form>
  );
}
