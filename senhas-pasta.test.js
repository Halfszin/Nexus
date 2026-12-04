// node --test senhas-pasta.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { armazemSenhas, pastaDasNotas } = require('./senhas-pasta');

const pasta = () => fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-senhas-'));
const maq = (id, modelo, senhas = []) => ({ id, modelo, serie: id, senhas });

test('duas pessoas na mesma pasta: cada uma vê o que a outra gravou e nada se perde', () => {
  const dir = pasta();
  const ana = armazemSenhas(dir), beto = armazemSenhas(dir);
  ana.ler(); beto.ler();
  ana.gravar([maq('m1', 'CARDI Q10', [{ id: 's1', nome: 'Senha 1', vencimento: '2026-12-10' }])]);
  beto.gravar([maq('m2', 'HS40')]);   // Beto ainda não tinha lido a m1: ela não pode sumir
  assert.deepStrictEqual(armazemSenhas(dir).ler().map(m => m.id), ['m1', 'm2']);
  // Ana relê, tira a m1 e renova nada na m2: só o arquivo da m1 é apagado
  const l = ana.ler();
  ana.gravar(l.filter(m => m.id !== 'm1'));
  assert.deepStrictEqual(armazemSenhas(dir).ler().map(m => m.id), ['m2']);
});

test('cópia de conflito do OneDrive: fica a versão mais recente', () => {
  const dir = pasta();
  fs.writeFileSync(path.join(dir, 'm1.json'), JSON.stringify({ ...maq('m1', 'V8'), atualizadoEm: '2026-12-01T10:00:00Z' }));
  fs.writeFileSync(path.join(dir, 'm1-PC-ANA.json'), JSON.stringify({ ...maq('m1', 'V8 NOVO'), atualizadoEm: '2026-12-02T10:00:00Z' }));
  assert.deepStrictEqual(armazemSenhas(dir).ler().map(m => m.modelo), ['V8 NOVO']);
});

test('não aceita a pasta das notas fiscais e empréstimos', () => {
  const dir = pasta();
  assert.strictEqual(pastaDasNotas(dir), false);
  fs.mkdirSync(path.join(dir, 'NFs'));
  assert.strictEqual(pastaDasNotas(dir), true);
  assert.strictEqual(pastaDasNotas(path.join(dir, 'NFs')), true);
});
