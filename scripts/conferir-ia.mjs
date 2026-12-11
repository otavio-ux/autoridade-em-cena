/**
 * Confere, na publicação de produção, se a chave da Anthropic funciona e se
 * o modelo configurado existe, sem gerar nada (consulta de graça à lista de
 * modelos). Nunca interrompe a publicação e nunca mostra a chave: só escreve
 * no registro se deu certo ou o código do erro.
 */

const ambiente = process.env.VERCEL_ENV;
if (ambiente !== 'production' && process.env.CONFERIR_IA !== '1') {
  console.log(`ia: conferência pulada (ambiente ${ambiente ?? 'local'})`);
  process.exit(0);
}

const chave = process.env.ANTHROPIC_API_KEY?.trim();
const modelo = process.env.IA_MODELO?.trim() || 'claude-sonnet-5-5';
if (!chave) {
  console.warn('ia: ANTHROPIC_API_KEY não está definida; a geração com IA vai falhar');
  process.exit(0);
}

try {
  const resposta = await fetch(`https://api.anthropic.com/v1/models/${encodeURIComponent(modelo)}`, {
    headers: { 'x-api-key': chave, 'anthropic-version': '2023-06-01' },
    signal: AbortSignal.timeout(15_000),
  });
  if (resposta.ok) {
    const dados = await resposta.json().catch(() => ({}));
    console.log(`ia: chave e modelo conferidos (${typeof dados.id === 'string' ? dados.id : modelo})`);
  } else {
    console.warn(`ia: a Anthropic recusou a conferência (status ${resposta.status}) para o modelo ${modelo}`);
  }
} catch (erro) {
  console.warn(`ia: não foi possível conferir a chave (${erro instanceof Error ? erro.name : 'erro'})`);
}
