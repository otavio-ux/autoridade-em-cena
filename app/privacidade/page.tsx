import type { Metadata } from 'next';
import { VERSAO_DOS_TERMOS } from '@/src/nucleo/marca';
import { Documento } from '@/src/interface/Documento';

export const metadata: Metadata = { title: 'Política de privacidade' };

export default function Privacidade() {
  return (
    <Documento titulo="Política de privacidade" versao={VERSAO_DOS_TERMOS}>
      <p>
        Esta política explica quais dados pessoais a Autoridade em Cena guarda, para quê, com quem compartilha e como
        você controla esses dados, conforme a Lei Geral de Proteção de Dados (LGPD).
      </p>

      <h2>Quem cuida dos seus dados</h2>
      <p>
        A controladora dos dados é [empresa responsável pela venda, CNPJ e endereço: a definir]. Encarregado de dados:
        [nome e e-mail de contato: a definir].
      </p>

      <h2>Que dados a plataforma guarda</h2>
      <ul>
        <li>Conta: nome, e-mail, data de cadastro e o registro do aceite destes termos (data e versão).</li>
        <li>
          Acesso e compra: o período de acesso e os dados do pedido (valor, meio de pagamento e situação). Os dados do
          cartão ficam com o serviço de pagamento e nunca passam pela plataforma.
        </li>
        <li>
          O que você preenche: respostas dos questionários, DNA de Comunicação, narrativas, mapa de autoridade, objetivos,
          roteiros, ideias, conteúdos e as métricas que você digitar.
        </li>
        <li>
          Segurança da entrada: um resumo criptográfico (hash) do e-mail e do endereço de rede de cada pedido de código,
          usado para barrar abusos e apagado depois de um dia.
        </li>
        <li>Gravações: as gravações feitas na plataforma ficam no seu aparelho e não são enviadas para a plataforma.</li>
      </ul>

      <h2>Para que os dados são usados</h2>
      <ul>
        <li>Oferecer a plataforma e o acesso que você comprou (execução do contrato).</li>
        <li>Permitir a sua entrada com segurança, por código enviado ao seu e-mail.</li>
        <li>Gerar o seu material personalizado, nas etapas descritas abaixo.</li>
        <li>Cumprir obrigações legais, como guardar os registros fiscais de uma compra.</li>
      </ul>

      <h2>Inteligência artificial</h2>
      <p>
        Em três momentos da configuração (o resultado do diagnóstico, o DNA de Comunicação e o plano inicial de
        autoridade), a plataforma envia as respostas desses questionários a um fornecedor de inteligência artificial
        [fornecedor: a confirmar], que gera o texto. Fora disso, nada do que você salva passa por IA. A plataforma não
        usa os seus dados para treinar modelos de IA e só contrata fornecedores que também não usem os dados enviados
        para esse fim.
      </p>
      <p>
        O uso diário da sua IA pessoal acontece na sua própria conta do ChatGPT ou do Claude, sob os termos e a política
        de privacidade desses serviços.
      </p>

      <h2>Onde os dados ficam</h2>
      <p>
        Em serviços contratados pela plataforma: banco de dados (Supabase), hospedagem (Vercel), envio de e-mails
        (Resend) e, a partir das etapas com IA, o fornecedor de IA. Alguns desses serviços processam dados fora do
        Brasil [mecanismo de transferência internacional: a confirmar na revisão jurídica].
      </p>

      <h2>Por quanto tempo</h2>
      <ul>
        <li>Seus dados ficam guardados enquanto a sua conta existir.</li>
        <li>Ao excluir a conta, perfil, progresso e tudo o que você salvou são apagados na hora.</li>
        <li>O registro de uma compra fica guardado pelo prazo exigido pela lei fiscal, sem ligação com a sua conta.</li>
        <li>Os resumos dos pedidos de código são apagados depois de um dia.</li>
      </ul>

      <h2>Seus direitos</h2>
      <p>
        Você pode confirmar quais dados a plataforma tem, acessar e baixar uma cópia deles, corrigir, excluir a conta e
        pedir informações sobre o compartilhamento. Em Minha conta, você corrige o nome, baixa os seus dados num arquivo
        que outros sistemas conseguem ler e exclui a conta. Para o resto, escreva para [e-mail de privacidade: a
        definir].
      </p>

      <h2>Cookies</h2>
      <p>
        A plataforma usa só os cookies necessários para manter você conectado e para lembrar o e-mail durante a
        entrada. Não usa cookies de publicidade nem de análise de audiência.
      </p>

      <h2>Segurança</h2>
      <p>
        Cada pessoa só acessa os próprios dados, por uma regra aplicada no próprio banco de dados. A entrada não usa
        senha, e as chaves dos serviços ficam só no servidor.
      </p>

      <h2>Mudanças nesta política</h2>
      <p>Quando esta política mudar, a plataforma avisa e pede um novo aceite, se a mudança exigir.</p>
    </Documento>
  );
}
