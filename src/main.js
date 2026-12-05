import OBR from "@owlbear-rodeo/sdk";
import "./style.css";

const CHANNEL = "com.xiaoxiong.dnd55-dice/rolls";
const STORE_KEY = "xiaoxiong-dnd55-presets";
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let mode = "normal";
let visibility = "public";
let ready = false;
let presets = loadPresets();
let history = [];

function loadPresets() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY) || "[]"); } catch { return []; }
}
function savePresets() { localStorage.setItem(STORE_KEY, JSON.stringify(presets)); }

// Small, non-eval dice formula parser: supports 2d6+3, d20-1, 2d8+1d4+4 and parentheses-free +/- terms.
function parseFormula(input, critical = false) {
  const s = input.toLowerCase().replace(/\s+/g, "");
  if (!s || s.length > 100) throw new Error("請輸入有效公式（最多 100 個字元）");
  const tokens = s.match(/[+-]?[^+-]+/g);
  if (!tokens) throw new Error("公式格式錯誤");
  let total = 0, dice = [], detail = [], diceCount = 0;
  for (const raw of tokens) {
    const sign = raw[0] === "-" ? -1 : 1;
    const term = /^[+-]/.test(raw) ? raw.slice(1) : raw;
    const dm = term.match(/^(\d*)d(\d+)$/);
    if (dm) {
      let count = Number(dm[1] || 1), sides = Number(dm[2]);
      if (!Number.isInteger(count) || count < 1 || count > 100 || !Number.isInteger(sides) || sides < 2 || sides > 1000)
        throw new Error("骰子數量需為 1–100，面數需為 2–1000");
      if (critical) count *= 2;
      diceCount += count;
      if (diceCount > 200) throw new Error("單次擲骰最多 200 顆骰子");
      const rolls = Array.from({length: count}, () => 1 + Math.floor(Math.random() * sides));
      const subtotal = rolls.reduce((a,b) => a+b, 0) * sign;
      total += subtotal;
      dice.push(...rolls.map(v => ({value:v, sides, sign})));
      detail.push(`${sign < 0 ? "−" : "+"}${count}d${sides} [${rolls.join(", ")}]`);
    } else if (/^\d+$/.test(term)) {
      const n = Number(term);
      if (n > 100000) throw new Error("固定加值過大");
      total += sign * n;
      detail.push(`${sign < 0 ? "−" : "+"}${n}`);
    } else throw new Error(`無法辨識公式項目：${term}`);
  }
  return { total, dice, detail: detail.join(" "), formula: input, critical };
}

function rollD20() {
  const a = 1 + Math.floor(Math.random() * 20);
  const bonusText = $("#bonus").value.trim() || "0";
  const bonus = parseFormula(bonusText);
  if (mode === "normal") return { ...bonus, total: a + bonus.total, d20:[a], kept:a, d20Mode:mode, formula:`1d20${bonusText === "0" ? "" : "+"+bonusText}` };
  const b = 1 + Math.floor(Math.random() * 20);
  const kept = mode === "advantage" ? Math.max(a,b) : Math.min(a,b);
  return { ...bonus, total: kept + bonus.total, d20:[a,b], kept, d20Mode:mode, formula:`${mode === "advantage" ? "優勢" : "劣勢"} 2d20${bonusText === "0" ? "" : "+"+bonusText}` };
}
function displayResult(result, who = "你", remote = false) {
  const critText = result.critical ? " · 爆擊（骰子數量加倍）" : "";
  const d20Text = result.d20 ? `D20：${result.d20.join(" / ")}${result.d20.length > 1 ? `（採用 ${result.kept}）` : ""}` : "";
  const html = `<article class="result ${remote ? "remote" : ""}">
    <div class="result-top"><b>${esc(who)}</b><span>${remote ? "房間擲骰" : "擲骰結果"}</span></div>
    <div class="total">${result.total}</div>
    <div class="muted">${esc(result.formula || "")}${esc(critText)}</div>
    ${d20Text ? `<div class="detail">${esc(d20Text)}</div>` : ""}
    <div class="detail">${esc(result.detail || "無額外骰子")}</div>
  </article>`;
  $("#results").insertAdjacentHTML("afterbegin", html);
  while ($("#results").children.length > 12) $("#results").lastElementChild.remove();
}
function announce(result) {
  displayResult(result);
  if (visibility === "public" && ready) {
    OBR.broadcast.sendMessage(CHANNEL, {
      type:"roll", name:"房間玩家", total:result.total, formula:result.formula,
      detail:result.detail, d20:result.d20 || null, kept:result.kept ?? null,
      critical:!!result.critical, at:Date.now()
    }, {destination:"REMOTE"}).catch(console.error);
  }
}
function doRoll() {
  try {
    const formula = $("#formula").value.trim();
    let result;
    if (formula) {
      result = parseFormula(formula, $("#critical").checked);
    } else {
      result = rollD20();
    }
    announce(result);
  } catch (e) { showError(e.message); }
}
function showError(message) {
  const el = $("#error"); el.textContent = message; el.hidden = false;
  setTimeout(() => el.hidden = true, 3500);
}
function renderPresets() {
  $("#presets").innerHTML = presets.length ? presets.map((p,i)=>`
    <div class="preset">
      <button class="preset-roll" data-roll="${i}"><b>${esc(p.name)}</b><small>${esc(p.formula)}</small></button>
      <button class="mini" data-edit="${i}" aria-label="編輯">✎</button>
      <button class="mini danger" data-delete="${i}" aria-label="刪除">×</button>
    </div>`).join("") : `<p class="empty">尚未建立自訂公式</p>`;
}
function savePreset() {
  const name = $("#presetName").value.trim(), formula = $("#presetFormula").value.trim();
  if (!name || !formula) return showError("請填寫名稱與公式");
  try { parseFormula(formula); } catch(e) { return showError(e.message); }
  const index = Number($("#editingIndex").value);
  if (Number.isInteger(index) && index >= 0) presets[index] = {name,formula};
  else presets.push({name,formula});
  localStorage.setItem(STORE_KEY, JSON.stringify(presets));
  $("#presetName").value = ""; $("#presetFormula").value = ""; $("#editingIndex").value = "";
  $("#savePreset").textContent = "新增項目";
  renderPresets();
}
function init() {
  $("#app").innerHTML = `
  <main class="shell">
    <header><div class="sigil">✦</div><div><div class="eyebrow">OWLBEAR RODEO · D&D 5.5E</div><h1>梟雄骰子</h1><p>命運由骰子決定</p></div></header>
    <section class="panel">
      <div class="section-title"><span>基礎骰子</span><i>SELECT DICE</i></div>
      <div class="dice-grid">
        ${["D4","D6","D8","D10","D12","D20","D100"].map(d=>`<button class="die" data-die="${d}">${d}</button>`).join("")}
      </div>
      <div class="section-title"><span>D20 檢定模式</span><i>CHECK MODE</i></div>
      <div class="segmented">
        <button data-mode="normal" class="active">一般</button>
        <button data-mode="advantage">優勢</button>
        <button data-mode="disadvantage">劣勢</button>
      </div>
      <label class="field-label" for="bonus">檢定加值</label>
      <input id="bonus" value="0" placeholder="例如：5 或 1d4+2" />
      <div class="section-title"><span>自訂擲骰公式</span><i>CUSTOM FORMULA</i></div>
      <div class="formula-row"><input id="formula" placeholder="例如：2d6+3（留空則擲 D20）" /><label class="check"><input id="critical" type="checkbox" /> 爆擊</label></div>
      <p class="hint">手動爆擊會將公式中的所有骰子數量加倍，固定加值只計算一次。</p>
      <div class="controls">
        <label class="visibility"><span>結果</span><select id="visibility"><option value="public">公開給房間</option><option value="private">私人（僅自己）</option></select></label>
        <button id="roll" class="roll">擲骰！</button>
      </div>
      <p id="error" class="error" hidden></p>
    </section>
    <section class="panel">
      <div class="section-title"><span>我的公式收藏</span><i>MY PRESETS</i></div>
      <div class="preset-form">
        <input id="presetName" placeholder="項目名稱，例如：長劍傷害" />
        <input id="presetFormula" placeholder="公式，例如：1d8+4" />
        <input id="editingIndex" type="hidden" />
        <button id="savePreset" class="save">新增項目</button>
      </div>
      <div id="presets"></div>
    </section>
    <section class="panel">
      <div class="section-title"><span>擲骰紀錄</span><i>ROLL HISTORY</i></div>
      <div id="results"><p class="empty">尚未擲骰，等待命運降臨……</p></div>
    </section>
    <footer>梟雄骰子 · 繁體中文 · D&D 5.5E</footer>
  </main>`;
  renderPresets();
  $("#roll").addEventListener("click", doRoll);
  $("#visibility").addEventListener("change", e => visibility = e.target.value);
  document.querySelectorAll("[data-mode]").forEach(b=>b.addEventListener("click",()=>{
    mode=b.dataset.mode;
    document.querySelectorAll("[data-mode]").forEach(x=>x.classList.toggle("active",x===b));
  }));
  document.querySelectorAll("[data-die]").forEach(b=>b.addEventListener("click",()=>{
    $("#formula").value = ($("#formula").value ? $("#formula").value+"+" : "") + "1"+b.dataset.die.toLowerCase();
  }));
  $("#savePreset").addEventListener("click",savePreset);
  $("#presets").addEventListener("click",e=>{
    const roll=e.target.closest("[data-roll]"), edit=e.target.closest("[data-edit]"), del=e.target.closest("[data-delete]");
    if(roll){ $("#formula").value=presets[Number(roll.dataset.roll)].formula; $("#critical").checked=false; doRoll(); }
    if(edit){ const i=Number(edit.dataset.edit), p=presets[i]; $("#presetName").value=p.name; $("#presetFormula").value=p.formula; $("#editingIndex").value=i; $("#savePreset").textContent="儲存修改"; }
    if(del){ presets.splice(Number(del.dataset.delete),1); localStorage.setItem(STORE_KEY,JSON.stringify(presets)); renderPresets(); }
  });
}
init();

OBR.onReady(async () => {
  ready = true;
  try {
    OBR.broadcast.onMessage(CHANNEL, event => {
      const d = event.data;
      if (!d || d.type !== "roll") return;
      displayResult({total:d.total,formula:d.formula,detail:d.detail,d20:d.d20,kept:d.kept,critical:d.critical}, d.name || "房間玩家", true);
    });
  } catch (e) { console.warn("Broadcast 初始化失敗", e); }
});
