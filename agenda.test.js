// node --test agenda.test.js
const test = require('node:test');
const assert = require('node:assert');
const { consultarAgenda } = require('./agenda');

const resposta = (status, corpo, headers = {}) => ({
  ok: status < 300, status, json: async () => corpo, headers: { get: h => headers[h.toLowerCase()] ?? null }
});

test('junta todas as páginas, manda a chave só no cabeçalho e só os filtros preenchidos', async () => {
  const chamadas = [];
  const fetchFalso = async (url, opc) => {
    chamadas.push({ url: new URL(url), opc });
    const p = Number(new URL(url).searchParams.get('pagina'));
    return resposta(200, { de: '2026-12-01', ate: '2026-12-31', paginas: 2, total: 3,
      atendimentos: p === 1 ? [{ chamado: '1' }, { chamado: '2' }] : [{ chamado: '3' }] });
  };
  const r = await consultarAgenda('e2a_teste', { de: '2026-12-01', ate: '2026-12-31', tecnico: ' tecnico teste ', tipo: '', chamado: null }, fetchFalso);
  assert.deepStrictEqual(r.atendimentos.map(a => a.chamado), ['1', '2', '3']);
  assert.strictEqual(r.total, 3);
  assert.strictEqual(chamadas.length, 2);
  const q = chamadas[0].url.searchParams;
  assert.strictEqual(q.get('tecnico'), 'tecnico teste');
  assert.strictEqual(q.has('tipo'), false);
  assert.strictEqual(q.has('chamado'), false);
  assert.strictEqual(q.get('por_pagina'), '200');
  assert.ok(!chamadas[0].url.href.includes('e2a_teste'));
  assert.strictEqual(chamadas[0].opc.headers.Authorization, 'Bearer e2a_teste');
});

test('erro da API vira mensagem em português, com o tempo de espera', async () => {
  await assert.rejects(
    consultarAgenda('x', {}, async () => resposta(401, { erro: { codigo: 'chave_revogada', mensagem: '...' } })),
    /cancelada pela e2Medical/);
  await assert.rejects(
    consultarAgenda('x', {}, async () => resposta(429, { erro: { codigo: 'limite' } }, { 'retry-after': '12' })),
    /em 12 s/);
  await assert.rejects(
    consultarAgenda('x', {}, async () => resposta(400, { erro: { codigo: 'filtro_invalido', mensagem: 'de: data inválida.' } })),
    /de: data inválida/);
});
