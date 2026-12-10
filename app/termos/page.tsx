import type { Metadata } from 'next';
import { VERSAO_DOS_TERMOS } from '@/src/nucleo/marca';
import { Documento } from '@/src/interface/Documento';

export const metadata: Metadata = { title: 'Termos de uso' };

export default function Termos() {
  return (
    <Documento titulo="Termos de uso" versao={VERSAO_DOS_TERMOS}>
      <p>
        Estes termos valem para o uso da Autoridade em Cena, plataforma de Inteligência de Comunicação criada por Aliny
        Mariano e guiada pela metodologia PALCO, vendida por [empresa responsável pela venda: a definir].
      </p>

      <h2>Acesso</h2>
      <ul>
        <li>
          O acesso é comprado com pagamento único e vale por 12 meses a partir da confirmação do pagamento [preço e prazo
          conforme a oferta vigente].
        </li>
        <li>O acesso não se renova sozinho.</li>
        <li>A conta é pessoal e intransferível. A entrada é feita com um código enviado ao e-mail da compra.</li>
      </ul>

      <h2>Direito de arrependimento</h2>
      <p>
        Você pode desistir da compra em até 7 dias, com reembolso integral, como prevê o Código de Defesa do Consumidor
        para compras pela internet. O reembolso encerra o acesso. [Garantia adicional: a definir.]
      </p>

      <h2>O que a plataforma entrega</h2>
      <ul>
        <li>
          O Índice de Comunicação é um indicador orientativo de desenvolvimento. Não é uma avaliação científica nem
          garantia de reconhecimento, audiência ou resultados.
        </li>
        <li>O material gerado com inteligência artificial é um ponto de partida: revise antes de usar.</li>
        <li>
          A IA de Comunicação não é a Aliny Mariano. É uma inteligência artificial configurada com a metodologia e os
          conhecimentos fornecidos por ela.
        </li>
      </ul>

      <h2>Inteligência artificial</h2>
      <p>
        A plataforma usa IA só em três momentos da configuração, com limites de geração. O uso diário acontece na sua
        conta pessoal do ChatGPT ou do Claude e depende dos recursos, limites e condições do plano que você contratar
        com esses serviços.
      </p>

      <h2>O seu conteúdo</h2>
      <p>
        O que você escreve na plataforma é seu. Você autoriza a plataforma a guardar e processar esse conteúdo só para
        prestar o serviço. Não cadastre dados de outras pessoas sem a autorização delas.
      </p>

      <h2>Propriedade intelectual</h2>
      <p>
        A metodologia PALCO, os textos, exercícios e materiais da plataforma pertencem a [titular: a definir]. O uso é
        pessoal: não é permitido revender, copiar ou distribuir esses materiais.
      </p>

      <h2>Uso adequado</h2>
      <p>
        Não é permitido compartilhar o acesso, tentar acessar dados de outras pessoas ou usar a plataforma para fins
        ilegais. O descumprimento pode encerrar o acesso.
      </p>

      <h2>Fim do acesso e exclusão</h2>
      <p>
        Ao fim do prazo, o acesso à plataforma termina. Os documentos que você exportou e a IA configurada na sua conta
        continuam com você. Você pode excluir a conta a qualquer momento, em Minha conta.
      </p>

      <h2>Mudanças e foro</h2>
      <p>
        Mudanças nestes termos são avisadas na plataforma. Foro: [a definir].
      </p>
    </Documento>
  );
}
