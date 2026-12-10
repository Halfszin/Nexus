// Nexus - correções nas regras já instaladas em cada computador (%APPDATA%\Nexus\config.json).
// Só muda a regra se ela ainda está exatamente como veio de fábrica: o que a pessoa editou não é tocado.

/** 0.23.0: "Comissão SEDA" procurava "SEDA.run" no assunto, mas ele vem no remetente (seda.run12@samsung.com). */
function corrigirRegras(config, padrao) {
  const feitas = [];
  const sedaPadrao = (padrao?.regras || []).find(r => r.nome === 'Comissão SEDA');
  for (const r of [...(config?.regras || [])]) {
    if (r.nome === 'Comissão SEDA' && String(r.assunto_contem || '').toLowerCase() === 'seda.run' && !r.remetente_contem) {
      r.assunto_contem = '';
      r.remetente_contem = 'seda.run';
      feitas.push('Regra "Comissão SEDA" passou a reconhecer o e-mail pelo remetente (seda.run), não pelo assunto.');
    }
    // 0.23.1: BO que não está em PEDIDOS nem na 30,06 é criado na 30,06 como PAGO COMISSÃO (dados do PEDIDO NOVO)
    if (r.nome === 'Comissão SEDA' && r.acao === 'alterar_status' && r.criar_se_nao_achar === undefined && sedaPadrao?.criar_se_nao_achar) {
      for (const k of ['criar_se_nao_achar', 'aba_destino', 'dados_de_regra', 'campos_extras']) r[k] = JSON.parse(JSON.stringify(sedaPadrao[k]));
      feitas.push('Regra "Comissão SEDA": se o BO não estiver em PEDIDOS nem na 30,06, agora ela cria a linha na 30,06 como PAGO COMISSÃO.');
    }
    // 0.24.0: grava a PREVISÃO DE ENTREGA (Booking Dt) e ganha a regra irmã que lê a correção da data nas respostas
    if (r.nome === 'Comissão SEDA' && r.acao === 'alterar_status' && r.gravar_junto === undefined && sedaPadrao?.gravar_junto) {
      const campo = sedaPadrao.campos.find(c => c.coluna === 'PREVISÃO DE ENTREGA');
      if (Array.isArray(r.campos) && !r.campos.some(c => c.coluna === campo.coluna)) r.campos.push({ ...campo });
      r.gravar_junto = [...sedaPadrao.gravar_junto];
      r.criar_colunas = [...sedaPadrao.criar_colunas];
      const resp = padrao.regras.find(x => x.nome === 'Previsão de entrega (resposta)');
      const lista = config.regras;
      if (resp && !lista.some(x => x.nome === resp.nome)) lista.splice(lista.indexOf(r) + 1, 0, JSON.parse(JSON.stringify(resp)));
      feitas.push('Regra "Comissão SEDA" agora grava a PREVISÃO DE ENTREGA (Booking Dt), e a nova regra "Previsão de entrega (resposta)" atualiza a data quando alguém responde o Agendamento de Entrega.');
    }
    // 0.24.2: sem o PEDIDO NOVO, a linha criada pelo seda.run usa a tabela do próprio e-mail (cliente, cidade, UF, valor)
    if (r.nome === 'Comissão SEDA' && Array.isArray(r.campos) && r.gravar_junto && !r.campos.some(c => c.reserva) && sedaPadrao?.campos?.some(c => c.reserva)) {
      const novos = sedaPadrao.campos.filter(c => c.reserva && !r.campos.some(x => x.coluna === c.coluna)).map(c => ({ ...c }));
      const i = r.campos.findIndex(c => c.coluna === 'PREVISÃO DE ENTREGA');
      r.campos.splice(i < 0 ? r.campos.length : i, 0, ...novos);
      r.usar_claude = false;
      feitas.push('Regra "Comissão SEDA": sem o e-mail PEDIDO NOVO, a linha criada na 30,06 usa cliente, cidade, UF, valor e quantidade da tabela do próprio e-mail do seda.run.');
    }
  }
  return feitas;
}

module.exports = { corrigirRegras };
