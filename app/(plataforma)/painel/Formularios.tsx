'use client';

import { Lock } from 'lucide-react';
import { useActionState, useId } from 'react';
import { useEnvioSemLimpar } from '@/src/interface/useEnvioSemLimpar';
import { FORMULARIO_INICIAL, MensagemDeErro, MensagemDeSucesso } from '@/src/interface/Formulario';
import type { NoDoEditor } from '@/src/nucleo/editor-de-conteudo';
import { aprovarItemAcao, aprovarSecaoAcao, devolverItemAcao, restaurarVersaoAcao, salvarConteudoAcao } from './acoes';

const idDoCampo = (nome: string) => `campo-${nome.replace(/[^A-Za-z0-9_-]/g, '-')}`;

/**
 * Altura inicial do campo pelo tamanho do texto, contando a largura de um
 * celular. Onde o navegador permite, o campo acompanha o texto (.campo-que-cresce).
 */
function linhas(valor: string): number {
  const quebras = valor.match(/\n/g)?.length ?? 0;
  if (valor.length <= 30 && quebras === 0) return 1;
  return Math.min(14, Math.max(2, Math.ceil(valor.length / 40) + quebras));
}

function CampoDeTexto({ nome, rotulo, valor }: { nome: string; rotulo: string; valor: string }) {
  const id = idDoCampo(nome);
  return (
    <div>
      <label htmlFor={id} className="rotulo">
        {rotulo}
      </label>
      <textarea id={id} name={nome} defaultValue={valor} rows={linhas(valor)} className="campo campo-que-cresce mt-2 resize-y" />
    </div>
  );
}

function NoDoFormulario({ no }: { no: NoDoEditor }) {
  if (no.tipo === 'texto') return <CampoDeTexto nome={no.nome} rotulo={no.rotulo} valor={no.valor} />;
  if (no.tipo === 'fixo') {
    return (
      <div>
        <p className="rotulo flex items-center gap-2">
          {no.rotulo}
          <Lock aria-label="fixo" size={14} strokeWidth={1.75} className="text-cinza" />
        </p>
        <p className="mt-1 whitespace-pre-line">{no.valor}</p>
      </div>
    );
  }
  if (no.tipo === 'lista') {
    return (
      <fieldset className="border-l border-cinza-claro pl-4 sm:pl-5">
        <legend className="font-titulo text-[1.25rem]">{no.rotulo}</legend>
        <p className="mt-1 text-[0.875rem]">Para tirar um item, apague o texto dele.</p>
        <div className="mt-4 space-y-4">
          {no.itens.map((item, indice) => (
            <CampoDeTexto key={item.nome} nome={item.nome} rotulo={`Item ${indice + 1}`} valor={item.valor} />
          ))}
          <CampoDeTexto nome={no.novo} rotulo="Item novo (opcional)" valor="" />
        </div>
      </fieldset>
    );
  }
  if (no.tipo === 'tabela') {
    return (
      <fieldset className="border-l border-cinza-claro pl-4 sm:pl-5">
        <legend className="font-titulo text-[1.25rem]">{no.rotulo}</legend>
        <div className="mt-4 space-y-4">
          <fieldset className="space-y-4">
            <legend className="rotulo">Cabeçalho</legend>
            {no.cabecalho.map((celula, coluna) => (
              <CampoDeTexto key={celula.nome} nome={celula.nome} rotulo={`Coluna ${coluna + 1}`} valor={celula.valor} />
            ))}
          </fieldset>
          {no.linhas.map((linha, numero) => (
            <fieldset key={numero} className="space-y-4 border-t border-cinza-claro pt-4">
              <legend className="rotulo pt-4">Linha {numero + 1}</legend>
              {linha.map((celula, coluna) => (
                <CampoDeTexto
                  key={celula.nome}
                  nome={celula.nome}
                  rotulo={no.cabecalho[coluna]?.valor || `Coluna ${coluna + 1}`}
                  valor={celula.valor}
                />
              ))}
            </fieldset>
          ))}
        </div>
      </fieldset>
    );
  }
  return (
    <fieldset className="border-l border-cinza-claro pl-4 sm:pl-5">
      <legend className="font-titulo text-[1.25rem]">{no.rotulo}</legend>
      <div className="mt-4 space-y-6">
        {no.filhos.map((filho, indice) => (
          <NoDoFormulario key={indice} no={filho} />
        ))}
      </div>
    </fieldset>
  );
}

export function EditorDoConteudo({
  id,
  versao,
  titulo,
  nos,
  podeAprovar,
  aprovado,
}: {
  id: string;
  versao: number;
  titulo: string;
  nos: NoDoEditor[];
  podeAprovar: boolean;
  aprovado: boolean;
}) {
  const [estado, salvar, salvando] = useEnvioSemLimpar(salvarConteudoAcao, FORMULARIO_INICIAL);
  const idDaMensagem = useId();
  return (
    <form
      onSubmit={salvar}
      method="post"
      noValidate
      className="mt-8 space-y-6"
      aria-describedby={estado.situacao === 'erro' ? idDaMensagem : undefined}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="versao" value={versao} />
      <div>
        <label htmlFor="titulo-do-item" className="rotulo">
          Nome na lista do painel
        </label>
        <input id="titulo-do-item" name="titulo" type="text" maxLength={200} defaultValue={titulo} className="campo mt-2" />
      </div>
      {nos.map((no, indice) => (
        <NoDoFormulario key={indice} no={no} />
      ))}

      <div className="sticky bottom-0 -mx-5 border-t border-cinza-claro bg-marfim px-5 py-4 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
        {aprovado && !podeAprovar ? (
          <p className="mb-3 text-[0.9375rem]">
            Este item está aprovado. Se você salvar uma mudança, ele volta a aguardar a aprovação da Aliny e sai da vista dos
            clientes até ser aprovado de novo.
          </p>
        ) : null}
        {!aprovado && !podeAprovar ? (
          <p className="mb-3 text-[0.9375rem]">Ao salvar, a mudança fica aguardando a aprovação da Aliny.</p>
        ) : null}
        <div className={podeAprovar ? 'grid grid-cols-2 gap-2 sm:flex sm:gap-3' : 'flex'}>
          {podeAprovar ? (
            <button
              type="submit"
              name="intencao"
              value="salvar-e-aprovar"
              className="botao-principal px-3 sm:px-6"
              disabled={salvando}
            >
              {salvando ? 'Salvando...' : 'Salvar e aprovar'}
            </button>
          ) : null}
          <button
            type="submit"
            name="intencao"
            value="salvar"
            className={podeAprovar ? 'botao-secundario px-3 sm:px-6' : 'botao-principal w-full sm:w-auto'}
            disabled={salvando}
          >
            {salvando ? 'Salvando...' : podeAprovar ? 'Salvar sem aprovar' : 'Salvar'}
          </button>
        </div>
        {estado.situacao === 'erro' ? <MensagemDeErro id={idDaMensagem}>{estado.mensagem}</MensagemDeErro> : null}
        {estado.situacao === 'ok' ? <MensagemDeSucesso>{estado.mensagem}</MensagemDeSucesso> : null}
      </div>
    </form>
  );
}

/** Aprovar como está, ou retirar a aprovação (só para a autora). */
export function AcaoDaAutora({ id, aprovado }: { id: string; aprovado: boolean }) {
  const [estado, executar, executando] = useActionState(aprovado ? devolverItemAcao : aprovarItemAcao, FORMULARIO_INICIAL);
  return (
    <form action={executar} className="mt-6">
      <input type="hidden" name="id" value={id} />
      <button type="submit" className={aprovado ? 'botao-perigo' : 'botao-principal'} disabled={executando}>
        {executando ? 'Um momento...' : aprovado ? 'Retirar aprovação' : 'Aprovar como está'}
      </button>
      {estado.situacao === 'erro' ? <MensagemDeErro>{estado.mensagem}</MensagemDeErro> : null}
      {estado.situacao === 'ok' ? <MensagemDeSucesso>{estado.mensagem}</MensagemDeSucesso> : null}
    </form>
  );
}

export function AprovacaoDaSecao({ secao, pendentes }: { secao: string; pendentes: number }) {
  const [estado, aprovar, aprovando] = useActionState(aprovarSecaoAcao, FORMULARIO_INICIAL);
  return (
    <form action={aprovar} noValidate className="mt-6">
      <input type="hidden" name="secao" value={secao} />
      <div className="flex gap-3">
        <input
          id="confirmacao-da-secao"
          name="confirmacao"
          type="checkbox"
          value="sim"
          className="marcador"
          aria-invalid={estado.situacao === 'erro' ? true : undefined}
          aria-describedby={estado.situacao === 'erro' ? 'erro-da-secao' : undefined}
        />
        <label htmlFor="confirmacao-da-secao">
          Revisei {pendentes === 1 ? 'o item que aguarda' : `os ${pendentes} itens que aguardam`} aprovação nesta seção.
        </label>
      </div>
      {estado.situacao === 'erro' ? <MensagemDeErro id="erro-da-secao">{estado.mensagem}</MensagemDeErro> : null}
      {estado.situacao === 'ok' ? <MensagemDeSucesso>{estado.mensagem}</MensagemDeSucesso> : null}
      <button type="submit" className="botao-principal mt-5" disabled={aprovando}>
        {aprovando ? 'Aprovando...' : pendentes === 1 ? 'Aprovar 1 item' : `Aprovar ${pendentes} itens`}
      </button>
    </form>
  );
}

export function FormularioDeRestauracao({ id, versao, versaoAntiga }: { id: string; versao: number; versaoAntiga: number }) {
  const [estado, restaurar, restaurando] = useActionState(restaurarVersaoAcao, FORMULARIO_INICIAL);
  return (
    <form action={restaurar} className="mt-4">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="versao" value={versao} />
      <input type="hidden" name="versaoAntiga" value={versaoAntiga} />
      <button type="submit" className="botao-secundario" disabled={restaurando}>
        {restaurando ? 'Restaurando...' : `Restaurar a versão ${versaoAntiga}`}
      </button>
      <p className="mt-2 text-[0.875rem]">A versão restaurada vira uma versão nova, aguardando aprovação.</p>
      {estado.situacao === 'erro' ? <MensagemDeErro>{estado.mensagem}</MensagemDeErro> : null}
    </form>
  );
}
