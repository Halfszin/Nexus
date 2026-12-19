// node --test senhas.test.js
const test = require('node:test');
const assert = require('node:assert');
const { diasAte, avisosDoDia } = require('./senhas');

const hoje = new Date(2026, 11, 3, 15, 30);   // 03/12/2026, à tarde

test('conta os dias de calendário até o vencimento', () => {
  assert.strictEqual(diasAte('2026-12-03', hoje), 0);
  assert.strictEqual(diasAte('2026-12-08', hoje), 5);
  assert.strictEqual(diasAte('2026-12-01', hoje), -2);
  assert.strictEqual(diasAte('2027-01-03', hoje), 31);
  assert.strictEqual(diasAte('', hoje), null);
});

test('avisa a partir de 5 dias (e as vencidas), uma vez por dia por senha, sem misturar as máquinas', () => {
  const dados = { maquinas: [
    { modelo: 'CARDI Q10', serie: '0123', senhas: [{ id: 'a', nome: 'Senha 1', vencimento: '2026-12-08' }, { id: 'b', nome: 'Senha 2', vencimento: '2026-12-09' }] },
    { modelo: 'HS40', serie: '3210', senhas: [{ id: 'c', nome: 'Senha 1', vencimento: '2026-11-30' }] }
  ] };
  const r1 = avisosDoDia(dados, {}, hoje);
  assert.deepStrictEqual(r1.avisos.map(a => a.texto), ['CARDI Q10 (S/N 0123): vence em 5 dia(s).', 'HS40 (S/N 3210): venceu há 3 dia(s).']);
  assert.strictEqual(avisosDoDia(dados, r1.avisados, new Date(2026, 11, 3, 18)).avisos.length, 0);   // mesmo dia: nada
  assert.strictEqual(avisosDoDia(dados, r1.avisados, new Date(2026, 11, 4, 9)).avisos.length, 3);    // dia seguinte: de novo (b entrou nos 5 dias)
});
