// node --test migracoes.test.js
const test = require('node:test');
const assert = require('node:assert');
const { corrigirRegras } = require('./migracoes');

test('Comissão SEDA de fábrica passa a olhar o remetente', () => {
  const c = { regras: [{ nome: 'Comissão SEDA', assunto_contem: 'SEDA.run', remetente_contem: '' }, { nome: 'Pagamento', assunto_contem: 'PAGAMENTO' }] };
  assert.strictEqual(corrigirRegras(c).length, 1);
  assert.deepStrictEqual([c.regras[0].assunto_contem, c.regras[0].remetente_contem], ['', 'seda.run']);
  assert.strictEqual(c.regras[1].assunto_contem, 'PAGAMENTO');
  assert.strictEqual(corrigirRegras(c).length, 0, 'não repete');
});

test('regra que a pessoa editou não é tocada', () => {
  const c = { regras: [{ nome: 'Comissão SEDA', assunto_contem: 'SEDA.run', remetente_contem: 'samsung' }] };
  assert.strictEqual(corrigirRegras(c).length, 0);
  assert.strictEqual(c.regras[0].remetente_contem, 'samsung');
});
