// Nexus - senhas das máquinas na subpasta Senhas da pasta da equipe (a mesma das notas): um arquivo por máquina.
// Assim duas pessoas mexendo em máquinas diferentes não geram conflito na nuvem, e cada uma só grava o que mudou.
const fs = require('fs');
const path = require('path');

const nomeSeguro = id => String(id).replace(/[^\w-]/g, '');
function lerJSON(arq, padrao) {
  try { return JSON.parse(fs.readFileSync(arq, 'utf8')); } catch { return padrao; }
}
function gravarJSON(arq, dados) {
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  const tmp = `${arq}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(dados, null, 2), 'utf8');
  fs.renameSync(tmp, arq);   // troca atômica: o colega nunca lê um arquivo pela metade
}

function armazemSenhas(dir) {
  const arqDe = id => path.join(dir, `${nomeSeguro(id)}.json`);
  let lidos = new Map();   // id → JSON como estava na última leitura

  function ler() {
    const porId = new Map();
    let nomes = [];
    try { nomes = fs.readdirSync(dir).filter(n => n.endsWith('.json')); } catch { /* pasta ainda sincronizando */ }
    for (const n of nomes) {
      const m = lerJSON(path.join(dir, n), null);
      if (!m?.id || !Array.isArray(m.senhas)) continue;
      // cópia de conflito da nuvem ("id-PC.json"): fica a versão mais recente
      const atual = porId.get(m.id);
      if (!atual || (m.atualizadoEm ?? '') > (atual.atualizadoEm ?? '')) porId.set(m.id, m);
    }
    const lista = [...porId.values()].map(({ atualizadoEm, ...m }) => m)
      .sort((a, b) => `${a.modelo} ${a.serie}`.localeCompare(`${b.modelo} ${b.serie}`, 'pt-BR'));
    lidos = new Map(lista.map(m => [m.id, JSON.stringify(m)]));
    return lista;
  }

  /** Grava só as máquinas novas ou alteradas desde a última leitura; apaga só as que esta pessoa tirou da lista. */
  function gravar(lista) {
    const ids = new Set(lista.map(m => m.id));
    for (const m of lista) {
      if (!m?.id || lidos.get(m.id) === JSON.stringify(m)) continue;
      gravarJSON(arqDe(m.id), { ...m, atualizadoEm: new Date().toISOString() });
      lidos.set(m.id, JSON.stringify(m));
    }
    // só o que foi lido antes e saiu da lista: máquina que um colega acabou de criar não some
    const sairam = [...lidos.keys()].filter(id => !ids.has(id));
    // a tela tira uma máquina por vez: se sumiram várias de uma vez, é lista incompleta (nuvem sincronizando), não exclusão
    if (sairam.length > 1) return;
    if (sairam.length) {
      // apaga também as cópias de conflito da nuvem ("id-PC.json"), senão a máquina volta na próxima leitura
      let nomes = [];
      try { nomes = fs.readdirSync(dir).filter(n => n.endsWith('.json')); } catch { /* pasta sincronizando */ }
      for (const n of nomes) if (sairam.includes(lerJSON(path.join(dir, n), null)?.id)) fs.rmSync(path.join(dir, n), { force: true });
      for (const id of sairam) { fs.rmSync(arqDe(id), { force: true }); lidos.delete(id); }
    }
  }

  return { ler, gravar };
}

module.exports = { armazemSenhas };
