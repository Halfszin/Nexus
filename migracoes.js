// Nexus - ajustes únicos nas regras já instaladas em cada computador (%APPDATA%\Nexus\config.json).

/**
 * 0.34.0: a comissão paga passa a ser marcada à mão no Faturamento (quem sabe é o chefe). A regra do seda.run para de
 * escrever PAGO COMISSÃO e de criar a linha que falta: só grava a PREVISÃO DE ENTREGA no BO que já existe.
 */
function semPagoComissao(config) {
  const feitas = [];
  for (const r of config?.regras || []) {
    if (r.acao !== 'alterar_status' || !/PAGO COMISS/i.test(String(r.valor_status || ''))) continue;
    const antes = r.nome;
    r.coluna_status = '';
    r.valor_status = '';
    r.criar_se_nao_achar = false;
    for (const k of ['aba_destino', 'dados_de_regra', 'campos_extras']) delete r[k];
    if (Array.isArray(r.campos)) r.campos = r.campos.filter(c => c.coluna === r.coluna_chave || (r.gravar_junto || []).includes(c.coluna));
    if (r.nome === 'Comissão SEDA') r.nome = 'Previsão de entrega (seda.run)';
    feitas.push(`Regra "${antes}" não marca mais PAGO COMISSÃO: só grava a previsão de entrega do BO (a comissão é marcada no Faturamento).`);
  }
  return feitas;
}

module.exports = { semPagoComissao };
