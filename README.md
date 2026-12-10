# Autoridade em Cena

Plataforma de Inteligência de Comunicação da Aliny Mariano, guiada pela metodologia PALCO.
Next.js 16, TypeScript e Tailwind CSS na Vercel; Supabase (PostgreSQL e Auth); e-mail pelo Resend.

## Fase 1: estrutura e identidade

- Identidade visual do briefing: marfim, vinho, preto e dois cinzas; Playfair Display e Inter servidas pelo próprio site.
- Menu completo (17 páginas). As páginas das próximas fases dizem o que vão ter e em que fase chegam, sem botões falsos.
- Entrada por e-mail e código, sem senha (Supabase Auth gera o código, o Resend entrega).
- Boas-vindas com o aceite dos termos, Primeiros passos e Visão geral com o progresso salvo no banco.
- Minha conta: nome, acesso, cópia dos dados (JSON) e exclusão da conta.

## Variáveis do servidor (Vercel)

| Variável | De onde vem | Para quê |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` (ou `..._PUBLISHABLE_KEY`) | Integração do Supabase na Vercel | Sessão da pessoa, com a segurança por linha |
| `SUPABASE_SERVICE_ROLE_KEY` (ou `SUPABASE_SECRET_KEY`) | Integração do Supabase | Login e exclusão de conta, só no servidor |
| `POSTGRES_URL_NON_POOLING` | Integração do Supabase | Migrações na publicação de produção |
| `RESEND_API_KEY` | Painel do Resend | Envio do código de entrada |
| `EMAIL_REMETENTE` | Configuração | Ex.: `Autoridade em Cena <acesso@dominio.com.br>`, com o domínio verificado no Resend |
| `EMAILS_COM_ACESSO_DE_TESTE` | Configuração | E-mails com acesso de teste (12 meses), separados por vírgula |

Nenhuma chave vai para o navegador.

## Banco

As migrações ficam em `supabase/migrations` e rodam sozinhas na publicação de produção (`scripts/migrar.mjs`),
uma vez cada, dentro de uma transação. Toda tabela tem segurança por linha: cada pessoa lê só as próprias linhas, e
ninguém escreve direto nas tabelas pelo navegador.

## Comandos

```bash
npm install
npm run conferir      # tipos e testes (o banco roda num PostgreSQL embutido)
npm run build
PREVIA_LOCAL=1 npm start   # prévia local, sem Supabase e sem e-mail; o código de entrada aparece no terminal
```

A prévia local nunca liga na Vercel, mesmo com a variável definida.
