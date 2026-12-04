// node --test excel.test.js
const test = require('node:test');
const assert = require('node:assert');
const { unzipSync, strFromU8 } = require('fflate');
const { gerarXlsx, coluna, serialDaData } = require('./excel');

test('letras das colunas e datas no formato do Excel', () => {
  assert.deepStrictEqual([0, 25, 26, 27, 701].map(coluna), ['A', 'Z', 'AA', 'AB', 'ZZ']);
  assert.strictEqual(serialDaData('2026-12-04'), 46360);
});

test('cabeçalho, texto, número e data; série com zero à esquerda continua texto', () => {
  const z = unzipSync(gerarXlsx({
    aba: 'Senhas', colunas: ['Equipamento', 'Nº de série', 'Vencimento', 'Dias'],
    linhas: [['CARDI Q10', '0123', '2026-12-04', 5], ['HS40 <&>', '3210', '', -2]]
  }));
  const s = strFromU8(z['xl/worksheets/sheet1.xml']);
  assert.match(s, /<c r="B2" t="inlineStr"><is><t xml:space="preserve">0123<\/t>/);
  assert.match(s, /<c r="C2" s="2"><v>46360<\/v>/);
  assert.match(s, /<c r="D3"><v>-2<\/v>/);
  assert.match(s, /HS40 &lt;&amp;&gt;/);
  assert.match(s, /<autoFilter ref="A1:D3"\/>/);
  assert.match(strFromU8(z['xl/workbook.xml']), /name="Senhas"/);
});
