// Nexus - consulta à API da agenda Samsung (e2Medical). Só leitura, sem dados de clientes.
const URL_AGENDA = 'https://agenda.efsistemas.com.br/api/v1/agenda-samsung';
const FILTROS = ['de', 'ate', 'tecnico', 'chamado', 'tipo'];
// shortcut: no máximo 30 páginas de 200 (6.000 dias de atendimento); aumentar se um período normal passar disso
const MAX_PAGINAS = 30;

const MENSAGENS = {
  sem_chave: 'Chave da agenda não configurada. Cadastre em Configurações.',
  chave_invalida: 'A chave da agenda está errada. Confira em Configurações.',
  chave_revogada: 'A chave da agenda foi cancelada pela e2Medical. Peça uma nova.',
  limite: 'Muitas consultas seguidas (limite de 60 por minuto).',
  muitas_tentativas: 'Bloqueado por muitas tentativas com chave errada.'
};

async function consultarAgenda(chave, filtros = {}, fetchFn = fetch) {
  const atendimentos = [];
  let pagina = 1, paginas = 1, corpo;
  do {
    const q = new URLSearchParams({ por_pagina: '200', pagina: String(pagina) });
    for (const k of FILTROS) {
      const v = String(filtros[k] ?? '').trim();
      if (v) q.set(k, v);
    }
    // a chave vai só no cabeçalho, nunca no endereço (pedido da documentação)
    const r = await fetchFn(`${URL_AGENDA}?${q}`, { headers: { Authorization: `Bearer ${chave}` }, signal: AbortSignal.timeout(30000) });
    corpo = await r.json().catch(() => ({}));
    if (!r.ok) {
      const cod = corpo.erro?.codigo;
      const espera = r.headers.get('retry-after');
      const msg = MENSAGENS[cod] || corpo.erro?.mensagem || `A agenda respondeu com erro ${r.status}.`;
      throw new Error(msg + (espera ? ` Tente de novo em ${espera} s.` : ''));
    }
    atendimentos.push(...(corpo.atendimentos || []));
    paginas = Number(corpo.paginas) || 1;
    pagina++;
  } while (pagina <= paginas && pagina <= MAX_PAGINAS);
  return { de: corpo.de, ate: corpo.ate, total: corpo.total, incompleto: paginas > MAX_PAGINAS, atendimentos };
}

module.exports = { consultarAgenda, URL_AGENDA };
