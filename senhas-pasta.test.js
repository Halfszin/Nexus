// node --test senhas-pasta.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { armazemSenhas } = require('./senhas-pasta');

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

test('excluir máquina apaga também as cópias de conflito dela (senão ela volta)', () => {
  const dir = pasta();
  fs.writeFileSync(path.join(dir, 'm1.json'), JSON.stringify({ ...maq('m1', 'V8'), atualizadoEm: '2026-12-01T10:00:00Z' }));
  fs.writeFileSync(path.join(dir, 'm1-PC-ANA.json'), JSON.stringify({ ...maq('m1', 'V8'), atualizadoEm: '2026-12-02T10:00:00Z' }));
  fs.writeFileSync(path.join(dir, 'm2.json'), JSON.stringify(maq('m2', 'HS40')));
  const a = armazemSenhas(dir);
  a.gravar(a.ler().filter(m => m.id !== 'm1'));
  assert.deepStrictEqual(armazemSenhas(dir).ler().map(m => m.id), ['m2']);
});

test('excluir senha: some do arquivo, mesmo com cópia de conflito mais antiga', () => {
  const dir = pasta();
  const s = [{ id: 's1', nome: 'Senha 1', vencimento: '2026-12-10' }, { id: 's2', nome: 'Senha 2', vencimento: '2026-12-20' }];
  fs.writeFileSync(path.join(dir, 'm1-PC-ANA.json'), JSON.stringify({ ...maq('m1', 'V8', s), atualizadoEm: '2026-12-01T10:00:00Z' }));
  const a = armazemSenhas(dir);
  const l = a.ler(); l[0].senhas = l[0].senhas.filter(x => x.id !== 's1'); a.gravar(l);
  assert.deepStrictEqual(armazemSenhas(dir).ler()[0].senhas.map(x => x.id), ['s2']);
});

test('lista incompleta (várias máquinas sumindo de uma vez) não apaga nada na pasta', () => {
  const dir = pasta();
  const a = armazemSenhas(dir);
  a.gravar([maq('m1', 'A'), maq('m2', 'B'), maq('m3', 'C')]);
  a.ler();
  a.gravar([]);
  assert.strictEqual(fs.readdirSync(dir).filter(n => n.endsWith('.json')).length, 3);
});
