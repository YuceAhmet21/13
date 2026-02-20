// Yazboz • Tekli 101 (Repo 15 Stabil)
// - 4 sütun, her el satır satır
// - Hücre → bottom sheet
// - Kaydet → otomatik sıradaki oyuncuya geçer
// - CEZA (+101) ve KAFA (-101) bağımsız (engel değil)
// - 800: bitiren -101, diğerleri +400 (taş girmez)
// - SİLER / OKEY / ELDEN / ÇİFT: el bitirir, bitiren taş yazamaz
// - ELDEN: diğerleri +800
// - ÇİFT: sadece TAŞ ×2 (ceza/kafa/800 çarpılmaz)
// - Toplam: en düşük yeşil, en yüksek kırmızı
// - Geri Al: son tamamlanan eli siler (eğer mevcut elde giriş varsa, onu temizler)

const FINISH_SCORE = -101;
const FINISH_TYPES = ["SILER", "OKEY", "ELDEN", "CIFT"];

const players = [
  { id: 1, name: "Ahmet" },
  { id: 2, name: "Halitcan" },
  { id: 3, name: "Kübra" },
  { id: 4, name: "Zekos" },
];

let hands = []; // completed hands
let currentHand = null; // in-progress
let currentPlayerIndex = 0;

let nameEditIndex = null;

const el = (id) => document.getElementById(id);

document.addEventListener("DOMContentLoaded", init);

function init() {
  buildHeader();
  resetToNewHand();
  refreshTable();

  el("btnStart").addEventListener("click", () => {
    el("homeScreen").classList.add("hidden");
    el("gameScreen").classList.remove("hidden");
    refreshTable();
    openEntrySheet(0); // otomatik ilk oyuncu
  });

  el("btnMenu").addEventListener("click", () => {
    closeEntrySheet();
    closeNameSheet();
    el("gameScreen").classList.add("hidden");
    el("homeScreen").classList.remove("hidden");
  });

  el("btnUndo").addEventListener("click", undo);

  // Entry sheet
  el("sheetBackdrop").addEventListener("click", closeEntrySheet);
  el("btnCloseSheet").addEventListener("click", closeEntrySheet);

  el("tgCeza").addEventListener("click", () => togglePlayerFlag("ceza"));
  el("tgKafa").addEventListener("click", () => togglePlayerFlag("kafa"));
  el("tg800").addEventListener("click", toggle800);

  document.querySelectorAll(".finisher-btn").forEach((btn) => {
    btn.addEventListener("click", () => setFinisher(btn.getAttribute("data-type")));
  });

  el("btnClear").addEventListener("click", clearCell);
  el("btnSave").addEventListener("click", saveAndAdvance);

  el("stoneInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      saveAndAdvance();
    }
  });

  // Name sheet
  el("nameBackdrop").addEventListener("click", closeNameSheet);
  el("btnCloseName").addEventListener("click", closeNameSheet);
  el("btnCancelName").addEventListener("click", closeNameSheet);
  el("btnSaveName").addEventListener("click", saveName);
  el("nameInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      saveName();
    }
  });
}

/* ---------- Header / Names ---------- */
function buildHeader() {
  const nameRow = el("nameRow");
  nameRow.innerHTML = "";

  players.forEach((p, idx) => {
    const th = document.createElement("th");
    th.textContent = p.name;
    th.title = "İsmi değiştir";
    th.addEventListener("click", () => openNameSheet(idx));
    nameRow.appendChild(th);
  });

  const totalRow = el("totalRow");
  totalRow.innerHTML = "";
  players.forEach(() => {
    const td = document.createElement("td");
    td.textContent = "0";
    totalRow.appendChild(td);
  });
}

function openNameSheet(idx) {
  nameEditIndex = idx;
  el("nameSub").textContent = `Mevcut: ${players[idx].name}`;
  el("nameInput").value = players[idx].name;

  el("nameBackdrop").classList.remove("hidden");
  el("nameSheet").classList.remove("hidden");
  setTimeout(() => el("nameInput").focus(), 0);
}

function closeNameSheet() {
  el("nameBackdrop").classList.add("hidden");
  el("nameSheet").classList.add("hidden");
  nameEditIndex = null;
}

function saveName() {
  if (nameEditIndex === null) return;

  const raw = (el("nameInput").value || "").trim();
  if (!raw) return;

  const newName = raw.slice(0, 12);

  // prevent duplicates (case-insensitive)
  const lower = newName.toLocaleLowerCase("tr-TR");
  const dup = players.some((p, i) => i !== nameEditIndex && p.name.toLocaleLowerCase("tr-TR") === lower);
  if (dup) return;

  players[nameEditIndex].name = capitalizeTr(newName);
  buildHeader();
  refreshTable();
  closeNameSheet();
}

function capitalizeTr(s) {
  if (!s) return s;
  const first = s[0].toLocaleUpperCase("tr-TR");
  return first + s.slice(1);
}

/* ---------- Hands Model ---------- */
function resetToNewHand() {
  currentHand = {
    entries: players.map(() => ({ stone: null, ceza: false, kafa: false })),
    finisherIndex: null, // 0..3
    finisherType: null,  // "SILER"|"OKEY"|"ELDEN"|"CIFT"
    toggle800: false
  };
  currentPlayerIndex = 0;
  updateRoundNo();
}

function updateRoundNo() {
  el("roundNo").textContent = String(hands.length + 1);
}

function sanitizeHand(hand) {
  return {
    entries: hand.entries.map((e) => ({
      stone: typeof e.stone === "number" ? e.stone : null,
      ceza: !!e.ceza,
      kafa: !!e.kafa
    })),
    finisherIndex: hand.finisherIndex,
    finisherType: hand.finisherType,
    toggle800: !!hand.toggle800
  };
}

function handHasProgress(hand) {
  if (!hand) return false;
  if (hand.toggle800) return true;
  if (hand.finisherIndex !== null || hand.finisherType) return true;
  return hand.entries.some(e => e.ceza || e.kafa || typeof e.stone === "number");
}

/* ---------- Rendering ---------- */
function refreshTable() {
  const tbody = el("handsBody");
  tbody.innerHTML = "";

  const allHands = [...hands, currentHand];

  allHands.forEach((hand, handIdx) => {
    const tr = document.createElement("tr");
    players.forEach((_, pi) => {
      const td = document.createElement("td");
      const disp = displayCell(hand, pi);
      td.textContent = disp.text;
      if (disp.muted) td.classList.add("cell-muted");
      if (disp.locked) td.classList.add("cell-locked");

      const isCurrent = handIdx === allHands.length - 1;
      if (isCurrent) {
        td.addEventListener("click", () => openEntrySheet(pi));
      }
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });

  const totals = computeTotals(allHands, { includePartial: true });
  paintTotals(totals);
}

function displayCell(hand, pi) {
  const e = hand.entries[pi];
  const isFinisher = hand.finisherIndex === pi && !!hand.finisherType;

  const flags = [];
  if (e.ceza) flags.push("C");
  if (e.kafa) flags.push("K");
  if (isFinisher) flags.push(hand.finisherType === "CIFT" ? "Ç" : hand.finisherType[0]); // S/O/E/Ç

  let text = "—";
  let muted = true;
  let locked = false;

  if (isFinisher) {
    text = String(FINISH_SCORE);
    muted = false;
    locked = true;
  } else {
    if (hand.finisherType === "ELDEN") {
      text = "+800";
      muted = false;
    } else if (hand.toggle800) {
      text = "+400";
      muted = false;
    } else if (typeof e.stone === "number") {
      text = String(e.stone);
      muted = false;
    }
  }

  if (flags.length) text += ` (${flags.join("")})`;
  return { text, muted, locked };
}

function paintTotals(totals) {
  const trow = el("totalRow");
  const tds = [...trow.children];

  tds.forEach((td, i) => {
    td.classList.remove("leader", "trailer");
    td.textContent = String(totals[i]);
  });

  const min = Math.min(...totals);
  const max = Math.max(...totals);

  tds.forEach((td, i) => {
    if (totals[i] === min) td.classList.add("leader");
    if (totals[i] === max) td.classList.add("trailer");
  });
}

/* ---------- Entry Sheet ---------- */
function openEntrySheet(pi) {
  currentPlayerIndex = pi;

  el("sheetPlayerName").textContent = players[pi].name;
  el("sheetSub").textContent = `El ${hands.length + 1} • Oyuncu ${pi + 1}/4`;

  // toggles
  setToggleUI(el("tgCeza"), currentHand.entries[pi].ceza);
  setToggleUI(el("tgKafa"), currentHand.entries[pi].kafa);
  setToggleUI(el("tg800"), currentHand.toggle800);

  // finisher ui (only ON if finisher is this player)
  document.querySelectorAll(".finisher-btn").forEach((btn) => {
    const t = btn.getAttribute("data-type");
    btn.classList.toggle("on", currentHand.finisherIndex === pi && currentHand.finisherType === t);
  });

  // stone input behavior
  const isFinisher = currentHand.finisherIndex === pi && !!currentHand.finisherType;
  const lockStone = isFinisher || currentHand.toggle800 || currentHand.finisherType === "ELDEN";

  const entry = currentHand.entries[pi];
  el("stoneInput").value = typeof entry.stone === "number" ? String(entry.stone) : "";
  el("stoneInput").disabled = lockStone;

  el("stoneLockNote").textContent = lockStone
    ? (isFinisher ? "Bitiren taş yazamaz." : (currentHand.finisherType === "ELDEN" ? "ELDEN: taş girilmez." : "800: taş girilmez."))
    : "";

  el("sheetBackdrop").classList.remove("hidden");
  el("entrySheet").classList.remove("hidden");

  setTimeout(() => {
    if (!el("stoneInput").disabled) el("stoneInput").focus();
  }, 0);
}

function closeEntrySheet() {
  el("sheetBackdrop").classList.add("hidden");
  el("entrySheet").classList.add("hidden");
}

function setToggleUI(btn, on) {
  btn.classList.toggle("on", !!on);
}

function togglePlayerFlag(flag) {
  const entry = currentHand.entries[currentPlayerIndex];
  entry[flag] = !entry[flag];
  refreshTable();
  openEntrySheet(currentPlayerIndex); // keep UI in sync
}

function toggle800() {
  const nextVal = !currentHand.toggle800;
  currentHand.toggle800 = nextVal;

  // 800 kuralı: 800 yapan kişi eli bitirmiş sayılır (siler gibi) ve -101 alır.
  // Bu yüzden 800 açıldığında bitireni otomatik mevcut oyuncu yapıyoruz (bitiren seçilmediyse).
  if (nextVal) {
    if (currentHand.finisherIndex === null || !currentHand.finisherType) {
      currentHand.finisherIndex = currentPlayerIndex;
      currentHand.finisherType = "SILER";
    }
  }

  refreshTable();
  openEntrySheet(currentPlayerIndex);
}

function setFinisher(type) {
  if (!FINISH_TYPES.includes(type)) return;

  // toggle off if same
  if (currentHand.finisherIndex === currentPlayerIndex && currentHand.finisherType === type) {
    currentHand.finisherIndex = null;
    currentHand.finisherType = null;
  } else {
    currentHand.finisherIndex = currentPlayerIndex;
    currentHand.finisherType = type;
  }

  refreshTable();
  openEntrySheet(currentPlayerIndex);
}

function clearCell() {
  const e = currentHand.entries[currentPlayerIndex];
  e.stone = null;
  e.ceza = false;
  e.kafa = false;

  if (currentHand.finisherIndex === currentPlayerIndex) {
    currentHand.finisherIndex = null;
    currentHand.finisherType = null;
  }

  refreshTable();
  openEntrySheet(currentPlayerIndex);
}

function readStoneOrNull() {
  if (el("stoneInput").disabled) return null;
  const raw = (el("stoneInput").value || "").trim();
  if (raw === "") return null;
  const v = Number(raw);
  if (!Number.isFinite(v) || v < 0) return null;
  return Math.floor(v);
}

function isStoneRequiredFor(hand, idx) {
  // finisher never writes stone
  if (hand.finisherIndex === idx && hand.finisherType) return false;
  // overrides mean no stones needed for others
  if (hand.finisherType === "ELDEN") return false;
  if (hand.toggle800) return false;
  return true;
}

function isHandComplete(hand) {
  if (hand.finisherIndex === null || !hand.finisherType) return false;

  for (let i = 0; i < players.length; i++) {
    if (i === hand.finisherIndex) continue;
    if (!isStoneRequiredFor(hand, i)) continue;
    if (typeof hand.entries[i].stone !== "number") return false;
  }
  return true;
}

function saveAndAdvance() {
  const isFinisher = currentHand.finisherIndex === currentPlayerIndex && !!currentHand.finisherType;
  const stoneRequired = isStoneRequiredFor(currentHand, currentPlayerIndex);

  if (stoneRequired && !isFinisher) {
    const stone = readStoneOrNull();
    if (stone === null) {
      el("stoneLockNote").textContent = "Taş gir (0 veya daha büyük).";
      return;
    }
    currentHand.entries[currentPlayerIndex].stone = stone;
  } else {
    // keep it null
    currentHand.entries[currentPlayerIndex].stone = null;
  }

  refreshTable();

  if (isHandComplete(currentHand)) {
    hands.push(sanitizeHand(currentHand));
    resetToNewHand();
    refreshTable();
    openEntrySheet(0);
    return;
  }

  // advance to next player sequentially (cyclic)
  const next = (currentPlayerIndex + 1) % players.length;
  openEntrySheet(next);
}

/* ---------- Scoring ---------- */
function computeTotals(allHands, opts = { includePartial: true }) {
  const totals = new Array(players.length).fill(0);

  for (let hi = 0; hi < allHands.length; hi++) {
    const hand = allHands[hi];
    const isLast = hi === allHands.length - 1;

    if (!opts.includePartial && isLast && !isHandComplete(hand)) continue;

    const contrib = computeHandContrib(hand, { preview: opts.includePartial && isLast && !isHandComplete(hand) });
    for (let i = 0; i < totals.length; i++) totals[i] += contrib[i];
  }
  return totals;
}

function computeHandContrib(hand, { preview = false } = {}) {
  const out = new Array(players.length).fill(0);

  // base
  if (hand.finisherIndex !== null && hand.finisherType) {
    out[hand.finisherIndex] += FINISH_SCORE;

    for (let i = 0; i < players.length; i++) {
      if (i === hand.finisherIndex) continue;

      if (hand.finisherType === "ELDEN") {
        out[i] += 800;
      } else if (hand.toggle800) {
        out[i] += 400;
      } else {
        const stone = typeof hand.entries[i].stone === "number" ? hand.entries[i].stone : (preview ? 0 : 0);
        out[i] += (hand.finisherType === "CIFT") ? stone * 2 : stone;
      }
    }
  } else if (preview) {
    // preview before finisher picked: just show entered stones as temporary
    for (let i = 0; i < players.length; i++) {
      const stone = typeof hand.entries[i].stone === "number" ? hand.entries[i].stone : 0;
      out[i] += stone;
    }
  }

  // flags
  for (let i = 0; i < players.length; i++) {
    if (hand.entries[i].ceza) out[i] += 101;
    if (hand.entries[i].kafa) out[i] -= 101;
  }

  return out;
}

/* ---------- Undo ---------- */
function undo() {
  // If current hand has any progress, clear it first (fast undo)
  if (handHasProgress(currentHand)) {
    resetToNewHand();
    refreshTable();
    openEntrySheet(0);
    return;
  }
  if (hands.length === 0) return;
  hands.pop();
  updateRoundNo();
  refreshTable();
}
