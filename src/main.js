
import OBR from "@owlbear-rodeo/sdk";
import "./style.css";

const CHANNEL = "com.xiaoxiong.dnd55-dice/rolls";
const STORE_KEY = "xiaoxiong-dnd55-presets";
const ATTACK_STORE_KEY = "xiaoxiong-dnd55-attack-presets";
const ABILITY_STORE_KEY = "xiaoxiong-dnd55-ability-modifiers";
const $ = (s) => document.querySelector(s);

let mode = "normal";
let generalMode = "normal";
let visibility = "public";
let ready = false;
let presets = loadPresets();
let attackPresets = loadAttackPresets();
let playerName = "玩家";
let lastAttackRoll = null;
let pendingDamageBonus = 0;
let pendingCritical = false;

const ABILITY_KEYS = [
  "strength",
  "dexterity",
  "constitution",
  "intelligence",
  "wisdom",
  "charisma"
];

const ABILITY_LABELS = {
  strength: "力量",
  dexterity: "敏捷",
  constitution: "體質",
  intelligence: "智力",
  wisdom: "感知",
  charisma: "魅力"
};

const SKILL_ABILITY = {
  athletics: "strength",
  acrobatics: "dexterity",
  sleight: "dexterity",
  stealth: "dexterity",
  arcana: "intelligence",
  history: "intelligence",
  investigation: "intelligence",
  nature: "intelligence",
  religion: "intelligence",
  animal: "wisdom",
  insight: "wisdom",
  medicine: "wisdom",
  perception: "wisdom",
  survival: "wisdom",
  deception: "charisma",
  intimidation: "charisma",
  performance: "charisma",
  persuasion: "charisma"
};

function loadAbilityModifiers() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(ABILITY_STORE_KEY) || "{}"
    );

    return Object.fromEntries(
      ABILITY_KEYS.map(key => [
        key,
        Number.isFinite(Number(saved[key]))
          ? Number(saved[key])
          : 0
      ])
    );
  } catch {
    return Object.fromEntries(
      ABILITY_KEYS.map(key => [key, 0])
    );
  }
}

let abilityModifiers = loadAbilityModifiers();

function loadPresets() {
  try {
    return JSON.parse(
      localStorage.getItem(STORE_KEY) || "[]"
    );
  } catch {
    return [];
  }
}

function loadAttackPresets() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(ATTACK_STORE_KEY) || "[]"
    );

    if (!Array.isArray(saved)) return [];

    let changed = false;

    const result = saved.map(p => {
      const name = String(p?.name || "");
      let formula = String(p?.formula ?? "").trim();

      if (!formula || formula === "0") {
        const match = name.match(/([+-]\s*\d+)\s*$/);

        if (match) {
          formula = match[1].replace(/\s/g, "");
          changed = true;
        }
      }

      return {
        name,
        formula: formula || "0"
      };
    });

    if (changed) {
      localStorage.setItem(
        ATTACK_STORE_KEY,
        JSON.stringify(result)
      );
    }

    return result;
  } catch {
    return [];
  }
}

function parseFormula(input, critical = false) {
  const s = String(input || "")
    .toLowerCase()
    .replace(/\s+/g, "");

  if (!s || s.length > 100) {
    throw new Error("請輸入有效公式（最多 100 個字元）");
  }

  if (!/^[+-]?(?:\d*d\d+|\d+)(?:[+-](?:\d*d\d+|\d+))*$/.test(s)) {
    throw new Error("公式格式錯誤，請檢查多餘的 + 或 -");
  }

  const tokens = s.match(/[+-]?[^+-]+/g);

  if (!tokens) {
    throw new Error("公式格式錯誤");
  }

  let total = 0;
  let dice = [];
  let detail = [];
  let diceCount = 0;

  for (const raw of tokens) {
    const sign = raw[0] === "-" ? -1 : 1;
    const term = /^[+-]/.test(raw)
      ? raw.slice(1)
      : raw;

    const dm = term.match(/^(\d*)d(\d+)$/);

    if (dm) {
      let count = Number(dm[1] || 1);
      const sides = Number(dm[2]);

      if (
        !Number.isInteger(count) ||
        count < 1 ||
        count > 100 ||
        !Number.isInteger(sides) ||
        sides < 2 ||
        sides > 1000
      ) {
        throw new Error(
          "骰子數量需為 1–100，面數需為 2–1000"
        );
      }

      if (critical) count *= 2;

      diceCount += count;

      if (diceCount > 200) {
        throw new Error("單次擲骰最多 200 顆骰子");
      }

      const rolls = Array.from(
        { length: count },
        () => 1 + Math.floor(Math.random() * sides)
      );

      total += rolls.reduce((a, b) => a + b, 0) * sign;

      dice.push(
        ...rolls.map(value => ({
          value,
          sides,
          sign
        }))
      );

      detail.push(
        `${sign < 0 ? "−" : "+"}${count}d${sides} [${rolls.join(", ")}]`
      );

    } else if (/^\d+$/.test(term)) {
      const n = Number(term);

      if (n > 100000) {
        throw new Error("固定加值過大");
      }

      total += sign * n;

      detail.push(
        `${sign < 0 ? "−" : "+"}${n}`
      );

    } else {
      throw new Error(`無法辨識公式項目：${term}`);
    }
  }

  return {
    total,
    dice,
    detail: detail.join(" "),
    formula: input,
    critical
  };
}

function rollD20() {
  const bonusText = $("#bonus").value.trim() || "0";
  const bonus = parseFormula(bonusText);

  const rolls = [
    1 + Math.floor(Math.random() * 20)
  ];

  if (mode !== "normal") {
    rolls.push(
      1 + Math.floor(Math.random() * 20)
    );
  }

  const kept = mode === "advantage"
    ? Math.max(...rolls)
    : mode === "disadvantage"
      ? Math.min(...rolls)
      : rolls[0];

  const threshold = Number($("#critRange").value);

  return {
    ...bonus,
    total: kept + bonus.total,
    d20: rolls,
    kept,
    d20Mode: mode,
    criticalHit: kept >= threshold && kept !== 1,
    naturalOne: kept === 1,
    formula:
      `${mode === "advantage" ? "優勢 " : mode === "disadvantage" ? "劣勢 " : ""}` +
      `${rolls.length}d20` +
      `${bonusText === "0" ? "" : "+" + bonusText}`
  };
}

function showError(message) {
  const el = $("#error");

  el.textContent = message;
  el.hidden = false;

  clearTimeout(showError.timer);

  showError.timer = setTimeout(() => {
    el.hidden = true;
  }, 3500);
}

function displayResult(result, who = "你", remote = false) {
  const critText = result.critical
    ? " · 爆擊（傷害骰加倍）"
    : "";

  let d20Text = "";

  if (result.d20) {
    const rolls = result.d20.map(value => {
      const chosen =
        value === result.kept &&
        (
          result.d20Mode === "normal" ||
          (
            result.d20Mode === "advantage" &&
            value === Math.max(...result.d20)
          ) ||
          (
            result.d20Mode === "disadvantage" &&
            value === Math.min(...result.d20)
          )
        );

      return `${value}${chosen ? " ✓採用" : ""}`;
    }).join(" / ");

    d20Text =
      `D20：${rolls}（最終採用 ${result.kept}）`;
  }

  const status = result.generalCheck && result.naturalOne
    ? `<div class="result-tag fail">大失敗！</div>`
    : result.generalCheck && result.criticalHit
      ? `<div class="result-tag crit">大成功！</div>`
      : result.naturalOne
        ? `<div class="result-tag fail">大失敗！</div>`
        : result.criticalHit
          ? `<div class="result-tag crit">爆擊！</div>`
          : "";

  const resultClass = result.naturalOne
    ? " fail-result"
    : result.criticalHit
      ? " critical-result"
      : "";

  const html = `
    <article class="result ${remote ? "remote" : ""}${resultClass}">
      <div class="result-top">
        <b>${escapeHtml(who)}</b>
        <span>${remote ? "房間擲骰" : "擲骰結果"}</span>
      </div>
      <div class="total">${result.total}</div>
      ${status}
      <div class="muted">
        ${escapeHtml(result.formula || "")}
        ${escapeHtml(critText)}
      </div>
      ${d20Text ? `<div class="detail">${escapeHtml(d20Text)}</div>` : ""}
      <div class="detail">
        ${escapeHtml(result.detail || "無額外骰子")}
      </div>
    </article>
  `;

  $("#results").insertAdjacentHTML("afterbegin", html);

  while ($("#results").children.length > 12) {
    $("#results").lastElementChild.remove();
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function announce(result) {
  displayResult(result, playerName);

  if (visibility === "public" && ready) {
    OBR.broadcast.sendMessage(CHANNEL, {
      type: "roll",
      name: playerName,
      total: result.total,
      formula: result.formula,
      detail: result.detail,
      d20: result.d20 || null,
      kept: result.kept ?? null,
      d20Mode: result.d20Mode || null,
      critical: !!result.critical,
      criticalHit: !!result.criticalHit,
      naturalOne: !!result.naturalOne,
      generalCheck: !!result.generalCheck,
      at: Date.now()
    }, {
      destination: "REMOTE"
    }).catch(console.error);
  }
}

/* =========================
   一般檢定
   ========================= */

function doGeneralRoll() {
  try {
    const type = $("#generalType").value;
    const selected = $("#generalAbility").selectedOptions[0];
    const selectedKey = $("#generalAbility").value;

    const label = selected
      ? selected.textContent
      : "一般檢定";

    const abilityKey = ABILITY_KEYS.includes(selectedKey)
      ? selectedKey
      : SKILL_ABILITY[selectedKey];

    if (!abilityKey) {
      throw new Error("找不到這項檢定對應的屬性");
    }

    const abilityMod = abilityModifiers[abilityKey] || 0;
    const proficiencyBonus = Number($("#generalPB").value);
    const useProficiency = $("#generalProficiency").checked;
    const useExpertise = type === "skill" && $("#generalExpertise").checked;
    const bonusText = $("#generalBonus").value.trim() || "0";

    if (
      !Number.isFinite(proficiencyBonus) ||
      proficiencyBonus < 0
    ) {
      throw new Error("熟練加值請輸入有效的非負數字");
    }

    const extra = parseFormula(bonusText);

    const rolls = [
      1 + Math.floor(Math.random() * 20)
    ];

    if (generalMode !== "normal") {
      rolls.push(
        1 + Math.floor(Math.random() * 20)
      );
    }

    const kept = generalMode === "advantage"
      ? Math.max(...rolls)
      : generalMode === "disadvantage"
        ? Math.min(...rolls)
        : rolls[0];

    const proficiency = useExpertise
      ? proficiencyBonus * 2
      : useProficiency
        ? proficiencyBonus
        : 0;

    const typeLabel = type === "ability"
      ? "屬性檢定"
      : type === "save"
        ? "豁免檢定"
        : "技能檢定";

    const modeLabel = generalMode === "advantage"
      ? "優勢"
      : generalMode === "disadvantage"
        ? "劣勢"
        : "一般";

    announce({
      total:
        kept +
        abilityMod +
        proficiency +
        extra.total,

      d20: rolls,
      kept,
      d20Mode: generalMode,
      critical: false,
      criticalHit: kept === 20,
      naturalOne: kept === 1,
      generalCheck: true,

      formula:
        `${typeLabel}｜${label}（${ABILITY_LABELS[abilityKey]}）｜${modeLabel}`,

      detail:
        `${ABILITY_LABELS[abilityKey]}調整值 ${abilityMod >= 0 ? "+" : ""}${abilityMod}` +
        ` · ${useExpertise ? "專精" : useProficiency ? "熟練" : "未熟練"} ${proficiency > 0 ? "+" : ""}${proficiency}` +
        ` · 額外加值 ${bonusText}（${extra.detail}）`
    });

  } catch (e) {
    showError(e.message);
  }
}

function updateGeneralOptions() {
  const type = $("#generalType").value;
  const select = $("#generalAbility");
  const showSkills = type === "skill";

  select.querySelectorAll("option[data-kind]").forEach(option => {
    option.hidden = showSkills
      ? option.dataset.kind !== "skill"
      : option.dataset.kind !== "ability";
  });

  select.querySelectorAll("optgroup").forEach(group => {
    group.hidden = !Array.from(
      group.querySelectorAll("option")
    ).some(option => !option.hidden);
  });

  const expertiseLabel = $("#generalExpertise").closest("label");
  expertiseLabel.hidden = !showSkills;
  if (!showSkills) $("#generalExpertise").checked = false;

  const selected = select.selectedOptions[0];
  if (!selected || selected.hidden) {
    const first = Array.from(select.options).find(option => !option.hidden);
    if (first) select.value = first.value;
  }
}

function saveAbilityModifiers() {
  abilityModifiers = Object.fromEntries(
    ABILITY_KEYS.map(key => {
      const value = Number($(`#ability-${key}`).value);

      return [
        key,
        Number.isFinite(value) ? value : 0
      ];
    })
  );

  localStorage.setItem(
    ABILITY_STORE_KEY,
    JSON.stringify(abilityModifiers)
  );
}

function rollGeneralDice() {
  try {
    const formula = $("#generalDiceFormula").value.trim();

    if (!formula) {
      throw new Error("請先選擇或輸入基礎骰公式");
    }

    const result = parseFormula(formula);

    result.formula = `基礎擲骰｜${formula}`;

    announce(result);

  } catch (e) {
    showError(e.message);
  }
}

/* =========================
   命中檢定
   ========================= */

function doHitRoll(presetName = "") {
  try {
    lastAttackRoll = rollD20();

    if (presetName) {
      lastAttackRoll.formula =
        `${presetName}｜${lastAttackRoll.formula}`;
    }

    pendingDamageBonus = 0;
    pendingCritical = false;
    $("#critical").checked = false;

    updateDamageNotice();

    announce(lastAttackRoll);

    $("#hitRollHint").textContent = presetName
      ? `已擲出「${presetName}」命中檢定。`
      : lastAttackRoll.criticalHit
        ? "這次命中檢定達到爆擊範圍；傷害請手動勾選爆擊。"
        : "擲骰完成。確認命中後，可在右側輸入傷害公式。";

  } catch (e) {
    showError(e.message);
  }
}

function prepareHitDamage() {
  const isAction = $("#attackType").value === "action";
  const isHeavy = $("#heavyWeapon").checked;
  const pb = Number($("#proficiency").value);

  pendingDamageBonus =
    isAction && isHeavy ? pb : 0;

  pendingCritical = false;

  updateDamageNotice();
}

  const isAction = $("#attackType").value === "action";
  const isHeavy = $("#heavyWeapon").checked;
  const pb = Number($("#proficiency").value);

  pendingDamageBonus =
    isAction && isHeavy ? pb : 0;

  pendingCritical = false;

  updateDamageNotice();
}

function updateDamageNotice() {
  const bits = [];

  if (pendingDamageBonus) {
    bits.push(`巨武器大師 +${pendingDamageBonus}`);
  }

  if (pendingCritical) {
    bits.push("爆擊傷害：傷害骰加倍");
  }

  $("#damageNotice").textContent = bits.length
    ? `本次攻擊：${bits.join(" · ")}`
    : "尚未從命中頁帶入攻擊結果";

  $("#damageNotice").classList.toggle(
    "active",
    bits.length > 0
  );

}

/* =========================
   傷害擲骰
   ========================= */

function rollDamageFormula(formula, label = "") {
  const critical =
    $("#critical").checked || pendingCritical;

  let combined = formula;

  if (pendingDamageBonus) {
    combined += `+${pendingDamageBonus}`;
  }

  const result = parseFormula(combined, critical);

  result.formula =
    (label ? `${label}｜` : "") +
    formula +
    (
      pendingDamageBonus
        ? ` + 巨武器大師 ${pendingDamageBonus}`
        : ""
    );

  const usedHeavyWeaponBonus = pendingDamageBonus > 0;
  announce(result);

  if (usedHeavyWeaponBonus) {
    $("#heavyWeapon").checked = false;
  }

  lastAttackRoll = null;
  pendingDamageBonus = 0;
  pendingCritical = false;
  $("#critical").checked = false;

  updateDamageNotice();
}

function doDamageRoll() {
  try {
    const formula = $("#formula").value.trim();

    if (!formula) {
      throw new Error("請先輸入傷害公式");
    }

  // 不需要先擲命中，直接依照巨武器勾選狀態計算
prepareHitDamage();

rollDamageFormula(formula);

  } catch (e) {
    showError(e.message);
  }
}

/* =========================
   傷害公式收藏
   ========================= */

function renderPresets() {
  $("#presets").innerHTML = presets.length
    ? presets.map((p, i) => `
      <div class="preset">
        <button class="preset-roll" data-roll="${i}">
          <b>${escapeHtml(p.name)}</b>
          <small>${escapeHtml(p.formula)}</small>
        </button>
        <button class="mini" data-edit="${i}" aria-label="編輯">✎</button>
        <button class="mini danger" data-delete="${i}" aria-label="刪除">×</button>
      </div>
    `).join("")
    : `<p class="empty">尚未建立自訂公式</p>`;
}

/* =========================
   命中加值收藏
   ========================= */

function formatAttackPresetLabel(p) {
  const name = String(p.name || "");
  const formula = String(p.formula || "").trim();

  if (!formula || formula === "0") return name;

  if (name.includes(formula)) return name;

  const displayFormula = /^[+-]/.test(formula)
    ? formula
    : /^\d+$/.test(formula)
      ? `+${formula}`
      : `（${formula}）`;

  return `${name} ${displayFormula}`;
}

function renderAttackPresets() {
  $("#attackPresets").innerHTML = attackPresets.length
    ? attackPresets.map((p, i) => `
      <div class="preset">
        <button class="preset-roll" data-attack-roll="${i}">
          <b>${escapeHtml(formatAttackPresetLabel(p))}</b>
        </button>
        <button class="mini" data-attack-edit="${i}" aria-label="編輯">✎</button>
        <button class="mini danger" data-attack-delete="${i}" aria-label="刪除">×</button>
      </div>
    `).join("")
    : `<p class="empty">尚未建立命中加值</p>`;
}

function saveAttackPreset() {
  const name = $("#attackPresetName").value.trim();
  const formula = $("#attackPresetFormula").value.trim();
  const editingValue = $("#editingAttackIndex").value;

  if (!name || !formula) {
    return showError("請填寫名稱與命中加值公式");
  }

  try {
    parseFormula(formula);
  } catch (e) {
    return showError(e.message);
  }

  if (editingValue !== "") {
    const index = Number(editingValue);

    if (
      !Number.isInteger(index) ||
      !attackPresets[index]
    ) {
      return showError("找不到要修改的命中收藏");
    }

    attackPresets[index] = { name, formula };

  } else {
    attackPresets.push({ name, formula });
  }

  localStorage.setItem(
    ATTACK_STORE_KEY,
    JSON.stringify(attackPresets)
  );

  $("#attackPresetName").value = "";
  $("#attackPresetFormula").value = "";
  $("#editingAttackIndex").value = "";
  $("#saveAttackPreset").textContent = "新增命中加值";

  renderAttackPresets();
}

function deleteAttackPreset(index) {
  if (
    !Number.isInteger(index) ||
    !attackPresets[index]
  ) {
    return;
  }

  attackPresets.splice(index, 1);

  localStorage.setItem(
    ATTACK_STORE_KEY,
    JSON.stringify(attackPresets)
  );

  $("#attackPresetName").value = "";
  $("#attackPresetFormula").value = "";
  $("#editingAttackIndex").value = "";
  $("#saveAttackPreset").textContent = "新增命中加值";

  renderAttackPresets();
}

/* =========================
   傷害公式新增與編輯
   ========================= */

function savePreset() {
  const name = $("#presetName").value.trim();
  const formula = $("#presetFormula").value.trim();

  if (!name || !formula) {
    return showError("請填寫名稱與公式");
  }

  try {
    parseFormula(formula);
  } catch (e) {
    return showError(e.message);
  }

  const index = Number($("#editingIndex").value);

  if (
    $("#editingIndex").value !== "" &&
    Number.isInteger(index) &&
    index >= 0
  ) {
    presets[index] = { name, formula };

  } else {
    presets.push({ name, formula });
  }

  localStorage.setItem(
    STORE_KEY,
    JSON.stringify(presets)
  );

  $("#presetName").value = "";
  $("#presetFormula").value = "";
  $("#editingIndex").value = "";
  $("#savePreset").textContent = "新增項目";

  renderPresets();
}

/* =========================
   分頁切換
   ========================= */

function switchTab(tab) {
  document.querySelectorAll("[data-tab]").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.tab === tab
    );
  });

  $("#generalPage").hidden = tab !== "general";
  $("#combatPage").hidden = tab !== "combat";
}

/* =========================
   初始化介面
   ========================= */

function init() {
  $("#app").innerHTML = `
  <main class="shell">
    <header>
      <div class="sigil">✦</div>
      <div>
        <div class="eyebrow">OWLBEAR RODEO · D&D 5.5E</div>
        <h1>梟雄骰子</h1>
        <p>由黑糖調教GPT製作</p>
      </div>
    </header>

    <nav class="tabs">
      <button data-tab="general" class="active">🎲 一般檢定</button>
      <button data-tab="combat">⚔ 命中與傷害</button>
    </nav>

    <section id="generalPage" class="panel">
      <div class="section-title compact">
        <span>基礎擲骰</span>
        <i>BASIC DICE</i>
      </div>

      <div class="dice-grid">
        ${["D4","D6","D8","D10","D12","D20","D100"].map(d =>
          `<button class="die" data-die="${d}">${d}</button>`
        ).join("")}
      </div>

      <label class="field-label" for="generalDiceFormula">
        自訂基礎骰公式
      </label>

      <div class="inline-roll-form">
        <input
          id="generalDiceFormula"
          placeholder="例如：2d6+3"
        />
        <button id="generalDiceRoll" class="roll">
          擲骰
        </button>
      </div>

      <p class="hint">
        點選骰子按鈕可累加骰數；也可以直接輸入公式。
      </p>

      <div class="section-title">
        <span>六大屬性調整值</span>
        <i>ABILITY MODIFIERS</i>
      </div>

      <p class="hint">
        直接輸入角色的屬性調整值，例如 +3、+2 或 -1；設定會自動儲存。
      </p>

      <div class="ability-grid">
        ${ABILITY_KEYS.map(key => `
          <label class="ability-field">
            <span>${ABILITY_LABELS[key]}</span>
            <input
              id="ability-${key}"
              type="number"
              step="1"
              value="${abilityModifiers[key]}"
            />
          </label>
        `).join("")}
      </div>

      <div class="section-title compact">
        <span>一般檢定</span>
        <i>GENERAL CHECK</i>
      </div>

      <label class="field-label" for="generalType">
        檢定類型
      </label>

      <select id="generalType">
        <option value="ability">屬性檢定</option>
        <option value="save">豁免檢定</option>
        <option value="skill" selected>技能檢定</option>
      </select>

      <label class="field-label spaced-label" for="generalAbility">
        選擇屬性或技能
      </label>

      <select id="generalAbility">
        <optgroup label="力量">
          <option value="strength" data-kind="ability">力量</option>
          <option value="athletics" data-kind="skill">運動</option>
        </optgroup>

        <optgroup label="敏捷">
          <option value="dexterity" data-kind="ability">敏捷</option>
          <option value="acrobatics" data-kind="skill">特技</option>
          <option value="sleight" data-kind="skill">巧手</option>
          <option value="stealth" data-kind="skill">隱匿</option>
        </optgroup>

        <optgroup label="體質">
          <option value="constitution" data-kind="ability">體質</option>
        </optgroup>

        <optgroup label="智力">
          <option value="intelligence" data-kind="ability">智力</option>
          <option value="arcana" data-kind="skill">奧秘</option>
          <option value="history" data-kind="skill">歷史</option>
          <option value="investigation" data-kind="skill">調查</option>
          <option value="nature" data-kind="skill">自然</option>
          <option value="religion" data-kind="skill">宗教</option>
        </optgroup>

        <optgroup label="感知">
          <option value="wisdom" data-kind="ability">感知</option>
          <option value="animal" data-kind="skill">馴獸</option>
          <option value="insight" data-kind="skill">洞悉</option>
          <option value="medicine" data-kind="skill">醫藥</option>
          <option value="perception" data-kind="skill">察覺</option>
          <option value="survival" data-kind="skill">生存</option>
        </optgroup>

        <optgroup label="魅力">
          <option value="charisma" data-kind="ability">魅力</option>
          <option value="deception" data-kind="skill">欺瞞</option>
          <option value="intimidation" data-kind="skill">威嚇</option>
          <option value="performance" data-kind="skill">表演</option>
          <option value="persuasion" data-kind="skill">遊說</option>
        </optgroup>
      </select>

      <div class="settings-grid">
        <div>
          <label class="field-label" for="generalPB">
            熟練加值
          </label>
          <input
            id="generalPB"
            type="number"
            value="2"
            min="0"
            step="1"
          />
        </div>

        <div>
          <label class="field-label">熟練設定</label>
          <label class="toggle-line compact-toggle">
            <input id="generalProficiency" type="checkbox" />
            熟練
          </label>
          <label class="toggle-line compact-toggle">
            <input id="generalExpertise" type="checkbox" />
            專精（雙倍熟練加值）
          </label>
        </div>
      </div>

      <label class="field-label" for="generalBonus">
        其他加值／減值
      </label>

      <input
        id="generalBonus"
        value="0"
        placeholder="例如：2 或 1d4+1"
      />

      <div class="section-title compact">
        <span>D20 檢定模式</span>
        <i>CHECK MODE</i>
      </div>

      <div class="segmented">
        <button type="button" data-general-mode="normal" class="active">
          一般
        </button>

        <button type="button" data-general-mode="advantage">
          優勢
        </button>

        <button type="button" data-general-mode="disadvantage">
          劣勢
        </button>
      </div>

      <button id="generalRoll" class="roll full">
        擲一般檢定
      </button>


    </section>

    <section id="combatPage" class="panel" hidden>
      <div class="section-title">
        <span>命中與傷害</span>
        <i>ATTACK & DAMAGE</i>
      </div>

      <div class="combat-grid">
        <section class="combat-side">
          <div class="combat-side-title">⚔ 命中檢定</div>

          <div class="section-title compact">
            <span>D20 檢定模式</span>
            <i>CHECK MODE</i>
          </div>

          <div class="segmented">
            <button data-mode="normal" class="active">一般</button>
            <button data-mode="advantage">優勢</button>
            <button data-mode="disadvantage">劣勢</button>
          </div>

          <label class="field-label" for="bonus">
            命中加值公式
          </label>

          <input
            id="bonus"
            value="0"
            placeholder="例如：5、7 或 1d4+2"
          />

          <details class="preset-details">
            <summary>命中收藏 <span>展開／收合</span></summary>

            <div class="feat-box">
              <div class="preset-form">
                <input
                  id="attackPresetName"
                  placeholder="項目名稱，例如：長劍攻擊"
                />

                <input
                  id="attackPresetFormula"
                  placeholder="命中加值，例如：5 或 1d4+2"
                />

                <input id="editingAttackIndex" type="hidden" />

                <button id="saveAttackPreset" class="save">
                  新增命中加值
                </button>
              </div>

              <div id="attackPresets"></div>

              <p class="hint">
                點擊收藏項目即可直接擲命中檢定。
              </p>
            </div>
          </details>

          <div class="settings-grid">
            <div>
              <label class="field-label" for="critRange">
                自訂爆擊最低點
              </label>
              <input
                id="critRange"
                type="number"
                min="1"
                max="20"
                value="20"
              />
            </div>

            <div>
              <label class="field-label" for="attackType">
                攻擊類型
              </label>

              <select id="attackType">
                <option value="action">攻擊動作</option>
                <option value="bonus">附贈動作</option>
                <option value="reaction">反應</option>
              </select>
            </div>
          </div>

          <button id="hitRoll" class="roll full">
            擲攻擊檢定
          </button>

          <p id="hitRollHint" class="hint">
            擲出攻擊檢定後，確認是否命中。
          </p>
        </section>

        <section class="combat-side">
          <div class="combat-side-title">✦ 傷害擲骰</div>

          <div id="damageNotice" class="damage-notice">
            尚未從命中頁帶入攻擊結果
          </div>

          <div class="feat-box">
            <div class="feat-title">
              <b>巨武器大師</b>
              <span>HEAVY WEAPON MASTER</span>
            </div>

            <label class="toggle-line">
              <input id="heavyWeapon" type="checkbox" />
              本次使用的武器具有「重型」標籤
            </label>

            <label class="field-label" for="proficiency">
              角色熟練加值
            </label>

            <select id="proficiency">
              <option value="2">+2</option>
              <option value="3" selected>+3</option>
              <option value="4">+4</option>
              <option value="5">+5</option>
              <option value="6">+6</option>
            </select>

<p class="hint">
  勾選後，傷害擲骰會加上角色熟練加值；僅攻擊動作生效，擲完自動取消勾選。
</p>

          <label class="field-label" for="formula">
            自訂傷害公式
          </label>

          <input
            id="formula"
            placeholder="例如：1d8+1d6+4"
          />

          <label class="toggle-line critical-toggle">
            <input id="critical" type="checkbox" />
            手動爆擊（傷害骰數量加倍）
          </label>

          <p class="hint">
            爆擊只會加倍傷害骰，不會加倍固定加值；巨武器大師加值也只加一次。
          </p>

          <button id="damageRoll" class="roll full">
            擲傷害！
          </button>

          <details class="preset-details">
            <summary>傷害公式收藏 <span>展開／收合</span></summary>

            <div class="feat-box">
              <div class="preset-form">
                <input
                  id="presetName"
                  placeholder="項目名稱，例如：長劍傷害"
                />

                <input
                  id="presetFormula"
                  placeholder="公式，例如：1d8+4"
                />

                <input id="editingIndex" type="hidden" />

                <button id="savePreset" class="save">
                  新增項目
                </button>
              </div>

              <div id="presets"></div>
            </div>
          </details>
        </section>
      </div>

      <div class="controls">
        <label class="visibility">
          <span>結果</span>
          <select id="visibility">
            <option value="public">公開給房間</option>
            <option value="private">私人（僅自己）</option>
          </select>
        </label>
      </div>
    </section>

    <section class="panel">
      <div class="section-title">
        <span>擲骰紀錄</span>
        <i>ROLL HISTORY</i>
      </div>

      <div id="results">
        <p class="empty">尚未擲骰，等待命運降臨……</p>
      </div>
    </section>

    <p id="error" class="error" hidden></p>

    <footer>梟雄骰子 · 繁體中文 · D&D 5.5E</footer>
  </main>
  `;

  renderPresets();
  renderAttackPresets();
  switchTab("general");
  updateGeneralOptions();

  $("#generalType").addEventListener("change", updateGeneralOptions);

  // 熟練與專精互斥：勾選其中一項時，自動取消另一項
  $("#generalProficiency").addEventListener("change", () => {
    if ($("#generalProficiency").checked) {
      $("#generalExpertise").checked = false;
    }
  });

  $("#generalExpertise").addEventListener("change", () => {
    if ($("#generalExpertise").checked) {
      $("#generalProficiency").checked = false;
    }
  });

  ABILITY_KEYS.forEach(key => {
    $(`#ability-${key}`).addEventListener(
      "change",
      saveAbilityModifiers
    );
  });

  $("#hitRoll").addEventListener("click", doHitRoll);

  $("#saveAttackPreset").addEventListener(
    "click",
    saveAttackPreset
  );

  $("#attackPresets").addEventListener("click", event => {
    const roll = event.target.closest("[data-attack-roll]");
    const edit = event.target.closest("[data-attack-edit]");
    const del = event.target.closest("[data-attack-delete]");

    if (roll) {
      const preset =
        attackPresets[Number(roll.dataset.attackRoll)];

      if (!preset) return;

      $("#bonus").value = preset.formula;

      doHitRoll(preset.name);

      return;
    }

    if (edit) {
      const index = Number(edit.dataset.attackEdit);
      const preset = attackPresets[index];

      if (!preset) return;

      $("#attackPresetName").value = preset.name;
      $("#attackPresetFormula").value = preset.formula;
      $("#editingAttackIndex").value = index;
      $("#saveAttackPreset").textContent = "儲存修改";

      return;
    }

    if (del) {
      deleteAttackPreset(Number(del.dataset.attackDelete));
    }
  });

  $("#damageRoll").addEventListener(
    "click",
    doDamageRoll
  );

  $("#generalRoll").addEventListener(
    "click",
    doGeneralRoll
  );

  $("#generalDiceRoll").addEventListener(
    "click",
    rollGeneralDice
  );

  $("#visibility").addEventListener("change", e => {
    visibility = e.target.value;
  });

  document.querySelectorAll("[data-tab]").forEach(button =>
    button.addEventListener("click", () => {
      switchTab(button.dataset.tab);
    })
  );

  document.querySelectorAll("[data-mode]").forEach(button =>
    button.addEventListener("click", () => {
      mode = button.dataset.mode;

      document.querySelectorAll("[data-mode]").forEach(item =>
        item.classList.toggle("active", item === button)
      );
    })
  );

  document.querySelectorAll("[data-general-mode]").forEach(button =>
    button.addEventListener("click", () => {
      generalMode = button.dataset.generalMode;

      document.querySelectorAll("[data-general-mode]").forEach(item =>
        item.classList.toggle("active", item === button)
      );
    })
  );

  document.querySelectorAll("[data-die]").forEach(button =>
    button.addEventListener("click", () => {
      const sides = Number(button.dataset.die.slice(1));
      const input = $("#generalDiceFormula");
      const current = input.value.trim();

      const pattern = new RegExp(
        `(^|\\+)(\\d*)d${sides}$`,
        "i"
      );

      const match = current.match(pattern);

      if (match) {
        const count = Number(match[2] || 1) + 1;

        input.value = current.replace(
          pattern,
          `$1${count}d${sides}`
        );

      } else {
        input.value = current
          ? `${current}+1d${sides}`
          : `1d${sides}`;
      }

      input.focus();
    })
  );

  $("#critRange").addEventListener("change", () => {
    const value = Number($("#critRange").value);

    if (
      !Number.isInteger(value) ||
      value < 1 ||
      value > 20
    ) {
      $("#critRange").value = 20;
      showError("爆擊最低點必須介於 1 到 20");
    }
  });

  $("#savePreset").addEventListener(
    "click",
    savePreset
  );

  $("#presets").addEventListener("click", event => {
    const roll = event.target.closest("[data-roll]");
    const edit = event.target.closest("[data-edit]");
    const del = event.target.closest("[data-delete]");

    if (roll) {
      const preset =
        presets[Number(roll.dataset.roll)];

      if (!preset) return;

      $("#formula").value = preset.formula;

      if (lastAttackRoll) {
        prepareHitDamage();
      } else {
        pendingDamageBonus = 0;
        pendingCritical = false;
        updateDamageNotice();
      }

      doDamageRoll();
    }

    if (edit) {
      const index = Number(edit.dataset.edit);
      const preset = presets[index];

      if (!preset) return;

      $("#presetName").value = preset.name;
      $("#presetFormula").value = preset.formula;
      $("#editingIndex").value = index;
      $("#savePreset").textContent = "儲存修改";
    }

    if (del) {
      presets.splice(Number(del.dataset.delete), 1);

      localStorage.setItem(
        STORE_KEY,
        JSON.stringify(presets)
      );

      renderPresets();
    }
  });
}

init();

/* =========================
   Owlbear Rodeo 玩家名稱與廣播
   ========================= */

OBR.onReady(async () => {
  ready = true;

  try {
    playerName =
      await OBR.player.getName() || "玩家";

    OBR.player.onChange(async () => {
      try {
        playerName =
          await OBR.player.getName() || playerName;
      } catch (error) {
        console.warn("更新玩家名稱失敗", error);
      }
    });

  } catch (error) {
    console.warn("取得玩家名稱失敗", error);
  }

  try {
    OBR.broadcast.onMessage(CHANNEL, event => {
      const data = event.data;

      if (!data || data.type !== "roll") return;

      displayResult({
        total: data.total,
        formula: data.formula,
        detail: data.detail,
        d20: data.d20,
        kept: data.kept,
        d20Mode: data.d20Mode,
        critical: data.critical,
        criticalHit: data.criticalHit,
        naturalOne: data.naturalOne,
        generalCheck: data.generalCheck
      }, data.name || "房間玩家", true);
    });

  } catch (error) {
    console.warn("Broadcast 初始化失敗", error);
  }
});
