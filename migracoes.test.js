// node --test migracoes.test.js
const test = require('node:test');
const assert = require('node:assert');
const { corrigirRegras } = require('./migracoes');
const padrao = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'motor', 'config.json'), 'utf8').replace(/^\uFEFF/, ''));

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

test('Comissão SEDA instalada ganha o "criar na 30,06 se não achar" da regra padrão', () => {
  const c = { regras: [{ nome: 'Comissão SEDA', acao: 'alterar_status', abas: ['30,06', 'PEDIDOS'], assunto_contem: '', remetente_contem: 'seda.run', gravar_junto: ['PREVISÃO DE ENTREGA'] }] };
  assert.strictEqual(corrigirRegras(c, padrao).length, 1);
  const r = c.regras[0];
  assert.deepStrictEqual([r.criar_se_nao_achar, r.aba_destino, r.dados_de_regra], [true, '30,06', 'Pedido novo']);
  assert.deepStrictEqual(r.campos_extras.map(x => x.coluna), ['STATUS', 'MÊS', 'QUARTER', 'PEDIDO']);
  assert.strictEqual(r.campos_extras[0].valor, 'PAGO COMISSÃO');
  assert.strictEqual(corrigirRegras(c, padrao).length, 0, 'não repete');
});

test('Comissão SEDA instalada passa a gravar a PREVISÃO DE ENTREGA e ganha a regra da resposta', () => {
  const c = { regras: [{ nome: 'Comissão SEDA', acao: 'alterar_status', criar_se_nao_achar: true, campos: [{ coluna: 'BO', regex: '(BO_\\d+)' }] }, { nome: 'Pagamento' }] };
  assert.strictEqual(corrigirRegras(c, padrao).length, 2, '0.24.0 e 0.24.2');
  assert.deepStrictEqual(c.regras.map(r => r.nome), ['Comissão SEDA', 'Previsão de entrega (resposta)', 'Pagamento']);
  assert.deepStrictEqual(c.regras[0].campos.map(x => x.coluna), ['BO', 'CLIENTE', 'CIDADE', 'ESTADO', 'VALOR', 'QUANTIDADE', 'PREVISÃO DE ENTREGA']);
  assert.deepStrictEqual(c.regras[0].gravar_junto, ['PREVISÃO DE ENTREGA']);
  assert.strictEqual(c.regras[1].so_respostas, true);
  assert.strictEqual(corrigirRegras(c, padrao).length, 0, 'não repete');
});

test('Comissão SEDA instalada ganha os campos de reserva da tabela do seda.run', () => {
  const c = { regras: [{ nome: 'Comissão SEDA', acao: 'alterar_status', criar_se_nao_achar: true, gravar_junto: ['PREVISÃO DE ENTREGA'], campos: [{ coluna: 'BO' }, { coluna: 'PREVISÃO DE ENTREGA' }] }] };
  assert.strictEqual(corrigirRegras(c, padrao).length, 1);
  assert.deepStrictEqual(c.regras[0].campos.map(x => x.coluna), ['BO', 'CLIENTE', 'CIDADE', 'ESTADO', 'VALOR', 'QUANTIDADE', 'PREVISÃO DE ENTREGA']);
  assert.strictEqual(c.regras[0].usar_claude, false);
  assert.strictEqual(corrigirRegras(c, padrao).length, 0, 'não repete');
});
