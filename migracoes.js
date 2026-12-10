// Nexus - correções nas regras já instaladas em cada computador (%APPDATA%\Nexus\config.json).
// Só muda a regra se ela ainda está exatamente como veio de fábrica: o que a pessoa editou não é tocado.

/** 0.23.0: "Comissão SEDA" procurava "SEDA.run" no assunto, mas ele vem no remetente (seda.run12@samsung.com). */
function corrigirRegras(config) {
  const feitas = [];
  for (const r of config?.regras || []) {
    if (r.nome === 'Comissão SEDA' && String(r.assunto_contem || '').toLowerCase() === 'seda.run' && !r.remetente_contem) {
      r.assunto_contem = '';
      r.remetente_contem = 'seda.run';
      feitas.push('Regra "Comissão SEDA" passou a reconhecer o e-mail pelo remetente (seda.run), não pelo assunto.');
    }
  }
  return feitas;
}

module.exports = { corrigirRegras };
