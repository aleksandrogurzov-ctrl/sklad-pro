
// === Ledger Traceability, Immutable Snapshots & Expense Sheets (v10.3) ===
var activeSnapshotRecord = null;
var activeLedgerSheetRows = [];

function canonicalItemKey(sku, name) {
  var fold = function(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/[«»"']/g, "")
      .replace(/[аеорсх]/g, function(ch) {
        return { "а":"a", "е":"e", "о":"o", "р":"p", "с":"c", "х":"x" }[ch] || ch;
      })
      .replace(/[^a-z0-9а-яё]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  };
  var kSku = fold(sku);
  var kName = fold(name);
  return kSku ? ("SKU:" + kSku) : ("NAME:" + kName);
}

function ensureWarehouseLedger(wh) {
  if (!wh) return;
  if (!Array.isArray(wh.snapshots)) wh.snapshots = [];
  if (!Array.isArray(wh.ledger)) wh.ledger = [];
}

function createOperationSnapshot(wh, opts) {
  ensureWarehouseLedger(wh);
  var docId = opts.docId || ("DOC-" + Date.now() + "-" + Math.floor(Math.random() * 1000));
  var snap = {
    id: "SNAP-" + Date.now() + "-" + Math.floor(Math.random() * 1000),
    docId: docId,
    type: opts.type || "assembly",
    title: opts.title || "Снимок операции",
    kitSku: opts.kitSku || "",
    kitName: opts.kitName || "",
    qty: Number(opts.qty || 1),
    partner: opts.partner || "",
    createdAt: new Date().toISOString(),
    components: (opts.components || []).map(function(c) {
      var unitQty = Number(c.unitQty != null ? c.unitQty : c.qty || 0);
      var totalQty = Number(c.totalQty != null ? c.totalQty : unitQty * (opts.qty || 1));
      var price = Number(c.price || 0);
      return {
        sku: c.sku || "",
        name: c.name || "",
        unit: c.unit || "шт.",
        unitQty: unitQty,
        totalQty: totalQty,
        price: price,
        amount: totalQty * price
      };
    })
  };
  wh.snapshots.unshift(snap);
  if (wh.snapshots.length > 300) wh.snapshots.length = 300;
  return snap;
}

function appendLedgerEntry(wh, entry) {
  ensureWarehouseLedger(wh);
  var rec = {
    id: "LDG-" + Date.now() + "-" + Math.floor(Math.random() * 1000),
    docId: entry.docId || "",
    snapshotId: entry.snapshotId || "",
    type: entry.type || "expense",
    sku: entry.sku || "",
    name: entry.name || "",
    qty: Number(entry.qty || 0),
    unit: entry.unit || "шт.",
    price: Number(entry.price || 0),
    amount: Number(entry.amount != null ? entry.amount : (Number(entry.qty || 0) * Number(entry.price || 0))),
    note: entry.note || "",
    createdAt: entry.createdAt || new Date().toISOString()
  };
  wh.ledger.unshift(rec);
  if (wh.ledger.length > 2000) wh.ledger.length = 2000;
  return rec;
}

function openSnapshotModalById(snapId) {
  var wh = getActiveWh();
  ensureWarehouseLedger(wh);
  var snap = wh.snapshots.find(function(s) { return s.id === snapId; });
  if (!snap) {
    alert("Снимок операции не найден");
    return;
  }
  activeSnapshotRecord = snap;
  document.getElementById("snapshotModalTitle").textContent = snap.title || "Снимок комплекта";
  document.getElementById("snapshotModalMeta").textContent =
    "Документ: " + snap.docId + " • Дата: " + new Date(snap.createdAt).toLocaleString("ru-RU");
  var totalAmt = (snap.components || []).reduce(function(acc, c) { return acc + (Number(c.amount) || 0); }, 0);
  document.getElementById("snapshotModalSummary").textContent =
    "Изделие: " + (snap.kitName || snap.kitSku || "—") +
    " • Кол-во: " + snap.qty +
    (snap.partner ? (" • Контрагент: " + snap.partner) : "") +
    " • Итого по составу: " + totalAmt.toLocaleString("ru-RU") + " ₽";

  var tbody = document.getElementById("snapshotModalBody");
  if (!snap.components || !snap.components.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="muted" style="padding:12px;text-align:center">Состав не зафиксирован</td></tr>';
  } else {
    tbody.innerHTML = snap.components.map(function(c) {
      return "<tr>" +
        '<td style="padding:6px 8px;border-bottom:1px solid #f1f5f9">' + escapeHtml(c.sku) + "</td>" +
        '<td style="padding:6px 8px;border-bottom:1px solid #f1f5f9">' + escapeHtml(c.name) + "</td>" +
        '<td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;text-align:right">' + escapeHtml(String(c.totalQty)) + "</td>" +
        '<td style="padding:6px 8px;border-bottom:1px solid #f1f5f9">' + escapeHtml(c.unit || "шт.") + "</td>" +
        '<td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;text-align:right">' + (Number(c.price) || 0).toLocaleString("ru-RU") + "</td>" +
        '<td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;text-align:right">' + (Number(c.amount) || 0).toLocaleString("ru-RU") + "</td>" +
      "</tr>";
    }).join("");
  }
  document.getElementById("snapshotModal").classList.add("open");
}

function closeSnapshotModal() {
  document.getElementById("snapshotModal").classList.remove("open");
  activeSnapshotRecord = null;
}

function downloadCsvFile(filename, headers, rows) {
  var esc = function(val) {
    var s = String(val == null ? "" : val).replace(/"/g, '""');
    return '"' + s + '"';
  };
  var lines = [headers.map(esc).join(";")];
  rows.forEach(function(r) { lines.push(r.map(esc).join(";")); });
  var blob = new Blob(["﻿" + lines.join("
")], { type: "text/csv;charset=utf-8;" });
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
}

function openLedgerSheetModal(title, rows) {
  activeLedgerSheetRows = rows || [];
  document.getElementById("ledgerSheetTitle").textContent = title || "Расходная ведомость";
  var wh = getActiveWh();
  document.getElementById("ledgerSheetMeta").textContent =
    "Склад: " + (wh ? wh.name : "—") + " • Сформировано: " + new Date().toLocaleString("ru-RU");
  var totalSum = activeLedgerSheetRows.reduce(function(acc, r) { return acc + (Number(r.amount) || 0); }, 0);
  document.getElementById("ledgerSheetCount").textContent = "Проводок: " + activeLedgerSheetRows.length;
  document.getElementById("ledgerSheetSum").textContent = "Сумма: " + totalSum.toLocaleString("ru-RU") + " ₽";

  var tbody = document.getElementById("ledgerSheetBody");
  if (!activeLedgerSheetRows.length) {
    tbody.innerHTML = '<tr><td colspan="8" class="muted" style="padding:12px;text-align:center">Нет записей за выбранный период</td></tr>';
  } else {
    tbody.innerHTML = activeLedgerSheetRows.map(function(r) {
      return "<tr>" +
        '<td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;white-space:nowrap">' + escapeHtml(new Date(r.createdAt).toLocaleString("ru-RU")) + "</td>" +
        '<td style="padding:6px 8px;border-bottom:1px solid #f1f5f9">' + escapeHtml(r.docId || "") + "</td>" +
        '<td style="padding:6px 8px;border-bottom:1px solid #f1f5f9">' + escapeHtml(r.type || "") + "</td>" +
        '<td style="padding:6px 8px;border-bottom:1px solid #f1f5f9">' + escapeHtml(r.sku || "") + "</td>" +
        '<td style="padding:6px 8px;border-bottom:1px solid #f1f5f9">' + escapeHtml(r.name || "") + "</td>" +
        '<td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;text-align:right">' + escapeHtml(String(r.qty || 0)) + "</td>" +
        '<td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;text-align:right">' + (Number(r.amount) || 0).toLocaleString("ru-RU") + "</td>" +
        '<td style="padding:6px 8px;border-bottom:1px solid #f1f5f9">' + escapeHtml(r.note || "") + "</td>" +
      "</tr>";
    }).join("");
  }
  document.getElementById("ledgerSheetModal").classList.add("open");
}

function closeLedgerSheetModal() {
  document.getElementById("ledgerSheetModal").classList.remove("open");
}

function openExpenseSheetFromWarehouse() {
  var wh = getActiveWh();
  ensureWarehouseLedger(wh);
  var rows = (wh.ledger || []).filter(function(r) {
    return r.type === "expense" || r.type === "assembly" || r.type === "shipment";
  });
  if (!rows.length && Array.isArray(wh.logs)) {
    rows = wh.logs.map(function(l) {
      return {
        createdAt: l.ts || new Date().toISOString(),
        docId: l.docId || "LOG",
        type: l.type || "log",
        sku: l.sku || "",
        name: l.name || "",
        qty: l.qty || 0,
        amount: 0,
        note: l.note || ""
      };
    });
  }
  openLedgerSheetModal("Расходная ведомость — " + wh.name, rows);
}


// === IndexedDB Storage Layer + Quota Badge (v10.2) ===
var IDB_DB_NAME = "SkladProDB";
var IDB_STORE_NAME = "state_store";
var IDB_STATE_KEY = "sklad_pro_state_v1";
var idbDbInstance = null;

function openSkladIDB(callback) {
  if (idbDbInstance) { callback(null, idbDbInstance); return; }
  if (!window.indexedDB) { callback(new Error("IndexedDB unavailable"), null); return; }
  try {
    var req = window.indexedDB.open(IDB_DB_NAME, 1);
    req.onupgradeneeded = function(e) {
      var db = e.target.result;
      if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
        db.createObjectStore(IDB_STORE_NAME);
      }
    };
    req.onsuccess = function(e) {
      idbDbInstance = e.target.result;
      callback(null, idbDbInstance);
    };
    req.onerror = function() {
      callback(req.error || new Error("IDB open failed"), null);
    };
  } catch (err) {
    callback(err, null);
  }
}

function idbSaveStateAsync(stateObj) {
  openSkladIDB(function(err, db) {
    if (err || !db) return;
    try {
      var tx = db.transaction(IDB_STORE_NAME, "readwrite");
      var store = tx.objectStore(IDB_STORE_NAME);
      store.put(JSON.parse(JSON.stringify(stateObj)), IDB_STATE_KEY);
      tx.oncomplete = function() { updateStorageQuotaBadge(); };
    } catch (e) {}
  });
}

function idbLoadStateAsync(callback) {
  openSkladIDB(function(err, db) {
    if (err || !db) { callback(null); return; }
    try {
      var tx = db.transaction(IDB_STORE_NAME, "readonly");
      var store = tx.objectStore(IDB_STORE_NAME);
      var req = store.get(IDB_STATE_KEY);
      req.onsuccess = function() { callback(req.result || null); };
      req.onerror = function() { callback(null); };
    } catch (e) { callback(null); }
  });
}

function formatBytesHuman(bytes) {
  if (!bytes || bytes <= 0) return "0 КБ";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " КБ";
  return (bytes / (1024 * 1024)).toFixed(2) + " МБ";
}

function updateStorageQuotaBadge() {
  var badge = document.getElementById("storageQuotaBadge");
  if (!badge) return;
  var approxStateBytes = 0;
  try { approxStateBytes = new Blob([JSON.stringify(state)]).size; } catch (e) {}
  if (navigator.storage && typeof navigator.storage.estimate === "function") {
    navigator.storage.estimate().then(function(est) {
      var usage = est.usage || approxStateBytes;
      var quota = est.quota || 0;
      if (quota > 0) {
        var pct = Math.min(100, (usage / quota) * 100);
        badge.textContent = "IDB: " + formatBytesHuman(approxStateBytes) + " (" + pct.toFixed(1) + "% квоты)";
      } else {
        badge.textContent = "IDB: " + formatBytesHuman(approxStateBytes);
      }
    }).catch(function() {
      badge.textContent = "IDB: " + formatBytesHuman(approxStateBytes);
    });
  } else {
    badge.textContent = "IDB: " + formatBytesHuman(approxStateBytes);
  }
}


// === Multi-Sheet XLSX Reader + Import Preview Modal (v10.2) ===
var pendingImportContext = null;


function colRefToIndex(ref) {
  if (!ref) return -1;
  var m = String(ref).match(/^([A-Za-z]+)/);
  if (!m) return -1;
  var letters = m[1].toUpperCase();
  var idx = 0;
  for (var i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function parseXlsxSheetsOfflineAsync(arrayBuffer) {
  return unzipEntriesAsync(arrayBuffer).then(function(entries) {
    var parser = new DOMParser();
    var sharedStrings = [];
    if (entries["xl/sharedStrings.xml"]) {
      var ssDoc = parser.parseFromString(entries["xl/sharedStrings.xml"], "application/xml");
      var siNodes = ssDoc.getElementsByTagName("si");
      for (var i = 0; i < siNodes.length; i++) {
        var tNodes = siNodes[i].getElementsByTagName("t");
        var txt = "";
        for (var j = 0; j < tNodes.length; j++) txt += tNodes[j].textContent || "";
        sharedStrings.push(txt);
      }
    }

    var sheetDefs = [];
    if (entries["xl/workbook.xml"]) {
      var wbDoc = parser.parseFromString(entries["xl/workbook.xml"], "application/xml");
      var sheetNodes = wbDoc.getElementsByTagName("sheet");
      var relMap = {};
      if (entries["xl/_rels/workbook.xml.rels"]) {
        var relsDoc = parser.parseFromString(entries["xl/_rels/workbook.xml.rels"], "application/xml");
        var relNodes = relsDoc.getElementsByTagName("Relationship");
        for (var r = 0; r < relNodes.length; r++) {
          var rId = relNodes[r].getAttribute("Id");
          var target = relNodes[r].getAttribute("Target") || "";
          target = target.replace(/^\/+/, "");
          if (target.indexOf("xl/") !== 0) target = "xl/" + target;
          relMap[rId] = target;
        }
      }
      for (var s = 0; s < sheetNodes.length; s++) {
        var sName = sheetNodes[s].getAttribute("name") || ("Лист " + (s + 1));
        var rIdAttr = sheetNodes[s].getAttribute("r:id") || sheetNodes[s].getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
        var path = relMap[rIdAttr] || ("xl/worksheets/sheet" + (s + 1) + ".xml");
        sheetDefs.push({ name: sName, path: path });
      }
    }

    if (!sheetDefs.length) {
      var sheetKeys = Object.keys(entries).filter(function(k) {
        return /^xl\/worksheets\/sheet\d+\.xml$/i.test(k);
      }).sort();
      sheetDefs = sheetKeys.map(function(k, idx) {
        return { name: "Лист " + (idx + 1), path: k };
      });
    }

    var sheets = [];
    for (var k = 0; k < sheetDefs.length; k++) {
      var def = sheetDefs[k];
      var xml = entries[def.path];
      if (!xml) continue;
      var doc = parser.parseFromString(xml, "application/xml");
      var rowNodes = doc.getElementsByTagName("row");
      var rows = [];
      for (var ri = 0; ri < rowNodes.length; ri++) {
        var cNodes = rowNodes[ri].getElementsByTagName("c");
        var rowArr = [];
        for (var ci = 0; ci < cNodes.length; ci++) {
          var c = cNodes[ci];
          var ref = c.getAttribute("r") || "";
          var colIdx = colRefToIndex(ref);
          var cellType = c.getAttribute("t") || "";
          var val = "";
          if (cellType === "inlineStr") {
            var isNodes = c.getElementsByTagName("t");
            for (var ti = 0; ti < isNodes.length; ti++) val += isNodes[ti].textContent || "";
          } else {
            var vNodes = c.getElementsByTagName("v");
            if (vNodes.length > 0) {
              var rawV = vNodes[0].textContent || "";
              if (cellType === "s") {
                var sIdx = parseInt(rawV, 10);
                val = (sharedStrings[sIdx] !== undefined) ? sharedStrings[sIdx] : rawV;
              } else {
                val = rawV;
              }
            }
          }
          if (colIdx >= 0) rowArr[colIdx] = val;
        }
        var hasContent = rowArr.some(function(v) { return String(v || "").trim() !== ""; });
        if (hasContent) rows.push(rowArr);
      }
      sheets.push({ name: def.name, rows: rows });
    }
    return sheets;
  });
}


function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderImportPreviewSheet(sheetIdx) {
  if (!pendingImportContext || !pendingImportContext.sheets.length) return;
  var idx = Math.max(0, Math.min(pendingImportContext.sheets.length - 1, sheetIdx || 0));
  pendingImportContext.selectedSheetIdx = idx;
  var sheet = pendingImportContext.sheets[idx];
  var rows = sheet.rows || [];

  var headEl = document.getElementById("importPreviewHead");
  var bodyEl = document.getElementById("importPreviewBody");
  var statsEl = document.getElementById("importPreviewStats");
  var maxCols = 0;
  for (var i = 0; i < Math.min(rows.length, 30); i++) {
    if (rows[i].length > maxCols) maxCols = rows[i].length;
  }
  maxCols = Math.min(Math.max(maxCols, 1), 10);

  var headHtml = "<tr>";
  for (var c = 0; c < maxCols; c++) {
    var hVal = (rows[0] && rows[0][c] != null) ? String(rows[0][c]) : ("Кол. " + (c + 1));
    headHtml += '<th style="padding:6px 8px;border-bottom:1px solid var(--border);text-align:left;white-space:nowrap">' + escapeHtml(hVal) + "</th>";
  }
  headHtml += "</tr>";
  headEl.innerHTML = headHtml;

  var previewLimit = Math.min(rows.length, 15);
  var bodyHtml = "";
  for (var r = 0; r < previewLimit; r++) {
    bodyHtml += "<tr>";
    for (var col = 0; col < maxCols; col++) {
      var v = (rows[r] && rows[r][col] != null) ? String(rows[r][col]) : "";
      bodyHtml += '<td style="padding:5px 8px;border-bottom:1px solid #f1f5f9;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + escapeHtml(v) + "</td>";
    }
    bodyHtml += "</tr>";
  }
  if (!bodyHtml) {
    bodyHtml = '<tr><td colspan="' + maxCols + '" class="muted" style="padding:12px;text-align:center">Лист пуст</td></tr>';
  }
  bodyEl.innerHTML = bodyHtml;
  statsEl.textContent = "Строк на листе: " + rows.length + (rows.length > 15 ? " (показаны первые 15)" : "");
}

function openImportPreviewModal(ctx) {
  pendingImportContext = ctx;
  var sel = document.getElementById("importSheetSelect");
  var meta = document.getElementById("importPreviewMeta");
  meta.textContent = "Файл: " + ctx.fileName + " • Категория: " + (ctx.forcedCat || "текущая");
  sel.innerHTML = "";
  ctx.sheets.forEach(function(s, i) {
    var opt = document.createElement("option");
    opt.value = String(i);
    opt.textContent = s.name + " (" + s.rows.length + " строк)";
    sel.appendChild(opt);
  });
  sel.value = "0";
  renderImportPreviewSheet(0);
  document.getElementById("importPreviewModal").classList.remove("hidden");
}

function closeImportPreviewModal() {
  document.getElementById("importPreviewModal").classList.add("hidden");
  pendingImportContext = null;
}

// Diagnostic build: Service Worker registration disabled
var SKLAD_SW_DIAG_DISABLED = true;

var deferredPrompt;
var installBtn = document.getElementById('btnInstallApp');
window.addEventListener('beforeinstallprompt', function(e) {
  e.preventDefault();
  deferredPrompt = e;
  if (installBtn) installBtn.classList.remove('hidden');
});
if (installBtn) {
  installBtn.addEventListener('click', function() {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(function() {
      deferredPrompt = null;
      installBtn.classList.add('hidden');
    });
  });
}

var DEFAULT_ITEMS = [
  { sku: "CMP-001", name: "Аккумулятор Li-Ion 18650 3.7V 3400mAh", cat: "Комплектующие", unit: "шт.", qty: 120, min: 30, price: 420, loc: "Стеллаж А-1", bom: [] },
  { sku: "CMP-002", name: "Плата BMS 3S 12V 20A с балансировкой", cat: "Комплектующие", unit: "шт.", qty: 25, min: 15, price: 310, loc: "Стеллаж А-2", bom: [] },
  { sku: "CMP-003", name: "Светодиод ИК 850нм 3W (эмиттер)", cat: "Комплектующие", unit: "шт.", qty: 120, min: 50, price: 65, loc: "Кассетница Б-1", bom: [] },
  { sku: "CMP-004", name: "Драйвер светодиодный DC-DC 700mA", cat: "Комплектующие", unit: "шт.", qty: 13, min: 20, price: 190, loc: "Кассетница Б-2", bom: [] },
  { sku: "EXP-001", name: "Смазка силиконовая Molykote (туба 100г)", cat: "Расходники", unit: "шт.", qty: 6, min: 5, price: 1450, loc: "Шкаф химии В-1", bom: [] },
  { sku: "EXP-002", name: "Припой ПОС-61 с канифолью 1.0мм (500г)", cat: "Расходники", unit: "кат.", qty: 4, min: 3, price: 1850, loc: "Стеллаж Г-1", bom: [] },
  {
    sku: "PRD-001", name: "Блок питания автономный БПА-12В", cat: "Готовые изделия", unit: "шт.", qty: 11, min: 5, price: 4800, loc: "Зона отгрузки Д-1",
    bom: [
      { sku: "CMP-001", qty: 6 },
      { sku: "CMP-002", qty: 1 }
    ]
  },
  {
    sku: "PRD-002", name: "Модуль подсветки ИК-850 в сборе", cat: "Готовые изделия", unit: "шт.", qty: 6, min: 4, price: 3200, loc: "Зона отгрузки Д-1",
    bom: [
      { sku: "CMP-003", qty: 4 },
      { sku: "CMP-004", qty: 1 }
    ]
  },
  {
    sku: "KIT-001", name: "Комплект «Автономный свет» (БПА + ИК-850)", cat: "Комплекты", unit: "компл.", qty: 3, min: 2, price: 7800, loc: "Зона отгрузки Д-2",
    bom: [
      { sku: "PRD-001", qty: 1 },
      { sku: "PRD-002", qty: 1 }
    ]
  }
];

var DEFAULT_PARTNERS = [
  { id: "PRT-1", type: "Поставщик", name: "ООО «ЭнергоСнаб»", contact: "+7 (495) 210-44-12, Менеджер Игорь", products: "Аккумуляторы Li-Ion 18650, платы BMS 3S 12V, разъемы", note: "Оплата по счету, доставка ТК" },
  { id: "PRT-2", type: "Поставщик", name: "Чип и Дип / КитЛогистик", contact: "@kit_logistic_cn", products: "Светодиоды ИК 850нм, драйверы DC-DC, припой, термоусадка", note: "Поставки из РФ и Китая" },
  { id: "PRT-3", type: "Подрядчик", name: "Сборочный участок №1 (Сергей)", contact: "+7 (916) 555-32-11", products: "Блок питания автономный БПА-12В, Модуль подсветки ИК-850", note: "Полный цикл пайки и герметизации" },
  { id: "PRT-4", type: "Заказчик", name: "ООО «Восток-Тех»", contact: "+7 (903) 777-88-99, Дмитрий", products: "", note: "Регулярные отгрузки БПА и комплектов (СДЭК)" },
  { id: "PRT-5", type: "Заказчик", name: "АО «СпецСвязь»", contact: "zakupki@specsvyaz.ru", products: "", note: "Модули подсветки ИК-850" }
];

var DEFAULT_LOGS = [
  { date: "04.12.2026 10:15", type: "Приход", sku: "CMP-001", name: "Аккумулятор Li-Ion 18650 3.7V 3400mAh", qty: 100, note: "ООО «ЭнергоСнаб» • УПД №412" },
  { date: "04.12.2026 10:40", type: "Отгрузка", sku: "PRD-001", name: "Блок питания автономный БПА-12В", qty: 4, note: "ООО «Восток-Тех» • СДЭК" }
];

var DEFAULT_SHIPS = [
  { id: "ORD-102", cust: "АО «СпецСвязь»", sku: "PRD-002", name: "Модуль подсветки ИК-850 в сборе", qty: 3, status: "Готово к отгрузке", track: "Ожидает курьера" },
  { id: "ORD-103", cust: "ООО «Восток-Тех»", sku: "KIT-001", name: "Комплект «Автономный свет» (БПА + ИК-850)", qty: 2, status: "На упаковке", track: "СДЭК" }
];

function createDefaultMultiState() {
  return {
    activeWhId: "WH-1",
    warehouses: [
      {
        id: "WH-1",
        name: "Основной склад",
        desc: "Главный склад комплектующих и готовых изделий",
        items: JSON.parse(JSON.stringify(DEFAULT_ITEMS)),
        logs: JSON.parse(JSON.stringify(DEFAULT_LOGS)),
        ships: JSON.parse(JSON.stringify(DEFAULT_SHIPS))
      }
    ],
    partners: JSON.parse(JSON.stringify(DEFAULT_PARTNERS))
  };
}

function normalizeState(parsed) {
  if (!parsed || typeof parsed !== "object") return createDefaultMultiState();
  // Migrate from v3/v4/v5 flat format if warehouses array does not exist
  if (!Array.isArray(parsed.warehouses) || parsed.warehouses.length === 0) {
    var legacyItems = Array.isArray(parsed.items) ? parsed.items : JSON.parse(JSON.stringify(DEFAULT_ITEMS));
    legacyItems.forEach(function(i) {
      if (!Array.isArray(i.bom)) i.bom = [];
      else i.bom = deduplicateLinesByCanonicalKey(i.bom);
    });
    return {
      activeWhId: "WH-1",
      warehouses: [
        {
          id: "WH-1",
          name: "Основной склад",
          desc: "Перенесено из предыдущей версии",
          items: legacyItems,
          logs: Array.isArray(parsed.logs) ? parsed.logs : [],
          ships: Array.isArray(parsed.ships) ? parsed.ships : [],
          snapshots: Array.isArray(parsed.snapshots) ? parsed.snapshots : [],
          ledger: Array.isArray(parsed.ledger) ? parsed.ledger : []
        }
      ],
      partners: Array.isArray(parsed.partners) ? parsed.partners : JSON.parse(JSON.stringify(DEFAULT_PARTNERS))
    };
  }
  parsed.warehouses.forEach(function(w, idx) {
    if (!w || typeof w !== "object") {
      parsed.warehouses[idx] = { id: "WH-" + (idx + 1), name: "Склад " + (idx + 1), desc: "", items: [], logs: [], ships: [], snapshots: [], ledger: [] };
      return;
    }
    if (!w.id) w.id = "WH-" + (idx + 1);
    if (!w.name) w.name = "Склад " + (idx + 1);
    if (!Array.isArray(w.items)) w.items = [];
    w.items.forEach(function(i) {
      if (!i || typeof i !== "object") return;
      if (!Array.isArray(i.bom)) i.bom = [];
      else if (typeof deduplicateLinesByCanonicalKey === "function") i.bom = deduplicateLinesByCanonicalKey(i.bom);
      if (typeof i.qty !== "number" || isNaN(i.qty)) i.qty = Number(i.qty) || 0;
      if (typeof i.price !== "number" || isNaN(i.price)) i.price = Number(i.price) || 0;
      if (typeof i.min !== "number" || isNaN(i.min)) i.min = Number(i.min) || 0;
      if (!i.unit) i.unit = "шт.";
      if (!i.cat) i.cat = "Комплектующие";
    });
    if (!Array.isArray(w.logs)) w.logs = [];
    if (!Array.isArray(w.ships)) w.ships = [];
    if (!Array.isArray(w.snapshots)) w.snapshots = [];
    if (!Array.isArray(w.ledger)) w.ledger = [];
  });
  if (!Array.isArray(parsed.partners)) parsed.partners = JSON.parse(JSON.stringify(DEFAULT_PARTNERS));
  if (!parsed.activeWhId || !parsed.warehouses.some(function(w) { return w.id === parsed.activeWhId; })) {
    parsed.activeWhId = parsed.warehouses[0].id;
  }
  return parsed;
}

var storageAvailable = false;
function safeParseJsonDb(raw) {
  if (!raw || typeof raw !== "string") return null;
  try {
    var parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch (e) {
    return null;
  }
}

function loadInitialState() {
  var stEl = document.getElementById("storageStatus");
  try {
    var rawV6 = window.localStorage.getItem("sklad_pro_v6");
    var rawLegacy = window.localStorage.getItem("sklad_pro_v3");
    storageAvailable = true;
    if (stEl) stEl.textContent = "Автосохранение активно • Офлайн";
    var p6 = safeParseJsonDb(rawV6);
    if (p6) return normalizeState(p6);
    var p3 = safeParseJsonDb(rawLegacy);
    if (p3) return normalizeState(p3);
  } catch (e) {
    storageAvailable = false;
    if (stEl) stEl.textContent = "Сохраняйте резервную копию JSON";
  }
  return createDefaultMultiState();
}

var state = loadInitialState();
var currentCat = "Все";
var currentPartnerType = "Все";
var activeTab = "stock";

function getActiveWh() {
  var found = state.warehouses.find(function(w) { return w.id === state.activeWhId; });
  if (!found) {
    found = state.warehouses[0];
    state.activeWhId = found.id;
  }
  return found;
}

function saveState() {
  if (storageAvailable) {
    try {
      window.localStorage.setItem("sklad_pro_v6", JSON.stringify(state));
    } catch (e) {}
    idbSaveStateAsync(state);
  }
  updateKPI();
}

function renderWarehouseSelector() {
  var sel = document.getElementById("whSelect");
  sel.innerHTML = state.warehouses.map(function(w) {
    var selected = (w.id === state.activeWhId) ? " selected" : "";
    return '<option value="' + w.id + '"' + selected + '>' + w.name + ' (' + w.items.length + ' поз.)</option>';
  }).join("");

  var activeWh = getActiveWh();
  document.getElementById("logWhTitle").textContent = activeWh.name;
  document.getElementById("shipWhTitle").textContent = activeWh.name;
  document.getElementById("backupWhName").textContent = activeWh.name;
}

function updateKPI() {
  var wh = getActiveWh();
  document.getElementById("kpi-sku").textContent = wh.items.length;
  var totalSum = wh.items.reduce(function(acc, i) { return acc + (i.qty * i.price); }, 0);
  document.getElementById("kpi-sum").textContent = totalSum.toLocaleString("ru-RU") + " ₽";
  var lowCount = wh.items.filter(function(i) { return i.qty <= i.min; }).length;
  document.getElementById("kpi-low").textContent = lowCount;
  var readyCount = wh.items.filter(function(i) { return i.cat === "Готовые изделия" || i.cat === "Комплекты"; }).reduce(function(acc, i) { return acc + i.qty; }, 0);
  document.getElementById("kpi-ready").textContent = readyCount + " шт.";
  renderWarehouseSelector();
}


function escAttr(str) {
  return String(str == null ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function getItemNameBySku(sku) {
  var wh = getActiveWh();
  var found = wh.items.find(function(i) { return i.sku === sku; });
  return found ? found.name : sku;
}

function renderStock() {
  var wh = getActiveWh();
  var q = document.getElementById("searchInput").value.toLowerCase();
  var list = document.getElementById("stockList");
  list.innerHTML = "";

  var filtered = wh.items.filter(function(item) {
    var matchText = item.sku.toLowerCase().includes(q) || item.name.toLowerCase().includes(q) || (item.loc && item.loc.toLowerCase().includes(q));
    if (!matchText) return false;
    if (currentCat === "Все") return true;
    if (currentCat === "Дефицит") return item.qty <= item.min;
    return item.cat === currentCat;
  });

  if (filtered.length === 0) {
    var emptyMsg = wh.items.length === 0
      ? 'Склад «' + wh.name + '» пуст. Нажмите «+ Позиция» или загрузите позиции через «📥 Из файла».'
      : 'По вашему фильтру ничего не найдено';
    list.innerHTML = '<div style="text-align:center; padding:30px; color:var(--muted); grid-column:1/-1;">' + emptyMsg + '</div>';
    return;
  }

  filtered.forEach(function(item) {
    var badgeClass = "badge-ok", badgeText = "В норме";
    if (item.qty <= 0) { badgeClass = "badge-crit"; badgeText = "Нет в наличии"; }
    else if (item.qty <= item.min) { badgeClass = "badge-warn"; badgeText = "Заказать!"; }

    var isAssemblable = item.cat === "Готовые изделия" || item.cat === "Комплекты";
    var bomHtml = "";
    if (isAssemblable && item.bom && item.bom.length > 0) {
      var parts = item.bom.map(function(b) { return getItemNameBySku(b.sku) + " × " + b.qty; }).join("; ");
      var labelTitle = item.cat === "Комплекты" ? "изделия" : "комплектующие";
      bomHtml = '<div class="bom-preview"><b>Состав (' + labelTitle + '):</b> ' + parts + '</div>';
    }

    var safeSku = escAttr(item.sku);
    var buildBtnHtml = (isAssemblable && item.bom && item.bom.length > 0)
      ? '<button type="button" class="btn-op btn-build" data-build-sku="' + safeSku + '">⚙️ Собрать</button>'
      : '';

    var card = document.createElement("div");
    card.className = "item-card";
    card.innerHTML =
      '<div>' +
        '<div class="item-top">' +
          '<div>' +
            '<span class="item-sku">' + item.sku + '</span>' +
            '<span class="item-cat"> • ' + item.cat + '</span>' +
            '<div class="item-name">' + item.name + '</div>' +
          '</div>' +
          '<span class="badge ' + badgeClass + '">' + badgeText + '</span>' +
        '</div>' +
        '<div class="item-meta" style="margin-top:8px;">' +
          '<span>📍 ' + (item.loc || "Не указано") + '</span>' +
          '<span>💰 ' + item.price.toLocaleString("ru-RU") + ' ₽ / ' + item.unit + '</span>' +
        '</div>' +
        (bomHtml ? '<div style="margin-top:8px;">' + bomHtml + '</div>' : '') +
      '</div>' +
      '<div class="item-bottom">' +
        '<div class="stock-box">' +
          '<span class="stock-num">' + item.qty + '</span>' +
          '<span class="stock-unit">' + item.unit + '</span>' +
          '<span class="stock-min">(мин: ' + item.min + ')</span>' +
        '</div>' +
        '<div class="action-btns">' +
          buildBtnHtml +
          '<button type="button" class="btn-op btn-in" data-sku="' + safeSku + '" data-op="Приход">+ Приход</button>' +
          '<button type="button" class="btn-op btn-out" data-sku="' + safeSku + '" data-op="Расход">− Расход</button>' +
          '<button type="button" class="btn-op btn-edit" data-edit-sku="' + safeSku + '" title="Редактировать">✏️</button>' +
          '<button type="button" class="btn-op btn-del" data-del-sku="' + safeSku + '" title="Удалить">🗑️</button>' +
        '</div>' +
      '</div>';
    list.appendChild(card);
  });
}

function findLedgerDocIdForLog(wh, logEntry) {
  if (!wh || !Array.isArray(wh.ledger) || !logEntry) return "";
  var note = String(logEntry.note || "");
  var m = note.match(/\b(ORD-\d+|ASM-\d+|DOC-[A-Za-z0-9_-]+)\b/);
  if (!m) return "";
  var candidate = m[1];
  var hit = wh.ledger.find(function(r) {
    return r.docId === candidate && r.type !== "reversal" && !r.reversed;
  });
  return hit ? candidate : "";
}

function renderLogs() {
  var wh = getActiveWh();
  ensureWarehouseLedger(wh);
  var list = document.getElementById("logList");
  list.innerHTML = "";
  if (wh.logs.length === 0) {
    list.innerHTML = '<div style="text-align:center; padding:30px; color:var(--muted);">История операций по этому складу пуста</div>';
    return;
  }
  wh.logs.slice().reverse().forEach(function(l) {
    var isPlus = l.type === "Приход" || l.type === "Сборка (+)";
    var color = isPlus ? "var(--success)" : (l.type === "Отгрузка" ? "var(--primary)" : "var(--warning)");
    var sign = isPlus ? "+" : "−";
    var docId = findLedgerDocIdForLog(wh, l);
    var rbBtn = docId
      ? '<button type="button" class="btn-op" data-rollback-doc="' + escapeHtml(docId) + '" title="Откатить документ ' + escapeHtml(docId) + '">↩️</button>'
      : '';
    var el = document.createElement("div");
    el.className = "log-card";
    el.innerHTML =
      '<div class="log-info">' +
        '<h4>' + escapeHtml(l.name) + ' <span style="font-size:11px; color:var(--muted);">(' + escapeHtml(l.sku) + ')</span></h4>' +
        '<p>' + escapeHtml(l.date) + ' • <b>' + escapeHtml(l.type) + '</b> • ' + escapeHtml(l.note || "Без примечания") + (docId ? (' • <span style="color:var(--muted);">' + escapeHtml(docId) + '</span>') : '') + '</p>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:8px;">' +
        '<div class="log-qty" style="color:' + color + '">' + sign + escapeHtml(String(l.qty)) + '</div>' +
        rbBtn +
      '</div>';
    list.appendChild(el);
  });
}

function renderShips() {
  var wh = getActiveWh();
  var list = document.getElementById("shipList");
  list.innerHTML = "";
  if (wh.ships.length === 0) {
    list.innerHTML = '<div style="text-align:center; padding:30px; color:var(--muted); grid-column:1/-1;">Заказов на отгрузку с этого склада нет</div>';
    return;
  }
  wh.ships.forEach(function(s, idx) {
    var isDone = s.status === "Отгружено";
    var actionBtn = !isDone
      ? '<button type="button" class="btn-op btn-ship" data-ship-idx="' + idx + '">Отгрузить</button>'
      : '<span style="font-size:12px; color:var(--success); font-weight:700;">✓ Списано</span>';
    var el = document.createElement("div");
    el.className = "item-card";
    el.innerHTML =
      '<div class="item-top">' +
        '<div>' +
          '<span class="item-sku">' + s.id + '</span>' +
          '<span class="item-cat"> • ' + s.cust + '</span>' +
          '<div class="item-name">' + s.name + ' — ' + s.qty + ' шт.</div>' +
        '</div>' +
        '<span class="badge ' + (isDone ? 'badge-ok' : 'badge-warn') + '">' + escapeHtml(s.status) + '</span>' +
      '</div>' +
      '<div class="item-bottom">' +
        '<span style="font-size:12px; color:var(--muted);">🚚 ' + escapeHtml(s.track || "—") + (s.shippedAt ? (' • ' + escapeHtml(new Date(s.shippedAt).toLocaleDateString("ru-RU"))) : '') + '</span>' +
        '<div class="action-btns">' +
          actionBtn +
          (s.snapshotId ? ('<button type="button" class="btn-op" data-snap-id="' + escapeHtml(s.snapshotId) + '" title="Снимок / накладная">📄</button>') : '') +
          '<button type="button" class="btn-op btn-del" data-del-ship="' + idx + '" title="Удалить заказ">🗑️</button>' +
        '</div>' +
      '</div>';
    list.appendChild(el);
  });
}

function renderPartners() {
  var q = document.getElementById("partnerSearch").value.toLowerCase();
  var list = document.getElementById("partnerList");
  list.innerHTML = "";

  var filtered = state.partners.filter(function(p) {
    var matchText = p.name.toLowerCase().includes(q) ||
      (p.contact && p.contact.toLowerCase().includes(q)) ||
      (p.products && p.products.toLowerCase().includes(q)) ||
      (p.note && p.note.toLowerCase().includes(q));
    if (!matchText) return false;
    if (currentPartnerType === "Все") return true;
    return p.type === currentPartnerType;
  });

  if (filtered.length === 0) {
    list.innerHTML = '<div style="text-align:center; padding:30px; color:var(--muted); grid-column:1/-1;">Контрагенты не найдены</div>';
    return;
  }

  filtered.forEach(function(p) {
    var badgeClass = "badge-blue";
    if (p.type === "Поставщик") badgeClass = "badge-ok";
    else if (p.type === "Подрядчик") badgeClass = "badge-purple";

    var productsHtml = "";
    if (p.products && p.products.trim()) {
      var prodTitle = p.type === "Подрядчик" ? "Изготавливаемая продукция:" : (p.type === "Поставщик" ? "Поставляемая продукция:" : "Продукция:");
      productsHtml = '<div class="bom-preview" style="margin-top:6px;"><b>' + prodTitle + '</b> ' + escAttr(p.products) + '</div>';
    }
    var noteHtml = p.note ? '<div style="font-size:12px; color:var(--muted);">📝 ' + escAttr(p.note) + '</div>' : '';
    var card = document.createElement("div");
    card.className = "item-card";
    card.innerHTML =
      '<div>' +
        '<div class="item-top">' +
          '<div>' +
            '<span class="badge ' + badgeClass + '">' + escAttr(p.type) + '</span>' +
            '<div class="item-name" style="margin-top:6px;">' + escAttr(p.name) + '</div>' +
          '</div>' +
          '<div class="action-btns">' +
            '<button type="button" class="btn-op btn-edit" data-edit-partner="' + escAttr(p.id) + '">✏️</button>' +
            '<button type="button" class="btn-op btn-del" data-del-partner="' + escAttr(p.id) + '">🗑️</button>' +
          '</div>' +
        '</div>' +
        '<div class="item-meta" style="margin-top:6px;">' +
          '<span>📞 ' + escAttr(p.contact || "Контакт не указан") + '</span>' +
        '</div>' +
        productsHtml +
      '</div>' +
      noteHtml;
    list.appendChild(card);
  });
}

function renderWarehousesModalList() {
  var box = document.getElementById("whListContainer");
  box.innerHTML = state.warehouses.map(function(w) {
    var isCurrent = (w.id === state.activeWhId);
    var delBtn = state.warehouses.length > 1
      ? '<button type="button" class="btn-op btn-del" data-del-wh="' + w.id + '" title="Удалить склад">🗑️</button>'
      : '';
    return (
      '<div class="wh-list-item ' + (isCurrent ? 'active-wh' : '') + '">' +
        '<div style="flex:1; cursor:pointer;" data-select-wh="' + w.id + '">' +
          '<div style="font-weight:700; font-size:14px;">' + (isCurrent ? '✅ ' : '🏭 ') + w.name + '</div>' +
          '<div style="font-size:11px; color:var(--muted);">Позиций: ' + w.items.length + (w.desc ? ' • ' + w.desc : '') + '</div>' +
        '</div>' +
        '<div class="action-btns">' +
          '<button type="button" class="btn-op btn-edit" data-edit-wh="' + w.id + '" title="Переименовать склад">✏️</button>' +
          delBtn +
        '</div>' +
      '</div>'
    );
  }).join("");
}

function resetWhForm() {
  document.getElementById("whFormTitle").textContent = "➕ Добавить новый склад";
  document.getElementById("editWhId").value = "";
  document.getElementById("whNameInput").value = "";
  document.getElementById("whDescInput").value = "";
  document.getElementById("btnCancelWhEdit").classList.add("hidden");
}

function clearCurrentWarehouseAction() {
  var wh = getActiveWh();
  if (wh.items.length === 0) {
    alert("Склад «" + wh.name + "» уже пуст.");
    return;
  }
  if (!confirm("Вы уверены, что хотите ПОЛНОСТЬЮ ОЧИСТИТЬ склад «" + wh.name + "»?\n\nБудут удалены все позиции (" + wh.items.length + " шт.). Контрагенты и остальные склады останутся нетронутыми.")) {
    return;
  }
  if (!confirm("Подтвердите окончательное удаление всех товаров со склада «" + wh.name + "». Отменить это действие будет невозможно (если не сохранена копия JSON).")) {
    return;
  }
  pushUndoSnapshot("Очистка склада: " + wh.name);
  var countRemoved = wh.items.length;
  var now = new Date().toLocaleString("ru-RU", { day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit" });
  wh.items = [];
  wh.logs.push({
    date: now,
    type: "Расход",
    sku: "CLEAR",
    name: "Полная очистка склада («" + wh.name + "»)",
    qty: countRemoved,
    note: "Удалены все позиции"
  });
  saveState();
  renderStock();
  if (activeTab === "log") renderLogs();
  renderWarehousesModalList();
  alert("Склад «" + wh.name + "» полностью очищен.");
}

function closeModal(id) {
  document.getElementById(id).classList.remove("open");
}

function downloadFile(content, filename, mime) {
  var blob = new Blob([content], { type: mime });
  var a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function updateBomVisibility() {
  var cat = document.getElementById("newCat").value;
  var bomSec = document.getElementById("bomSection");
  var isKitOrProd = (cat === "Готовые изделия" || cat === "Комплекты");
  bomSec.classList.toggle("hidden", !isKitOrProd);
  document.getElementById("bomSectionTitle").textContent =
    cat === "Комплекты" ? "Состав комплекта (из готовых изделий):" : "Спецификация (из комплектующих/расходников):";
  recalcBomHint();
}

function addBomRowUI(selectedSku, qty) {
  var wh = getActiveWh();
  selectedSku = selectedSku || "";
  qty = qty || 1;
  var cat = document.getElementById("newCat").value;
  var currentEditingSku = document.getElementById("editOriginalSku").value;
  var container = document.getElementById("bomRowsContainer");

  var availableItems = wh.items.filter(function(i) {
    if (i.sku === currentEditingSku) return false;
    if (cat === "Комплекты") return i.cat === "Готовые изделия" || i.cat === "Комплектующие" || i.cat === "Расходники";
    return i.cat === "Комплектующие" || i.cat === "Расходники" || i.cat === "Готовые изделия";
  });

  if (availableItems.length === 0) {
    alert("Сначала добавьте комплектующие или готовые изделия на текущий склад.");
    return;
  }

  var row = document.createElement("div");
  row.className = "bom-row";
  var optionsHtml = availableItems.map(function(i) {
    var sel = (i.sku === selectedSku) ? " selected" : "";
    return '<option value="' + escAttr(i.sku) + '"' + sel + '>' + escAttr(i.sku) + ' — ' + escAttr(i.name) + ' (' + i.price + '₽)</option>';
  }).join("");

  row.innerHTML =
    '<select class="bom-sku-sel">' + optionsHtml + '</select>' +
    '<input type="number" class="bom-qty-inp" min="1" step="1" value="' + qty + '">' +
    '<button type="button" class="btn-op btn-del" style="padding:6px 9px;">✕</button>';

  row.querySelector("button").addEventListener("click", function() {
    pushBomUndoSnapshot();
    row.remove();
    recalcBomHint();
  });
  row.querySelector("select").addEventListener("change", function() {
    pushBomUndoSnapshot();
    recalcBomHint();
  });
  row.querySelector("input").addEventListener("input", recalcBomHint);
  container.appendChild(row);
  recalcBomHint();
}

var bomUndoStack = [];

function getCurrentBomEditorArray() {
  var arr = [];
  document.querySelectorAll("#bomRowsContainer .bom-row").forEach(function(r) {
    var bSku = r.querySelector(".bom-sku-sel").value;
    var bQty = parseInt(r.querySelector(".bom-qty-inp").value, 10) || 1;
    if (bSku && bQty > 0) arr.push({ sku: bSku, qty: bQty });
  });
  return arr;
}

function updateBomUndoBtnUI() {
  var btn = document.getElementById("btnUndoBom");
  if (!btn) return;
  var has = bomUndoStack.length > 0;
  btn.disabled = !has;
  btn.style.opacity = has ? "1" : "0.55";
  btn.textContent = has ? ("↩️ Назад (" + bomUndoStack.length + ")") : "↩️ Назад";
}

function pushBomUndoSnapshot() {
  bomUndoStack.push(JSON.stringify(getCurrentBomEditorArray()));
  if (bomUndoStack.length > 20) bomUndoStack.shift();
  updateBomUndoBtnUI();
}

function restoreBomEditorFromArray(arr) {
  var container = document.getElementById("bomRowsContainer");
  container.innerHTML = "";
  arr.forEach(function(b) { addBomRowUI(b.sku, b.qty); });
  recalcBomHint();
}

document.getElementById("btnUndoBom").addEventListener("click", function() {
  if (bomUndoStack.length === 0) return;
  var prevJson = bomUndoStack.pop();
  updateBomUndoBtnUI();
  restoreBomEditorFromArray(JSON.parse(prevJson));
});

document.getElementById("btnClearBomRows").addEventListener("click", function() {
  var current = getCurrentBomEditorArray();
  if (current.length === 0) return;
  pushBomUndoSnapshot();
  document.getElementById("bomRowsContainer").innerHTML = "";
  recalcBomHint();
});

document.getElementById("btnToggleManualBom").addEventListener("click", function() {
  var box = document.getElementById("manualBomBox");
  box.classList.toggle("hidden");
  if (!box.classList.contains("hidden")) {
    document.getElementById("manBomName").focus();
  }
});

document.getElementById("btnCancelManualBom").addEventListener("click", function() {
  document.getElementById("manualBomBox").classList.add("hidden");
});

document.getElementById("btnConfirmManualBom").addEventListener("click", function() {
  var wh = getActiveWh();
  var name = document.getElementById("manBomName").value.trim();
  var rawSku = document.getElementById("manBomSku").value.trim();
  var qty = parseInt(document.getElementById("manBomQty").value, 10) || 1;
  var cat = document.getElementById("manBomCat").value || "Комплектующие";
  var price = parseFloat(document.getElementById("manBomPrice").value) || 0;

  if (!name && !rawSku) return alert("Введите наименование или артикул компонента");
  if (qty <= 0) qty = 1;

  pushBomUndoSnapshot();

  // Search existing on warehouse by SKU or Name
  var existing = null;
  if (rawSku) existing = wh.items.find(function(i) { return i.sku.toLowerCase() === rawSku.toLowerCase(); });
  if (!existing && name) existing = wh.items.find(function(i) { return i.name.toLowerCase() === name.toLowerCase(); });

  if (!existing) {
    pushUndoSnapshot("Добавление компонента вручную: " + (name || rawSku));
    var prefix = cat === "Расходники" ? "EXP-" : (cat === "Готовые изделия" ? "PRD-" : "CMP-");
    var newSku = rawSku || (prefix + (wh.items.length + 101));
    while (wh.items.some(function(i) { return i.sku.toLowerCase() === newSku.toLowerCase(); })) {
      newSku += "-1";
    }
    existing = {
      sku: newSku,
      name: name || newSku,
      cat: cat,
      unit: "шт.",
      qty: 0,
      min: 5,
      price: price,
      loc: "",
      bom: []
    };
    wh.items.push(existing);
    saveState();
    renderStock();
  }

  addBomRowUI(existing.sku, qty);
  document.getElementById("manBomName").value = "";
  document.getElementById("manBomSku").value = "";
  document.getElementById("manBomQty").value = "1";
  document.getElementById("manBomPrice").value = "0";
  document.getElementById("manualBomBox").classList.add("hidden");
});


function recalcBomHint() {
  var wh = getActiveWh();
  var rows = document.querySelectorAll("#bomRowsContainer .bom-row");
  var sum = 0;
  rows.forEach(function(r) {
    var sku = r.querySelector(".bom-sku-sel").value;
    var q = parseFloat(r.querySelector(".bom-qty-inp").value) || 0;
    var item = wh.items.find(function(i) { return i.sku === sku; });
    if (item) sum += item.price * q;
  });
  document.getElementById("bomCostHint").textContent = rows.length > 0
    ? "Расчетная себестоимость компонентов: " + sum.toLocaleString("ru-RU") + " ₽"
    : "Добавьте позиции вручную или загрузите файл КД";
}

function processParsedBomRows(rowsArray, fileName) {
  pushBomUndoSnapshot();
  pushUndoSnapshot("Загрузка состава КД: " + fileName);
  var wh = getActiveWh();
  var currentEditingSku = document.getElementById("editOriginalSku").value;
  var addedToBom = 0;
  var createdNewItems = 0;

  rowsArray.forEach(function(entry) {
    var rawSku = String(entry.sku || "").trim();
    var rawName = String(entry.name || "").trim();
    var qty = parseInt(entry.qty, 10) || 1;
    var unit = String(entry.unit || "шт.").trim() || "шт.";
    var cat = String(entry.cat || "Комплектующие").trim() || "Комплектующие";
    var price = parseFloat(String(entry.price || "0").replace(",", ".").replace(/\s+/g, "")) || 0;

    if (!rawSku && !rawName) return;
    if (qty <= 0) qty = 1;

    var existing = null;
    if (rawSku) {
      existing = wh.items.find(function(i) { return i.sku.toLowerCase() === rawSku.toLowerCase(); });
    }
    if (!existing && rawName) {
      existing = wh.items.find(function(i) { return i.name.toLowerCase() === rawName.toLowerCase(); });
    }

    if (!existing) {
      var newGeneratedSku = rawSku || ("KD-" + (wh.items.length + 101));
      while (wh.items.some(function(i) { return i.sku.toLowerCase() === newGeneratedSku.toLowerCase(); })) {
        newGeneratedSku += "-1";
      }
      var validCats = ["Комплектующие", "Расходники", "Готовые изделия", "Комплекты"];
      if (validCats.indexOf(cat) === -1) cat = "Комплектующие";

      existing = {
        sku: newGeneratedSku,
        name: rawName || newGeneratedSku,
        cat: cat,
        unit: unit,
        qty: 0,
        min: 5,
        price: price,
        loc: "Из КД",
        bom: []
      };
      wh.items.push(existing);
      createdNewItems++;
    }

    if (existing.sku !== currentEditingSku) {
      addBomRowUI(existing.sku, qty);
      addedToBom++;
    }
  });

  if (createdNewItems > 0) {
    saveState();
    renderStock();
  }

  if (addedToBom > 0) {
    alert(
      "Спецификация из «" + fileName + "» загружена!\n" +
      "• Добавлено в состав изделия: " + addedToBom + " поз.\n" +
      "• Новых карточек создано на складе (с остатком 0): " + createdNewItems + " поз.\n\n" +
      "Не забудьте нажать «Сохранить» внизу формы."
    );
  } else {
    alert("Не удалось распознать позиции в файле. Проверьте, что в таблице есть столбцы: Артикул, Наименование, Количество.");
  }
}

function detectColumnMap(headerRow) {
  var map = { sku: -1, name: -1, qty: -1, unit: -1, cat: -1, price: -1, min: -1, loc: -1, matchedCount: 0 };
  if (!Array.isArray(headerRow)) return map;

  headerRow.forEach(function(cell, idx) {
    var h = String(cell == null ? "" : cell).toLowerCase().trim();
    if (!h || h === "№" || h === "no" || h === "n" || h.indexOf("№ п/п") !== -1) return;

    if (map.sku === -1 && (
      h.indexOf("артикул") !== -1 || h === "арт" || h.indexOf("арт.") !== -1 ||
      h.indexOf("sku") !== -1 || h.indexOf("обозначение") !== -1 ||
      h === "код" || h.indexOf("код товара") !== -1 || h.indexOf("код позиции") !== -1 ||
      h.indexOf("part") !== -1 || h.indexOf("децимал") !== -1
    )) {
      map.sku = idx;
      map.matchedCount++;
    } else if (map.name === -1 && (
      h.indexOf("наименование") !== -1 || h.indexOf("название") !== -1 ||
      h.indexOf("позиция") !== -1 || h.indexOf("товар") !== -1 ||
      h.indexOf("изделие") !== -1 || h.indexOf("деталь") !== -1 ||
      h.indexOf("компонент") !== -1 || h.indexOf("материал") !== -1 ||
      h === "name" || h === "title" || h.indexOf("описание") !== -1
    )) {
      map.name = idx;
      map.matchedCount++;
    } else if (map.qty === -1 && (
      h.indexOf("количество") !== -1 || h.indexOf("кол-во") !== -1 ||
      h.indexOf("кол.") !== -1 || h === "кол" || h.indexOf("остаток") !== -1 ||
      h.indexOf("qty") !== -1 || h.indexOf("count") !== -1 || h.indexOf("шт") !== -1
    )) {
      map.qty = idx;
      map.matchedCount++;
    } else if (map.price === -1 && (
      h.indexOf("цена") !== -1 || h.indexOf("стоимость") !== -1 ||
      h.indexOf("прайс") !== -1 || h === "price" || h === "cost"
    )) {
      map.price = idx;
      map.matchedCount++;
    } else if (map.unit === -1 && (
      h.indexOf("ед.") !== -1 || h.indexOf("единиц") !== -1 ||
      h === "ед" || h === "unit" || h.indexOf("изм") !== -1
    )) {
      map.unit = idx;
      map.matchedCount++;
    } else if (map.cat === -1 && (
      h.indexOf("категор") !== -1 || h.indexOf("группа") !== -1 ||
      h.indexOf("раздел") !== -1 || h.indexOf("тип") !== -1 || h === "category"
    )) {
      map.cat = idx;
      map.matchedCount++;
    } else if (map.min === -1 && (
      h.indexOf("мин") !== -1 || h.indexOf("неснижаем") !== -1 ||
      h.indexOf("резерв") !== -1 || h.indexOf("порог") !== -1
    )) {
      map.min = idx;
      map.matchedCount++;
    } else if (map.loc === -1 && (
      h.indexOf("место") !== -1 || h.indexOf("стеллаж") !== -1 ||
      h.indexOf("полка") !== -1 || h.indexOf("ячейка") !== -1 ||
      h.indexOf("хранен") !== -1 || h.indexOf("зона") !== -1 || h === "location"
    )) {
      map.loc = idx;
      map.matchedCount++;
    }
  });

  return map;
}

function parseNumberFlexible(val, fallback) {
  if (val === undefined || val === null || String(val).trim() === "") return fallback;
  var cleaned = String(val).replace(/\s+/g, "").replace(",", ".");
  var num = parseFloat(cleaned);
  return isNaN(num) ? fallback : num;
}

function mapRowsSmart(rows2D, defaultQty) {
  var nonEmptyRows = rows2D.filter(function(r) {
    return Array.isArray(r) && r.some(function(c) { return String(c == null ? "" : c).trim() !== ""; });
  });
  if (nonEmptyRows.length === 0) return [];

  var headerRowIdx = -1;
  var colMap = null;
  var scanLimit = Math.min(5, nonEmptyRows.length);
  for (var rIdx = 0; rIdx < scanLimit; rIdx++) {
    var candidateMap = detectColumnMap(nonEmptyRows[rIdx]);
    if (candidateMap.matchedCount >= 2 || (candidateMap.matchedCount === 1 && (candidateMap.name !== -1 || candidateMap.sku !== -1))) {
      headerRowIdx = rIdx;
      colMap = candidateMap;
      break;
    }
  }

  var parsed = [];
  var startDataIdx = headerRowIdx !== -1 ? headerRowIdx + 1 : 0;

  for (var i = startDataIdx; i < nonEmptyRows.length; i++) {
    var cols = nonEmptyRows[i].map(function(c) { return String(c == null ? "" : c).trim(); });
    if (cols.length < 1) continue;

    if (headerRowIdx !== -1 && colMap) {
      var skuVal = colMap.sku !== -1 ? (cols[colMap.sku] || "") : "";
      var nameVal = colMap.name !== -1 ? (cols[colMap.name] || "") : "";
      if (!skuVal && !nameVal) continue;

      var lowCheck = (nameVal || skuVal).toLowerCase();
      if (lowCheck === "итого" || lowCheck === "итого:" || lowCheck === "всего" || lowCheck === "всего:") continue;

      var qtyVal = colMap.qty !== -1 ? parseNumberFlexible(cols[colMap.qty], defaultQty) : defaultQty;
      var unitVal = colMap.unit !== -1 ? (cols[colMap.unit] || "шт.") : "шт.";
      var catVal = colMap.cat !== -1 ? (cols[colMap.cat] || "Комплектующие") : "Комплектующие";
      var priceVal = colMap.price !== -1 ? parseNumberFlexible(cols[colMap.price], 0) : 0;
      var minVal = colMap.min !== -1 ? parseInt(parseNumberFlexible(cols[colMap.min], 5), 10) : 5;
      var locVal = colMap.loc !== -1 ? (cols[colMap.loc] || "") : "";

      parsed.push({
        sku: skuVal,
        name: nameVal || skuVal,
        qty: qtyVal,
        unit: unitVal || "шт.",
        cat: catVal || "Комплектующие",
        price: priceVal,
        min: isNaN(minVal) ? 5 : minVal,
        loc: locVal
      });
    } else {
      if (cols.length < 2) continue;
      var offset = (/^\d+$/.test(cols[0]) && cols.length >= 3) ? 1 : 0;
      var c0 = cols[offset] || "";
      var c1 = cols[offset + 1] || "";
      var c2 = cols[offset + 2] || "";
      var c3 = cols[offset + 3] || "";
      var c4 = cols[offset + 4] || "";
      var c5 = cols[offset + 5] || "";
      var c6 = cols[offset + 6] || "";
      var c7 = cols[offset + 7] || "";

      if (cols.length - offset === 2 && !isNaN(parseNumberFlexible(c1, NaN))) {
        parsed.push({ sku: "", name: c0, qty: parseNumberFlexible(c1, defaultQty), unit: "шт.", cat: "Комплектующие", price: 0, min: 5, loc: "" });
      } else {
        parsed.push({
          sku: c0,
          name: c1 || c0,
          qty: c2 !== "" ? parseNumberFlexible(c2, defaultQty) : defaultQty,
          unit: c3 || "шт.",
          cat: c4 || "Комплектующие",
          price: c5 !== "" ? parseNumberFlexible(c5, 0) : 0,
          min: c6 !== "" ? parseInt(parseNumberFlexible(c6, 5), 10) : 5,
          loc: c7 || ""
        });
      }
    }
  }
  return parsed;
}

function splitCsvLineRespectingQuotes(line, sep) {
  var result = [];
  var cur = "";
  var inQuotes = false;
  for (var i = 0; i < line.length; i++) {
    var ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === sep && !inQuotes) {
      result.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function splitTextToRows2D(text) {
  var lines = text.split(/\r?\n/).map(function(l) { return l.trim(); }).filter(Boolean);
  if (lines.length === 0) return [];
  var sample = lines.slice(0, 5).join("\n");
  var sep = sample.indexOf(";") !== -1 ? ";" : (sample.indexOf("\t") !== -1 ? "\t" : ",");
  return lines.map(function(line) {
    return splitCsvLineRespectingQuotes(line, sep);
  });
}


// --- UNDO ("НАЗАД") HISTORY STACK ---
var undoStack = [];
var MAX_UNDO_STEPS = 25;

function pushUndoSnapshot(label) {
  try {
    undoStack.push({
      label: label || "Действие",
      snapshot: JSON.stringify(state)
    });
    if (undoStack.length > MAX_UNDO_STEPS) undoStack.shift();
    updateUndoButtonsUI();
  } catch (e) {}
}

function updateUndoButtonsUI() {
  var hasUndo = undoStack.length > 0;
  var topBtn = document.getElementById("btnUndoTop");
  var catBtn = document.getElementById("btnCatUndo");
  var lastLabel = hasUndo ? ("Отменить: " + undoStack[undoStack.length - 1].label) : "Нет действий для отмены";
  if (topBtn) {
    topBtn.disabled = !hasUndo;
    topBtn.style.opacity = hasUndo ? "1" : "0.5";
    topBtn.textContent = hasUndo ? ("↩️ Назад (" + undoStack.length + ")") : "↩️ Назад";
    topBtn.title = lastLabel;
  }
  if (catBtn) {
    catBtn.disabled = !hasUndo;
    catBtn.style.opacity = hasUndo ? "1" : "0.55";
    catBtn.textContent = hasUndo ? ("↩️ Назад (" + undoStack.length + ")") : "↩️ Назад";
    catBtn.title = lastLabel;
  }
}

function performGlobalUndo() {
  if (undoStack.length === 0) return;
  var entry = undoStack.pop();
  try {
    state = normalizeState(JSON.parse(entry.snapshot));
    saveState();
    renderStock();
    if (activeTab === "log") renderLogs();
    if (activeTab === "ship") renderShips();
    if (activeTab === "partners") renderPartners();
    updateUndoButtonsUI();
  } catch (e) {
    alert("Не удалось выполнить откат действия");
  }
}

document.getElementById("btnUndoTop").addEventListener("click", performGlobalUndo);
document.getElementById("btnCatUndo").addEventListener("click", performGlobalUndo);

// --- BUILT-IN OFFLINE XLSX (OOXML ZIP+XML) READER ---
// Allows reading .xlsx files 100% offline without external CDN!
function readU16LE(u8, off) { return u8[off] | (u8[off + 1] << 8); }
function readU32LE(u8, off) { return (u8[off] | (u8[off + 1] << 8) | (u8[off + 2] << 16) | (u8[off + 3] << 24)) >>> 0; }

function inflateRawAsync(compressedU8) {
  if (typeof DecompressionStream !== "undefined") {
    var ds = new DecompressionStream("deflate-raw");
    var writer = ds.writable.getWriter();
    writer.write(compressedU8);
    writer.close();
    return new Response(ds.readable).arrayBuffer().then(function(ab) { return new Uint8Array(ab); });
  }
  return Promise.reject(new Error("DecompressionStream unavailable"));
}

function unzipEntriesAsync(arrayBuffer) {
  var u8 = new Uint8Array(arrayBuffer);
  // Locate End of Central Directory (EOCD) signature 0x06054b50
  var eocdOff = -1;
  for (var i = u8.length - 22; i >= Math.max(0, u8.length - 65558); i--) {
    if (u8[i] === 0x50 && u8[i+1] === 0x4b && u8[i+2] === 0x05 && u8[i+3] === 0x06) {
      eocdOff = i;
      break;
    }
  }
  if (eocdOff === -1) return Promise.reject(new Error("Not a valid ZIP/XLSX archive"));

  var cdOffset = readU32LE(u8, eocdOff + 16);
  var totalEntries = readU16LE(u8, eocdOff + 10);
  var pos = cdOffset;
  var decoder = new TextDecoder("utf-8");
  var files = {};
  var tasks = [];

  for (var e = 0; e < totalEntries; e++) {
    if (readU32LE(u8, pos) !== 0x02014b50) break;
    var method = readU16LE(u8, pos + 10);
    var compSize = readU32LE(u8, pos + 20);
    var nameLen = readU16LE(u8, pos + 28);
    var extraLen = readU16LE(u8, pos + 30);
    var commentLen = readU16LE(u8, pos + 32);
    var localHeaderOff = readU32LE(u8, pos + 42);
    var fileName = decoder.decode(u8.subarray(pos + 46, pos + 46 + nameLen));
    pos += 46 + nameLen + extraLen + commentLen;

    if (fileName.endsWith("/")) continue;
    var lhNameLen = readU16LE(u8, localHeaderOff + 26);
    var lhExtraLen = readU16LE(u8, localHeaderOff + 28);
    var dataStart = localHeaderOff + 30 + lhNameLen + lhExtraLen;
    var compData = u8.subarray(dataStart, dataStart + compSize);

    (function(fn, m, cd) {
      if (m === 0) {
        files[fn] = decoder.decode(cd);
      } else if (m === 8) {
        tasks.push(
          inflateRawAsync(cd).then(function(rawBytes) {
            files[fn] = decoder.decode(rawBytes);
          })
        );
      }
    })(fileName, method, compData);
  }

  return Promise.all(tasks).then(function() { return files; });
}

function colLettersToIndex(letters) {
  var idx = 0;
  for (var i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function parseXlsxOfflineAsync(arrayBuffer) {
  return unzipEntriesAsync(arrayBuffer).then(function(files) {
    var parser = new DOMParser();
    var sharedStrings = [];
    if (files["xl/sharedStrings.xml"]) {
      var ssDoc = parser.parseFromString(files["xl/sharedStrings.xml"], "application/xml");
      var siNodes = ssDoc.getElementsByTagName("si");
      for (var i = 0; i < siNodes.length; i++) {
        var tNodes = siNodes[i].getElementsByTagName("t");
        var txt = "";
        for (var j = 0; j < tNodes.length; j++) txt += tNodes[j].textContent || "";
        sharedStrings.push(txt);
      }
    }

    // Find first worksheet XML
    var sheetPath = files["xl/worksheets/sheet1.xml"] ? "xl/worksheets/sheet1.xml" : null;
    if (!sheetPath) {
      var keys = Object.keys(files).filter(function(k) { return k.indexOf("xl/worksheets/sheet") === 0 && k.endsWith(".xml"); }).sort();
      if (keys.length > 0) sheetPath = keys[0];
    }
    if (!sheetPath) throw new Error("В книге Excel не найдено ни одного листа");

    var sheetDoc = parser.parseFromString(files[sheetPath], "application/xml");
    var rowNodes = sheetDoc.getElementsByTagName("row");
    var rows2D = [];

    for (var r = 0; r < rowNodes.length; r++) {
      var cNodes = rowNodes[r].getElementsByTagName("c");
      var rowArr = [];
      for (var c = 0; c < cNodes.length; c++) {
        var cell = cNodes[c];
        var ref = cell.getAttribute("r") || "";
        var letters = ref.replace(/[0-9]/g, "");
        var colIdx = letters ? colLettersToIndex(letters) : rowArr.length;
        var cellType = cell.getAttribute("t") || "";
        var val = "";

        if (cellType === "inlineStr") {
          var isT = cell.getElementsByTagName("t");
          for (var k = 0; k < isT.length; k++) val += isT[k].textContent || "";
        } else {
          var vNode = cell.getElementsByTagName("v")[0];
          if (vNode) {
            var rawV = vNode.textContent || "";
            if (cellType === "s") {
              var ssIdx = parseInt(rawV, 10);
              val = (!isNaN(ssIdx) && sharedStrings[ssIdx] !== undefined) ? sharedStrings[ssIdx] : rawV;
            } else {
              val = rawV;
            }
          }
        }
        rowArr[colIdx] = val;
      }
      rows2D.push(rowArr);
    }
    return rows2D;
  });
}

function readExcelFileOfflineFirst(file, onSuccess, onError) {
  var reader = new FileReader();
  reader.onload = function(ev) {
    var buf = ev.target.result;
    parseXlsxOfflineAsync(buf).then(function(rows2D) {
      onSuccess(rows2D);
    }).catch(function(offlineErr) {
      // Fallback to SheetJS (for legacy .xls binary format or older browsers)
      if (typeof XLSX !== "undefined") {
        try {
          var data = new Uint8Array(buf);
          var wb = XLSX.read(data, { type: "array" });
          var firstSheet = wb.Sheets[wb.SheetNames[0]];
          var jsonRows = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });
          onSuccess(jsonRows);
        } catch (e2) {
          onError(e2);
        }
      } else {
        loadSheetJsAndRun(function() {
          try {
            var data = new Uint8Array(buf);
            var wb = XLSX.read(data, { type: "array" });
            var firstSheet = wb.Sheets[wb.SheetNames[0]];
            var jsonRows = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });
            onSuccess(jsonRows);
          } catch (e3) {
            onError(e3);
          }
        }, function() {
          onError(new Error("Старый формат .xls требует интернет при первом открытии. Пересохраните файл как .xlsx или .csv — они работают 100% офлайн."));
        });
      }
    });
  };
  reader.onerror = function() { onError(new Error("Ошибка чтения файла с диска")); };
  reader.readAsArrayBuffer(file);
}

function parseDelimitedText(text) {
  return mapRowsSmart(splitTextToRows2D(text), 1);
}

function loadSheetJsAndRun(callback, onFail) {
  if (typeof XLSX !== "undefined") return callback();
  var s = document.createElement("script");
  s.src = "https://cdn.sheetjs.com/xlsx-0.20.1/package/dist/xlsx.full.min.js";
  s.onload = function() { callback(); };
  s.onerror = function() {
    if (typeof onFail === "function") onFail();
    alert("Нет доступа к серверу Excel-библиотеки (офлайн-режим). Сохраните файл в Excel как CSV (разделители — запятые) и загрузите его — CSV работает полностью без интернета.");
  };
  document.head.appendChild(s);
}

document.getElementById("inpBomFile").addEventListener("change", function(e) {
  var file = e.target.files[0];
  if (!file) return;
  var fileName = file.name;
  var ext = fileName.split(".").pop().toLowerCase();

  if (ext === "xlsx" || ext === "xls") {
    readExcelFileOfflineFirst(file, function(jsonRows) {
      var mapped = mapRowsSmart(jsonRows, 1);
      processParsedBomRows(mapped, fileName);
      e.target.value = "";
    }, function(err) {
      alert("Ошибка при чтении Excel-файла: " + err.message);
      e.target.value = "";
    });
  } else if (ext === "json") {
    var readerJson = new FileReader();
    readerJson.onload = function(ev) {
      try {
        var data = JSON.parse(ev.target.result);
        var arr = Array.isArray(data) ? data : (data.bom || data.items || []);
        processParsedBomRows(arr, fileName);
      } catch (err) {
        alert("Ошибка чтения JSON-файла");
      }
      e.target.value = "";
    };
    readerJson.readAsText(file, "UTF-8");
  } else {
    var readerTxt = new FileReader();
    readerTxt.onload = function(ev) {
      var rows = parseDelimitedText(ev.target.result);
      processParsedBomRows(rows, fileName);
      e.target.value = "";
    };
    readerTxt.readAsText(file, "UTF-8");
  }
});

// --- BULK STOCK IMPORT ---
var CAT_PRIORITY = {
  "Готовые изделия": 1,
  "Комплекты": 2,
  "Комплектующие": 3,
  "Расходники": 4
};

function processParsedStockRows(rowsArray, fileName, forcedCat) {
  var wh = getActiveWh();
  if (Array.isArray(rowsArray) && rowsArray.length > 1) {
    rowsArray = deduplicateLinesByCanonicalKey(rowsArray);
  }
  pushUndoSnapshot("Загрузка из файла: " + fileName);

  var addedCount = 0;
  var updatedCount = 0;
  var skippedPriorityCount = 0;
  var totalAddedQty = 0;
  var now = new Date().toLocaleString("ru-RU", { day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit" });

  rowsArray.forEach(function(entry) {
    var rawSku = String(entry.sku || "").trim();
    var rawName = String(entry.name || "").trim();
    var qty = parseInt(entry.qty, 10);
    if (isNaN(qty) || qty < 0) qty = 0;
    var unit = String(entry.unit || "шт.").trim() || "шт.";
    var cat = forcedCat ? forcedCat : (String(entry.cat || "Комплектующие").trim() || "Комплектующие");
    var price = parseFloat(String(entry.price || "0").replace(",", ".").replace(/\s+/g, "")) || 0;
    var minQty = (entry.min !== undefined && entry.min !== "" && !isNaN(parseInt(entry.min, 10))) ? parseInt(entry.min, 10) : 5;
    var loc = String(entry.loc || "").trim();

    if (!rawSku && !rawName) return;

    var validCats = ["Комплектующие", "Расходники", "Готовые изделия", "Комплекты"];
    if (validCats.indexOf(cat) === -1) {
      var catLow = cat.toLowerCase();
      if (catLow.indexOf("расход") !== -1) cat = "Расходники";
      else if (catLow.indexOf("готов") !== -1 || catLow.indexOf("издел") !== -1) cat = "Готовые изделия";
      else if (catLow.indexOf("компл") !== -1 && catLow.indexOf("комплект") === 0 && catLow.length <= 10) cat = "Комплекты";
      else cat = "Комплектующие";
    }

    var incomingPrio = CAT_PRIORITY[cat] || 3;

    // Find any existing item matching SKU or Name across ALL categories on this warehouse
    var existing = null;
    if (rawSku) {
      existing = wh.items.find(function(i) { return i.sku.toLowerCase() === rawSku.toLowerCase(); });
    }
    if (!existing && rawName) {
      existing = wh.items.find(function(i) { return i.name.toLowerCase() === rawName.toLowerCase(); });
    }

    if (existing) {
      var existingPrio = CAT_PRIORITY[existing.cat] || 3;
      // Priority rule: "Готовые изделия" (1) > "Комплекты" (2) > "Комплектующие" (3) > "Расходники" (4).
      // If item already exists in a higher-priority category (e.g. "Готовые изделия") and accidentally appears
      // in "Комплектующие" or "Расходники", DO NOT double-count it in total quantity!
      if (existingPrio < incomingPrio) {
        skippedPriorityCount++;
        return;
      }
      // If importing into a higher-priority category (e.g. "Готовые изделия") while it was in a lower one,
      // promote its category without creating a second card or double-counting
      var wasPromoted = false;
      if (incomingPrio < existingPrio) {
        existing.cat = cat;
        wasPromoted = true;
      }
      if (qty > 0) {
        if (wasPromoted && existing.qty === qty) {
          // Same quantity already counted when accidentally loaded into lower category — do not double-count
          skippedPriorityCount++;
        } else {
          existing.qty += qty;
          totalAddedQty += qty;
          wh.logs.push({
            date: now, type: "Приход", sku: existing.sku, name: existing.name, qty: qty,
            note: "Импорт из файла: " + fileName
          });
        }
      }
      if (price > 0) existing.price = price;
      if (loc) existing.loc = loc;
      if (entry.min !== undefined && entry.min !== "" && !isNaN(parseInt(entry.min, 10))) existing.min = minQty;
      updatedCount++;
    } else {
      var prefix = cat === "Готовые изделия" ? "PRD-" : (cat === "Комплекты" ? "KIT-" : (cat === "Расходники" ? "EXP-" : "CMP-"));
      var newSku = rawSku || (prefix + (wh.items.length + 101));
      while (wh.items.some(function(i) { return i.sku.toLowerCase() === newSku.toLowerCase(); })) {
        newSku += "-1";
      }
      var newItem = {
        sku: newSku,
        name: rawName || newSku,
        cat: cat,
        unit: unit,
        qty: qty,
        min: minQty,
        price: price,
        loc: loc,
        bom: []
      };
      wh.items.push(newItem);
      addedCount++;
      if (qty > 0) {
        totalAddedQty += qty;
        wh.logs.push({
          date: now, type: "Приход", sku: newItem.sku, name: newItem.name, qty: qty,
          note: "Новый товар из файла: " + fileName
        });
      }
    }
  });

  if (addedCount > 0 || updatedCount > 0 || skippedPriorityCount > 0) {
    saveState();
    renderStock();
    closeModal("backupModal");
    var summaryMsg =
      "Загрузка на склад «" + wh.name + "» из «" + fileName + "» завершена!\n" +
      "• Добавлено новых позиций: " + addedCount + "\n" +
      "• Обновлено существующих позиций: " + updatedCount + "\n" +
      "• Оприходовано единиц на склад: " + totalAddedQty;
    if (skippedPriorityCount > 0) {
      summaryMsg += "\n• Пропущено дублей (приоритет «Готовые изделия» / старшей категории): " + skippedPriorityCount;
    }
    alert(summaryMsg);
  } else {
    undoStack.pop();
    updateUndoButtonsUI();
    alert("Не удалось распознать позиции в файле. Проверьте, что в шапке таблицы есть хотя бы «Наименование» или «Артикул».");
  }
}

function parseStockDelimitedText(text) {
  return mapRowsSmart(splitTextToRows2D(text), 0);
}

function handleStockFileUpload(e, forcedCat) {
  var file = e.target.files[0];
  if (!file) return;
  var fileName = file.name;
  var ext = fileName.split(".").pop().toLowerCase();

  if (ext === "xlsx" || ext === "xlsm") {
    var fr = new FileReader();
    fr.onload = function(ev) {
      parseXlsxSheetsOfflineAsync(ev.target.result).then(function(sheets) {
        if (!sheets || !sheets.length) {
          alert("В файле не найдено листов с данными");
          e.target.value = "";
          return;
        }
        openImportPreviewModal({
          isXlsx: true,
          fileName: fileName,
          forcedCat: forcedCat,
          sheets: sheets,
          selectedSheetIdx: 0
        });
        e.target.value = "";
      }).catch(function() {
        readExcelFileOfflineFirst(file, function(jsonRows) {
          var mapped = mapRowsSmart(jsonRows, 0);
          processParsedStockRows(mapped, fileName, forcedCat);
          e.target.value = "";
        }, function(err) {
          alert("Ошибка при чтении Excel-файла: " + err.message);
          e.target.value = "";
        });
      });
    };
    fr.readAsArrayBuffer(file);
  } else if (ext === "xls") {
    readExcelFileOfflineFirst(file, function(jsonRows) {
      openImportPreviewModal({
        isXlsx: true,
        fileName: fileName,
        forcedCat: forcedCat,
        sheets: [{ name: fileName, rows: jsonRows }],
        selectedSheetIdx: 0
      });
      e.target.value = "";
    }, function(err) {
      alert("Ошибка при чтении Excel-файла: " + err.message);
      e.target.value = "";
    });
  } else {
    var readerTxt = new FileReader();
    readerTxt.onload = function(ev) {
      var rows = parseStockDelimitedText(ev.target.result);
      processParsedStockRows(rows, fileName, forcedCat);
      e.target.value = "";
    };
    readerTxt.readAsText(file, "UTF-8");
  }
}

document.getElementById("inpStockFile").addEventListener("change", handleStockFileUpload);
document.getElementById("inpStockFileTop").addEventListener("change", function(e) {
  var forced = UPLOADABLE_CATS.indexOf(currentCat) !== -1 ? currentCat : null;
  handleStockFileUpload(e, forced);
});

function openOpModal(sku, type) {
  var wh = getActiveWh();
  var item = wh.items.find(function(i) { return i.sku === sku; });
  if (!item) return;
  document.getElementById("opSku").value = sku;
  document.getElementById("opType").value = type;
  document.getElementById("opModalTitle").textContent = type === "Приход" ? "➕ Оформить приход" : "➖ Оформить расход";
  document.getElementById("opItemName").value = item.sku + " — " + item.name + " (ост: " + item.qty + ")";
  document.getElementById("opQty").value = 1;
  document.getElementById("opNote").value = "";

  var sel = document.getElementById("opPartnerSelect");
  var filteredPartners = state.partners.filter(function(p) {
    return type === "Приход" ? (p.type === "Поставщик" || p.type === "Подрядчик") : (p.type === "Подрядчик" || p.type === "Заказчик");
  });
  sel.innerHTML = '<option value="">— Без контрагента (внутреннее) —</option>' +
    filteredPartners.map(function(p) { return '<option value="' + p.name + '">' + p.type + ': ' + p.name + '</option>'; }).join("");

  document.getElementById("opModal").classList.add("open");
}

function openItemModal(editSku) {
  bomUndoStack = [];
  updateBomUndoBtnUI();
  document.getElementById("manualBomBox").classList.add("hidden");
  var wh = getActiveWh();
  var container = document.getElementById("bomRowsContainer");
  container.innerHTML = "";
  if (editSku) {
    var item = wh.items.find(function(i) { return i.sku === editSku; });
    if (!item) return;
    document.getElementById("itemModalTitle").textContent = "✏️ Редактировать позицию";
    document.getElementById("editOriginalSku").value = item.sku;
    document.getElementById("newSku").value = item.sku;
    document.getElementById("newName").value = item.name;
    document.getElementById("newCat").value = item.cat;
    document.getElementById("newQty").value = item.qty;
    document.getElementById("newMin").value = item.min;
    document.getElementById("newUnit").value = item.unit;
    document.getElementById("newPrice").value = item.price;
    document.getElementById("newLoc").value = item.loc || "";
    updateBomVisibility();
    if (item.bom && item.bom.length > 0) {
      item.bom.forEach(function(b) { addBomRowUI(b.sku, b.qty); });
    }
  } else {
    document.getElementById("itemModalTitle").textContent = "Новая позиция (" + wh.name + ")";
    document.getElementById("editOriginalSku").value = "";
    document.getElementById("newSku").value = "PRD-00" + (wh.items.length + 1);
    document.getElementById("newName").value = "";
    document.getElementById("newCat").value = "Готовые изделия";
    document.getElementById("newQty").value = 0;
    document.getElementById("newMin").value = 5;
    document.getElementById("newUnit").value = "шт.";
    document.getElementById("newPrice").value = 0;
    document.getElementById("newLoc").value = "";
    updateBomVisibility();
  }
  document.getElementById("itemModal").classList.add("open");
}

function openBuildModal(sku) {
  var wh = getActiveWh();
  var item = wh.items.find(function(i) { return i.sku === sku; });
  if (!item || !item.bom || item.bom.length === 0) return;
  document.getElementById("buildSku").value = sku;
  document.getElementById("buildItemName").value = item.sku + " — " + item.name;
  document.getElementById("buildQty").value = 1;

  var contractors = state.partners.filter(function(p) { return p.type === "Подрядчик"; });
  document.getElementById("buildContractorSelect").innerHTML =
    '<option value="Собственная сборка">Собственная сборка</option>' +
    contractors.map(function(c) { return '<option value="' + c.name + '">Подрядчик: ' + c.name + '</option>'; }).join("");

  updateBuildSummary();
  document.getElementById("buildModal").classList.add("open");
}

function updateBuildSummary() {
  var wh = getActiveWh();
  var sku = document.getElementById("buildSku").value;
  var qty = parseInt(document.getElementById("buildQty").value, 10) || 1;
  var item = wh.items.find(function(i) { return i.sku === sku; });
  var box = document.getElementById("buildSummaryList");
  if (!item) return;

  box.innerHTML = item.bom.map(function(b) {
    var comp = wh.items.find(function(i) { return i.sku === b.sku; });
    var need = b.qty * qty;
    var have = comp ? comp.qty : 0;
    var ok = have >= need;
    var color = ok ? '#166534' : '#dc2626';
    var fw = ok ? '400' : '700';
    var mark = ok ? '✓' : '⚠️ Не хватает!';
    return '<div style="color:' + color + '; font-weight:' + fw + ';">• ' + (comp ? comp.name : b.sku) + ': нужно <b>' + need + '</b> (на складе: ' + have + ') ' + mark + '</div>';
  }).join("");
}

function updatePartnerProductsUI() {
  var pType = document.getElementById("pType").value;
  var grp = document.getElementById("pProductsGroup");
  var lbl = document.getElementById("pProductsLabel");
  var inp = document.getElementById("pProducts");
  if (pType === "Поставщик") {
    grp.classList.remove("hidden");
    lbl.textContent = "Перечень поставляемой продукции";
    inp.placeholder = "Например: Аккумуляторы Li-Ion 18650, платы BMS, светодиоды, припой...";
  } else if (pType === "Подрядчик") {
    grp.classList.remove("hidden");
    lbl.textContent = "Перечень изготавливаемой продукции";
    inp.placeholder = "Например: Сборка блоков БПА-12В, пайка модулей ИК-850, фрезеровка корпусов...";
  } else {
    grp.classList.remove("hidden");
    lbl.textContent = "Закупаемая продукция / Специфика заказов";
    inp.placeholder = "Например: Комплекты «Автономный свет», мишени...";
  }
}

document.getElementById("pType").addEventListener("change", updatePartnerProductsUI);

function openPartnerModal(editId) {
  if (editId) {
    var p = state.partners.find(function(x) { return x.id === editId; });
    if (!p) return;
    document.getElementById("partnerModalTitle").textContent = "✏️ Редактировать контрагента";
    document.getElementById("editPartnerId").value = p.id;
    document.getElementById("pType").value = p.type;
    document.getElementById("pName").value = p.name;
    document.getElementById("pContact").value = p.contact || "";
    document.getElementById("pProducts").value = p.products || "";
    document.getElementById("pNote").value = p.note || "";
  } else {
    document.getElementById("partnerModalTitle").textContent = "Новый контрагент";
    document.getElementById("editPartnerId").value = "";
    var defaultType = (currentPartnerType !== "Все") ? currentPartnerType : "Поставщик";
    document.getElementById("pType").value = defaultType;
    document.getElementById("pName").value = "";
    document.getElementById("pContact").value = "";
    document.getElementById("pProducts").value = "";
    document.getElementById("pNote").value = "";
  }
  updatePartnerProductsUI();
  document.getElementById("partnerModal").classList.add("open");
}

// --- WAREHOUSE SWITCHER & MANAGEMENT LISTENERS ---
document.getElementById("whSelect").addEventListener("change", function() {
  state.activeWhId = this.value;
  saveState();
  renderStock();
  if (activeTab === "log") renderLogs();
  if (activeTab === "ship") renderShips();
});

document.getElementById("btnManageWh").addEventListener("click", function() {
  resetWhForm();
  renderWarehousesModalList();
  document.getElementById("whModal").classList.add("open");
});

document.getElementById("btnCancelWhEdit").addEventListener("click", resetWhForm);

document.getElementById("btnSaveWh").addEventListener("click", function() {
  var editId = document.getElementById("editWhId").value;
  var name = document.getElementById("whNameInput").value.trim();
  var desc = document.getElementById("whDescInput").value.trim();
  if (!name) return alert("Введите название склада");

  if (editId) {
    var w = state.warehouses.find(function(x) { return x.id === editId; });
    if (w) {
      w.name = name;
      w.desc = desc;
    }
  } else {
    var newId = "WH-" + Date.now();
    state.warehouses.push({
      id: newId,
      name: name,
      desc: desc,
      items: [],
      logs: [],
      ships: []
    });
    state.activeWhId = newId;
  }
  saveState();
  resetWhForm();
  renderWarehousesModalList();
  renderStock();
  if (activeTab === "log") renderLogs();
  if (activeTab === "ship") renderShips();
});

document.getElementById("whListContainer").addEventListener("click", function(e) {
  var selDiv = e.target.closest("[data-select-wh]");
  if (selDiv) {
    state.activeWhId = selDiv.getAttribute("data-select-wh");
    saveState();
    renderWarehousesModalList();
    renderStock();
    if (activeTab === "log") renderLogs();
    if (activeTab === "ship") renderShips();
    return;
  }
  var editBtn = e.target.closest("[data-edit-wh]");
  if (editBtn) {
    var w = state.warehouses.find(function(x) { return x.id === editBtn.getAttribute("data-edit-wh"); });
    if (w) {
      document.getElementById("whFormTitle").textContent = "✏️ Редактировать склад";
      document.getElementById("editWhId").value = w.id;
      document.getElementById("whNameInput").value = w.name;
      document.getElementById("whDescInput").value = w.desc || "";
      document.getElementById("btnCancelWhEdit").classList.remove("hidden");
    }
    return;
  }
  var delBtn = e.target.closest("[data-del-wh]");
  if (delBtn) {
    if (state.warehouses.length <= 1) return alert("Нельзя удалить единственный склад.");
    var delId = delBtn.getAttribute("data-del-wh");
    var wDel = state.warehouses.find(function(x) { return x.id === delId; });
    if (wDel && confirm("Удалить склад «" + wDel.name + "» вместе со всеми его остатками (" + wDel.items.length + " поз.)?")) {
      state.warehouses = state.warehouses.filter(function(x) { return x.id !== delId; });
      if (state.activeWhId === delId) state.activeWhId = state.warehouses[0].id;
      saveState();
      resetWhForm();
      renderWarehousesModalList();
      renderStock();
      if (activeTab === "log") renderLogs();
      if (activeTab === "ship") renderShips();
    }
  }
});

document.getElementById("btnClearWarehouse").addEventListener("click", clearCurrentWarehouseAction);
document.getElementById("btnClearWhInsideModal").addEventListener("click", clearCurrentWarehouseAction);

document.getElementById("searchInput").addEventListener("input", renderStock);
document.getElementById("partnerSearch").addEventListener("input", renderPartners);
document.getElementById("newCat").addEventListener("change", updateBomVisibility);
document.getElementById("btnAddBomRow").addEventListener("click", function() { pushBomUndoSnapshot(); addBomRowUI(); });
document.getElementById("buildQty").addEventListener("input", updateBuildSummary);

var UPLOADABLE_CATS = ["Комплектующие", "Расходники", "Готовые изделия", "Комплекты"];

function updateCatUploadBar() {
  var bar = document.getElementById("catUploadBar");
  var title = document.getElementById("catUploadTitle");
  var sub = document.getElementById("catUploadSub");
  var btnTpl = document.getElementById("btnCatTemplate");
  var lblUp = document.getElementById("lblCatUploadFile");
  bar.classList.remove("hidden");
  if (UPLOADABLE_CATS.indexOf(currentCat) !== -1) {
    title.textContent = "📥 Категория «" + currentCat + "» — загрузка списка из файла";
    sub.textContent = "Excel (.xlsx, .xls), CSV или TXT офлайн • «↩️ Назад» отменяет загрузку без удаления других позиций";
    btnTpl.classList.remove("hidden");
    lblUp.classList.remove("hidden");
  } else if (currentCat === "Дефицит") {
    title.textContent = "⚠️ Позиции с остатком ниже минимального";
    sub.textContent = "Офлайн-режим • Кнопка «↩️ Назад» отменяет последнее действие";
    btnTpl.classList.add("hidden");
    lblUp.classList.add("hidden");
  } else {
    title.textContent = "📦 Все позиции склада (приоритет: Готовые изделия → Комплекты → Комплектующие → Расходники)";
    sub.textContent = "Офлайн-режим • Кнопка «↩️ Назад» отменяет последнее действие";
    btnTpl.classList.add("hidden");
    lblUp.classList.add("hidden");
  }
  updateUndoButtonsUI();
}

document.getElementById("catFilters").addEventListener("click", function(e) {
  var btn = e.target.closest(".chip");
  if (!btn) return;
  currentCat = btn.getAttribute("data-cat");
  document.querySelectorAll("#catFilters .chip").forEach(function(c) { c.classList.remove("active"); });
  btn.classList.add("active");
  updateCatUploadBar();
  renderStock();
});

document.getElementById("inpCatStockFile").addEventListener("change", function(e) {
  var targetCat = UPLOADABLE_CATS.indexOf(currentCat) !== -1 ? currentCat : null;
  handleStockFileUpload(e, targetCat);
});

document.getElementById("btnCatTemplate").addEventListener("click", function() {
  if (currentCat === "Расходники") {
    var csvExp = "\uFEFF" +
      "Артикул;Наименование;Количество;Ед. изм.;Категория;Цена;Мин. запас;Место хранения\n" +
      "EXP-010;Флюс-гель безотмывочный RMA-223 (10мл);10;шт.;Расходники;290;5;Шкаф химии В-2\n" +
      "EXP-011;Очиститель контактов спрей 400мл;6;шт.;Расходники;450;3;Шкаф химии В-2\n" +
      "EXP-012;Трубка термоусадочная 6/2мм черная;50;м;Расходники;45;20;Стеллаж Г-2\n";
    downloadFile(csvExp, "Shablon_Raskhodniki.csv", "text/csv;charset=utf-8;");
  } else if (currentCat === "Готовые изделия") {
    var csvProd = "\uFEFF" +
      "Артикул;Наименование;Количество;Ед. изм.;Категория;Цена;Мин. запас;Место хранения\n" +
      "PRD-010;Мишень электронная МЭ-1 (в сборе);5;шт.;Готовые изделия;8500;3;Зона отгрузки Д-1\n" +
      "PRD-011;Пульт управления радиоканальный ПУ-2;8;шт.;Готовые изделия;4200;4;Зона отгрузки Д-1\n";
    downloadFile(csvProd, "Shablon_Gotovye_Izdeliya.csv", "text/csv;charset=utf-8;");
  } else if (currentCat === "Комплекты") {
    var csvKit = "\uFEFF" +
      "Артикул;Наименование;Количество;Ед. изм.;Категория;Цена;Мин. запас;Место хранения\n" +
      "KIT-010;Комплект полигонный «Стрелок-2» (2 мишени + пульт);3;компл.;Комплекты;19500;2;Зона отгрузки Д-2\n" +
      "KIT-011;Комплект ЗИП расширенный;4;компл.;Комплекты;3800;2;Зона отгрузки Д-2\n";
    downloadFile(csvKit, "Shablon_Komplekty.csv", "text/csv;charset=utf-8;");
  } else {
    var csvComp = "\uFEFF" +
      "Артикул;Наименование;Количество;Ед. изм.;Категория;Цена;Мин. запас;Место хранения\n" +
      "CMP-010;Контроллер заряда TP4056 Type-C;50;шт.;Комплектующие;85;20;Кассетница Б-3\n" +
      "CMP-011;Датчик вибрации SW-420;40;шт.;Комплектующие;70;15;Кассетница Б-4\n" +
      "CMP-012;Разъем герметичный GX16-4 (пара);30;компл.;Комплектующие;160;10;Стеллаж А-3\n";
    downloadFile(csvComp, "Shablon_Komplektuyushchie.csv", "text/csv;charset=utf-8;");
  }
});

document.getElementById("inpStockFileComp").addEventListener("change", function(e) {
  handleStockFileUpload(e, "Комплектующие");
});
document.getElementById("inpStockFileExp").addEventListener("change", function(e) {
  handleStockFileUpload(e, "Расходники");
});
document.getElementById("inpStockFileProd").addEventListener("change", function(e) {
  handleStockFileUpload(e, "Готовые изделия");
});
document.getElementById("inpStockFileKit").addEventListener("change", function(e) {
  handleStockFileUpload(e, "Комплекты");
});

document.getElementById("partnerFilters").addEventListener("click", function(e) {
  var btn = e.target.closest(".chip");
  if (!btn) return;
  currentPartnerType = btn.getAttribute("data-ptype");
  document.querySelectorAll("#partnerFilters .chip").forEach(function(c) { c.classList.remove("active"); });
  btn.classList.add("active");
  renderPartners();
});

document.getElementById("stockList").addEventListener("click", function(e) {
  var wh = getActiveWh();
  var opBtn = e.target.closest("[data-op]");
  if (opBtn) return openOpModal(opBtn.getAttribute("data-sku"), opBtn.getAttribute("data-op"));

  var buildBtn = e.target.closest("[data-build-sku]");
  if (buildBtn) return openBuildModal(buildBtn.getAttribute("data-build-sku"));

  var editBtn = e.target.closest("[data-edit-sku]");
  if (editBtn) return openItemModal(editBtn.getAttribute("data-edit-sku"));

  var delBtn = e.target.closest("[data-del-sku]");
  if (delBtn) {
    var sku = delBtn.getAttribute("data-del-sku");
    var itemIdx = wh.items.findIndex(function(i) { return String(i.sku) === String(sku); });
    if (itemIdx !== -1) {
      var item = wh.items[itemIdx];
      if (confirm("Удалить позицию «" + item.name + "» (" + item.sku + ") со склада?")) {
        pushUndoSnapshot("Удаление позиции: " + item.name);
        wh.items.splice(itemIdx, 1);
        wh.items.forEach(function(other) {
          if (Array.isArray(other.bom)) {
            other.bom = other.bom.filter(function(b) { return String(b.sku) !== String(sku); });
          }
        });
        saveState();
        renderStock();
      }
    }
  }
});

document.getElementById("shipList").addEventListener("click", function(e) {
  var wh = getActiveWh();
  var shipBtn = e.target.closest("[data-ship-idx]");
  if (shipBtn) {
    var idx = parseInt(shipBtn.getAttribute("data-ship-idx"), 10);
    var s = wh.ships[idx];
    if (!s || s.status === "Отгружено") return;
    ensureWarehouseLedger(wh);
    var isoNow = new Date().toISOString();
    var item = wh.items.find(function(i) { return i.sku === s.sku; });
    var unitPrice = item ? (Number(item.price) || 0) : 0;
    if (item) {
      item.qty = Math.max(0, item.qty - s.qty);
      var now = new Date().toLocaleString("ru-RU", { day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit" });
      wh.logs.push({ date: now, type: "Отгрузка", sku: item.sku, name: item.name, qty: s.qty, note: s.id + " • " + s.cust });
    }
    s.status = "Отгружено";
    s.shippedAt = isoNow;
    if (!s.snapshotId) {
      var fallbackSnap = createOperationSnapshot(wh, {
        docId: s.id,
        type: "shipment",
        title: "Отгрузка: " + (s.name || s.sku),
        kitSku: s.sku,
        kitName: s.name,
        qty: s.qty,
        partner: s.cust,
        components: [{
          sku: s.sku,
          name: s.name,
          unit: (item && item.unit) || "шт.",
          unitQty: s.qty,
          totalQty: s.qty,
          price: unitPrice,
          amount: s.qty * unitPrice
        }]
      });
      s.snapshotId = fallbackSnap.id;
    }
    appendLedgerEntry(wh, {
      docId: s.id,
      snapshotId: s.snapshotId,
      type: "shipment",
      sku: s.sku,
      name: s.name,
      qty: -Number(s.qty || 0),
      unit: (item && item.unit) || "шт.",
      price: unitPrice,
      note: "Отгрузка • " + (s.cust || "") + (s.track ? (" • Трек: " + s.track) : ""),
      createdAt: isoNow
    });
    saveState();
    renderShips();
    renderStock();
    return;
  }
  var delBtn = e.target.closest("[data-del-ship]");
  if (delBtn) {
    var delIdx = parseInt(delBtn.getAttribute("data-del-ship"), 10);
    if (confirm("Удалить этот заказ из списка отгрузок?")) {
      wh.ships.splice(delIdx, 1);
      saveState();
      renderShips();
    }
  }
});

document.getElementById("partnerList").addEventListener("click", function(e) {
  var editBtn = e.target.closest("[data-edit-partner]");
  if (editBtn) return openPartnerModal(editBtn.getAttribute("data-edit-partner"));

  var delBtn = e.target.closest("[data-del-partner]");
  if (delBtn) {
    var id = delBtn.getAttribute("data-del-partner");
    var p = state.partners.find(function(x) { return x.id === id; });
    if (p && confirm("Удалить контрагента «" + p.name + "»?")) {
      state.partners = state.partners.filter(function(x) { return x.id !== id; });
      saveState();
      renderPartners();
    }
  }
});

document.querySelectorAll(".nav-btn").forEach(function(btn) {
  btn.addEventListener("click", function() {
    activeTab = this.getAttribute("data-tab");
    document.querySelectorAll(".nav-btn").forEach(function(b) { b.classList.remove("active"); });
    this.classList.add("active");
    document.getElementById("view-stock").classList.toggle("hidden", activeTab !== "stock");
    document.getElementById("view-log").classList.toggle("hidden", activeTab !== "log");
    document.getElementById("view-ship").classList.toggle("hidden", activeTab !== "ship");
    document.getElementById("view-partners").classList.toggle("hidden", activeTab !== "partners");

    var fab = document.getElementById("fabAdd");
    if (activeTab === "stock") {
      fab.classList.remove("hidden");
      fab.textContent = "+ Позиция";
    } else if (activeTab === "partners") {
      fab.classList.remove("hidden");
      fab.textContent = "+ Контрагент";
    } else {
      fab.classList.add("hidden");
    }

    if (activeTab === "log") renderLogs();
    if (activeTab === "ship") renderShips();
    if (activeTab === "partners") renderPartners();
  });
});

document.querySelectorAll("[data-close]").forEach(function(btn) {
  btn.addEventListener("click", function() {
    closeModal(this.getAttribute("data-close"));
  });
});

document.getElementById("fabAdd").addEventListener("click", function() {
  if (activeTab === "partners") openPartnerModal();
  else openItemModal();
});

document.getElementById("btnSaveOp").addEventListener("click", function() {
  var wh = getActiveWh();
  var sku = document.getElementById("opSku").value;
  var type = document.getElementById("opType").value;
  var qty = parseInt(document.getElementById("opQty").value, 10);
  var partner = document.getElementById("opPartnerSelect").value;
  var rawNote = document.getElementById("opNote").value.trim();
  if (!qty || qty <= 0) return alert("Введите корректное количество");

  var item = wh.items.find(function(i) { return i.sku === sku; });
  pushUndoSnapshot(type + ": " + item.name + " (" + qty + ")");
  if (type === "Приход") item.qty += qty;
  else item.qty = Math.max(0, item.qty - qty);

  var fullNote = [partner, rawNote].filter(Boolean).join(" • ");
  var now = new Date().toLocaleString("ru-RU", { day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit" });
  wh.logs.push({ date: now, type: type, sku: item.sku, name: item.name, qty: qty, note: fullNote });
  saveState();
  renderStock();
  closeModal("opModal");
});

document.getElementById("btnConfirmBuild").addEventListener("click", function() {
  var wh = getActiveWh();
  var sku = document.getElementById("buildSku").value;
  var qty = parseInt(document.getElementById("buildQty").value, 10);
  var contractor = document.getElementById("buildContractorSelect").value;
  if (!qty || qty <= 0) return alert("Введите корректное количество");

  var item = wh.items.find(function(i) { return i.sku === sku; });
  if (!item) return;

  var shortages = [];
  item.bom.forEach(function(b) {
    var comp = wh.items.find(function(i) { return i.sku === b.sku; });
    var need = b.qty * qty;
    if (!comp || comp.qty < need) {
      shortages.push((comp ? comp.name : b.sku) + " (нужно " + need + ", есть " + (comp ? comp.qty : 0) + ")");
    }
  });

  if (shortages.length > 0) {
    var msg = "На складе не хватает компонентов:\n- " + shortages.join("\n- ") + "\n\nВсё равно провести сборку (остатки спишутся в 0)?";
    if (!confirm(msg)) return;
  }

  pushUndoSnapshot("Сборка: " + item.name + " (" + qty + " шт.)");
  var now = new Date().toLocaleString("ru-RU", { day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit" });

  item.bom.forEach(function(b) {
    var comp = wh.items.find(function(i) { return i.sku === b.sku; });
    var need = b.qty * qty;
    if (comp) {
      comp.qty = Math.max(0, comp.qty - need);
      wh.logs.push({
        date: now, type: "Расход (сборка)", sku: comp.sku, name: comp.name, qty: need,
        note: "На сборку: " + item.name + " (" + qty + " шт.) • " + contractor
      });
    }
  });

  item.qty += qty;
  wh.logs.push({
    date: now, type: "Сборка (+)", sku: item.sku, name: item.name, qty: qty,
    note: "Выпуск из сборки • " + contractor
  });

  var docIdBuild = "ASM-" + Date.now();
  var compList = (item.bom || []).map(function(b) {
    var compItem = wh.items.find(function(x) { return x.sku === b.sku; }) || {};
    var unitQty = Number(b.qty || 0);
    var totalQty = unitQty * qty;
    var price = Number(compItem.price || 0);
    return { sku: b.sku, name: compItem.name || b.name || b.sku, unit: compItem.unit || "шт.", unitQty: unitQty, totalQty: totalQty, price: price, amount: totalQty * price };
  });
  var snapBuild = createOperationSnapshot(wh, {
    docId: docIdBuild,
    type: "assembly",
    title: "Сборка комплекта: " + item.name,
    kitSku: item.sku,
    kitName: item.name,
    qty: qty,
    partner: contractor,
    components: compList
  });
  compList.forEach(function(c) {
    appendLedgerEntry(wh, {
      docId: docIdBuild,
      snapshotId: snapBuild.id,
      type: "assembly",
      sku: c.sku,
      name: c.name,
      qty: -c.totalQty,
      unit: c.unit,
      price: c.price,
      note: "Списание в сборку " + item.sku + " (" + contractor + ")"
    });
  });
  saveState();
  renderStock();
  closeModal("buildModal");
});

document.getElementById("btnSaveItem").addEventListener("click", function() {
  var wh = getActiveWh();
  var origSku = document.getElementById("editOriginalSku").value;
  var sku = document.getElementById("newSku").value.trim();
  var name = document.getElementById("newName").value.trim();
  if (!sku || !name) return alert("Укажите артикул и наименование");

  var cat = document.getElementById("newCat").value;
  var bom = [];
  if (cat === "Готовые изделия" || cat === "Комплекты") {
    document.querySelectorAll("#bomRowsContainer .bom-row").forEach(function(r) {
      var bSku = r.querySelector(".bom-sku-sel").value;
      var bQty = parseInt(r.querySelector(".bom-qty-inp").value, 10) || 1;
      if (bSku && bQty > 0) bom.push({ sku: bSku, qty: bQty });
    });
  }

  var itemData = {
    sku: sku,
    name: name,
    cat: cat,
    qty: parseInt(document.getElementById("newQty").value, 10) || 0,
    min: parseInt(document.getElementById("newMin").value, 10) || 0,
    unit: document.getElementById("newUnit").value.trim() || "шт.",
    price: parseFloat(document.getElementById("newPrice").value) || 0,
    loc: document.getElementById("newLoc").value.trim(),
    bom: bom
  };

  pushUndoSnapshot(origSku ? ("Редактирование: " + name) : ("Новая позиция: " + name));
  if (origSku) {
    var idx = wh.items.findIndex(function(i) { return i.sku === origSku; });
    if (idx !== -1) wh.items[idx] = itemData;
  } else {
    if (wh.items.some(function(i) { return i.sku === sku; })) return alert("Позиция с таким артикулом уже существует на этом складе!");
    wh.items.push(itemData);
  }

  saveState();
  renderStock();
  closeModal("itemModal");
});

document.getElementById("btnSavePartner").addEventListener("click", function() {
  var editId = document.getElementById("editPartnerId").value;
  var type = document.getElementById("pType").value;
  var name = document.getElementById("pName").value.trim();
  var contact = document.getElementById("pContact").value.trim();
  var products = document.getElementById("pProducts").value.trim();
  var note = document.getElementById("pNote").value.trim();
  if (!name) return alert("Укажите наименование контрагента");

  if (editId) {
    var idx = state.partners.findIndex(function(p) { return p.id === editId; });
    if (idx !== -1) state.partners[idx] = { id: editId, type: type, name: name, contact: contact, products: products, note: note };
  } else {
    state.partners.push({ id: "PRT-" + Date.now(), type: type, name: name, contact: contact, products: products, note: note });
  }
  saveState();
  renderPartners();
  closeModal("partnerModal");
});

document.getElementById("btnOpenShip").addEventListener("click", function() {
  var wh = getActiveWh();
  var custSel = document.getElementById("shipCustSelect");
  var customers = state.partners.filter(function(p) { return p.type === "Заказчик"; });
  custSel.innerHTML = customers.length > 0
    ? customers.map(function(c) { return '<option value="' + c.name + '">' + c.name + '</option>'; }).join("")
    : '<option value="Частный заказчик">Частный заказчик</option>';

  var sel = document.getElementById("shipSkuSelect");
  sel.innerHTML = wh.items.map(function(i) { return '<option value="' + i.sku + '">' + i.sku + ' — ' + i.name + ' (' + i.qty + ' ' + i.unit + ')</option>'; }).join("");
  document.getElementById("shipModal").classList.add("open");
});

document.getElementById("btnSaveShip").addEventListener("click", function() {
  var wh = getActiveWh();
  var cust = document.getElementById("shipCustSelect").value || "Частный заказчик";
  var sku = document.getElementById("shipSkuSelect").value;
  var qty = parseInt(document.getElementById("shipQty").value, 10) || 1;
  var track = document.getElementById("shipTrack").value.trim();
  var item = wh.items.find(function(i) { return i.sku === sku; });
  var ordDocId = "ORD-" + (100 + wh.ships.length + 1);
  var shipSnap = createOperationSnapshot(wh, {
    docId: ordDocId,
    type: "shipment",
    title: "Отгрузка: " + item.name,
    kitSku: sku,
    kitName: item.name,
    qty: qty,
    partner: cust,
    components: [{
      sku: sku,
      name: item.name,
      unit: item.unit || "шт.",
      unitQty: qty,
      totalQty: qty,
      price: Number(item.price || 0),
      amount: qty * Number(item.price || 0)
    }]
  });
  wh.ships.unshift({
    id: ordDocId,
    cust: cust, sku: sku, name: item.name, qty: qty,
    status: "Готово к отгрузке", track: track,
    createdAt: new Date().toISOString(),
    snapshotId: shipSnap.id
  });
  saveState();
  renderShips();
  closeModal("shipModal");
});

document.getElementById("btnOpenBackup").addEventListener("click", function() {
  document.getElementById("backupWhName").textContent = getActiveWh().name;
  document.getElementById("backupModal").classList.add("open");
});

document.getElementById("btnExpStockTemplate").addEventListener("click", function() {
  var csv = "﻿" +
    "Артикул;Наименование;Количество;Ед. изм.;Категория;Цена;Мин. запас;Место хранения\n" +
    "CMP-010;Контроллер заряда TP4056 Type-C;50;шт.;Комплектующие;85;20;Кассетница Б-3\n" +
    "CMP-011;Датчик вибрации SW-420;40;шт.;Комплектующие;70;15;Кассетница Б-4\n" +
    "EXP-010;Флюс-гель безотмывочный RMA-223 (10мл);10;шт.;Расходники;290;5;Шкаф химии В-2\n";
  downloadFile(csv, "Shablon_Prihod_Sklad.csv", "text/csv;charset=utf-8;");
});

document.getElementById("btnExpStock").addEventListener("click", function() {
  var wh = getActiveWh();
  var csv = "﻿" + "Склад;Артикул;Наименование;Категория;Ед. изм.;Остаток;Мин. запас;Цена;Сумма;Место хранения;Состав (BOM)\n";
  wh.items.forEach(function(i) {
    var bomStr = (i.bom && i.bom.length) ? i.bom.map(function(b) { return b.sku + "x" + b.qty; }).join(", ") : "";
    csv += '"' + wh.name + '";' + i.sku + ';"' + i.name + '";' + i.cat + ';' + i.unit + ';' + i.qty + ';' + i.min + ';' + i.price + ';' + (i.qty * i.price) + ';"' + (i.loc || "") + '";"' + bomStr + '"\n';
  });
  downloadFile(csv, "Sklad_Ostatki_v10_2.csv", "text/csv;charset=utf-8;");
});

document.getElementById("btnExpLog").addEventListener("click", function() {
  var wh = getActiveWh();
  var csv = "﻿" + "Склад;Дата;Операция;Артикул;Наименование;Количество;Примечание\n";
  wh.logs.forEach(function(l) {
    csv += '"' + wh.name + '";' + l.date + ';' + l.type + ';' + l.sku + ';"' + l.name + '";' + l.qty + ';"' + (l.note || "") + '"\n';
  });
  downloadFile(csv, "Sklad_Zhurnal_v10_2.csv", "text/csv;charset=utf-8;");
});

document.getElementById("btnExpPartners").addEventListener("click", function() {
  var csv = "\uFEFF" + "Тип;Наименование;Контакт;Поставляемая / изготавливаемая продукция;Примечание\n";
  state.partners.forEach(function(p) {
    csv += p.type + ';"' + p.name + '";"' + (p.contact || "") + '";"' + (p.products || "") + '";"' + (p.note || "") + '"\n';
  });
  downloadFile(csv, "Sklad_Kontragenty_v10_2.csv", "text/csv;charset=utf-8;");
});

document.getElementById("btnExpKdTemplate").addEventListener("click", function() {
  var csv = "﻿" +
    "Артикул;Наименование;Количество;Ед. изм.;Категория;Цена\n" +
    "CMP-001;Аккумулятор Li-Ion 18650 3.7V 3400mAh;4;шт.;Комплектующие;420\n" +
    "CMP-003;Светодиод ИК 850нм 3W (эмиттер);6;шт.;Комплектующие;65\n" +
    "MSH-001;Корпус мишени металлический (порошок);1;шт.;Комплектующие;1250\n" +
    "MSH-002;Датчик удара пьезокерамический;2;шт.;Комплектующие;180\n" +
    "EXP-003;Герметик силиконовый нейтральный;1;шт.;Расходники;350\n";
  downloadFile(csv, "Shablon_KD_Specifikaciya.csv", "text/csv;charset=utf-8;");
});

document.getElementById("btnExpJson").addEventListener("click", function() {
  downloadFile(JSON.stringify(state, null, 2), "SkladPro_Backup_v10_2.json", "application/json");
});

document.getElementById("inpImpJson").addEventListener("change", function(e) {
  var file = e.target.files[0];
  if (!file) return;
  var reader = new FileReader();
  reader.onload = function(ev) {
    try {
      var parsed = JSON.parse(ev.target.result);
      state = normalizeState(parsed);
      saveState();
      renderStock();
      if (activeTab === "log") renderLogs();
      if (activeTab === "ship") renderShips();
      if (activeTab === "partners") renderPartners();
      closeModal("backupModal");
      alert("База успешно загружена! Складов в базе: " + state.warehouses.length);
    } catch (err) { alert("Ошибка чтения файла"); }
  };
  reader.readAsText(file);
});

document.getElementById("btnReset").addEventListener("click", function() {
  if (!confirm("Сбросить все склады и данные к исходным демо-примерам?")) return;
  try {
    window.localStorage.removeItem("sklad_pro_v6");
    window.localStorage.removeItem("sklad_pro_v3");
  } catch(e) {}
  state = createDefaultMultiState();
  saveState();
  renderStock();
  if (activeTab === "log") renderLogs();
  if (activeTab === "ship") renderShips();
  if (activeTab === "partners") renderPartners();
  closeModal("backupModal");
});

try {
  updateKPI();
  updateCatUploadBar();
  renderStock();
} catch (initErr) {
  console.error("Init render error:", initErr);
  try {
    state = createDefaultMultiState();
    renderWarehouseSelector();
    updateKPI();
    updateCatUploadBar();
    renderStock();
  } catch (e2) {}
}

document.getElementById("importSheetSelect").addEventListener("change", function(e) {
  renderImportPreviewSheet(parseInt(e.target.value, 10) || 0);
});
document.getElementById("btnCloseImportPreview").addEventListener("click", closeImportPreviewModal);
document.getElementById("btnCancelImportPreview").addEventListener("click", closeImportPreviewModal);
document.getElementById("btnConfirmImportPreview").addEventListener("click", function() {
  if (!pendingImportContext) return;
  var ctx = pendingImportContext;
  var sheet = ctx.sheets[ctx.selectedSheetIdx || 0];
  closeImportPreviewModal();
  if (sheet && sheet.rows) {
    if (ctx.isXlsx) {
      var mapped = mapRowsSmart(sheet.rows, 0);
      processParsedStockRows(mapped, ctx.fileName + " [" + sheet.name + "]", ctx.forcedCat);
    } else {
      processParsedStockRows(sheet.rows, ctx.fileName, ctx.forcedCat);
    }
  }
});

idbLoadStateAsync(function(idbState) {
  try {
    if (idbState && Array.isArray(idbState.warehouses) && idbState.warehouses.length) {
      var lsRaw = null;
      try { lsRaw = window.localStorage.getItem("sklad_pro_v6"); } catch (e) {}
      var lsState = safeParseJsonDb(lsRaw);
      var idbTs = Date.parse(idbState.updatedAt || "") || 0;
      var lsTs = Date.parse((lsState && lsState.updatedAt) || "") || 0;
      if (!lsState || idbTs >= lsTs) {
        state = normalizeState(idbState);
        if (state && Array.isArray(state.warehouses)) {
          state.warehouses.forEach(function(w) {
            if (typeof sanitizeWarehouseBomDuplicates === "function") sanitizeWarehouseBomDuplicates(w);
          });
        }
        renderWarehouseSelector();
        updateKPI();
        updateCatUploadBar();
        renderStock();
      }
    }
  } catch (idbErr) {
    console.warn("IDB hydration fallback:", idbErr);
  }
  try { updateStorageQuotaBadge(); } catch (qErr) {}
});


document.getElementById("btnCloseSnapshotModal").addEventListener("click", closeSnapshotModal);
document.getElementById("btnDoneSnapshotModal").addEventListener("click", closeSnapshotModal);
document.getElementById("btnPrintSnapshot").addEventListener("click", function() { window.print(); });
document.getElementById("btnExportSnapshotCsv").addEventListener("click", function() {
  if (!activeSnapshotRecord) return;
  var rows = (activeSnapshotRecord.components || []).map(function(c) {
    return [activeSnapshotRecord.docId, c.sku, c.name, c.totalQty, c.unit, c.price, c.amount];
  });
  downloadCsvFile("snapshot_" + activeSnapshotRecord.docId + ".csv",
    ["Документ", "Артикул", "Наименование", "Количество", "Ед.", "Цена", "Сумма"], rows);
});

document.getElementById("btnCloseLedgerSheet").addEventListener("click", closeLedgerSheetModal);
document.getElementById("btnDoneLedgerSheet").addEventListener("click", closeLedgerSheetModal);
document.getElementById("btnPrintLedgerSheet").addEventListener("click", function() { window.print(); });
document.getElementById("btnExportLedgerCsv").addEventListener("click", function() {
  var rows = (activeLedgerSheetRows || []).map(function(r) {
    return [r.createdAt, r.docId, r.type, r.sku, r.name, r.qty, r.amount, r.note];
  });
  downloadCsvFile("expense_sheet_v10_3.csv",
    ["Дата", "Документ", "Тип", "Артикул", "Наименование", "Количество", "Сумма", "Примечание"], rows);
});
document.getElementById("btnExportLedgerJson").addEventListener("click", function() {
  var blob = new Blob([JSON.stringify(activeLedgerSheetRows || [], null, 2)], { type: "application/json;charset=utf-8;" });
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url;
  a.download = "expense_sheet_v10_3.json";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
});


// === v10.4 UI Wiring: Expense Sheet, Latest Snapshot & Shipment Snapshot Viewer ===
(function() {
  var btnSheet = document.getElementById("btnOpenExpenseSheet");
  if (btnSheet) btnSheet.addEventListener("click", openExpenseSheetFromWarehouse);

  var btnLatestSnap = document.getElementById("btnOpenLatestSnapshot");
  if (btnLatestSnap) btnLatestSnap.addEventListener("click", function() {
    var wh = getActiveWh();
    ensureWarehouseLedger(wh);
    if (!wh.snapshots.length) {
      alert("Снимков сборок или отгрузок по этому складу пока нет.");
      return;
    }
    openSnapshotModalById(wh.snapshots[0].id);
  });

  document.addEventListener("click", function(e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-snap-id]") : null;
    if (t) {
      var sid = t.getAttribute("data-snap-id");
      if (sid) openSnapshotModalById(sid);
    }
  });
})();


// === v10.5 Module: BOM/KP Deduplication & Soft SW Update Notification ===
function deduplicateLinesByCanonicalKey(lines) {
  if (!Array.isArray(lines)) return [];
  var map = {};
  var order = [];
  lines.forEach(function(line) {
    var key = canonicalItemKey(line.sku, line.name);
    var qty = Number(line.qty != null ? line.qty : (line.totalQty || 0)) || 0;
    var price = Number(line.price || 0) || 0;
    if (!map[key]) {
      map[key] = Object.assign({}, line, { qty: qty, price: price });
      order.push(key);
    } else {
      map[key].qty = (Number(map[key].qty) || 0) + qty;
      if (!map[key].price && price) map[key].price = price;
    }
  });
  return order.map(function(k) { return map[k]; });
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("controllerchange", function() {
    var st = document.getElementById("storageStatus");
    if (st) st.textContent = "Офлайн-режим • Обновление применено";
  });
}


// === v10.6 Module: Debounced Search & Safe BOM/Inventory Hygiene ===
var searchDebounceTimer = null;
(function() {
  var searchInp = document.getElementById("searchInput");
  if (!searchInp) return;
  var prevHandler = searchInp.oninput;
  searchInp.addEventListener("input", function() {
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(function() {
      if (typeof renderStock === "function") renderStock();
    }, 140);
  });
})();

function sanitizeWarehouseBomDuplicates(wh) {
  if (!wh || !Array.isArray(wh.items)) return 0;
  var cleaned = 0;
  wh.items.forEach(function(item) {
    if (Array.isArray(item.bom) && item.bom.length > 1) {
      var before = item.bom.length;
      item.bom = deduplicateLinesByCanonicalKey(item.bom);
      if (item.bom.length < before) cleaned += (before - item.bom.length);
    }
  });
  return cleaned;
}


// === v10.7 Module: Selective Doc Rollback & Soft SW Update Banner ===
function rollbackWarehouseDocument(docId) {
  var wh = getActiveWh();
  if (!wh || !docId) return { ok: false, reason: "Нет склада или документа" };
  ensureWarehouseLedger(wh);
  var entries = wh.ledger.filter(function(r) { return r.docId === docId && !r.reversed; });
  if (!entries.length) return { ok: false, reason: "Проводки для отката не найдены" };
  pushUndoSnapshot("Откат документа " + docId);
  var restored = 0;
  entries.forEach(function(r) {
    var delta = -Number(r.qty || 0);
    var item = wh.items.find(function(i) {
      return (r.sku && i.sku === r.sku) || canonicalItemKey(i.sku, i.name) === canonicalItemKey(r.sku, r.name);
    });
    if (item) {
      item.qty = Math.max(0, (Number(item.qty) || 0) + delta);
      restored++;
    }
    r.reversed = true;
    appendLedgerEntry(wh, {
      docId: "REV-" + docId,
      snapshotId: r.snapshotId || "",
      type: "reversal",
      sku: r.sku,
      name: r.name,
      qty: delta,
      unit: r.unit || "шт.",
      price: r.price || 0,
      note: "Откат документа " + docId
    });
  });
  if (Array.isArray(wh.ships)) {
    wh.ships.forEach(function(s) {
      if (s && s.id === docId) {
        s.status = "Откатано";
        s.rolledBackAt = new Date().toISOString();
      }
    });
  }
  saveState();
  renderStock();
  if (typeof renderLogs === "function") renderLogs();
  if (typeof renderShips === "function") renderShips();
  return { ok: true, restored: restored };
}

function showSoftSwUpdateBanner(reg) {
  if (!reg || !reg.waiting) return;
  if (document.getElementById("swUpdateBanner")) return;
  var bar = document.createElement("div");
  bar.id = "swUpdateBanner";
  bar.style.cssText = "position:fixed;bottom:76px;right:16px;z-index:9999;background:#0f172a;color:#fff;padding:10px 14px;border-radius:10px;box-shadow:0 6px 20px rgba(0,0,0,.25);display:flex;gap:10px;align-items:center;font-size:13px;";
  bar.innerHTML = '<span>Доступно обновление СкладПро</span><button type="button" id="btnApplySwUpdate" style="background:#22c55e;color:#052e16;border:none;border-radius:6px;padding:5px 10px;font-weight:700;cursor:pointer;">Обновить</button>';
  document.body.appendChild(bar);
  document.getElementById("btnApplySwUpdate").addEventListener("click", function() {
    try { reg.waiting.postMessage({ type: "SKIP_WAITING" }); } catch (e) {}
    bar.remove();
  });
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.ready.then(function(reg) {
    if (reg.waiting) showSoftSwUpdateBanner(reg);
    reg.addEventListener("updatefound", function() {
      var nw = reg.installing;
      if (!nw) return;
      nw.addEventListener("statechange", function() {
        if (nw.state === "installed" && navigator.serviceWorker.controller) {
          showSoftSwUpdateBanner(reg);
        }
      });
    });
  }).catch(function() {});
}


// === v10.8 Module: UI Rollback Trigger for Ledger Documents ===
(function() {
  var btnRb = document.getElementById("btnRollbackLedgerDoc");
  if (!btnRb) return;
  btnRb.addEventListener("click", function() {
    var rows = activeLedgerSheetRows || [];
    var activeRow = rows.find(function(r) { return r && r.docId && r.type !== "reversal" && !r.reversed; });
    var defaultDocId = activeRow ? activeRow.docId : "";
    var docId = prompt("Введите ID документа для отката (например, ASM-... или ORD-...):", defaultDocId);
    if (!docId) return;
    var res = rollbackWarehouseDocument(docId.trim());
    if (!res || !res.ok) {
      alert("Откат не выполнен: " + (res && res.reason ? res.reason : "ошибка"));
      return;
    }
    alert("Документ " + docId.trim() + " откатан. Восстановлено позиций: " + res.restored);
    openExpenseSheetFromWarehouse();
  });
})();


(function() {
  var logListEl = document.getElementById("logList");
  if (!logListEl) return;
  logListEl.addEventListener("click", function(e) {
    var btn = e.target && e.target.closest ? e.target.closest("[data-rollback-doc]") : null;
    if (!btn) return;
    var docId = btn.getAttribute("data-rollback-doc");
    if (!docId) return;
    if (!confirm("Откатить документ " + docId + " и восстановить остатки по складу?")) return;
    var res = rollbackWarehouseDocument(docId);
    if (!res || !res.ok) {
      alert("Откат не выполнен: " + (res && res.reason ? res.reason : "ошибка"));
      return;
    }
    alert("Документ " + docId + " откатан. Восстановлено позиций: " + res.restored);
  });
})();


// === v10.11 Module: Global Error Guard & Safe Backup Recovery ===
(function() {
  function showRuntimeErrorBanner(msg) {
    if (!document.body) return;
    var el = document.getElementById("runtimeErrBanner");
    if (!el) {
      el = document.createElement("div");
      el.id = "runtimeErrBanner";
      el.style.cssText = "position:fixed;top:10px;left:10px;right:10px;z-index:10000;background:#7f1d1d;color:#fff;padding:10px 14px;border-radius:10px;font-size:12px;display:flex;justify-content:space-between;align-items:center;gap:10px;box-shadow:0 8px 24px rgba(0,0,0,.35);";
      document.body.appendChild(el);
    }
    el.innerHTML = '<span>⚠️ Ошибка скрипта: ' + escapeHtml(String(msg || "неизвестная ошибка")) + '</span>' +
      '<button type="button" id="btnCloseRuntimeErr" style="background:#fff;color:#7f1d1d;border:none;border-radius:6px;padding:4px 8px;font-weight:700;cursor:pointer;">✕</button>';
    var btn = document.getElementById("btnCloseRuntimeErr");
    if (btn) btn.onclick = function() { el.remove(); };
  }

  window.addEventListener("error", function(ev) {
    if (ev && ev.message) showRuntimeErrorBanner(ev.message);
  });
  window.addEventListener("unhandledrejection", function(ev) {
    var reason = ev && ev.reason ? (ev.reason.message || String(ev.reason)) : "Promise rejection";
    showRuntimeErrorBanner(reason);
  });
})();


// === v10.11 Diagnostic: SW Unregister & Status Notice ===
(function() {
  var st = document.getElementById("storageStatus");
  if (st) st.textContent = "Диагностика v10.11 • SW отключён";
  if ("serviceWorker" in navigator && navigator.serviceWorker.getRegistrations) {
    navigator.serviceWorker.getRegistrations().then(function(regs) {
      regs.forEach(function(r) { r.unregister().catch(function() {}); });
    }).catch(function() {});
  }
})();
