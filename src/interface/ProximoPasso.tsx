import Link from 'next/link';
import type { EtapaNaJornada } from '../nucleo/jornada';
import { NOMES_DAS_FASES } from '../nucleo/marca';
import { paginaDoMenu } from '../nucleo/menu';
import { dataCurta } from '../nucleo/textos';

/** Situação da etapa em palavras. */
export function situacaoDaEtapa(etapa: EtapaNaJornada): string {
  switch (etapa.situacao) {
    case 'concluida':
      return etapa.concluidaEm ? `Concluída em ${dataCurta(etapa.concluidaEm)}` : 'Concluída';
    case 'em-andamento':
      return etapa.iniciadaEm ? `Em andamento desde ${dataCurta(etapa.iniciadaEm)}` : 'Em andamento';
    case 'nao-iniciada':
      return 'Não iniciada';
    case 'em-construcao':
      return 'Em construção';
  }
}

/** O que fazer com a etapa: começar, continuar, rever ou aguardar a fase dela. */
export function AcaoDaEtapa({ etapa, destaque = false }: { etapa: EtapaNaJornada; destaque?: boolean }) {
  if (etapa.situacao === 'em-construcao') {
    const destino = etapa.caminho === '/primeiros-passos' ? null : paginaDoMenu(etapa.caminho);
    return (
      <p>
        Esta etapa abre na fase {etapa.fase}, {NOMES_DAS_FASES[etapa.fase]}.
        {destino ? (
          <>
            {' '}
            <Link href={destino.caminho} className="link">
              Ver o que terá em {destino.titulo}
            </Link>
          </>
        ) : null}
      </p>
    );
  }
  const texto =
    etapa.situacao === 'concluida'
      ? `Rever a etapa ${etapa.numero}`
      : etapa.situacao === 'em-andamento'
        ? `Continuar a etapa ${etapa.numero}`
        : `Começar a etapa ${etapa.numero}`;
  return (
    <Link href={etapa.caminho} className={destaque ? 'botao-principal' : 'link'}>
      {texto}
    </Link>
  );
}
