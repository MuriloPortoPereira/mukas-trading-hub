(function(){
const shSafe = (fn, label = 'legacy') => {
  try { return fn(); }
  catch (err) { console.error('[StudyHub Legacy]', label, err); return undefined; }
};
const shAddLoad = (fn) => {
  const run = () => shSafe(fn, 'load');
  if (document.readyState === 'complete') setTimeout(run, 0);
  else window.addEventListener('load', run);
};
if (typeof window.Chart !== 'function') {
  window.Chart = class { constructor(){} destroy(){} };
}

/* ══════════════════════════════════════
   HUB — navegação e cotação global
══════════════════════════════════════ */
const HUB_MODULES = ['mod-propfirm','mod-plano','mod-tradesim','mod-mental'];
const HUB_MODULE_MAP = {propfirm:0,plano:1,tradesim:2,mental:3};
let hubCotVal = 5.80;

function hubSwitch(i) {
  document.querySelectorAll('.hub-tab').forEach((b,j) => b.classList.toggle('active', j===i));
  HUB_MODULES.forEach((id,j) => {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('active', j===i);
  });
  // Acionar resize de canvas ao trocar de aba
  setTimeout(() => { window.dispatchEvent(new Event('resize')); }, 50);
}

function hubSetCot(v) {
  if (!v || v < 0.1) return;
  hubCotVal = v;
  document.getElementById('hubCotBadge').textContent = 'R$ ' + v.toFixed(2).replace('.',',');
  // Propagar para módulos que usam cotação
  const pfEl = document.getElementById('gCot');
  if (pfEl) { pfEl.value = v; if(typeof pfSetCot==='function') pfSetCot(v); }
  const ptEl = document.getElementById('cotInput');
  if (ptEl) { ptEl.value = v; if(typeof ptSetCot==='function') ptSetCot(v); }
}

async function hubFetchCot() {
  const badge = document.getElementById('hubCotBadge');
  badge.textContent = '...';
  try {
    const r = await fetch('https://economia.awesomeapi.com.br/json/last/USD-BRL');
    const d = await r.json();
    const rate = parseFloat(d.USDBRL.bid);
    document.getElementById('hubCot').value = rate.toFixed(2);
    hubSetCot(rate);
  } catch(e) {
    badge.textContent = 'Erro API';
    setTimeout(() => hubSetCot(hubCotVal), 2000);
  }
}

function hubToast(msg, type='info') {
  const t = document.getElementById('hubToast');
  t.textContent = msg;
  t.style.borderColor = type==='ok' ? 'var(--green2)' : type==='err' ? 'var(--red2)' : 'var(--border2)';
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2500);
}

function hubApplyEmbedMode() {
  const params = new URLSearchParams(window.location.search);
  const embed = params.get('embed') === '1';
  const moduleKey = (params.get('module') || '').toLowerCase();
  if (embed) document.getElementById('studyHubLegacyApp')?.classList.add('embed-mode');
  if (HUB_MODULE_MAP[moduleKey] != null) hubSwitch(HUB_MODULE_MAP[moduleKey]);
}

// Init
shAddLoad( () => {
  hubSetCot(parseFloat(document.getElementById('hubCot').value) || 5.80);
  hubApplyEmbedMode();
});



// ═══════════════════════════════════════════════════════════
// GLOBALS
// ═══════════════════════════════════════════════════════════
let globalCot = parseFloat(localStorage.getItem('pfCot') || '5.80');
const pfCharts = {};

function pfMkChart(id, cfg) {
  const cv = document.getElementById(id);
  if (!cv) return;
  if (pfCharts[id]) pfCharts[id].destroy();
  pfCharts[id] = new Chart(cv, cfg);
  return pfCharts[id];
}

const pfF2  = v => v.toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2});
const pfFR  = v => 'R$' + pfF2(v);
const fU  = v => '$' + pfF2(v);
const fP  = v => (v * 100).toFixed(2) + '%';
const ceil = (v) => Math.ceil(v);
const flr  = (v) => Math.floor(v);

const baseOpts = {
  responsive: true, maintainAspectRatio: false, animation: { duration: 200 },
  plugins: { legend: { labels: { color: 'var(--muted)', font: { family: 'JetBrains Mono', size: 9 } } } },
  scales: {
    x: { ticks: { color: 'var(--dim)', font: { size: 8 }, maxTicksLimit: 16 }, grid: { color: 'rgba(30,45,61,.4)' } },
    y: { ticks: { color: 'var(--dim)', font: { size: 8 } }, grid: { color: 'rgba(30,45,61,.4)' } }
  }
};

// ═══════════════════════════════════════════════════════════
// COTAÇÃO GLOBAL
// ═══════════════════════════════════════════════════════════
function pfSetCot(v) {
  globalCot = v;
  localStorage.setItem('pfCot', v);
  document.getElementById('cotBadge').textContent = 'R$ ' + v.toFixed(2).replace('.', ',');
  // Propagar para todos os inputs de cotação
  ['s_cot','m_cot','sq_cot'].forEach(id => { const el=document.getElementById(id); if(el) el.value=v.toFixed(2); });
  // Recalcular tudo
  calcSimulador(); calcMulti(); calcSaque(); calcPropFirm(); calcGrandes();
  calc2Fases(); calc1Fase(); calcInstant(); calcRRR();
}

async function pfFetchCot() {
  try {
    const r = await fetch('https://economia.awesomeapi.com.br/json/last/USD-BRL');
    const d = await r.json();
    const v = parseFloat(d.USDBRL.bid);
    document.getElementById('gCot').value = v.toFixed(2);
    pfSetCot(v);
  } catch(e) {
    document.getElementById('cotBadge').textContent = 'Offline';
  }
}

// ═══════════════════════════════════════════════════════════
// LUCRO LÍQUIDO — fórmula padrão
// liq = lucroUSD * payout * cot * (1-ir) * (1-taxa)
// ═══════════════════════════════════════════════════════════
function liqBRL(lucroUSD, payout, cot, ir, taxa) {
  return lucroUSD * (payout/100) * cot * (1 - ir/100) * (1 - taxa/100);
}

// ═══════════════════════════════════════════════════════════
// HELPERS — TABELA DE RISCO POR NÍVEL
// ═══════════════════════════════════════════════════════════
function buildNiveisTable(conta, ddmax, stops, cot, metas, entradas, payout, ir, taxa) {
  const niveis = [1, 0.75, 0.5, 0.25];
  const labels = ['100% Cheio', '75% (3/4)', '50% Meia', '25% (1/4)'];
  const riscoPct = (ddmax/100) / stops;   // risco base por trade (decimal)

  const metrics = [
    { label: 'Risco/Entrada %',    fn: n => (riscoPct*n*100).toFixed(3)+'%' },
    { label: 'Risco/Entrada USD',  fn: n => fU(conta*riscoPct*n) },
    { label: 'Risco/Entrada BRL',  fn: n => pfFR(conta*riscoPct*n*cot) },
    { label: 'Stops → Perder Conta',  fn: n => flr((ddmax/100)/(riscoPct*n))+' stops' },
    { label: 'Stops → Limite Diário', fn: n => flr((ddmax/100/5)/(riscoPct*n))+' stops' }, // DD Diário ≈ DD/5 conservador
  ];

  let rows = metrics.map(m =>
    `<tr><td class="al cm">${m.label}</td>${niveis.map(n=>`<td>${m.fn(n)}</td>`).join('')}</tr>`
  ).join('');

  metas.forEach(meta => {
    const metaUSD = conta*(meta.pct/100);
    rows += `<tr style="background:rgba(99,169,255,.06)">
      <td class="al" style="color:var(--blue);font-weight:700;font-size:10px">${meta.label} — Meta ${meta.pct}%</td>` +
      niveis.map(n => {
        const riscoEf  = riscoPct*n;
        const alvoTrade = conta*riscoEf; // RRR=1 base
        const trades   = ceil(metaUSD/alvoTrade);
        const dias     = ceil(trades/entradas);
        const liq      = liqBRL(metaUSD, payout, cot, ir, taxa);
        return `<td class="cb">${trades}T / ${dias}d<br><span style="font-size:9px;color:var(--green)">${pfFR(liq)}</span></td>`;
      }).join('') + '</tr>';
  });

  return `<div class="tbl-wrap">
    <table class="tbl">
      <thead><tr><th class="al">Métrica</th>${labels.map(l=>`<th>${l}</th>`).join('')}</tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}

// ═══════════════════════════════════════════════════════════
// HELPER: gerar steps dinâmicos (começa em step, não em 0)
// Usa inteiros internamente para evitar erro de ponto flutuante
// ═══════════════════════════════════════════════════════════
function genSteps(step, fim) {
  const out = [];
  let s = Math.round(parseFloat(step) * 10000);
  let f = Math.round(parseFloat(fim)  * 10000);
  if (!s || s <= 0) s = 2500;
  if (!f || f <= 0) f = 100000;
  let count = 0;
  for (let v = s; v <= f + 1 && count < 200; v += s, count++) {
    out.push(parseFloat((v / 10000).toFixed(4)));
  }
  return out;
}

// ═══════════════════════════════════════════════════════════
// ABA 0: SIMULADOR
// ═══════════════════════════════════════════════════════════
function calcSimulador() {
  const conta  = parseFloat(document.getElementById('s_conta').value)   || 100000;
  const payout = parseFloat(document.getElementById('s_payout').value)  || 80;
  const ddmax  = parseFloat(document.getElementById('s_ddmax').value)   || 10;
  const dddai  = parseFloat(document.getElementById('s_dddaily').value) || 5;
  const ir     = parseFloat(document.getElementById('s_ir').value)      || 6;
  const taxa   = parseFloat(document.getElementById('s_taxa').value)    || 2;
  const rrr    = parseFloat(document.getElementById('s_rrr').value)     || 1;
  const stops  = parseFloat(document.getElementById('s_stops').value)   || 40;
  const step   = parseFloat(document.getElementById('s_step').value)    || 0.25;
  const fim    = parseFloat(document.getElementById('s_fim').value)     || 10;
  const cot    = globalCot;

  const riscoEf  = (ddmax/100) / stops;           // risco % por trade (decimal)
  const riscoUSD = conta * riscoEf;               // risco em USD por trade
  const alvoUSD  = riscoUSD * rrr;               // alvo em USD por trade
  const ddMaxUSD = conta * ddmax/100;
  const ddDiaUSD = conta * dddai/100;
  const stopsMax = flr(ddMaxUSD / riscoUSD);     // stops até perder conta (DD Max)
  const stopsDia = flr(ddDiaUSD / riscoUSD);     // stops até limite diário

  document.getElementById('s_risco_ent').textContent  = fP(riscoEf);
  document.getElementById('s_risco_usd').textContent  = fU(riscoUSD);
  document.getElementById('s_alvo_usd').textContent   = fU(alvoUSD);
  document.getElementById('s_ddmax_usd').textContent  = fU(ddMaxUSD);
  document.getElementById('s_stops_max').textContent  = stopsMax + ' stops p/ perder conta';
  document.getElementById('s_dd_usd').textContent     = fU(ddDiaUSD);
  document.getElementById('s_stops_dia').textContent  = stopsDia + ' stops p/ limite diário';

  // Meta de referência = Fim% do intervalo
  const metaRef = parseFloat(document.getElementById('s_fim').value) || 10;
  document.getElementById('s_meta_trades').textContent = ceil((conta * metaRef/100) / alvoUSD) + ' trades';

  const rows = genSteps(step, fim).map(pct => {
    const lucroUSD = conta * (pct/100);
    const payBrUSD = lucroUSD * (payout/100);
    const payBrBRL = payBrUSD * cot;
    const aposIR   = payBrBRL * (1 - ir/100);
    const liqFinal = aposIR   * (1 - taxa/100);
    // ✅ Fórmula correta: trades = ceil(metaUSD / alvoUSD)
    const trades   = alvoUSD > 0 ? ceil(lucroUSD / alvoUSD) : 0;
    return { pct, lucroUSD, payBrUSD, payBrBRL, aposIR, liqFinal, trades, liqTrade: trades>0 ? liqFinal/trades : 0 };
  });

  document.getElementById('simTbody').innerHTML = rows.map(r =>
    `<tr><td class="al cy">${r.pct.toFixed(2)}%</td><td class="cb">${fU(r.lucroUSD)}</td><td>${fU(r.payBrUSD)}</td><td>${pfFR(r.payBrBRL)}</td><td class="cr">−${pfFR(r.payBrBRL-r.aposIR)}</td><td class="cg">${pfFR(r.liqFinal)}</td><td class="cp">${r.trades}</td><td class="cm">${pfFR(r.liqTrade)}</td></tr>`
  ).join('');

  pfMkChart('pfSimChart', { type:'bar', data:{ labels:rows.map(r=>r.pct.toFixed(2)+'%'), datasets:[{ label:'Líquido BRL', data:rows.map(r=>r.liqFinal), backgroundColor:'rgba(63,185,80,.4)', borderColor:'rgba(63,185,80,.8)', borderWidth:1, borderRadius:2 }] }, options:{...baseOpts,plugins:{...baseOpts.plugins,legend:{display:false}}} });
  saveState();
}

// ═══════════════════════════════════════════════════════════
// ABA 1: MULTI-PAYOUT — com coluna Custom
// ═══════════════════════════════════════════════════════════
const MULTI_PAYOUTS = [50,55,60,65,70,75,80,85,90];

function calcMulti() {
  const conta  = parseFloat(document.getElementById('m_conta').value)  || 100000;
  const ir     = parseFloat(document.getElementById('m_ir').value)     || 6;
  const taxa   = parseFloat(document.getElementById('m_taxa').value)   || 2;
  const step   = parseFloat(document.getElementById('m_step').value)   || 0.25;
  const fim    = parseFloat(document.getElementById('m_fim').value)    || 10;
  const custom = parseFloat(document.getElementById('m_custom').value) || 88;
  const cot    = globalCot;

  document.getElementById('multiTbody').innerHTML = genSteps(step, fim).map(pct => {
    const lucroUSD = conta * (pct/100);
    const cols = MULTI_PAYOUTS.map(p => {
      const liq = liqBRL(lucroUSD, p, cot, ir, taxa);
      return `<td class="${p>=80?'cg':p>=65?'cy':'cm'}">${pfFR(liq)}</td>`;
    }).join('');
    const liqCustom = liqBRL(lucroUSD, custom, cot, ir, taxa);
    return `<tr><td class="al cy">${pct.toFixed(2)}%</td><td class="cb">${fU(lucroUSD)}</td>${cols}<td class="cp" style="font-weight:700">${pfFR(liqCustom)}</td></tr>`;
  }).join('');
  saveState();
}

// ═══════════════════════════════════════════════════════════
// ABA 2: CALCULADORA — assertividade, SL/Gain dia
// ═══════════════════════════════════════════════════════════
function calcSaque() {} // removido

function calcPropFirm() {
  const conta    = parseFloat(document.getElementById('pf_conta').value)    || 100000;
  const ddmax    = parseFloat(document.getElementById('pf_ddmax').value)    || 10;
  const dddaily  = parseFloat(document.getElementById('pf_dddaily').value)  || 5;
  const meta     = parseFloat(document.getElementById('pf_meta').value)     || 8;
  const stops    = parseFloat(document.getElementById('pf_stops').value)    || 20;
  const entradas = parseFloat(document.getElementById('pf_entradas').value) || 4;
  const rrr      = parseFloat(document.getElementById('pf_rrr').value)      || 1;
  const assert_  = parseFloat(document.getElementById('pf_assert').value)   || 60;
  const payout   = parseFloat(document.getElementById('pf_payout').value)   || 80;
  const ir       = parseFloat(document.getElementById('pf_ir').value)       || 15;
  const taxa     = parseFloat(document.getElementById('pf_taxa').value)     || 2;
  const slPct    = parseFloat(document.getElementById('pf_sl_dia').value)   || 1;    // % da conta
  const gainPct  = parseFloat(document.getElementById('pf_gain_dia').value) || 2;   // % da conta
  const cot      = globalCot;

  const riscoPct   = (ddmax/100) / stops;
  const riscoUSD   = conta * riscoPct;
  const alvoTrade  = riscoUSD * rrr;
  const ddMaxUSD   = conta * ddmax/100;
  const ddDailyUSD = conta * dddaily/100;
  const stopsMax   = flr(ddMaxUSD / riscoUSD);
  const stopsDia   = flr(ddDailyUSD / riscoUSD);
  const metaUSD    = conta * (meta/100);
  const trades     = alvoTrade > 0 ? ceil(metaUSD / alvoTrade) : 0;
  const dias       = ceil(trades / entradas);
  const expectativa = (assert_/100) * rrr - (1 - assert_/100);
  const tradesAssert = expectativa > 0 ? ceil(metaUSD / (riscoUSD * expectativa)) : null;
  const liq        = liqBRL(metaUSD, payout, cot, ir, taxa);
  const slUSD      = conta * (slPct/100);
  const gainUSD    = conta * (gainPct/100);

  document.getElementById('pf_r1').textContent         = fP(riscoPct);
  document.getElementById('pf_r2').textContent         = fU(riscoUSD);
  document.getElementById('pf_ddmax_usd').textContent  = fU(ddMaxUSD);
  document.getElementById('pf_stops_max').textContent  = stopsMax + ' stops p/ perder conta';
  document.getElementById('pf_dddaily_usd').textContent= fU(ddDailyUSD);
  document.getElementById('pf_r3').textContent         = stopsDia + ' stops p/ limite diário';
  document.getElementById('pf_r4').textContent         = fU(metaUSD);
  document.getElementById('pf_r5').textContent         = trades + ' trades';
  document.getElementById('pf_r5sub').textContent      = tradesAssert ? `Com ${assert_}% assertividade: ~${tradesAssert} trades` : 'Expectativa negativa neste RRR';
  document.getElementById('pf_r6').textContent         = dias + ' dias úteis';
  document.getElementById('pf_alvo_usd').textContent   = fU(alvoTrade);
  document.getElementById('pf_sl_usd').textContent     = fU(slUSD);
  document.getElementById('pf_gain_usd').textContent   = fU(gainUSD);
  document.getElementById('pf_r7').textContent         = pfFR(liq);
  document.getElementById('pf_r7sub').textContent      = `meta ${meta}% → ${fU(metaUSD)} · Expect: ${expectativa>=0?'+':''}${(expectativa*100).toFixed(2)}%/trade`;
  saveState();
}

// ═══════════════════════════════════════════════════════════
// ABA 3: GRANDES CONTAS — sem ini, sem nganhos
// ═══════════════════════════════════════════════════════════
const GC_SIZES = [1000,2000,5000,10000,25000,50000,75000,100000,150000,200000,300000,400000];

function calcGrandes() {
  const payout = parseFloat(document.getElementById('gc_payout').value) || 80;
  const ir     = parseFloat(document.getElementById('gc_ir').value)     || 6;
  const taxa   = parseFloat(document.getElementById('gc_taxa').value)   || 2;
  const alvoR  = parseFloat(document.getElementById('gc_alvo').value)   || 5000;
  const step   = parseFloat(document.getElementById('gc_step').value)   || 0.25;
  const fim    = parseFloat(document.getElementById('gc_fim').value)    || 10;
  const cot    = globalCot;

  document.getElementById('grandesTbody').innerHTML = genSteps(step, fim).map(pct => {
    const cols = GC_SIZES.map(sz => {
      const liq = liqBRL(sz * (pct/100), payout, cot, ir, taxa);
      const cls = liq >= alvoR ? 'cg' : liq >= alvoR*0.5 ? 'cy' : 'cm';
      return `<td class="${cls}">${pfFR(liq)}</td>`;
    }).join('');
    return `<tr><td class="al cy">${pct.toFixed(2)}%</td>${cols}</tr>`;
  }).join('');
  saveState();
}

// ═══════════════════════════════════════════════════════════
// HELPER FASES — renderiza todos os blocos da planilha
// ═══════════════════════════════════════════════════════════
const RRR_LABELS = ['0.618','1:1','1.141','1.618','1:2'];
const RRR_VALS   = [0.618, 1, 1.141, 1.618, 2];
const NIV_LABELS = ['100% Cheio','75% (3/4)','50% Meia','25% (1/4)'];
const NIV_FACTS  = [1, 0.75, 0.5, 0.25];

function secLabel(icon, title) {
  return `<div style="font-family:'JetBrains Mono',monospace;font-size:9px;font-weight:700;color:var(--blue);text-transform:uppercase;letter-spacing:.1em;padding:8px 0 5px;margin-top:14px;border-top:1px solid var(--border)">${icon} ${title}</div>`;
}

function renderFase(targetId, p) {
  // p = { conta, ddmax, dddaily, stops, entradas, payout, ir, taxa, metas:[{label,pct}], assert_, nAssert }
  const cot     = globalCot;
  const rBase   = (p.ddmax/100) / p.stops;   // risco cheio decimal

  // ── 1. RISCO POR NÍVEL ──────────────────────────────────
  let html = secLabel('📊','Risco por Nível');
  html += `<div class="tbl-wrap"><table class="tbl"><thead><tr>
    <th class="al">Métrica</th>${NIV_LABELS.map(l=>`<th>${l}</th>`).join('')}
  </tr></thead><tbody>`;

  const nivelRows = [
    { label:'Risco/Entrada %',                fn: f => (rBase*f*100).toFixed(3)+'%' },
    { label:'Risco/Entrada USD',              fn: f => fU(p.conta*rBase*f) },
    { label:'Risco/Entrada BRL',              fn: f => pfFR(p.conta*rBase*f*cot) },
    { label:'Stops p/ Perder DD Máximo',      fn: f => flr((p.ddmax/100)/(rBase*f))+' stops' },
    { label:'Stops p/ Perder DD Diário',      fn: f => flr((p.dddaily/100)/(rBase*f))+' stops' },
    { label:'Stop Diário USD (fixo)',         fn: f => f===1 ? fU(p.conta*p.dddaily/100) : '—' },
  ];
  html += nivelRows.map(r =>
    `<tr><td class="al cm">${r.label}</td>${NIV_FACTS.map(f=>`<td>${r.fn(f)}</td>`).join('')}</tr>`
  ).join('');
  html += '</tbody></table></div>';

  // ── 2. ALVOS POR RRR × NÍVEL ────────────────────────────
  html += secLabel('🎯','Alvos por RRR × Nível de Risco');
  html += `<div class="tbl-wrap"><table class="tbl"><thead><tr>
    <th class="al">RRR</th>${NIV_LABELS.map(l=>`<th>${l} (USD)</th>`).join('')}<th class="al cm">Descrição</th>
  </tr></thead><tbody>`;
  const rrrDesc = ['Take parcial / Fibonacci 61,8%','Par — risco igual ao retorno','Raiz quadrada de 1,3','Golden Ratio (φ)','Dobro do risco'];
  html += RRR_VALS.map((rv,ri) =>
    `<tr><td class="al cb">${RRR_LABELS[ri]}</td>${NIV_FACTS.map(f=>`<td class="cg">${fU(p.conta*rBase*f*rv)}</td>`).join('')}<td class="al cm" style="font-size:10px">${rrrDesc[ri]}</td></tr>`
  ).join('');
  html += '</tbody></table></div>';

  // ── 3. EXPOSIÇÃO AO RISCO ───────────────────────────────
  html += secLabel('⚠️','Exposição ao Risco — Risco Cheio (100%)');
  html += `<div class="tbl-wrap"><table class="tbl"><thead><tr>
    <th class="al">Período</th><th>Dias</th><th>Entradas</th><th>Risco %</th><th>Risco USD</th><th>% do DD Max</th>
  </tr></thead><tbody>`;
  [[1,'Diário'],[5,'Semanal'],[10,'Quinzenal'],[22,'Mensal']].forEach(([dias, label]) => {
    const ents    = dias * p.entradas;
    const riscPct = ents * rBase;
    const riscUSD = riscPct * p.conta;
    const pctDD   = riscPct / (p.ddmax/100);
    const cls     = pctDD > 0.8 ? 'cr' : pctDD > 0.5 ? 'cy' : 'cg';
    html += `<tr><td class="al cm">${label}</td><td>${dias}</td><td>${ents}</td>
      <td class="${cls}">${(riscPct*100).toFixed(2)}%</td>
      <td class="${cls}">${fU(riscUSD)}</td>
      <td class="${cls}">${(pctDD*100).toFixed(1)}%</td></tr>`;
  });
  html += '</tbody></table></div>';

  // ── 4. GAINS POR FASE (trades para bater meta) ──────────
  p.metas.forEach(meta => {
    html += secLabel('📈', `Gains — ${meta.label} (Meta ${meta.pct}% → ${fU(p.conta*meta.pct/100)})`);
    html += `<div class="tbl-wrap"><table class="tbl"><thead><tr>
      <th class="al">RRR</th>${NIV_LABELS.map(l=>`<th>${l}</th>`).join('')}
    </tr></thead><tbody>`;
    html += RRR_VALS.map((rv,ri) => {
      const cells = NIV_FACTS.map(f => {
        const alvoT  = p.conta * rBase * f * rv;
        const trades = ceil((meta.pct/100) / (rBase*f*rv));
        const dias   = ceil(trades / p.entradas);
        const liq    = liqBRL(p.conta*meta.pct/100, p.payout, cot, p.ir, p.taxa);
        return `<td><span class="cp">${trades} trades</span> / <span class="cm">${dias}d</span><br><span style="font-size:9px;color:var(--green)">${pfFR(liq)}</span></td>`;
      }).join('');
      return `<tr><td class="al cb">${RRR_LABELS[ri]}</td>${cells}</tr>`;
    }).join('');
    html += '</tbody></table></div>';
  });

  // ── 5. SIMULAÇÃO POR ASSERTIVIDADE ──────────────────────
  html += secLabel('🔢','Simulação por Assertividade');
  html += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px">
    <div class="field" style="margin:0"><label>Assertividade %</label><div class="iu"><input type="number" id="${targetId}_assert" value="${p.assert_}" step="1" min="1" max="100" oninput="recalcAssert('${targetId}')"><span class="u">%</span></div></div>
    <div class="field" style="margin:0"><label>Total de Entradas</label><input type="number" id="${targetId}_nent" value="${p.nAssert}" min="1" oninput="recalcAssert('${targetId}')"></div>
  </div>
  <div id="${targetId}_assertTable"></div>`;

  document.getElementById(targetId).innerHTML = html;

  // Preencher tabela de assertividade após render
  renderAssertTable(targetId, p.conta, rBase, p.assert_, p.nAssert, cot);
}

function renderAssertTable(targetId, conta, rBase, assertPct, nEnt, cot) {
  const wr  = assertPct / 100;
  const gains = Math.round(wr * nEnt);
  const stops = nEnt - gains;
  let rows = '';
  RRR_VALS.forEach((rv, ri) => {
    NIV_FACTS.forEach((f, fi) => {
      const lucPct  = gains  * rBase * f * rv;
      const perdPct = stops  * rBase * f;
      const resPct  = lucPct - perdPct;
      const resUSD  = resPct * conta;
      const expTrade = resUSD / nEnt;
      const cls = resPct > 0 ? 'cg' : resPct < 0 ? 'cr' : 'cm';
      rows += `<tr>
        <td class="al" style="font-size:10px">${RRR_LABELS[ri]} × ${NIV_LABELS[fi]}</td>
        <td class="cg">${gains}</td><td class="cr">${stops}</td>
        <td class="${cls}">${(lucPct*100).toFixed(2)}%</td>
        <td class="cr">−${(perdPct*100).toFixed(2)}%</td>
        <td class="${cls}">${(resPct*100).toFixed(2)}%</td>
        <td class="${cls}">${fU(resUSD)}</td>
        <td class="${cls}">${fU(expTrade)}/trade</td>
      </tr>`;
    });
  });
  const el = document.getElementById(targetId+'_assertTable');
  if (el) el.innerHTML = `<div class="tbl-wrap"><table class="tbl"><thead><tr>
    <th class="al">RRR × Nível</th><th>Gains</th><th>Stops</th>
    <th>Lucro %</th><th>Perda %</th><th>Result %</th><th>Result USD</th><th>Expect/Trade</th>
  </tr></thead><tbody>${rows}</tbody></table></div>`;
}

function recalcAssert(targetId) {
  const a  = parseFloat(document.getElementById(targetId+'_assert').value) || 50;
  const n  = parseFloat(document.getElementById(targetId+'_nent').value)   || 20;
  // Recalcular rBase do targetId
  let rBase, conta;
  if (targetId === 'f2Results') {
    conta = parseFloat(document.getElementById('f2_conta').value)||100000;
    rBase = ((parseFloat(document.getElementById('f2_ddmax').value)||10)/100) / (parseFloat(document.getElementById('f2_stops').value)||40);
  } else if (targetId === 'f1Results') {
    conta = parseFloat(document.getElementById('f1_conta').value)||50000;
    rBase = ((parseFloat(document.getElementById('f1_ddmax').value)||6)/100) / (parseFloat(document.getElementById('f1_stops').value)||20);
  } else {
    conta = parseFloat(document.getElementById('in_conta').value)||50000;
    rBase = ((parseFloat(document.getElementById('in_ddmax').value)||5)/100) / (parseFloat(document.getElementById('in_stops').value)||20);
  }
  renderAssertTable(targetId, conta, rBase, a, n, globalCot);
}

function renderFaseResult(targetId, conta, ddmax, stops, cot, metas, entradas, payout, ir, taxa) {
  renderFase(targetId, { conta, ddmax, dddaily: ddmax/2, stops, entradas, payout, ir, taxa, metas, assert_: 53, nAssert: 40 });
}

function calc2Fases() {
  const conta = parseFloat(document.getElementById('f2_conta').value) || 100000;
  const sl    = parseFloat(document.getElementById('f2_sl').value)    || 1;
  const gain  = parseFloat(document.getElementById('f2_gain').value)  || 2;
  document.getElementById('f2_sl_usd').textContent   = fU(conta * sl/100);
  document.getElementById('f2_gain_usd').textContent = fU(conta * gain/100);
  const p = {
    conta,
    ddmax:    parseFloat(document.getElementById('f2_ddmax').value)    || 10,
    dddaily:  parseFloat(document.getElementById('f2_dddaily').value)  || 5,
    stops:    parseFloat(document.getElementById('f2_stops').value)    || 40,
    meta1:    parseFloat(document.getElementById('f2_meta1').value)    || 8,
    meta2:    parseFloat(document.getElementById('f2_meta2').value)    || 5,
    metaf:    parseFloat(document.getElementById('f2_metaf').value)    || 5,
    entradas: parseFloat(document.getElementById('f2_entradas').value) || 4,
    payout:   parseFloat(document.getElementById('f2_payout').value)   || 80,
    ir:       parseFloat(document.getElementById('f2_ir').value)       || 15,
    taxa:     parseFloat(document.getElementById('f2_taxa').value)     || 2,
    assert_: 53, nAssert: 40,
  };
  renderFase('f2Results', { ...p, metas: [
    { label:'Fase 1', pct: p.meta1 },
    { label:'Fase 2', pct: p.meta2 },
    { label:'Funded Mensal', pct: p.metaf },
  ]});
  saveState();
}

function calc1Fase() {
  const conta = parseFloat(document.getElementById('f1_conta').value) || 50000;
  const sl    = parseFloat(document.getElementById('f1_sl').value)    || 1;
  const gain  = parseFloat(document.getElementById('f1_gain').value)  || 2;
  document.getElementById('f1_sl_usd').textContent   = fU(conta * sl/100);
  document.getElementById('f1_gain_usd').textContent = fU(conta * gain/100);
  const p = {
    conta,
    ddmax:    parseFloat(document.getElementById('f1_ddmax').value)    || 6,
    dddaily:  parseFloat(document.getElementById('f1_dddaily').value)  || 3,
    stops:    parseFloat(document.getElementById('f1_stops').value)    || 20,
    metap:    parseFloat(document.getElementById('f1_metap').value)    || 10,
    metaf:    parseFloat(document.getElementById('f1_metaf').value)    || 5,
    entradas: parseFloat(document.getElementById('f1_entradas').value) || 4,
    payout:   parseFloat(document.getElementById('f1_payout').value)   || 80,
    ir:       parseFloat(document.getElementById('f1_ir').value)       || 15,
    taxa:     parseFloat(document.getElementById('f1_taxa').value)     || 2,
    assert_: 50, nAssert: 20,
  };
  renderFase('f1Results', { ...p, metas: [
    { label:'Prova / Phase', pct: p.metap },
    { label:'Funded Mensal', pct: p.metaf },
  ]});
  saveState();
}

function calcInstant() {
  const conta = parseFloat(document.getElementById('in_conta').value) || 50000;
  const sl    = parseFloat(document.getElementById('in_sl').value)    || 1;
  const gain  = parseFloat(document.getElementById('in_gain').value)  || 2;
  document.getElementById('in_sl_usd').textContent   = fU(conta * sl/100);
  document.getElementById('in_gain_usd').textContent = fU(conta * gain/100);
  const p = {
    conta,
    ddmax:    parseFloat(document.getElementById('in_ddmax').value)    || 5,
    dddaily:  parseFloat(document.getElementById('in_dddaily').value)  || 3,
    stops:    parseFloat(document.getElementById('in_stops').value)    || 20,
    metaf:    parseFloat(document.getElementById('in_metaf').value)    || 5,
    entradas: parseFloat(document.getElementById('in_entradas').value) || 4,
    payout:   parseFloat(document.getElementById('in_payout').value)   || 95,
    ir:       parseFloat(document.getElementById('in_ir').value)       || 15,
    taxa:     parseFloat(document.getElementById('in_taxa').value)     || 2,
    assert_: 50, nAssert: 20,
  };
  renderFase('inResults', { ...p, metas: [
    { label:'Funded Mensal', pct: p.metaf },
  ]});
  saveState();
}

// ═══════════════════════════════════════════════════════════
// ABA 7: RRR UNIFICADO
// ═══════════════════════════════════════════════════════════
const RRR_VALUES = [
  { label: '0.618', v: 0.618 },
  { label: '1:1',   v: 1.000 },
  { label: '1.141', v: 1.141 },
  { label: '1.618', v: 1.618 },
  { label: '1:2',   v: 2.000 },
];

function gerarCenarios(rrr) {
  const out = [];
  for (let n = 1; n <= 10; n++) {
    for (let w = n; w >= 0; w--) {
      const l = n - w;
      const pnl = w * rrr - l;
      const icon = pnl > 0.001 ? '🏆' : pnl < -0.001 ? '💀' : '🔄';
      const type = pnl > 0.001 ? 'pos' : pnl < -0.001 ? 'neg' : 'zero';
      out.push({ n, w, l, pnl, icon, type, label: `${icon} ${w}W ${l}L` });
    }
  }
  return out;
}

function calcRRR() {
  const conta   = parseFloat(document.getElementById('r_conta').value)   || 50000;
  const ddmax   = parseFloat(document.getElementById('r_ddmax').value)   || 10;
  const dddaily = parseFloat(document.getElementById('r_dddaily').value) || 5;
  const stops   = parseFloat(document.getElementById('r_stops').value)   || 20;
  const slPct   = parseFloat(document.getElementById('r_sl').value)      || 1;
  const gainPct = parseFloat(document.getElementById('r_gain').value)    || 2;
  const cot     = globalCot;
  const riscoPct = (ddmax/100) / stops;

  // Painel nível de risco (4 boxes) — agora com stops DD Max E DD Diário
  const niveis = [{n:'100% Cheio',f:1},{n:'75% (3/4)',f:0.75},{n:'50% Meia',f:0.5},{n:'25% (1/4)',f:0.25}];
  document.getElementById('rrrInfo').innerHTML = niveis.map(nv => {
    const rp      = riscoPct * nv.f;
    const rUSD    = conta * rp;
    const stopsMax = flr((ddmax/100)   / rp);
    const stopsDia = flr((dddaily/100) / rp);
    return `<div class="out-box" style="padding:8px">
      <div class="out-lbl" style="color:var(--blue)">${nv.n}</div>
      <div style="font-family:'JetBrains Mono',monospace;font-size:12px;color:var(--yellow);margin:3px 0">${(rp*100).toFixed(3)}% · ${fU(rUSD)}</div>
      <div style="font-size:10px;color:var(--red)">${stopsMax} stops p/ perder conta (DD Máx)</div>
      <div style="font-size:10px;color:var(--orange)">${stopsDia} stops p/ limite diário (DD Diário)</div>
      <div style="font-size:10px;color:var(--dim)">${pfFR(rUSD * cot)} / trade (BRL)</div>
    </div>`;
  }).join('');

  // Painel metas do dia (DD, SL, Gain em USD)
  document.getElementById('rrrDayInfo').innerHTML = [
    { lbl:'DD Máximo (USD)',    val: fU(conta*ddmax/100),  cls:'cr' },
    { lbl:'DD Diário (USD)',    val: fU(conta*dddaily/100), cls:'cr' },
    { lbl:'Meta SL / dia (USD)',val: fU(conta*slPct/100),  cls:'cr' },
    { lbl:'Meta Gain / dia (USD)',val:fU(conta*gainPct/100),cls:'cg' },
  ].map(b => `<div class="out-box" style="padding:8px;text-align:center">
    <div class="out-lbl">${b.lbl}</div>
    <div class="out-big ${b.cls}" style="font-size:16px">${b.val}</div>
  </div>`).join('');

  // 5 colunas RRR
  const grid = document.getElementById('rrrGrid');
  grid.innerHTML = RRR_VALUES.map(rr => {
    const cenarios = gerarCenarios(rr.v);
    let curN = 0;
    const rows = cenarios.map(c => {
      let sep = '';
      if (c.n !== curN) {
        curN = c.n;
        sep = `<tr><td colspan="4" style="background:var(--bg3);color:var(--dim);font-size:9px;padding:3px 6px;font-family:'JetBrains Mono',monospace;text-align:center;letter-spacing:.08em">— ${c.n} Op${c.n>1?'s':''} —</td></tr>`;
      }
      const pnlUSD = c.pnl * riscoPct * conta;
      const pnlBRL = pnlUSD * cot;
      const cls    = c.type==='pos'?'cg':c.type==='neg'?'cr':'cm';
      return `${sep}<tr>
        <td class="al" style="font-size:10px;padding:3px 5px">${c.label}</td>
        <td class="${cls}" style="font-size:10px;padding:3px 4px">${c.pnl>=0?'+':''}${(c.pnl*100).toFixed(1)}%</td>
        <td class="${cls}" style="font-size:10px;padding:3px 4px">${c.pnl>=0?'+':''}${fU(pnlUSD)}</td>
        <td class="${cls}" style="font-size:10px;padding:3px 4px">${c.pnl>=0?'+':''}${pfFR(pnlBRL)}</td>
      </tr>`;
    }).join('');
    return `<div style="background:var(--bg2);border:1px solid var(--border);border-radius:8px;overflow:hidden">
      <div style="background:var(--bg3);padding:6px 10px;font-family:'JetBrains Mono',monospace;font-size:10px;font-weight:700;color:var(--blue);border-bottom:1px solid var(--border)">RRR ${rr.label}</div>
      <table class="tbl" style="font-size:10px">
        <thead><tr><th class="al" style="font-size:8px">Cenário</th><th style="font-size:8px">%</th><th style="font-size:8px">USD</th><th style="font-size:8px">BRL</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  }).join('');
  saveState();
}

function calcRRRManual() {} // removido

// ═══════════════════════════════════════════════════════════
// PERSISTÊNCIA — JSON
// ═══════════════════════════════════════════════════════════
function collectState() {
  const ids = ['s_conta','s_payout','s_ddmax','s_dddaily','s_ir','s_taxa','s_rrr','s_stops',
    'm_conta','m_ir','m_taxa',
    'sq_conta','sq_lucro','sq_payout','sq_ir','sq_taxa',
    'pf_conta','pf_ddmax','pf_dddaily','pf_meta','pf_stops','pf_entradas','pf_rrr','pf_payout','pf_ir','pf_taxa',
    'gc_payout','gc_ir','gc_taxa',
    'f2_conta','f2_ddmax','f2_dddaily','f2_stops','f2_meta1','f2_meta2','f2_metaf','f2_entradas','f2_payout','f2_ir','f2_taxa',
    'f1_conta','f1_ddmax','f1_dddaily','f1_stops','f1_metap','f1_metaf','f1_entradas','f1_payout','f1_ir','f1_taxa',
    'in_conta','in_ddmax','in_dddaily','in_stops','in_metaf','in_entradas','in_payout','in_ir','in_taxa',
    'r_conta','r_ddmax','r_stops','r_pos','r_stop_m','r_rrr_m'];
  const state = { cot: globalCot, v: '1.0', ts: Date.now() };
  ids.forEach(id => { const el = document.getElementById(id); if(el) state[id] = el.value; });
  return state;
}

function applyState(state) {
  if (state.cot) { globalCot = parseFloat(state.cot); document.getElementById('gCot').value = globalCot.toFixed(2); pfSetCot(globalCot); }
  Object.keys(state).forEach(k => { const el = document.getElementById(k); if(el) el.value = state[k]; });
}

function saveState() {
  try { localStorage.setItem('pfState', JSON.stringify(collectState())); } catch(e) {}
}

function exportState() {
  const s = collectState();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(s, null, 2)], { type: 'application/json' }));
  a.download = 'propfirm_config_' + new Date().toISOString().split('T')[0] + '.json';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
}

function importState(e) {
  const f = e.target.files[0]; if(!f) return;
  const rd = new FileReader();
  rd.onload = ev => {
    try {
      const s = JSON.parse(ev.target.result);
      applyState(s);
      calcAll();
    } catch(err) { alert('Arquivo inválido'); }
  };
  rd.readAsText(f);
}

// Upload por fase (CSV ou JSON)
function importFase(e, key) {
  const f = e.target.files[0]; if(!f) return;
  const rd = new FileReader();
  rd.onload = ev => {
    try {
      if (f.name.endsWith('.json')) {
        const s = JSON.parse(ev.target.result);
        applyState(s);
        calcAll();
      } else {
        // CSV simples key=value
        const lines = ev.target.result.split('\n');
        lines.forEach(l => {
          const [k, v] = l.split(',');
          if(k && v) { const el = document.getElementById(k.trim()); if(el) el.value = v.trim(); }
        });
        calcAll();
      }
    } catch(err) { alert('Erro ao importar arquivo'); }
  };
  rd.readAsText(f);
}

function exportFase(key) {
  exportState(); // por simplicidade exporta o estado completo
}

// ═══════════════════════════════════════════════════════════
// TABS
// ═══════════════════════════════════════════════════════════
function pfTab(i) {
  const scope = document.getElementById('pf-app') || document;
  scope.querySelectorAll('.tab-btn').forEach((b, j) => b.classList.toggle('active', j===i));
  scope.querySelectorAll('.tab-panel').forEach((p, j) => p.classList.toggle('active', j===i));
}

// ═══════════════════════════════════════════════════════════
// CALCULAR TUDO
// ═══════════════════════════════════════════════════════════
function calcAll() {
  calcSimulador(); calcMulti(); calcSaque(); calcPropFirm();
  calcGrandes(); calc2Fases(); calc1Fase(); calcInstant(); calcRRR();
}

// ═══════════════════════════════════════════════════════════
// INIT
// ═══════════════════════════════════════════════════════════
shAddLoad( () => {
  // Restaurar estado salvo
  try {
    const saved = localStorage.getItem('pfState');
    if (saved) applyState(JSON.parse(saved));
  } catch(e) {}

  // Usar cotação do hub (já propagada via hubSetCot)
  const hubCotEl = document.getElementById('hubCot');
  if (hubCotEl) { globalCot = parseFloat(hubCotEl.value) || globalCot; }

  document.getElementById('gCot').value = globalCot.toFixed(2);
  document.getElementById('cotBadge').textContent = 'R$ ' + globalCot.toFixed(2).replace('.', ',');

  calcAll();
});



// ══ GLOBALS ══
let cotacao = parseFloat(localStorage.getItem('cot')||'5.80');
const ptCharts = {};
function ptMkChart(id,cfg){const cv=document.getElementById(id);if(!cv)return;if(ptCharts[id])ptCharts[id].destroy();ptCharts[id]=new Chart(cv,cfg);return ptCharts[id];}
const ptF2=v=>v.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const ptFR=v=>'R$'+ptF2(v); const ptFU=v=>'$'+ptF2(v);
const ptBaseOpts={responsive:true,maintainAspectRatio:false,animation:{duration:200},
  plugins:{legend:{labels:{color:'var(--muted)',font:{family:'JetBrains Mono',size:9}}}},
  scales:{x:{ticks:{color:'var(--dim)',font:{size:8},maxTicksLimit:12},grid:{color:'rgba(30,45,61,.4)'}},
          y:{ticks:{color:'var(--dim)',font:{size:8}},grid:{color:'rgba(30,45,61,.4)'}}}};

// ══ COTAÇÃO ══
function ptSetCot(v){cotacao=v;localStorage.setItem('cot',v);document.getElementById('cotDisp').textContent='USD/BRL: '+cotacao.toFixed(2);document.getElementById('plCot').value=cotacao.toFixed(2);calcCiclos();}
async function ptFetchCot(){try{const r=await fetch('https://economia.awesomeapi.com.br/json/last/USD-BRL');const d=await r.json();const v=parseFloat(d.USDBRL.bid);document.getElementById('cotInput').value=v.toFixed(2);ptSetCot(v);}catch(e){document.getElementById('cotDisp').textContent='USD/BRL: '+cotacao.toFixed(2)+' (offline)';}}

// ══ CICLOS ══
let ciclosRows=[{nome:'Ciclo 1',capInicio:1000,gains:200,rrr:1},{nome:'Ciclo 2',capInicio:4500,gains:200,rrr:1},{nome:'Ciclo 3',capInicio:32500,gains:200,rrr:0.618},{nome:'Ciclo 4',capInicio:87600,gains:200,rrr:0.618}];

function getCicloParams(idx){
  const riscoIni=parseFloat(document.getElementById('cicRisco').value)||1;
  const redRisco=parseFloat(document.getElementById('cicRedRisco').value)||0;
  const intRisco=parseInt(document.getElementById('cicIntRisco').value)||1;
  const rrrIni=parseFloat(document.getElementById('cicRRR').value)||1;
  const deltaRRR=parseFloat(document.getElementById('cicDeltaRRR').value)||0;
  const intRRR=parseInt(document.getElementById('cicIntRRR').value)||1;
  const nops=parseInt(document.getElementById('cicNOps').value)||200;
  const risco=Math.max(0.01, riscoIni - Math.floor(idx/intRisco)*redRisco);
  const rrr=deltaRRR===0?rrrIni:Math.max(0.1, rrrIni + Math.floor(idx/intRRR)*deltaRRR);
  return {risco, rrr, nops};
}

function calcCapFinal(cap,risco,rrr,n){let s=cap;for(let i=0;i<n;i++)s+=s*(risco/100)*rrr;return s;}

function addCiclo(){const last=ciclosRows[ciclosRows.length-1];ciclosRows.push({nome:'Ciclo '+(ciclosRows.length+1),capInicio:last?last.capInicio:1000,gains:200,rrr:1});renderCiclos();}
function removeCiclo(i){ciclosRows.splice(i,1);renderCiclos();}
function calcCiclos(){if(ciclosRows.length>0)ciclosRows[0].capInicio=parseFloat(document.getElementById('cicCap').value)||1000;renderCiclos();}

function renderCiclos(){
  const co=cotacao;
  const tb=document.getElementById('ciclosTbody');
  const labels=[],dataUSD=[];
  // Propaga capital final de cada ciclo para o próximo automaticamente
  for(let i=1;i<ciclosRows.length;i++){
    const prev=ciclosRows[i-1];
    const {risco,rrr,nops}=getCicloParams(i-1);
    ciclosRows[i].capInicio=calcCapFinal(prev.capInicio,risco,rrr,nops);
  }
  tb.innerHTML=ciclosRows.map((c,i)=>{
    const {risco,rrr,nops}=getCicloParams(i);
    const capF=calcCapFinal(c.capInicio,risco,rrr,nops);
    const ganhoUSD=capF-c.capInicio;
    const ganhoR=ganhoUSD*co;
    const ganhoPerOp=c.capInicio*(risco/100)*rrr;
    labels.push(c.nome);dataUSD.push(ganhoUSD);
    return `<tr>
      <td class="al" style="color:var(--text);font-weight:600">${c.nome}</td>
      <td><input type="number" value="${c.capInicio.toFixed(2)}" step="1" ${i===0?`oninput="ciclosRows[0].capInicio=+this.value;document.getElementById('cicCap').value=this.value;renderCiclos()"`:'readonly'} style="width:85px;background:${i===0?'var(--bg3)':'transparent'};border:${i===0?'1px solid var(--border2)':'none'};border-radius:4px;color:${i===0?'var(--text)':'var(--muted)'};font-family:'JetBrains Mono',monospace;font-size:11px;padding:3px 6px;text-align:right"></td>
      <td class="cy">${risco.toFixed(2)}%</td>
      <td class="cb">${rrr.toFixed(3)}</td>
      <td><span style="font-family:'JetBrains Mono',monospace;font-size:11px;color:var(--muted)">${nops}</span></td>
      <td class="cg">${ptFU(capF)}</td>
      <td style="color:var(--muted)">+${ptFU(ganhoPerOp)}</td>
      <td class="cg">+${ptFU(ganhoUSD)}</td>
      <td class="${ganhoR>=0?'cg':'cr'}">${ptFR(ganhoR)}</td>
      <td><button class="btn danger" onclick="removeCiclo(${i})" style="padding:2px 7px">✕</button></td>
    </tr>`;
  }).join('');
  ptMkChart('ciclosChart',{type:'bar',data:{labels,datasets:[{label:'Ganho ($)',data:dataUSD,backgroundColor:dataUSD.map(v=>v>=0?'rgba(63,185,80,.5)':'rgba(248,81,73,.5)'),borderColor:dataUSD.map(v=>v>=0?'rgba(63,185,80,.8)':'rgba(248,81,73,.8)'),borderWidth:1,borderRadius:4}]},options:{...ptBaseOpts,plugins:{...ptBaseOpts.plugins,legend:{display:false},tooltip:{callbacks:{label:ctx=>{const u=ctx.parsed.y;return[`Ganho: $${ptF2(u)}`,`Em R$: R$${ptF2(u*cotacao)}`];}}}}}});

  localStorage.setItem('hubCiclos', JSON.stringify(ciclosRows));
}

// ══ PARCIAIS ══
const PARC_REF=[
  {d:'100% @ 0.618',p:[100,0,0],r:[0.618,1,1]},{d:'75/25 @ 0.618+1',p:[75,25,0],r:[0.618,1,1]},
  {d:'50/50 @ 0.618+1',p:[50,50,0],r:[0.618,1,1]},{d:'50/50 @ 1+1.141',p:[50,50,0],r:[1,1.141,1]},
  {d:'50/25/25 @ 0.618+1+1.141',p:[50,25,25],r:[0.618,1,1.141]},{d:'25/50/25 @ 0.618+1+1.141',p:[25,50,25],r:[0.618,1,1.141]},
  {d:'25/25/50 @ 0.618+1+1.141',p:[25,25,50],r:[0.618,1,1.141]},{d:'50/25/25 @ 0.618+1+1.618',p:[50,25,25],r:[0.618,1,1.618]},
  {d:'25/50/25 @ 0.618+1+1.618',p:[25,50,25],r:[0.618,1,1.618]},{d:'25/25/50 @ 0.618+1+1.618',p:[25,25,50],r:[0.618,1,1.618]},
  {d:'50/25/25 @ 1+1.141+1.618',p:[50,25,25],r:[1,1.141,1.618]},{d:'25/50/25 @ 1+1.141+1.618',p:[25,50,25],r:[1,1.141,1.618]},
  {d:'25/25/50 @ 1+1.141+1.618',p:[25,25,50],r:[1,1.141,1.618]},
];
function calcParcMedia(p,r){const t=p.reduce((a,b)=>a+b,0);return t===0?0:p.reduce((s,v,i)=>s+(v/t)*r[i],0);}
function calcParciais(){
  const p1=+document.getElementById('p1p').value||0,r1=+document.getElementById('p1r').value||0;
  const p2=+document.getElementById('p2p').value||0,r2=+document.getElementById('p2r').value||0;
  const p3=+document.getElementById('p3p').value||0,r3=+document.getElementById('p3r').value||0;
  const soma=p1+p2+p3,rrr=calcParcMedia([p1,p2,p3],[r1,r2,r3]),exc=soma-100;
  document.getElementById('pRRR').textContent='~'+rrr.toFixed(3)+'R';
  const se=document.getElementById('pSoma');se.textContent=soma+'%';se.style.color=Math.abs(exc)<0.5?'var(--green)':'var(--red)';
  const ee=document.getElementById('pExc');ee.style.color=Math.abs(exc)<0.5?'var(--green)':exc>0?'var(--red)':'var(--yellow)';
  ee.textContent=exc>0.5?'+'+exc.toFixed(1)+'% excede':exc<-0.5?exc.toFixed(1)+'% faltam':'✓ ok';
  document.getElementById('parcRefTbody').innerHTML=PARC_REF.map(ref=>{const rv=calcParcMedia(ref.p,ref.r);const cl=Math.abs(rv-rrr)<0.02;return`<tr class="${cl?'parc-row active':'parc-row'}"><td class="al" style="font-size:10px">${ref.d}</td><td class="${rv>=1?'cg':rv>=0.618?'cy':'cr'}">~${rv.toFixed(3)}R</td></tr>`;}).join('');
}

// ══ SIMULAÇÃO BR ══
const BR_MULT={WDO:10,WIN:0.2};
function calcBR(){
  const mercado=document.getElementById('brMercado').value;
  const mult=BR_MULT[mercado];
  const stop=parseFloat(document.getElementById('brStop').value)||12;
  const total=parseInt(document.getElementById('brContratos').value)||3;
  const cts=[+document.getElementById('brA1').value,+document.getElementById('brA2').value,+document.getElementById('brA3').value,+document.getElementById('brA4').value];
  const mults=[0.618,1,1.618,2];
  const labels=['Alvo 1 (61,8%)','Alvo 2 (100%)','Alvo 3 (161,8%)','Alvo 4 (200%)'];
  // Stop em R$ por contrato = stop_pts × mult
  const stopR = stop * mult;
  const stopTotal = stopR * total;
  let lucroTotal=0,totalCtt=0;
  document.getElementById('brAlvosTbody').innerHTML=mults.map((m,i)=>{
    const pts=stop*m;
    const lucroC=pts*mult;
    const lucroA=lucroC*cts[i];
    lucroTotal+=lucroA;totalCtt+=cts[i];
    const pct=total>0?(cts[i]/total*100).toFixed(0)+'%':'—';
    return`<tr><td class="al">${labels[i]}</td><td class="cm">${m}</td><td>${pts.toFixed(3)}</td><td class="cr">${ptFR(stopR)}</td><td class="cg">${ptFR(lucroC)}</td><td>${cts[i]}</td><td class="cg">${ptFR(lucroA)}</td><td class="cm">${pct}</td></tr>`;
  }).join('');
  document.getElementById('brStopTotal').textContent=ptFR(stopTotal);
  document.getElementById('brLucroTotal').textContent=ptFR(lucroTotal);
  document.getElementById('brLucroMedio').textContent=total>0?ptFR(lucroTotal/total):'—';
  const ok=totalCtt===total;
  document.getElementById('brStatus').textContent=ok?'✅ OK':'❌ '+totalCtt+'/'+total+' contratos alocados';
  document.getElementById('brStatus').style.color=ok?'var(--green)':'var(--red)';
}

// ══ RECUPERAÇÃO ══
const RECOV_STEPS=[0.5,1,2,5,10,15,20,25,30,35,40,45,50,55,60,65,70,75,80,85,90,95];
function calcRecov(){
  const cap=parseFloat(document.getElementById('recovCap').value)||1000;
  document.getElementById('recovTbody').innerHTML=RECOV_STEPS.map(p=>{
    const saldo=cap*(1-p/100),perda=cap-saldo,ganho=(cap/saldo-1)*100;
    const cls=p<=10?'cg':p<=30?'cy':'cr';
    return`<tr><td class="${cls} al">${p}%</td><td>${ptFU(saldo)}</td><td class="${cls}">-${ptFU(perda)}</td><td class="${cls}">${ganho.toFixed(2)}%</td></tr>`;
  }).join('');
}

// ══ METAS ══
function calcMetas(){
  const cap=parseFloat(document.getElementById('mCapUSD').value)||1000;
  const risco=parseFloat(document.getElementById('mRisco').value)||1;
  const rrr=parseFloat(document.getElementById('mRRR').value)||1.141;
  const meta=parseFloat(document.getElementById('mMeta').value)||1000;
  const riscoU=cap*(risco/100),lucroU=riscoU*rrr;
  document.getElementById('mRiscoU').textContent=ptFU(riscoU);
  document.getElementById('mLucroU').textContent=ptFU(lucroU);
  const acTot=lucroU>0?Math.ceil(meta/lucroU):0;
  document.getElementById('metasTbody').innerHTML=[1,2,3,4].map(m=>{
    const dias=22*m,acP=acTot/m;
    return`<tr><td>${m} mês${m>1?'es':''}</td><td>${dias}</td><td class="cb">${acP.toFixed(0)}</td><td class="cy">${(acP/4).toFixed(1)}</td><td class="cm">${(acP/22).toFixed(2)}</td></tr>`;
  }).join('');
}

// ══ LOSSES ══
function calcLosses(){
  const wr=parseFloat(document.getElementById('wrSlider').value)/100,N=100,lr=1-wr;
  const labels=[],vals=[];let rows='';
  for(let x=1;x<=10;x++){
    const p=1-Math.pow(1-Math.pow(lr,x),N-x+1),pct=(p*100).toFixed(1);
    const bar='█'.repeat(Math.round(p*20))+'░'.repeat(20-Math.round(p*20));
    const cls=p>0.5?'cr':p>0.2?'cy':'cg';
    rows+=`<tr><td class="cm">${x} seguidos</td><td class="${cls}">${pct}%</td><td style="font-family:'JetBrains Mono',monospace;font-size:9px;color:var(--${p>0.5?'red':p>0.2?'yellow':'green'})">${bar}</td></tr>`;
    labels.push(x+' consec.');vals.push(parseFloat(pct));
  }
  document.getElementById('lossTbody').innerHTML=rows;
  ptMkChart('lossChart',{type:'line',data:{labels,datasets:[{label:'P(%)',data:vals,borderColor:'rgba(99,169,255,.9)',backgroundColor:'rgba(99,169,255,.1)',fill:true,tension:0.3,pointBackgroundColor:'rgba(99,169,255,.9)',pointRadius:3}]},options:{...ptBaseOpts,scales:{x:{ticks:{color:'var(--dim)',font:{size:8}},grid:{color:'rgba(30,45,61,.4)'}},y:{min:0,max:100,ticks:{color:'var(--dim)',font:{size:8},callback:v=>v+'%'},grid:{color:'rgba(30,45,61,.4)'}}}}});
}

// ══ HEATMAP ══
function buildHeatmap(){
  const wrs=[20,25,30,35,40,45,50,55,60,65,70,75,80],rrrs=[0.5,0.75,1.0,1.141,1.25,1.5,1.618,2.0,2.5,3.0];
  const tbl=document.getElementById('heatTbl');
  let h='<thead><tr><th style="text-align:center">WR\\RRR</th>'+rrrs.map(r=>`<th style="text-align:center">${r}</th>`).join('')+'</tr></thead><tbody>';
  wrs.forEach(wr=>{
    h+=`<tr><th style="font-weight:700;color:var(--muted);font-size:9px;text-align:center;padding:5px 6px">${wr}%</th>`;
    rrrs.forEach(rrr=>{const exp=(wr/100)*rrr-(1-wr/100),be=Math.abs(exp)<0.015;const cls=be?'hm-be':exp>0?'hm-pos':'hm-neg';h+=`<td class="${cls}" style="padding:5px 4px;text-align:center">${exp>=0?'+':''}${exp.toFixed(2)}</td>`;});
    h+='</tr>';
  });
  tbl.innerHTML=h+'</tbody>';
}

// ══ DD ══
let ddHist=[];
function clearDDHist(){ddHist=[];renderDDHist();}
function renderDDHist(){
  if(ddHist.length<2){document.getElementById('ddHistBox').style.display='none';return;}
  document.getElementById('ddHistBox').style.display='block';
  document.getElementById('ddHistCount').textContent=ddHist.length;
  const meds=ddHist.map(h=>h.med);
  const avg=Math.round(meds.reduce((a,b)=>a+b,0)/meds.length),mn=Math.min(...meds),mx=Math.max(...meds);
  document.getElementById('ddHistChips').innerHTML=[['Média',avg,'blue'],['Mínimo',mn,'green'],['Máximo',mx,'red']].map(([l,v,c])=>`<div style="background:var(--bg3);border:1px solid var(--border2);border-radius:5px;padding:3px 10px;font-family:'JetBrains Mono',monospace;font-size:10px;display:flex;gap:5px;align-items:center"><span style="color:var(--muted)">${l}</span><span style="color:var(--${c});font-weight:700">${v} trades</span></div>`).join('');
}
function calcDDModo(){
  const m=document.getElementById('ddModo').value;
  document.getElementById('ddInputsAlvo').style.display=m==='alvo'?'grid':'none';
  document.getElementById('ddInputsPct').style.display=m==='pct'?'block':'none';
  document.getElementById('ddInputsUSD').style.display=m==='usd'?'block':'none';
}
function calcDDFromPct(){
  const cap=parseFloat(document.getElementById('ddCapOrig').value)||1000;
  const pct=parseFloat(document.getElementById('ddPerdaPct').value)||0;
  const atual=cap*(1-pct/100);
  document.getElementById('ddAtual').value=atual.toFixed(2);
  document.getElementById('ddAlvo').value=cap.toFixed(2);
  calcDD();
}
function calcDDFromUSD(){
  const cap=parseFloat(document.getElementById('ddCapOrig2').value)||1000;
  const perdaU=parseFloat(document.getElementById('ddPerdaUSD').value)||0;
  const atual=cap-perdaU;
  document.getElementById('ddAtual').value=atual.toFixed(2);
  document.getElementById('ddAlvo').value=cap.toFixed(2);
  calcDD();
}
function calcDD(){
  const atual=parseFloat(document.getElementById('ddAtual').value)||700;
  const alvo=parseFloat(document.getElementById('ddAlvo').value)||1000;
  const wr=parseFloat(document.getElementById('ddWR').value)/100;
  const rrr=parseFloat(document.getElementById('ddRRR').value)||1.141;
  const risco=parseFloat(document.getElementById('ddRisco').value)/100;
  const ddPct=((alvo-atual)/alvo*100).toFixed(1);
  document.getElementById('ddPctOut').textContent='-'+ddPct+'%';
  if(atual>=alvo){document.getElementById('ddMedOut').textContent='0';document.getElementById('ddRangeOut').textContent='Já atingiu';return;}
  const SIMS=5000,MAX=10000,counts=[];
  for(let s=0;s<SIMS;s++){let bal=atual,n=0;while(bal<alvo&&n<MAX){const g=Math.random()<wr?bal*risco*rrr:-bal*risco;bal=Math.max(0,bal+g);n++;if(bal<=0)break;}counts.push(n);}
  counts.sort((a,b)=>a-b);
  const med=counts[Math.floor(SIMS/2)],p10=counts[Math.floor(SIMS*.1)],p90=counts[Math.floor(SIMS*.9)];
  document.getElementById('ddMedOut').textContent=med+' trades';
  document.getElementById('ddRangeOut').textContent=p10+' — '+p90+' trades';
  ddHist.push({med,p10,p90});renderDDHist();
  let bal2=atual;const sl=[atual];
  for(let i=0;i<Math.min(med*3,500);i++){const fr=Math.round(1/wr);const g=(i%fr===0)?bal2*risco*rrr:-bal2*risco;bal2=Math.max(0,bal2+g);sl.push(bal2);if(bal2>=alvo)break;}
  const histDs=ddHist.length>1?[{label:'Tendência',data:Array(sl.length).fill(null).map((_,i)=>atual+(alvo-atual)*(i/(sl.length-1))),borderColor:'rgba(188,140,255,.5)',borderDash:[3,3],borderWidth:1,pointRadius:0,fill:false}]:[];
  ptMkChart('ddChart',{type:'line',data:{labels:sl.map((_,i)=>i===0?'Início':i),datasets:[{label:'Simulação ($)',data:sl,borderColor:'rgba(99,169,255,.9)',backgroundColor:'rgba(99,169,255,.07)',fill:true,tension:0.2,pointRadius:0,borderWidth:1.5},{label:'Alvo',data:Array(sl.length).fill(alvo),borderColor:'rgba(63,185,80,.5)',borderDash:[4,3],borderWidth:1,pointRadius:0,fill:false},{label:'Atual',data:Array(sl.length).fill(atual),borderColor:'rgba(248,81,73,.4)',borderDash:[3,3],borderWidth:1,pointRadius:0,fill:false},...histDs]},options:{...ptBaseOpts,scales:{x:{ticks:{color:'var(--dim)',font:{size:8},maxTicksLimit:10},grid:{color:'rgba(30,45,61,.3)'}},y:{ticks:{color:'var(--dim)',font:{size:8}},grid:{color:'rgba(30,45,61,.3)'}}}}});
}

// ══ PLANILHA ══
function renderPlanilha(){
  const cap=parseFloat(document.getElementById('plCap').value)||1000;
  const risco=parseFloat(document.getElementById('plRisco').value)/100||0.01;
  const rrr=parseFloat(document.getElementById('plRRR').value)||1.141;
  const co=parseFloat(document.getElementById('plCot').value)||cotacao;
  const N=200;const tb=document.getElementById('planilhaTbody');
  let rows='',s=cap;const chartData=[cap];
  rows+=`<tr><td class="al cm">Início</td><td>${ptFU(s)}</td><td class="cm">—</td><td class="cm">—</td><td class="cm">—</td><td class="cm">${ptFR(s*co)}</td></tr>`;
  for(let i=1;i<=N;i++){const prev=s,diff=prev*risco*rrr;s=prev+diff;chartData.push(s);rows+=`<tr><td class="al cm">${i}</td><td class="cg">${ptFU(s)}</td><td class="cg">+${ptFU(diff)}</td><td class="cg">+1</td><td class="cg">+${ptFR(diff*co)}</td><td class="cb">${ptFR(s*co)}</td></tr>`;}
  tb.innerHTML=rows;
  const labels=['Início',...Array.from({length:N},(_,i)=>i+1)];
  ptMkChart('planilhaChart',{type:'line',data:{labels,datasets:[{label:'Capital ($)',data:chartData,borderColor:'rgba(99,169,255,.9)',backgroundColor:'rgba(99,169,255,.07)',fill:true,tension:0.2,pointRadius:0,borderWidth:1.5}]},options:{...ptBaseOpts,scales:{x:{ticks:{color:'var(--dim)',font:{size:8},maxTicksLimit:15},grid:{color:'rgba(30,45,61,.3)'}},y:{ticks:{color:'var(--dim)',font:{size:8},callback:v=>'$'+v.toLocaleString('pt-BR')},grid:{color:'rgba(30,45,61,.3)'}}}}});
}

// ══ DIÁRIO ══
function loadDiary(){return JSON.parse(localStorage.getItem('diary2026')||'[]');}
function saveDiary(d){localStorage.setItem('diary2026',JSON.stringify(d));}
function renderDiary(){
  const diaryTbody = document.getElementById('diaryTbody');
  if (!diaryTbody) return;
  diaryTbody.innerHTML=loadDiary().map((r,i)=>`<tr><td><input type="date" value="${r.data}" oninput="updateD(${i},'data',this.value)" style="width:108px"></td><td><input type="number" value="${r.ciclo}" oninput="updateD(${i},'ciclo',+this.value)" style="width:40px"></td><td><input type="number" value="${r.bU}" step="0.01" oninput="updateD(${i},'bU',+this.value)" style="width:70px"></td><td class="cm" style="font-size:10px">${ptFR(r.bU*cotacao)}</td><td><input type="number" value="${r.risco}" step="0.1" oninput="updateD(${i},'risco',+this.value)" style="width:45px"></td><td><input type="number" value="${r.rrr}" step="0.001" oninput="updateD(${i},'rrr',+this.value)" style="width:52px"></td><td><select onchange="updateD(${i},'res',this.value)" style="width:52px;padding:4px"><option ${r.res==='W'?'selected':''}>W</option><option ${r.res==='L'?'selected':''}>L</option></select></td><td><input class="al" value="${r.obs||''}" oninput="updateD(${i},'obs',this.value)" style="width:100%"></td><td><button class="btn danger" onclick="deleteD(${i})" style="padding:2px 6px">✕</button></td></tr>`).join('');
}
function addDiary(){const d=loadDiary();d.push({data:new Date().toISOString().split('T')[0],ciclo:1,bU:1000,risco:1,rrr:1.141,res:'W',obs:''});saveDiary(d);renderDiary();}
function updateD(i,k,v){const d=loadDiary();d[i][k]=v;saveDiary(d);}
function deleteD(i){const d=loadDiary();d.splice(i,1);saveDiary(d);renderDiary();}
function exportDiary(){const d=loadDiary();if(!d.length)return;const hdr='Data,Ciclo,Banca USD,Risco%,RRR,Resultado,Observação';const rows=d.map(r=>[r.data,r.ciclo,r.bU,r.risco,r.rrr,r.res,'"'+(r.obs||'')+'"'].join(','));const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([[hdr,...rows].join('\n')],{type:'text/csv'}));a.download='diario_trade_2026.csv';document.body.appendChild(a);a.click();document.body.removeChild(a);}
function importDiary(e){const f=e.target.files[0];if(!f)return;const rd=new FileReader();rd.onload=ev=>{const lines=ev.target.result.split('\n').slice(1).filter(l=>l.trim());const d=lines.map(l=>{const c=l.split(',');return{data:c[0],ciclo:+c[1],bU:+c[2],risco:+c[3],rrr:+c[4],res:c[5],obs:(c[6]||'').replace(/"/g,'')};});saveDiary(d);renderDiary();};rd.readAsText(f);}

// ══ ABA 2 LOSS ══
function gerarContinuo(cap,risco,n){const t=[];let s=cap;for(let i=0;i<n;i++){const pnl=-(s*risco);s=Math.max(0,s+pnl);t.push({n:i+1,res:'L',pnl,saldo:s});}return t;}
function gerarAlternado(cap,risco,rrr,n){const t=[];let s=cap,isL=true;for(let i=0;i<n;i++){const pnl=isL?-(s*risco):s*risco*rrr;s=Math.max(0,s+pnl);t.push({n:i+1,res:isL?'L':'W',pnl,saldo:s});isL=!isL;}return t;}
function renderSimTable(id,trades,cap){document.getElementById(id).innerHTML=trades.map(t=>{const pct=((t.saldo-cap)/cap*100).toFixed(1),dd=((cap-t.saldo)/cap*100).toFixed(1),cls=t.res==='W'?'sw':'sl',rc=t.res==='W'?'row-ws':'row-ls';return`<tr class="${rc}"><td class="cm">${t.n}</td><td class="${cls}">${t.res}</td><td class="${t.pnl>=0?'cg':'cr'}">${t.pnl>=0?'+':''}${ptFR(t.pnl)}</td><td>${ptFR(t.saldo)}</td><td class="cm">${id==='cTbody'?'-'+dd+'%':(pct>=0?'+':'')+pct+'%'}</td></tr>`}).join('');}
function renderSimLine(id,trades,cap){const labels=['Início',...trades.map(t=>t.n)],data=[cap,...trades.map(t=>t.saldo)];ptMkChart(id,{type:'line',data:{labels,datasets:[{label:'Saldo (R$)',data,borderColor:'rgba(99,169,255,.9)',backgroundColor:'rgba(99,169,255,.07)',fill:true,tension:0.1,pointRadius:0,borderWidth:1.5},{label:'Capital Inicial',data:Array(data.length).fill(cap),borderColor:'rgba(107,125,143,.35)',borderDash:[4,3],borderWidth:1,pointRadius:0,fill:false}]},options:{...ptBaseOpts,scales:{x:{ticks:{color:'var(--dim)',font:{size:8},maxTicksLimit:12},grid:{color:'rgba(30,45,61,.3)'}},y:{ticks:{color:'var(--dim)',font:{size:8},callback:v=>'R$'+v.toLocaleString('pt-BR')},grid:{color:'rgba(30,45,61,.3)'}}}}});}
function runSim(){
  const cap=parseFloat(document.getElementById('sCap').value)||5000;
  const risco=parseFloat(document.getElementById('sRisco').value)/100||0.02;
  const rrr=parseFloat(document.getElementById('sRRR').value)||1;
  const n=parseInt(document.getElementById('sN').value)||100;
  const tC=gerarContinuo(cap,risco,n),tA=gerarAlternado(cap,risco,rrr,n);
  const cFinal=tC[tC.length-1].saldo,cDD=((cap-cFinal)/cap*100).toFixed(1);
  document.getElementById('cFinal').textContent=ptFR(cFinal);document.getElementById('cFinal').style.color=cFinal>=cap?'var(--green)':'var(--red)';
  document.getElementById('cDD').textContent='-'+cDD+'%';
  const aFinal=tA[tA.length-1].saldo,aMin=Math.min(...tA.map(t=>t.saldo)),aDD=((cap-aMin)/cap*100).toFixed(1);
  document.getElementById('aFinal').textContent=ptFR(aFinal);document.getElementById('aFinal').style.color=aFinal>=cap?'var(--green)':'var(--red)';
  document.getElementById('aRet').textContent='-'+aDD+'%';
  renderSimTable('cTbody',tC,cap);renderSimTable('aTbody',tA,cap);
  renderSimLine('cChart',tC,cap);renderSimLine('aChart',tA,cap);
}

// ══ DT CALC ══
const DT_CFG={sp:{mult:50,br:false},nq:{mult:20,br:false},cl:{mult:1000,br:false},wd:{mult:10,br:true},wi:{mult:0.2,br:true}};
function calcDT(k){
  const qtd=parseFloat(document.getElementById(k+'Qtd').value)||1;
  const entrada=parseFloat(document.getElementById(k+'Entrada').value)||0;
  const stop=parseFloat(document.getElementById(k+'Stop').value)||0;
  const alvo=parseFloat(document.getElementById(k+'Alvo').value)||0;
  const m=DT_CFG[k].mult;
  // Risco  = |entrada - stop| × mult × qtd  (sempre positivo)
  // Lucro  = |alvo - entrada| × mult × qtd  (sempre positivo)
  const risco = Math.abs(entrada - stop) * m * qtd;
  const lucro = Math.abs(alvo - entrada) * m * qtd;
  const fmt=DT_CFG[k].br?ptFR:ptFU;
  document.getElementById(k+'Risco').textContent = fmt(risco);
  document.getElementById(k+'Lucro').textContent = fmt(lucro);
  const rrrEl = document.getElementById(k+'RRRout');
  if(rrrEl) rrrEl.textContent = risco>0 ? (lucro/risco).toFixed(2)+'R' : '—';
}
function calcDTVol(k){
  const ult=parseFloat(document.getElementById(k+'Ult').value)||0;
  const volPct=parseFloat(document.getElementById(k+'VolPct').value)/100||0;
  const qtd=parseFloat(document.getElementById(k+'VolQtd').value)||1;
  const m=DT_CFG[k].mult;
  const volPts=ult*volPct;          // vol histórica em pontos
  const vol20=volPts*0.2;           // 20% da vol = movimento esperado do pivô
  const riscoLote=vol20*m;          // risco por lote = 20%vol × mult
  const riscoTot=riscoLote*qtd;     // risco total = risco/lote × qtd contratos
  const fmt=DT_CFG[k].br?ptFR:ptFU;
  document.getElementById(k+'VolPts').textContent=volPts.toFixed(2);
  document.getElementById(k+'Vol20').textContent=vol20.toFixed(2);
  document.getElementById(k+'RiscoLote').textContent=fmt(riscoLote);
  document.getElementById(k+'RiscoTot').textContent=fmt(riscoTot);

  // ── Alimentar automaticamente os inputs do Gerenciamento de Risco ──
  // WIN (wi) → winVolStop;  DOL (wd) → dolVolStop
  if(k==='wi'){
    document.getElementById('winVolStop').value=riscoLote.toFixed(2);
    calcGerRisco();
  }
  if(k==='wd'){
    document.getElementById('dolVolStop').value=riscoLote.toFixed(2);
    calcGerRisco();
  }
}

// ══ CÁLCULO DE AÇÕES — isolado ══
function calcAcoes(){
  const risco = parseFloat(document.getElementById('acRisco').value) || 250;
  const dif   = parseFloat(document.getElementById('acDif').value)   || 0.45;
  document.getElementById('acQtd').textContent = (risco / dif).toFixed(0);
}

// ══ GERENCIAMENTO WIN/WDO — independente do bloco de Ações ══
function calcGerRisco(){
  // Volatilidade — Máx Risco/Trade (preenchido pelo vol-strip ou manualmente)
  const wVol = parseFloat(document.getElementById('winVolStop').value) || 0;
  const dVol = parseFloat(document.getElementById('dolVolStop').value) || 0;
  document.getElementById('winMRT').textContent = ptFR(wVol);
  document.getElementById('winDia').textContent = ptFR(wVol * 3);
  document.getElementById('winSem').textContent = ptFR(wVol * 6);
  document.getElementById('winMes').textContent = ptFR(wVol * 12);
  document.getElementById('dolMRT').textContent = ptFR(dVol);
  document.getElementById('dolDia').textContent = ptFR(dVol * 3);
  document.getElementById('dolSem').textContent = ptFR(dVol * 6);
  document.getElementById('dolMes').textContent = ptFR(dVol * 12);

  // Por Pontos — cada linha tem seu próprio risco de referência
  const winRiscoRef = parseFloat(document.getElementById('winRiscoRef').value) || 250;
  const dolRiscoRef = parseFloat(document.getElementById('dolRiscoRef').value) || 250;
  const winPts = parseFloat(document.getElementById('winPts').value) || 150;
  const dolPts = parseFloat(document.getElementById('dolPts').value) || 10;
  const winPPt = winPts * 0.2;   // WIN: ponto = R$0,20
  const dolPPt = dolPts * 10;    // DOL: ponto = R$10
  document.getElementById('winPorPto').textContent = ptFR(winPPt);
  document.getElementById('winNctt').textContent   = (winRiscoRef / winPPt).toFixed(2);
  document.getElementById('dolPorPto').textContent = ptFR(dolPPt);
  document.getElementById('dolNctt').textContent   = (dolRiscoRef / dolPPt).toFixed(2);

}

// Botão ▶ Atualizar chama ambos
function calcAcoesFull(){ calcAcoes(); calcGerRisco(); }

// ══ TABS ══
function ptTab(i){
  const scope = document.getElementById('pt-app') || document;
  scope.querySelectorAll('.tab-btn').forEach((b,j)=>b.classList.toggle('active',j===i));
  scope.querySelectorAll('.tab-panel').forEach((p,j)=>p.classList.toggle('active',j===i));
}

// ══ INIT ══
shAddLoad(()=>{
  document.getElementById('cotInput').value=cotacao.toFixed(2);
  document.getElementById('cotDisp').textContent='USD/BRL: '+cotacao.toFixed(2);
  document.getElementById('plCot').value=cotacao.toFixed(2);
  const savedCiclos = localStorage.getItem('hubCiclos');
  if(savedCiclos){try{ciclosRows=JSON.parse(savedCiclos);}catch(e){}}
  calcCiclos();calcParciais();calcBR();calcRecov();calcMetas();calcLosses();buildHeatmap();renderPlanilha();renderDiary();
  // inicializar Loss com defaults
  runSim();
  // DT
  ['sp','nq','cl','wd','wi'].forEach(k=>{calcDT(k);calcDTVol(k);});
  calcAcoes(); calcGerRisco();
  ptFetchCot();
});



// ─── SYNC RANGE/INPUT ───
function syncRange(inputId, rangeId, val, unit) {
  document.getElementById(inputId).value = val;
  document.getElementById(rangeId+'Val').textContent = val + unit;
  recalcRRR(); recalcAll();
}
function syncInput(inputId, rangeId, val, unit) {
  document.getElementById(rangeId).value = val;
  document.getElementById(rangeId+'Val').textContent = val + unit;
  recalcRRR(); recalcAll();
}

function recalcAll() {
  recalcMetrics();
  buildScenarios();
  buildRecovery();
  buildIntraday();
}

document.getElementById('sl').addEventListener('input', () => { recalcRRR(); recalcAll(); });
document.getElementById('tp').addEventListener('input', () => { recalcRRR(); recalcAll(); });
['capital','risk','dailyStop','dailyTarget','trades','wr','days','cycles','seqTrades','tradesPerCycle'].forEach(id => {
  document.getElementById(id).addEventListener('input', recalcAll);
});

function recalcRRR() {
  const sl = parseFloat(document.getElementById('sl').value) || 1;
  const tp = parseFloat(document.getElementById('tp').value) || 1;
  document.getElementById('rrrDisplay').textContent = `1 : ${(tp/sl).toFixed(2)}`;
}

// ─── GET PARAMS ───
function P() {
  return {
    capital: parseFloat(document.getElementById('ts-capital').value) || 10000,
    risk: parseFloat(document.getElementById('risk').value) || 1,
    dailyStop: parseFloat(document.getElementById('dailyStop').value) || 2,
    dailyTarget: parseFloat(document.getElementById('dailyTarget').value) || 1,
    sl: parseFloat(document.getElementById('sl').value) || 1,
    tp: parseFloat(document.getElementById('tp').value) || 1,
    trades: parseInt(document.getElementById('trades').value) || 10,
    wr: parseFloat(document.getElementById('wr').value) / 100 || 0.55,
    days: parseInt(document.getElementById('days').value) || 60,
    cycles: parseInt(document.getElementById('cycles').value) || 200,
    seqTrades: parseInt(document.getElementById('seqTrades').value) || 40,
    tradesPerCycle: parseInt(document.getElementById('tradesPerCycle').value) || 10,
  };
}

// ─── METRICS ───
function recalcMetrics() {
  const p = P();
  const rrr = p.tp / p.sl;
  const beWR = 1 / (1 + rrr);
  const ev = (p.wr * p.tp) - ((1 - p.wr) * p.sl);
  const dailyEV = ev * p.trades; // simplified (ignoring daily stop)
  const maxSL = Math.floor(p.dailyStop / p.sl);
  const proj20 = Math.pow(1 + ev/100, p.trades * 20) * p.capital;

  const beColor = p.wr > beWR ? 'col-green' : p.wr > beWR * 0.9 ? 'col-yellow' : 'col-red';
  const evColor = ev > 0 ? 'col-green' : 'col-red';

  document.getElementById('mBeWR').textContent = (beWR * 100).toFixed(1) + '%';
  document.getElementById('mBeWR').className = 'metric-value ' + (p.wr > beWR ? 'col-green' : 'col-red');
  document.getElementById('mEV').textContent = (ev >= 0 ? '+' : '') + ev.toFixed(3) + '%';
  document.getElementById('mEV').className = 'metric-value ' + evColor;
  document.getElementById('mDailyEV').textContent = (dailyEV >= 0 ? '+' : '') + dailyEV.toFixed(2) + '%';
  document.getElementById('mDailyEV').className = 'metric-value ' + evColor;
  document.getElementById('mMaxSL').textContent = maxSL + ' SL';
  document.getElementById('mProj20').textContent = (proj20 >= p.capital ? '+' : '') + '$' + Math.round(proj20 - p.capital).toLocaleString('pt-BR');
  document.getElementById('mProj20').className = 'metric-value ' + (proj20 >= p.capital ? 'col-green' : 'col-red');

  // Warning
  const warn = document.getElementById('warningText');
  const warnBox = document.getElementById('warningBox');
  if (p.wr < beWR) {
    warnBox.style.background = 'rgba(248,81,73,.08)';
    warnBox.style.borderColor = 'rgba(248,81,73,.3)';
    warn.innerHTML = `❌ Seu win rate de <strong>${(p.wr*100).toFixed(0)}%</strong> está <strong>abaixo do breakeven (${(beWR*100).toFixed(1)}%)</strong>. Com este setup, cada trade operado gera expectativa negativa de <strong>${Math.abs(ev).toFixed(3)}%</strong>. A conta vai a zero no longo prazo.`;
    warn.style.color = 'var(--red)';
  } else if (p.wr < beWR * 1.1) {
    warnBox.style.background = 'rgba(227,179,65,.07)';
    warnBox.style.borderColor = 'rgba(227,179,65,.25)';
    warn.innerHTML = `⚠️ Seu win rate de <strong>${(p.wr*100).toFixed(0)}%</strong> está apenas <strong>${((p.wr - beWR)*100).toFixed(1)}% acima do breakeven</strong>. A margem de segurança é pequena — qualquer período de drawdown pode virar a conta.`;
    warn.style.color = 'var(--yellow)';
  } else {
    warnBox.style.background = 'rgba(63,185,80,.07)';
    warnBox.style.borderColor = 'rgba(63,185,80,.25)';
    warn.innerHTML = `✅ Win rate de <strong>${(p.wr*100).toFixed(0)}%</strong> está <strong>${((p.wr - beWR)*100).toFixed(1)}% acima do breakeven (${(beWR*100).toFixed(1)}%)</strong>. Expectativa positiva de <strong>+${ev.toFixed(3)}%</strong> por trade. Continue monitorando a consistência.`;
    warn.style.color = 'var(--green)';
  }

  document.getElementById('seqN').textContent = p.seqTrades;
  document.getElementById('cycleN').textContent = p.tradesPerCycle;
  recalcRRR();
}

// ─── SCENARIO TABLE ───
function buildScenarios() {
  const p = P();
  const body = document.querySelector('#scenarioTable tbody');
  body.innerHTML = '';
  const scenarios = [
    { name: 'Muito Ruim', wr: 0.20, color: 'rgba(248,81,73,.9)' },
    { name: 'Ruim', wr: 0.35, color: 'rgba(240,136,62,.9)' },
    { name: 'Mediano', wr: 0.50, color: 'rgba(227,179,65,.9)' },
    { name: 'Breakeven', wr: p.sl / (p.sl + p.tp), color: 'rgba(107,125,143,.9)' },
    { name: 'Bom', wr: 0.60, color: 'rgba(99,169,255,.9)' },
    { name: 'Muito Bom', wr: 0.70, color: 'rgba(63,185,80,.9)' },
    { name: 'Seu WR', wr: p.wr, color: 'rgba(188,140,255,.9)' },
  ];
  scenarios.forEach(s => {
    const days = p.days;
    const winD = Math.round(s.wr * days);
    const lossD = days - winD;
    const result = (winD * p.dailyTarget) - (lossD * p.dailyStop);
    const finalCap = p.capital * (1 + result/100);
    const diff = finalCap - p.capital;
    let badge = result > 2 ? 'badge-green' : result >= 0 ? 'badge-yellow' : result > -10 ? 'badge-red' : 'badge-red';
    let label = result > 2 ? 'Lucrativo' : result >= -1 ? 'Breakeven' : 'Prejuízo';
    const isYou = s.name === 'Seu WR';
    body.innerHTML += `
      <tr style="${isYou ? 'background:rgba(188,140,255,0.04)' : ''}">
        <td><span style="display:inline-flex;align-items:center;gap:6px">
          <span style="width:7px;height:7px;border-radius:50%;background:${s.color};flex-shrink:0"></span>
          <span style="${isYou ? 'color:var(--purple);font-weight:600' : ''}">${s.name}</span>
        </span></td>
        <td class="mono" style="color:${s.color}">${(s.wr*100).toFixed(0)}%</td>
        <td class="mono col-green">${winD}</td>
        <td class="mono col-red">${lossD}</td>
        <td class="mono ${result >= 0 ? 'col-green' : 'col-red'}">${result >= 0 ? '+' : ''}${result.toFixed(1)}%</td>
        <td class="mono ${diff >= 0 ? 'col-green' : 'col-red'}">${diff >= 0 ? '+' : ''}$${Math.abs(diff).toFixed(0)}</td>
        <td><span class="badge ${badge}">${label}</span></td>
      </tr>`;
  });
}

// ─── RECOVERY TABLE ───
function buildRecovery() {
  const p = P();
  const body = document.querySelector('#recoveryTable tbody');
  body.innerHTML = '';
  const situations = [
    { label: '1 stop diário', stops: 1, missedGains: 0 },
    { label: '2 stops consecutivos', stops: 2, missedGains: 0 },
    { label: '3 stops consecutivos', stops: 3, missedGains: 0 },
    { label: '1 stop + 1 dia sem entrar', stops: 1, missedGains: 1 },
    { label: '1 stop + 2 dias sem entrar', stops: 1, missedGains: 2 },
    { label: '2 stops + 2 dias sem entrar', stops: 2, missedGains: 2 },
  ];
  situations.forEach(s => {
    const totalLoss = s.stops * p.sl;
    const missedReturn = s.missedGains * p.tp;
    const effectiveLoss = totalLoss;
    const daysNeeded = Math.ceil(effectiveLoss / p.tp);
    const needed = (effectiveLoss / (1 - effectiveLoss/100)).toFixed(2);
    const severity = daysNeeded <= 2 ? 'badge-yellow' : daysNeeded <= 5 ? 'badge-red' : 'badge-red';
    body.innerHTML += `
      <tr>
        <td style="font-size:11px">${s.label}${s.missedGains > 0 ? ` <span style="color:var(--dim);font-size:10px">(+${s.missedGains} dias perdidos)</span>` : ''}</td>
        <td class="mono col-red">−${totalLoss.toFixed(1)}%</td>
        <td class="mono col-yellow">${daysNeeded} dias</td>
        <td class="mono col-blue">+${needed}%</td>
      </tr>`;
  });
}

// ─── INTRADAY TABLE ───
function buildIntraday() {
  const p = P();
  const sl   = parseFloat(document.getElementById('id-sl').value) || p.sl;
  const dStop = parseFloat(document.getElementById('id-dailyStop').value) || p.dailyStop;
  const rrr  = p.tp / p.sl;
  const tp   = sl * rrr;
  const beWR = 1 / (1 + rrr);

  document.getElementById('id-rrrDisplay').textContent = `1 : ${rrr.toFixed(2)}`;
  document.getElementById('id-tpDisplay').textContent  = `${tp.toFixed(3)}%`;

  const body = document.querySelector('#intradayTable tbody');
  body.innerHTML = '';
  const stopAt = Math.max(1, Math.floor(dStop / sl));
  const maxT = Math.min(p.trades, stopAt + 2, 15);
  for (let n = 1; n <= maxT; n++) {
    const allWin  = (n * tp).toFixed(2);
    const half    = (n % 2 === 0) ? ((n/2 * tp) - (n/2 * sl)).toFixed(2) : '—';
    const allLoss = (n * sl).toFixed(2);
    const hitStop = n >= stopAt;
    const halfVal = half === '—' ? null : parseFloat(half);
    body.innerHTML += `
      <tr${hitStop ? ' style="opacity:0.5"' : ''}>
        <td class="mono col-blue">${n}</td>
        <td class="mono col-green">+${allWin}%</td>
        <td class="mono col-yellow">${half === '—' ? half : ((halfVal >= 0 ? '+' : '') + half + '%')}</td>
        <td class="mono col-red">−${allLoss}%</td>
        <td>${hitStop ? `<span class="badge badge-red">⛔ ${stopAt}º trade</span>` : `<span class="badge badge-muted">${stopAt - n} SL restantes</span>`}</td>
        <td class="mono col-blue">${(beWR * 100).toFixed(1)}%</td>
      </tr>`;
  }
}

// ─── SEQUENCE VIZ ───
function runSequence() {
  const p = P();
  const container = document.getElementById('tradeSeqViz');
  container.innerHTML = '';
  let equity = p.capital;
  let wins = 0, losses = 0, biggestLoss = 0, biggestWin = 0;
  let streak = 0, maxStreak = 0, lstreak = 0, maxLoss = 0;
  let dailyPnl = 0, tradeInDay = 0, dailyStopped = false;
  const dayResults = [];

  for (let i = 0; i < p.seqTrades; i++) {
    if (tradeInDay >= p.trades || dailyStopped) {
      dayResults.push(dailyPnl);
      dailyPnl = 0; tradeInDay = 0; dailyStopped = false;
    }
    const win = Math.random() < p.wr;
    const cell = document.createElement('div');
    cell.className = 'trade-cell';

    if (win) {
      const gain = p.risk * (p.tp / p.sl);
      equity *= (1 + gain/100);
      dailyPnl += gain;
      wins++;
      streak++; lstreak = 0;
      if (streak > maxStreak) maxStreak = streak;
      if (gain > biggestWin) biggestWin = gain;
      cell.classList.add('win');
      cell.textContent = 'W';
      cell.title = `+${gain.toFixed(2)}%`;
    } else {
      equity *= (1 - p.risk/100);
      dailyPnl -= p.risk;
      losses++;
      lstreak++; streak = 0;
      if (lstreak > maxLoss) maxLoss = lstreak;
      if (p.risk > biggestLoss) biggestLoss = p.risk;
      // check daily stop
      if (Math.abs(dailyPnl) >= p.dailyStop) {
        cell.classList.add('daily-stop');
        cell.textContent = '⛔';
        cell.title = `Stop diário atingido (${dailyPnl.toFixed(2)}%)`;
        dailyStopped = true;
      } else {
        cell.classList.add('loss');
        cell.textContent = 'L';
        cell.title = `-${p.risk.toFixed(2)}%`;
      }
    }
    tradeInDay++;
    container.appendChild(cell);
  }

  const totalReturn = ((equity - p.capital) / p.capital * 100);
  const stats = document.getElementById('seqStats');
  stats.innerHTML = `
    <div class="stat-card"><div class="lbl">Wins</div><div class="val col-green">${wins}</div><div class="sub">${(wins/(wins+losses)*100).toFixed(0)}% acerto</div></div>
    <div class="stat-card"><div class="lbl">Losses</div><div class="val col-red">${losses}</div><div class="sub">max ${maxLoss} consec.</div></div>
    <div class="stat-card"><div class="lbl">Retorno</div><div class="val ${totalReturn >= 0 ? 'col-green' : 'col-red'}">${totalReturn >= 0 ? '+' : ''}${totalReturn.toFixed(2)}%</div><div class="sub">$${equity.toFixed(0)}</div></div>
    <div class="stat-card"><div class="lbl">Max Streak+</div><div class="val col-blue">${maxStreak}</div><div class="sub">trades seguidos</div></div>
  `;
}

// ─── CYCLE CANVAS ───
function buildCycles() {
  const p = P();
  const canvas = document.getElementById('cycleCanvas');
  const W = canvas.offsetWidth || 500;
  const H = 180;
  canvas.width = W * (window.devicePixelRatio||1);
  canvas.height = H * (window.devicePixelRatio||1);
  const ctx = canvas.getContext('2d');
  ctx.scale(window.devicePixelRatio||1, window.devicePixelRatio||1);

  // Total de ciclos baseado nos dias e trades configurados
  const totalCycles = Math.max(2, Math.min(40, Math.floor(p.days * p.trades / p.tradesPerCycle)));
  const numPaths = 20;
  const allSeries = [];
  const finalVals = [];

  for (let path = 0; path < numPaths; path++) {
    let eq = p.capital;
    const series = [eq]; // series[0] = capital inicial, series[c] = capital ao fim do ciclo c
    for (let c = 0; c < totalCycles; c++) {
      for (let t = 0; t < p.tradesPerCycle; t++) {
        const win = Math.random() < p.wr;
        eq = win ? eq * (1 + p.risk*(p.tp/p.sl)/100) : eq * (1 - p.risk/100);
      }
      series.push(eq);
    }
    allSeries.push(series);
    finalVals.push(eq);
  }

  const allVals = allSeries.flat();
  const minV = Math.min(...allVals) * 0.97;
  const maxV = Math.max(...allVals) * 1.03;
  const pad = { l: 55, r: 10, t: 10, b: 25 };
  const cW = W - pad.l - pad.r;
  const cH = H - pad.t - pad.b;
  function toX(c) { return pad.l + (c / totalCycles) * cW; }
  function toY(v) { return pad.t + (1 - (v - minV)/(maxV - minV)) * cH; }

  ctx.fillStyle = '#0d1117';
  ctx.fillRect(0, 0, W, H);

  // grid
  ctx.strokeStyle = '#1e2533'; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = pad.t + (i/4)*cH;
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l+cW, y); ctx.stroke();
    const v = minV + ((4-i)/4)*(maxV-minV);
    ctx.fillStyle = '#6b7d8f'; ctx.font = '9px JetBrains Mono,monospace'; ctx.textAlign = 'right';
    ctx.fillText('$'+v.toFixed(0), pad.l-4, y+3);
  }

  // baseline
  const baseY = toY(p.capital);
  ctx.strokeStyle = '#253447'; ctx.lineWidth = 1; ctx.setLineDash([3,3]);
  ctx.beginPath(); ctx.moveTo(pad.l, baseY); ctx.lineTo(pad.l+cW, baseY); ctx.stroke();
  ctx.setLineDash([]);

  // paths
  allSeries.forEach(s => {
    const final = s[s.length-1];
    const col = final > p.capital ? 'rgba(63,185,80,0.35)' : 'rgba(248,81,73,0.35)';
    ctx.strokeStyle = col; ctx.lineWidth = 1.2;
    ctx.beginPath();
    s.forEach((v, c) => c === 0 ? ctx.moveTo(toX(c), toY(v)) : ctx.lineTo(toX(c), toY(v)));
    ctx.stroke();
  });

  // x axis labels (ciclos)
  ctx.fillStyle = '#6b7d8f'; ctx.font = '9px JetBrains Mono,monospace'; ctx.textAlign = 'center';
  const labelPoints = [0, Math.round(totalCycles/2), totalCycles];
  labelPoints.forEach(c => ctx.fillText('C'+c, toX(c), H-8));

  const winsN = finalVals.filter(v => v >= p.capital).length;
  const avgFinal = finalVals.reduce((a,b) => a+b, 0) / finalVals.length;
  document.getElementById('cycleStats').innerHTML = `
    <div class="stat-card"><div class="lbl">Paths Positivos</div><div class="val col-green">${winsN}/${numPaths}</div><div class="sub">${(winsN/numPaths*100).toFixed(0)}%</div></div>
    <div class="stat-card"><div class="lbl">Média Final</div><div class="val ${avgFinal >= p.capital ? 'col-green':'col-red'}">$${avgFinal.toFixed(0)}</div><div class="sub">${((avgFinal/p.capital-1)*100).toFixed(1)}%</div></div>
    <div class="stat-card"><div class="lbl">Melhor/Pior</div><div class="val col-blue">${((Math.max(...finalVals)/p.capital-1)*100).toFixed(1)}%</div><div class="sub">/ ${((Math.min(...finalVals)/p.capital-1)*100).toFixed(1)}%</div></div>
  `;
}

// ─── MONTE CARLO EQUITY ───
function buildMC() {
  const p = P();
  const canvas = document.getElementById('mcCanvas');
  const W = canvas.offsetWidth || 800;
  const H = 240;
  canvas.width = W * (window.devicePixelRatio||1);
  canvas.height = H * (window.devicePixelRatio||1);
  const ctx = canvas.getContext('2d');
  ctx.scale(window.devicePixelRatio||1, window.devicePixelRatio||1);

  const numCycles = Math.min(p.cycles, 500);
  const days = p.days;
  const allSeries = [];
  const finalVals = [];

  for (let c = 0; c < numCycles; c++) {
    let eq = p.capital;
    const series = [eq];
    for (let d = 0; d < days; d++) {
      let dayPnl = 0;
      for (let t = 0; t < p.trades; t++) {
        if (dayPnl <= -p.dailyStop) break;
        if (dayPnl >= p.dailyTarget) break;
        const win = Math.random() < p.wr;
        if (win) dayPnl += p.risk * (p.tp / p.sl);
        else dayPnl -= p.risk;
      }
      eq *= (1 + Math.max(-p.dailyStop, Math.min(p.dailyTarget, dayPnl))/100);
      series.push(eq);
    }
    allSeries.push(series);
    finalVals.push(series[series.length-1]);
  }

  finalVals.sort((a,b) => a-b);
  const p10 = finalVals[Math.floor(numCycles * 0.10)];
  const p25 = finalVals[Math.floor(numCycles * 0.25)];
  const p50 = finalVals[Math.floor(numCycles * 0.50)];
  const p75 = finalVals[Math.floor(numCycles * 0.75)];
  const p90 = finalVals[Math.floor(numCycles * 0.90)];
  const avgFinal = finalVals.reduce((a,b) => a+b, 0) / numCycles;
  const winPct = finalVals.filter(v => v >= p.capital).length / numCycles;

  const allVals = allSeries.flat();
  const minV = Math.min(...allVals) * 0.95;
  const maxV = Math.max(...allVals) * 1.05;
  const pad = { l: 70, r: 20, t: 15, b: 30 };
  const cW = W - pad.l - pad.r;
  const cH = H - pad.t - pad.b;
  function toX(d) { return pad.l + (d/days)*cW; }
  function toY(v) { return pad.t + (1-(v-minV)/(maxV-minV))*cH; }

  ctx.fillStyle = '#080b10';
  ctx.fillRect(0, 0, W, H);

  // grid
  ctx.strokeStyle = '#131920'; ctx.lineWidth = 1;
  for (let i = 0; i <= 5; i++) {
    const y = pad.t + (i/5)*cH;
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l+cW, y); ctx.stroke();
    const v = minV + ((5-i)/5)*(maxV-minV);
    ctx.fillStyle = '#6b7d8f'; ctx.font = '9px JetBrains Mono,monospace'; ctx.textAlign = 'right';
    ctx.fillText('$'+v.toFixed(0), pad.l-6, y+3);
  }
  for (let i = 0; i <= 6; i++) {
    const x = pad.l + (i/6)*cW;
    ctx.strokeStyle = '#131920';
    ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t+cH); ctx.stroke();
    ctx.fillStyle = '#6b7d8f'; ctx.font = '9px JetBrains Mono,monospace'; ctx.textAlign = 'center';
    ctx.fillText('D'+Math.round((i/6)*days), x, H-8);
  }

  // all paths (faded)
  allSeries.forEach(s => {
    const final = s[s.length-1];
    ctx.strokeStyle = final > p.capital ? 'rgba(63,185,80,0.12)' : 'rgba(248,81,73,0.12)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    s.forEach((v, d) => d === 0 ? ctx.moveTo(toX(d), toY(v)) : ctx.lineTo(toX(d), toY(v)));
    ctx.stroke();
  });

  // Percentile bands
  function getPercentileSeries(pct) {
    return Array.from({length: days+1}, (_, d) => {
      const vals = allSeries.map(s => s[d]).sort((a,b) => a-b);
      return vals[Math.floor(pct * vals.length)];
    });
  }
  const s10 = getPercentileSeries(0.1);
  const s25 = getPercentileSeries(0.25);
  const s50 = getPercentileSeries(0.5);
  const s75 = getPercentileSeries(0.75);
  const s90 = getPercentileSeries(0.9);

  // Band fill 10-90
  ctx.fillStyle = 'rgba(99,169,255,0.05)';
  ctx.beginPath();
  s10.forEach((v, d) => d === 0 ? ctx.moveTo(toX(d), toY(v)) : ctx.lineTo(toX(d), toY(v)));
  for (let d = days; d >= 0; d--) ctx.lineTo(toX(d), toY(s90[d]));
  ctx.closePath(); ctx.fill();

  // Band fill 25-75
  ctx.fillStyle = 'rgba(99,169,255,0.10)';
  ctx.beginPath();
  s25.forEach((v, d) => d === 0 ? ctx.moveTo(toX(d), toY(v)) : ctx.lineTo(toX(d), toY(v)));
  for (let d = days; d >= 0; d--) ctx.lineTo(toX(d), toY(s75[d]));
  ctx.closePath(); ctx.fill();

  // Percentile lines
  [[s10,'#f85149',1,'P10'],[s25,'#f0883e',1,'P25'],[s50,'#63a9ff',2,'P50'],[s75,'#3fb950',1,'P75'],[s90,'#3fb950',1,'P90']].forEach(([s,col,lw,lbl]) => {
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(lw === 2 ? [] : [3,3]);
    ctx.beginPath();
    s.forEach((v, d) => d === 0 ? ctx.moveTo(toX(d), toY(v)) : ctx.lineTo(toX(d), toY(v)));
    ctx.stroke();
    ctx.setLineDash([]);
    // end label
    const last = s[s.length-1];
    ctx.fillStyle = col; ctx.font = '9px JetBrains Mono,monospace'; ctx.textAlign = 'left';
    ctx.fillText(lbl, toX(days)+3, toY(last)+3);
  });

  // Baseline
  const baseY = toY(p.capital);
  ctx.strokeStyle = '#253447'; ctx.lineWidth = 1; ctx.setLineDash([4,4]);
  ctx.beginPath(); ctx.moveTo(pad.l, baseY); ctx.lineTo(pad.l+cW, baseY); ctx.stroke();
  ctx.setLineDash([]);

  document.getElementById('mcInfo').textContent = `${numCycles} ciclos · ${days} dias`;

  document.getElementById('mcLegend').innerHTML = `
    <div class="legend-item"><div class="legend-dot" style="background:#f85149;border-top:2px dashed #f85149"></div>P10 pior 10%</div>
    <div class="legend-item"><div class="legend-dot" style="background:#f0883e;border-top:2px dashed #f0883e"></div>P25</div>
    <div class="legend-item"><div class="legend-dot" style="background:#63a9ff;height:3px"></div>Mediana (P50)</div>
    <div class="legend-item"><div class="legend-dot" style="background:#3fb950;border-top:2px dashed #3fb950"></div>P75 / P90</div>
    <div class="legend-item"><div class="legend-dot" style="background:rgba(63,185,80,0.4)"></div>Verde = lucro · Vermelho = prejuízo</div>
  `;

  document.getElementById('mcStats').innerHTML = `
    <div class="stat-card">
      <div class="lbl">% Ciclos Positivos</div>
      <div class="val ${winPct >= 0.5 ? 'col-green':'col-red'}">${(winPct*100).toFixed(0)}%</div>
      <div class="sub">${Math.round(winPct*numCycles)} de ${numCycles} ciclos</div>
      <div class="prog-bar" style="margin-top:6px"><div class="prog-fill" style="width:${winPct*100}%;background:${winPct>=0.5?'var(--green)':'var(--red)'}"></div></div>
    </div>
    <div class="stat-card">
      <div class="lbl">Mediana Final</div>
      <div class="val ${p50 >= p.capital ? 'col-green':'col-red'}">$${p50.toFixed(0)}</div>
      <div class="sub">${((p50/p.capital-1)*100).toFixed(1)}% vs inicial</div>
    </div>
    <div class="stat-card">
      <div class="lbl">Pior 10% (P10)</div>
      <div class="val col-red">$${p10.toFixed(0)}</div>
      <div class="sub">${((p10/p.capital-1)*100).toFixed(1)}%</div>
    </div>
    <div class="stat-card">
      <div class="lbl">Melhor 10% (P90)</div>
      <div class="val col-green">$${p90.toFixed(0)}</div>
      <div class="sub">+${((p90/p.capital-1)*100).toFixed(1)}%</div>
    </div>
  `;

  buildDistribution(finalVals);
}

// ─── DISTRIBUTION ───
function buildDistribution(finalVals) {
  const p = P();
  const canvas = document.getElementById('distCanvas');
  const W = canvas.offsetWidth || 800;
  const H = 180;
  canvas.width = W * (window.devicePixelRatio||1);
  canvas.height = H * (window.devicePixelRatio||1);
  const ctx = canvas.getContext('2d');
  ctx.scale(window.devicePixelRatio||1, window.devicePixelRatio||1);

  const returns = finalVals.map(v => ((v/p.capital)-1)*100);
  const minR = Math.min(...returns);
  const maxR = Math.max(...returns);
  const bins = 40;
  const binW = (maxR - minR) / bins;
  const counts = Array(bins).fill(0);
  returns.forEach(r => {
    const bi = Math.min(bins-1, Math.floor((r - minR)/binW));
    counts[bi]++;
  });
  const maxCount = Math.max(...counts);

  ctx.fillStyle = '#080b10';
  ctx.fillRect(0, 0, W, H);

  const pad = { l: 45, r: 15, t: 10, b: 28 };
  const cW = W - pad.l - pad.r;
  const cH = H - pad.t - pad.b;
  const bw = cW / bins;

  counts.forEach((c, i) => {
    const x = pad.l + i * bw;
    const bh = (c / maxCount) * cH;
    const y = pad.t + cH - bh;
    const binStart = minR + i * binW;
    const isPositive = binStart >= 0;
    ctx.fillStyle = isPositive ? 'rgba(63,185,80,0.7)' : 'rgba(248,81,73,0.7)';
    ctx.fillRect(x + 1, y, bw - 2, bh);
  });

  // Zero line
  const zeroX = pad.l + ((-minR) / (maxR - minR)) * cW;
  ctx.strokeStyle = '#253447'; ctx.lineWidth = 1.5; ctx.setLineDash([4,4]);
  ctx.beginPath(); ctx.moveTo(zeroX, pad.t); ctx.lineTo(zeroX, pad.t+cH); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#6b7d8f'; ctx.font = '9px JetBrains Mono,monospace'; ctx.textAlign = 'center';
  ctx.fillText('0%', zeroX, H-8);

  // x axis labels
  [minR, 0, maxR].forEach(v => {
    const x = pad.l + ((v - minR)/(maxR - minR))*cW;
    ctx.fillStyle = '#6b7d8f'; ctx.font = '9px JetBrains Mono,monospace'; ctx.textAlign = 'center';
    if (Math.abs(v) > 0.1) ctx.fillText(v.toFixed(1)+'%', x, H-8);
  });

  // y axis
  ctx.fillStyle = '#6b7d8f'; ctx.font = '9px JetBrains Mono,monospace'; ctx.textAlign = 'right';
  ctx.fillText('freq', pad.l-4, pad.t+12);

  const posCount = returns.filter(r => r >= 0).length;
  const negCount = returns.length - posCount;
  const avg = returns.reduce((a,b) => a+b, 0) / returns.length;
  const median = returns.sort((a,b) => a-b)[Math.floor(returns.length/2)];
  const p5 = returns[Math.floor(returns.length*0.05)];
  const p95 = returns[Math.floor(returns.length*0.95)];

  document.getElementById('distStats').innerHTML = `
    <div class="stat-card"><div class="lbl">Positivos</div><div class="val col-green">${posCount}</div><div class="sub">${(posCount/returns.length*100).toFixed(0)}%</div></div>
    <div class="stat-card"><div class="lbl">Negativos</div><div class="val col-red">${negCount}</div><div class="sub">${(negCount/returns.length*100).toFixed(0)}%</div></div>
    <div class="stat-card"><div class="lbl">Média</div><div class="val ${avg>=0?'col-green':'col-red'}">${avg>=0?'+':''}${avg.toFixed(1)}%</div><div class="sub">retorno médio</div></div>
    <div class="stat-card"><div class="lbl">P5 (cauda)</div><div class="val col-red">${p5.toFixed(1)}%</div><div class="sub">pior 5%</div></div>
    <div class="stat-card"><div class="lbl">P95 (cauda)</div><div class="val col-green">+${p95.toFixed(1)}%</div><div class="sub">melhor 5%</div></div>
  `;
}

// ─── SWITCH TAB ───
function tsTab(btn, contentId) {
  const panel = btn.closest('.ts-panel');
  panel.querySelectorAll('.ts-tab-btn').forEach(b => b.classList.remove('active'));
  panel.querySelectorAll('.ts-tab-content').forEach(c => c.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById(contentId).classList.add('active');
  if (contentId === 'seqFixed') buildCycles();
  else if (contentId === 'seqRandom') runSequence();
}

// ─── RUN ALL ───
function tsRunAll() {
  const p = P();
  document.getElementById('id-sl').value = p.sl;
  document.getElementById('id-dailyStop').value = p.dailyStop;
  recalcMetrics();
  buildScenarios();
  buildRecovery();
  buildIntraday();
  runSequence();
  buildCycles();
  buildMC();
}

// Init
shAddLoad( () => {
  setTimeout(tsRunAll, 100);
});
window.addEventListener('resize', () => {
  buildMC();
  buildCycles();
});



// ── CONFIG ───────────────────────────────────────────────────────────────────
const BLOCOS=[
  {id:1,nome:'Bloco 1 — Ultra-Baixo',   desc:'Conta pequena',         badge:'bb1',cor:'#63a9ff',taxas:[.0025,.005,.01,.02,.03,.0425]},
  {id:2,nome:'Bloco 2 — Baixo-Moderado',desc:'Faixa profissional',    badge:'bb2',cor:'#3fb950',taxas:[.025,.03,.04,.05,.07,.10]},
  {id:3,nome:'Bloco 3 — Elevado',       desc:'Alto crescimento/risco',badge:'bb3',cor:'#e3b341',taxas:[.05,.07,.10,.12,.15,.20]},
  {id:4,nome:'Bloco 4 — Extremo',       desc:'Ruína quase certa',     badge:'bb4',cor:'#f85149',taxas:[.25,.30,.35,.40,.45,.50]},
];

const LOG=[];
let logOpen=true;
const ACC={};
for(const b of BLOCOS) ACC[b.id]={pos:new Array(6).fill(0),neg:new Array(6).fill(0),dan:new Array(6).fill(0),zer:new Array(6).fill(0),total:0};

// ── HELPERS ──────────────────────────────────────────────────────────────────
function gerarSeq(wr,n){const s=[];for(let i=0;i<n;i++)s.push(Math.random()<wr?1:-1);return s;}

// ── CÁLCULO DE UMA COLUNA ──────────────────────────────────────────────────
// taxa  = % do saldo arriscado por trade (ex: 0.01 = 1%)
// rrr   = Risk:Reward (ex: 1.5 = ganho 1.5x o risco)
// Ganho: saldo_atual × taxa × rrr         (compounding sobre saldo atual)
// Perda: saldo_atual × taxa × (-1)        (compounding sobre saldo atual)
// perigoLim = saldo mínimo antes de entrar em Zona de Perigo
function calcCol(cap,rrr,taxa,seq,perigoLim){
  const r=[];let s=cap,dead=false;
  for(const res of seq){
    if(dead){r.push({s:0,dead:true,danger:false,res});continue;}
    const g=res===1 ? s*taxa*rrr : -(s*taxa);   // +ganho ou -perda
    s=Math.max(0,s+g);
    if(s<=0){s=0;dead=true;}
    r.push({s,dead,danger:!dead&&s>0&&s<perigoLim,res});
  }
  return r;
}

const fmtC=v=>{
  if(v<=0) return '$0';
  if(v>=1000) return '$'+(v/1000).toFixed(2)+'k';
  if(v<1)    return '$'+v.toFixed(4);  // valores muito baixos (zona extrema)
  return '$'+v.toFixed(2);
};
const fmtP=v=>(v*100).toFixed(v<.01?2:0)+'%';
const h2r=(hex,a)=>{const r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16);return`rgba(${r},${g},${b},${a})`;};
function getPerigoLim(){
  const cap=parseFloat(document.getElementById('fm-capital').value)||1000;
  const pp=parseFloat(document.getElementById('perigoPct').value)||20;
  return cap*(pp/100);
}

// ── TABELA RECUPERAÇÃO ───────────────────────────────────────────────────────
function atualizarTabelaRec(){
  const pp=parseFloat(document.getElementById('perigoPct').value)||20;
  const cap=parseFloat(document.getElementById('fm-capital').value)||1000;
  const rrr=parseFloat(document.getElementById('rrr').value)||1;
  const wr=parseFloat(document.getElementById('winRate').value)/100;
  const lr=1-wr;
  const expR=wr*rrr-lr;          // expectativa em R por trade
  const riskRef=0.01;            // 1% de risco por trade para calcular trades

  const perdas=[10,20,30,pp,40,50,60,70,80,90].filter((v,i,a)=>a.indexOf(v)===i&&v>0&&v<100).sort((a,b)=>a-b);
  let h='<thead><tr><th>Perda</th><th>Saldo</th><th>Rec. p/ BE</th><th>Trades~</th></tr></thead><tbody>';
  for(const p of perdas){
    const saldo=cap*(1-p/100);
    const recPct=p>=100?Infinity:((cap-saldo)/saldo*100);
    let tradesNeeded='—';
    if(expR>0){
      // n trades a 1% risco com compounding para saldo→cap
      const gain=riskRef*rrr,loss=riskRef;
      const expPerTrade=wr*gain-lr*loss;
      if(expPerTrade>0){
        const n=Math.ceil(Math.log(cap/saldo)/Math.log(1+expPerTrade));
        tradesNeeded=n>9999?'>9999':n.toString();
      }
    }
    const isPerigo=p>=pp;
    const isWarn=!isPerigo&&p>=pp*0.7;
    const cls=isPerigo?'rt-ruin':isWarn?'rt-warn':'rt-ok';
    // triângulo inline à direita do texto de perda, apenas nas linhas de perigo
    const icon=isPerigo?` <span class="rt-icon">⚠</span>`:'';
    h+=`<tr class="${cls}"><td>${p}%${icon}</td><td>${fmtC(saldo)}</td><td>${recPct.toFixed(1)}%</td><td>${tradesNeeded}</td></tr>`;
  }
  h+='</tbody>';
  document.getElementById('recovTable').innerHTML=h;
}

// ── CHART EQUITY ─────────────────────────────────────────────────────────────
function drawEquityChart(id,cols,cor,cap,perigoLim){
  const cv=document.getElementById(id);if(!cv)return;
  const ctx=cv.getContext('2d');
  const W=cv.offsetWidth||320,H=80;
  cv.width=W;cv.height=H;ctx.clearRect(0,0,W,H);
  let all=[];for(const c of cols)all=all.concat(c.map(d=>d.s));
  const mn=Math.min(...all,cap*.05),mx=Math.max(...all,cap*1.05);
  const rng=mx-mn||1,n=cols[0].length;
  const pL=4,pR=4,pT=8,pB=4,w=W-pL-pR,h=H-pT-pB;
  const px=i=>pL+(n>1?(i/(n-1))*w:w/2);
  const py=v=>pT+h-((v-mn)/rng)*h;
  ctx.save();ctx.setLineDash([3,4]);
  // linha capital
  ctx.strokeStyle='rgba(107,125,143,.3)';ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(pL,py(cap));ctx.lineTo(W-pR,py(cap));ctx.stroke();
  // linha zona de perigo
  if(perigoLim>0&&perigoLim<cap){
    ctx.strokeStyle='rgba(248,81,73,.5)';
    ctx.beginPath();ctx.moveTo(pL,py(perigoLim));ctx.lineTo(W-pR,py(perigoLim));ctx.stroke();
  }
  ctx.restore();
  cols.forEach((serie,si)=>{
    const alpha=.15+(si/cols.length)*.75;
    ctx.beginPath();ctx.moveTo(px(0),py(serie[0].s));
    for(let i=1;i<serie.length;i++)ctx.lineTo(px(i),py(serie[i].s));
    ctx.strokeStyle=h2r(cor,alpha);ctx.lineWidth=si===cols.length-1?1.8:1;ctx.stroke();
  });
}

// ── CHART ANALYTICS ──────────────────────────────────────────────────────────
function drawAnalyticsChart(id,serPos,serNeg,serDan,serZer){
  const cv=document.getElementById(id);if(!cv)return;
  const ctx=cv.getContext('2d');
  const W=cv.offsetWidth||200,H=100;
  cv.width=W;cv.height=H;ctx.clearRect(0,0,W,H);
  const n=serPos.length;if(!n)return;
  const tot6=BLOCOS[0].taxas.length;
  const pL=2,pR=2,pT=6,pB=2,w=W-pL-pR,h=H-pT-pB;
  const bw=Math.max(1,Math.floor(w/n)-1);
  for(let i=0;i<n;i++){
    const x=pL+i*(w/n);
    const sP=serPos[i]/tot6,sN=serNeg[i]/tot6,sD=serDan[i]/tot6,sZ=serZer[i]/tot6;
    let y=pT+h;
    const draw=(frac,col)=>{const bh=frac*h;ctx.fillStyle=col;ctx.fillRect(x,y-bh,bw,bh);y-=bh;};
    draw(sP,h2r('#3fb950',.8));draw(sN,h2r('#e3b341',.75));draw(sD,h2r('#f85149',.85));draw(sZ,h2r('#f85149',.85));
  }
  // linha tendência de perigo+zero
  if(n>2){
    const vals=serDan.map((v,i)=>v+serZer[i]);
    ctx.save();ctx.setLineDash([2,3]);ctx.strokeStyle='rgba(248,81,73,.55)';ctx.lineWidth=1;
    ctx.beginPath();
    for(let i=0;i<n;i++){
      const x=pL+i*(w/n)+bw/2;
      const y=pT+h-(vals[i]/tot6)*h;
      i===0?ctx.moveTo(x,y):ctx.lineTo(x,y);
    }
    ctx.stroke();ctx.restore();
  }
}

// ── RENDER BLOCO ─────────────────────────────────────────────────────────────
function renderBloco(bloco,seq,cap,rrr,perigoLim){
  const N=seq.length;
  const cols=bloco.taxas.map(t=>calcCol(cap,rrr,t,seq,perigoLim));
  const fins=cols.map(c=>c[N-1]);
  const zeros  =fins.filter(f=>f.dead||f.s<=0).length;
  const dangers=fins.filter(f=>!f.dead&&f.s>0&&f.s<perigoLim).length;
  const negs   =fins.filter(f=>!f.dead&&f.s>=perigoLim&&f.s<cap).length;
  const pos    =fins.filter(f=>f.s>=cap).length;

  // acumular histórico
  cols.forEach((col,ci)=>{
    const fin=col[N-1];
    if(fin.dead||fin.s<=0)          ACC[bloco.id].zer[ci]++;
    else if(fin.s<perigoLim)         ACC[bloco.id].dan[ci]++;
    else if(fin.s<cap)               ACC[bloco.id].neg[ci]++;
    else                             ACC[bloco.id].pos[ci]++;
  });
  ACC[bloco.id].total++;

  // chips simulação atual — sem Zeradas
  const mkChip=(cls,label,val,color)=>
    `<div class="chip ${cls}"><span class="cl">${label}</span><span class="cv" style="color:${color}">${val}/${cols.length}</span></div>`;
  const chipD  =dangers>0?mkChip('chip-r','Perigo',dangers,'var(--red)'):mkChip('chip-p','Perigo',0,'var(--green)');
  const chipN  =negs   >0?mkChip('chip-n','Negativas',negs,'var(--yellow)'):mkChip('chip-p','Negativas',0,'var(--green)');
  const chipPos=mkChip('chip-p','Positivas',pos,'var(--green)');

  // chips histórico
  const a=ACC[bloco.id],tot=a.total;
  const avgP =(a.pos.reduce((s,v)=>s+v,0)/cols.length/tot*100).toFixed(0);
  const avgN =(a.neg.reduce((s,v)=>s+v,0)/cols.length/tot*100).toFixed(0);
  const avgD =(a.dan.reduce((s,v)=>s+v,0)/cols.length/tot*100).toFixed(0);
  const avgZ =(a.zer.reduce((s,v)=>s+v,0)/cols.length/tot*100).toFixed(0);
  const hchips=tot>1?`<div class="hchips">
    <div class="hchip-label">Histórico acumulado (${tot} sims)</div>
    <div class="chip chip-p" style="flex:1"><span class="cl">✓ Pos</span><span class="cv cg">${avgP}%</span></div>
    <div class="chip chip-n" style="flex:1"><span class="cl">~ Neg</span><span class="cv cy">${avgN}%</span></div>
    <div class="chip chip-r" style="flex:1"><span class="cl">Perigo</span><span class="cv cr">${avgD}%</span></div>
  </div>`:'';

  // tabela
  const ths=bloco.taxas.map(t=>`<th>${fmtP(t)}</th>`).join('');
  let rows='';
  for(let i=0;i<N;i++){
    const sym=seq[i]===1?'▲':'▼',wl=seq[i]===1?'w':'l';
    const tds=cols.map(col=>{
      const{s,dead,danger}=col[i];
      let cls;
      if(dead||s<=0) cls='cz';
      else if(danger) cls='cd';
      else if(s>=cap) cls='ca';
      else            cls='cn';
      return`<td class="${cls}">${dead?'🔴':fmtC(s)}</td>`;
    }).join('');
    rows+=`<tr><td class="tdn">${i+1}</td><td class="tdr ${wl}">${sym}</td>${tds}</tr>`;
  }
  const finTds=cols.map(col=>{
    const v=col[N-1].s,diff=v-cap,pctStr=((diff/cap)*100).toFixed(1);
    // cor do texto na linha Final: verde=acima capital, amarelo=abaixo mas vivo, vermelho=perigo ou zerado
    const color=v<=0?'var(--red)':v<perigoLim?'var(--red)':v>=cap?'var(--green)':'var(--yellow)';
    const badge=v>0&&v<perigoLim?'<span class="rd">PERIGO</span>':'';
    return`<td style="color:${color}">${fmtC(v)}<br><span style="font-size:8px;opacity:.7">${diff>=0?'+':''}${pctStr}%</span>${badge}</td>`;
  }).join('');

  const cid=`chart-b${bloco.id}`;
  return{
    html:`<div class="panel">
      <div class="phdr">
        <div class="ptitle"><span style="color:${bloco.cor}">■</span> ${bloco.nome}</div>
        <span class="pbadge ${bloco.badge}">${bloco.desc}</span>
      </div>
      <div class="pbody">
        <div class="schips">${chipD}${chipN}${chipPos}</div>
        ${hchips}
        <div class="cw">
          <div class="clabel">
            <span>Curva de Capital — ${N} trades</span>
            <div class="clabel-hint">
              <span><span class="cleg" style="background:rgba(107,125,143,.5);border-top:1px dashed rgba(107,125,143,.5)"></span> capital</span>
              <span><span class="cleg" style="background:rgba(248,81,73,.7)"></span> perigo</span>
            </div>
          </div>
          <canvas class="mc" id="${cid}" height="80"></canvas>
        </div>
        <div class="twrap">
          <table class="bt">
            <thead><tr><th class="thn">#</th><th class="thr">Res</th>${ths}</tr></thead>
            <tbody>${rows}<tr class="rf"><td colspan="2" class="rl">Final</td>${finTds}</tr></tbody>
          </table>
        </div>
      </div>
    </div>`,
    cols,stats:{zeros,dangers,negs,pos}
  };
}

// ── ANALYTICS ────────────────────────────────────────────────────────────────
function renderAnalytics(){
  const n=LOG.length;
  if(n<2){
    document.getElementById('analyticsEmpty').style.display='';
    document.getElementById('analyticsPanel').style.display='none';
    return;
  }
  document.getElementById('analyticsEmpty').style.display='none';
  document.getElementById('analyticsPanel').style.display='';

  let totP=0,totN=0,totD=0,totZ=0;
  for(const b of BLOCOS){
    const a=ACC[b.id];
    totP+=a.pos.reduce((s,v)=>s+v,0);totN+=a.neg.reduce((s,v)=>s+v,0);
    totD+=a.dan.reduce((s,v)=>s+v,0);totZ+=a.zer.reduce((s,v)=>s+v,0);
  }
  const tot=totP+totN+totD+totZ||1;

  // Total Sims junto com os outros cards
  document.getElementById('analyticsTotals').innerHTML=`
    <div class="metric mg" style="margin:0"><div class="mlabel">✓ Positivas</div><div class="mval cg">${(totP/tot*100).toFixed(1)}%</div><div class="msub">${totP} de ${tot} cols</div></div>
    <div class="metric my" style="margin:0"><div class="mlabel">~ Negativas</div><div class="mval cy">${(totN/tot*100).toFixed(1)}%</div><div class="msub">${totN} de ${tot}</div></div>
    <div class="metric mr" style="margin:0"><div class="mlabel">Zona de Perigo</div><div class="mval cr">${(totD/tot*100).toFixed(1)}%</div><div class="msub">${totD} de ${tot}</div></div>
    <div class="metric mp" style="margin:0"><div class="mlabel">Total Sims</div><div class="mval cp">${n}</div><div class="msub">simulações rodadas</div></div>`;

  // Painéis por bloco
  const grid=document.getElementById('analyticsGrid');
  grid.innerHTML='';
  for(const b of BLOCOS){
    const a=ACC[b.id];const nt=a.total;
    const serPos=[],serNeg=[],serDan=[],serZer=[];
    for(let i=LOG.length-1;i>=0;i--){
      const s=LOG[i].statsBlocos[b.id-1];
      serPos.push(s.pos);serNeg.push(s.negs);serDan.push(s.dangers);serZer.push(s.zeros);
    }
    const c6=b.taxas.length;
    const aP=(a.pos.reduce((s,v)=>s+v,0)/c6/nt*100).toFixed(1);
    const aN=(a.neg.reduce((s,v)=>s+v,0)/c6/nt*100).toFixed(1);
    const aD=(a.dan.reduce((s,v)=>s+v,0)/c6/nt*100).toFixed(1);
    const aZ=(a.zer.reduce((s,v)=>s+v,0)/c6/nt*100).toFixed(1);
    const cid=`achart-b${b.id}`;
    grid.innerHTML+=`
    <div class="a-panel">
      <div class="a-phdr">
        <div class="a-ptitle"><span style="color:${b.cor}">■</span>${b.nome}</div>
      </div>
      <div class="a-pbody">
        <canvas class="ac" id="${cid}" height="100"></canvas>
        <div class="stackbar">
          <div class="sb-pos" style="width:${aP}%"></div>
          <div class="sb-neg" style="width:${aN}%"></div>
          <div class="sb-dan" style="width:${aD}%"></div>
        </div>
        <div class="stackbar-legend">
          <span><span class="sl-dot" style="background:var(--green)"></span>Pos ${aP}%</span>
          <span><span class="sl-dot" style="background:var(--yellow)"></span>Neg ${aN}%</span>
          <span><span class="sl-dot" style="background:var(--red)"></span>Perigo ${aD}%</span>
        </div>
        <div class="a-stats">
          <div class="a-stat"><div class="asl">Menor risco</div><div class="asv cb">${fmtP(b.taxas[0])}</div></div>
          <div class="a-stat"><div class="asl">Perigo médio</div><div class="asv cr">${aD}%</div></div>
          <div class="a-stat"><div class="asl">Maior risco</div><div class="asv cy">${fmtP(b.taxas[b.taxas.length-1])}</div></div>
        </div>
      </div>
    </div>`;
    requestAnimationFrame(()=>drawAnalyticsChart(cid,serPos,serNeg,serDan,serZer));
  }
}

// ── SIMULAR ───────────────────────────────────────────────────────────────────
function fmSimular(){
  const cap=parseFloat(document.getElementById('fm-capital').value)||1000;
  const N=parseInt(document.getElementById('nTrades').value)||20;
  const rrr=parseFloat(document.getElementById('rrr').value)||1;
  const wr=parseFloat(document.getElementById('winRate').value)/100;
  const lr=parseFloat(document.getElementById('lossRate').value)/100;
  const pp=parseFloat(document.getElementById('perigoPct').value)||20;
  const perigoLim=cap*(pp/100);

  if(Math.abs((wr+lr)-1)>.005){document.getElementById('warnBox').classList.add('show');return;}
  document.getElementById('warnBox').classList.remove('show');

  // atualizar métricas
  document.getElementById('m-cap').textContent=cap>=1000?'$'+(cap/1000).toFixed(1)+'k':'$'+cap;
  document.getElementById('m-wr').textContent=(wr*100).toFixed(0)+'%';
  document.getElementById('m-wr-sub').textContent='RRR 1:'+rrr.toFixed(2);
  document.getElementById('m-trades').textContent=N;
  document.getElementById('m-perigo').textContent=pp+'%';
  document.getElementById('m-perigo-sub').textContent='saldo < '+fmtC(perigoLim);
  document.getElementById('m-sims').textContent=LOG.length+1;
  atualizarTopbar();atualizarTabelaRec();

  const seq=gerarSeq(wr,N);
  const grid=document.getElementById('blocosGrid');
  grid.innerHTML='';
  const all=[];
  for(const b of BLOCOS){
    const{html,cols,stats}=renderBloco(b,seq,cap,rrr,perigoLim);
    grid.innerHTML+=html;
    all.push({bloco:b,cols,stats});
  }
  requestAnimationFrame(()=>{
    for(const{bloco,cols}of all) drawEquityChart(`chart-b${bloco.id}`,cols,bloco.cor,cap,perigoLim);
  });

  // LOG
  const hora=new Date().toLocaleTimeString('pt-BR',{hour12:false});
  const statsBlocos=all.map(d=>d.stats);
  const blocoRes=all.map(({bloco,stats})=>{
    const hasPerigo=stats.zeros>0||stats.dangers>0;
    const allPos=stats.pos===bloco.taxas.length;
    const tag=stats.zeros>0?'ltn':stats.dangers>0?'lto':allPos?'ltp':'ltm';
    return`<span class="ltag ${tag}">B${bloco.id}: ${stats.pos}✓ ${stats.negs}~ ${stats.dangers}⬛ ${stats.zeros}🔴</span>`;
  }).join(' ');
  const totRisco=all.reduce((a,d)=>a+d.stats.zeros+d.stats.dangers,0);
  const totC=all.reduce((a,d)=>a+d.bloco.taxas.length,0);
  const st=totRisco===0?`<span class="ltag ltp">sem riscos</span>`:totRisco>=totC/2?`<span class="ltag ltn">${totRisco} riscos</span>`:`<span class="ltag ltm">${totRisco} riscos</span>`;

  LOG.unshift({hora,cap,N,wr,rrr,pp,blocoRes,st,statsBlocos,
    raw:{cap,N,wr:(wr*100).toFixed(0),rrr,pp,blocos:statsBlocos}});
  renderLog();
  renderAnalytics();
  document.getElementById('m-sims').textContent=LOG.length;
}

// ── LOG ───────────────────────────────────────────────────────────────────────
function renderLog(){
  const cnt=LOG.length;
  document.getElementById('logcnt').textContent=`${cnt} registro${cnt!==1?'s':''}`;
  const empty=document.getElementById('logempty'),table=document.getElementById('logtable'),tbody=document.getElementById('logtbody');
  if(!cnt){empty.style.display='block';table.style.display='none';return;}
  empty.style.display='none';table.style.display='table';
  tbody.innerHTML=LOG.map((e,i)=>`<tr>
    <td style="color:var(--dim)">${LOG.length-i}</td>
    <td style="color:var(--muted)">${e.hora}</td>
    <td style="color:var(--blue)">${e.N}</td>
    <td>$${e.cap.toLocaleString('pt-BR')}</td>
    <td style="color:var(--green)">${(e.wr*100).toFixed(0)}%</td>
    <td style="color:var(--yellow)">1:${e.rrr.toFixed(2)}</td>
    <td style="color:var(--orange)">&lt;${e.pp}%</td>
    <td>${e.blocoRes}</td>
    <td>${e.st}</td>
  </tr>`).join('');
}

function toggleLog(){
  logOpen=!logOpen;
  document.getElementById('logscroll').style.display=logOpen?'':'none';
  document.getElementById('logchev').textContent=logOpen?'▼':'▶';
}
function clearLog(){
  LOG.length=0;
  for(const b of BLOCOS) ACC[b.id]={pos:new Array(6).fill(0),neg:new Array(6).fill(0),dan:new Array(6).fill(0),zer:new Array(6).fill(0),total:0};
  document.getElementById('m-sims').textContent=0;
  renderLog();renderAnalytics();
}
function exportLog(){
  if(!LOG.length)return;
  const hdr='#,Hora,Trades,Capital,WR%,RRR,Perigo%,B1_pos,B1_neg,B1_perigo,B1_zero,B2_pos,B2_neg,B2_perigo,B2_zero,B3_pos,B3_neg,B3_perigo,B3_zero,B4_pos,B4_neg,B4_perigo,B4_zero';
  const rows=LOG.map((e,i)=>{
    const b=e.raw.blocos;
    return[LOG.length-i,e.hora,e.N,e.cap,e.raw.wr,e.rrr,e.pp,
      b[0].pos,b[0].negs,b[0].dangers,b[0].zeros,
      b[1].pos,b[1].negs,b[1].dangers,b[1].zeros,
      b[2].pos,b[2].negs,b[2].dangers,b[2].zeros,
      b[3].pos,b[3].negs,b[3].dangers,b[3].zeros,
    ].join(',');
  });
  const csv=[hdr,...rows].join('\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
  a.download='ferramentas_mentais_historico.csv';
  document.body.appendChild(a);a.click();document.body.removeChild(a);
}

// ── UTILS ─────────────────────────────────────────────────────────────────────
function syncLoss(){const w=parseFloat(document.getElementById('winRate').value)||0;document.getElementById('lossRate').value=+(100-w).toFixed(1);}
function syncWin(){const l=parseFloat(document.getElementById('lossRate').value)||0;document.getElementById('winRate').value=+(100-l).toFixed(1);}
function setN(v){document.getElementById('nTrades').value=v;atualizarTopbar();}
function setRP(v){document.getElementById('perigoPct').value=v;atualizarTopbar();atualizarTabelaRec();}
function atualizarTopbar(){
  const n=parseInt(document.getElementById('nTrades').value)||20;
  const pp=parseFloat(document.getElementById('perigoPct').value)||20;
  document.getElementById('tinfo').textContent=`${n} trades · 4 blocos · perigo <${pp}%`;
}

shAddLoad(()=>{atualizarTabelaRec();fmSimular();});

// ── TOOLTIP MANAGER (position:fixed no body, escapa qualquer stacking context) ──
(function(){
  const fl=document.createElement('div');
  fl.className='tip-float';
  document.body.appendChild(fl);
  let tid=null;

  function show(el){
    const box=el.querySelector('.tip-box');
    if(!box)return;
    fl.innerHTML=box.innerHTML;
    fl.classList.add('visible');
    reposition(el);
  }
  function hide(){
    fl.classList.remove('visible');
  }
  function reposition(el){
    const GAP=8;
    const r=el.getBoundingClientRect();
    const fw=fl.offsetWidth||240;
    const fh=fl.offsetHeight||120;
    let top=r.top-fh-GAP;
    let left=r.left+r.width/2-fw/2;
    // se sai pelo topo, coloca abaixo
    if(top<4){top=r.bottom+GAP;}
    // clamp horizontal
    left=Math.max(4,Math.min(left,window.innerWidth-fw-4));
    fl.style.top=top+'px';
    fl.style.left=left+'px';
  }

  document.addEventListener('mouseover',function(e){
    const tip=e.target.closest('.tip');
    if(tip){clearTimeout(tid);show(tip);}
  });
  document.addEventListener('mouseout',function(e){
    const tip=e.target.closest('.tip');
    if(tip){tid=setTimeout(hide,80);}
  });
})();



function shCall(fn, name) {
  if (typeof fn !== 'function') return;
  shSafe(() => fn(), name || fn.name || 'legacy fn');
}
function shInitLegacyModule(moduleKey) {
  const cotEl = document.getElementById('hubCot');
  const cot = parseFloat(cotEl && cotEl.value) || 5.80;
  const groups = {
    propfirm: [() => pfSetCot(cot), calcSimulador, calcMulti, calcPropFirm, calcGrandes, calc2Fases, calc1Fase, calcInstant, calcRRR],
    plano: [() => ptSetCot(cot), calcCiclos, calcParciais, calcBR, calcMetas, calcRecov, calcLosses, calcDD, renderPlanilha, runSim, () => ['sp','nq','cl','wd','wi'].forEach(k => calcDT(k)), () => ['sp','nq','cl','wd','wi'].forEach(k => calcDTVol(k)), calcAcoesFull],
    tradesim: [tsRunAll],
    mental: [atualizarTabelaRec, atualizarTopbar],
  };
  (groups[moduleKey] || groups.propfirm).forEach((fn, idx) => shCall(fn, moduleKey + ':' + idx));
  requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
}
window.sh_legacyInit = (moduleKey) => shSafe(() => shInitLegacyModule(moduleKey), 'legacyInit');

window.sh_pfTab = (...args) => shSafe(() => pfTab(...args), 'pfTab');
window.sh_calcSimulador = (...args) => shSafe(() => calcSimulador(...args), 'calcSimulador');
window.sh_calcMulti = (...args) => shSafe(() => calcMulti(...args), 'calcMulti');
window.sh_calcPropFirm = (...args) => shSafe(() => calcPropFirm(...args), 'calcPropFirm');
window.sh_calcGrandes = (...args) => shSafe(() => calcGrandes(...args), 'calcGrandes');
window.sh_calc2Fases = (...args) => shSafe(() => calc2Fases(...args), 'calc2Fases');
window.sh_importFase = (...args) => shSafe(() => importFase(...args), 'importFase');
window.sh_exportFase = (...args) => shSafe(() => exportFase(...args), 'exportFase');
window.sh_calc1Fase = (...args) => shSafe(() => calc1Fase(...args), 'calc1Fase');
window.sh_calcInstant = (...args) => shSafe(() => calcInstant(...args), 'calcInstant');
window.sh_calcRRR = (...args) => shSafe(() => calcRRR(...args), 'calcRRR');
window.sh_ptTab = (...args) => shSafe(() => ptTab(...args), 'ptTab');
window.sh_addCiclo = (...args) => shSafe(() => addCiclo(...args), 'addCiclo');
window.sh_calcCiclos = (...args) => shSafe(() => calcCiclos(...args), 'calcCiclos');
window.sh_calcParciais = (...args) => shSafe(() => calcParciais(...args), 'calcParciais');
window.sh_calcBR = (...args) => shSafe(() => calcBR(...args), 'calcBR');
window.sh_calcMetas = (...args) => shSafe(() => calcMetas(...args), 'calcMetas');
window.sh_calcRecov = (...args) => shSafe(() => calcRecov(...args), 'calcRecov');
window.sh_calcLosses = (...args) => shSafe(() => calcLosses(...args), 'calcLosses');
window.sh_calcDD = (...args) => shSafe(() => calcDD(...args), 'calcDD');
window.sh_clearDDHist = (...args) => shSafe(() => clearDDHist(...args), 'clearDDHist');
window.sh_calcDDModo = (...args) => shSafe(() => calcDDModo(...args), 'calcDDModo');
window.sh_calcDDFromPct = (...args) => shSafe(() => calcDDFromPct(...args), 'calcDDFromPct');
window.sh_calcDDFromUSD = (...args) => shSafe(() => calcDDFromUSD(...args), 'calcDDFromUSD');
window.sh_renderPlanilha = (...args) => shSafe(() => renderPlanilha(...args), 'renderPlanilha');
window.sh_runSim = (...args) => shSafe(() => runSim(...args), 'runSim');
window.sh_calcDT = (...args) => shSafe(() => calcDT(...args), 'calcDT');
window.sh_calcDTVol = (...args) => shSafe(() => calcDTVol(...args), 'calcDTVol');
window.sh_calcAcoesFull = (...args) => shSafe(() => calcAcoesFull(...args), 'calcAcoesFull');
window.sh_calcAcoes = (...args) => shSafe(() => calcAcoes(...args), 'calcAcoes');
window.sh_calcGerRisco = (...args) => shSafe(() => calcGerRisco(...args), 'calcGerRisco');
window.sh_tsRunAll = (...args) => shSafe(() => tsRunAll(...args), 'tsRunAll');
window.sh_syncRange = (...args) => shSafe(() => syncRange(...args), 'syncRange');
window.sh_syncInput = (...args) => shSafe(() => syncInput(...args), 'syncInput');
window.sh_tsTab = (...args) => shSafe(() => tsTab(...args), 'tsTab');
window.sh_buildIntraday = (...args) => shSafe(() => buildIntraday(...args), 'buildIntraday');
window.sh_fmSimular = (...args) => shSafe(() => fmSimular(...args), 'fmSimular');
window.sh_atualizarTabelaRec = (...args) => shSafe(() => atualizarTabelaRec(...args), 'atualizarTabelaRec');
window.sh_atualizarTopbar = (...args) => shSafe(() => atualizarTopbar(...args), 'atualizarTopbar');
window.sh_setN = (...args) => shSafe(() => setN(...args), 'setN');
window.sh_syncLoss = (...args) => shSafe(() => syncLoss(...args), 'syncLoss');
window.sh_syncWin = (...args) => shSafe(() => syncWin(...args), 'syncWin');
window.sh_setRP = (...args) => shSafe(() => setRP(...args), 'setRP');
window.sh_toggleLog = (...args) => shSafe(() => toggleLog(...args), 'toggleLog');
window.sh_exportLog = (...args) => shSafe(() => exportLog(...args), 'exportLog');
window.sh_clearLog = (...args) => shSafe(() => clearLog(...args), 'clearLog');
window.sh_hubSwitch = (...args) => shSafe(() => hubSwitch(...args), 'hubSwitch');
window.sh_hubSetCot = (...args) => shSafe(() => hubSetCot(...args), 'hubSetCot');
})();
