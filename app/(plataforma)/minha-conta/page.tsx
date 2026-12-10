import { Download } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { dataPorExtenso } from '@/src/nucleo/textos';
import { CabecalhoDaPagina, Secao } from '@/src/interface/Pagina';
import { exigirPessoa } from '@/src/servidor/sessao';
import { FormularioDeExclusao, FormularioDoNome } from './Formularios';

export const metadata: Metadata = { title: 'Minha conta' };

export default async function MinhaConta() {
  const { perfil, acesso } = await exigirPessoa();

  return (
    <>
      <CabecalhoDaPagina titulo="Minha conta" descricao="Seus dados, seu acesso e a sua privacidade." />

      <Secao id="dados" titulo="Seus dados">
        <FormularioDoNome nomeAtual={perfil.nome ?? ''} />
        <div className="mt-8">
          <p className="rotulo">E-mail</p>
          <p className="mt-1 break-all">{perfil.email}</p>
          <p className="mt-1 text-[0.9375rem]">É o e-mail que recebe o seu código de entrada.</p>
        </div>
      </Secao>

      <Secao id="acesso" titulo="Seu acesso">
        <p className="mt-4">
          {acesso.origem === 'teste' ? 'Acesso de teste' : 'Acesso pela sua compra'}, válido até{' '}
          <strong className="font-semibold">{dataPorExtenso(acesso.fim)}</strong>.
        </p>
        <p className="mt-2 text-[0.9375rem]">O acesso não se renova sozinho.</p>
      </Secao>

      <Secao id="privacidade" titulo="Privacidade">
        {perfil.termosAceitosEm ? (
          <p className="mt-4 max-w-[38rem]">
            Você aceitou os{' '}
            <Link href="/termos" className="link">
              Termos de uso
            </Link>{' '}
            e a{' '}
            <Link href="/privacidade" className="link">
              Política de privacidade
            </Link>{' '}
            em {dataPorExtenso(perfil.termosAceitosEm)}.
          </p>
        ) : null}
        <p className="mt-3 max-w-[38rem]">A plataforma não usa os seus dados para treinar modelos de inteligência artificial.</p>
        <h3 className="mt-8 font-texto text-[0.9375rem] font-semibold">Cópia dos seus dados</h3>
        <p className="mt-1 max-w-[38rem]">Baixe tudo o que a plataforma guarda sobre você, num arquivo que outros sistemas conseguem ler.</p>
        <a href="/minha-conta/exportar" className="botao-secundario mt-5" download>
          <Download aria-hidden="true" size={18} strokeWidth={1.5} />
          Baixar meus dados
        </a>
      </Secao>

      <Secao id="excluir" titulo="Excluir minha conta" semDivisoria>
        <p className="mt-4 max-w-[38rem]">
          Apaga o seu perfil, o seu progresso e tudo o que você salvou. O seu acesso termina na hora, e a exclusão não pode
          ser desfeita. O registro de uma compra continua guardado, sem ligação com a sua conta, para cumprir obrigações
          fiscais.
        </p>
        <FormularioDeExclusao />
      </Secao>
    </>
  );
}
