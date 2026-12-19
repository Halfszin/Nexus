// node --test migracoes.test.js
const test = require('node:test');
const assert = require('node:assert');
const { semPagoComissao } = require('./migracoes');

test('regra do seda.run para de marcar PAGO COMISSÃO e só grava a previsão de entrega', () => {
  const c = { regras: [
    { nome: 'Comissão SEDA', acao: 'alterar_status', abas: ['30,06', 'PEDIDOS'], coluna_chave: 'BO', coluna_status: 'STATUS', valor_status: 'PAGO COMISSÃO',
      criar_se_nao_achar: true, aba_destino: '30,06', dados_de_regra: 'Pedido novo', campos_extras: [{ coluna: 'STATUS', valor: 'PAGO COMISSÃO' }],
      gravar_junto: ['PREVISÃO DE ENTREGA'], campos: [{ coluna: 'BO' }, { coluna: 'CLIENTE' }, { coluna: 'PREVISÃO DE ENTREGA' }] },
    { nome: 'Pagamento', acao: 'mover_linha', valor_status: 'PAGO' },
  ] };
  assert.strictEqual(semPagoComissao(c).length, 1);
  const r = c.regras[0];
  assert.deepStrictEqual([r.nome, r.coluna_status, r.valor_status, r.criar_se_nao_achar], ['Previsão de entrega (seda.run)', '', '', false]);
  assert.deepStrictEqual(r.campos.map(x => x.coluna), ['BO', 'PREVISÃO DE ENTREGA']);
  assert.ok(!('campos_extras' in r) && !('aba_destino' in r));
  assert.strictEqual(c.regras[1].valor_status, 'PAGO');
  assert.strictEqual(semPagoComissao(c).length, 0, 'não repete');
});
