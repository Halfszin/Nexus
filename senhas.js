// Nexus - senhas de software das máquinas: contagem até o vencimento e aviso diário a partir de 5 dias antes.
// Usado pelo processo principal (avisos) e pela tela (o mesmo cálculo, copiado em ui/app.js: diasAte).
const AVISO_DIAS = 5;

// dias de hoje até o vencimento (AAAA-MM-DD), contados em dias de calendário locais: 0 = vence hoje, negativo = vencida
function diasAte(venc, hoje = new Date()) {
  const [a, m, d] = String(venc || '').split('-').map(Number);
  if (!a || !m || !d) return null;
  const v = Date.UTC(a, m - 1, d);
  const h = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  return Math.round((v - h) / 864e5);
}

function textoPrazo(dias) {
  if (dias === null) return 'sem data';
  if (dias < 0) return `venceu há ${-dias} dia(s)`;
  if (dias === 0) return 'vence hoje';
  return `vence em ${dias} dia(s)`;
}

// avisos a dar agora: senhas com 5 dias ou menos (e as vencidas), uma vez por dia cada.
// `avisados` = { idDaSenha: 'AAAA-MM-DD' do último aviso }; devolve os avisos e o mapa atualizado.
function avisosDoDia(dados, avisados, hoje = new Date()) {
  const dia = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;
  const novos = { ...avisados };
  const avisos = [];
  for (const maq of dados.maquinas || []) {
    for (const s of maq.senhas || []) {
      const dias = diasAte(s.vencimento, hoje);
      if (dias === null || dias > AVISO_DIAS || novos[s.id] === dia) continue;
      novos[s.id] = dia;
      avisos.push({ titulo: `Senha ${dias < 0 ? 'vencida' : 'vencendo'}: ${s.nome}`, texto: `${maq.modelo} (S/N ${maq.serie}): ${textoPrazo(dias)}.` });
    }
  }
  return { avisos, avisados: novos };
}

module.exports = { AVISO_DIAS, diasAte, textoPrazo, avisosDoDia };
