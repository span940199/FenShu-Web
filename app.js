/* 份數日誌 — 介面與本機儲存 */
(function () {
  'use strict';
  var C = window.Calc;
  var KEY = 'fxlog.v1';
  var CATS = C.CATS;
  var CAT_NAME = { starch: '主食', protein: '肉類／蛋白質', fruit: '水果', vegetable: '蔬菜', fat: '油脂／堅果' };
  var CAT_SHORT = { starch: '主食', protein: '蛋白質', fruit: '水果', vegetable: '蔬菜', fat: '油脂／堅果' };
  var MEALS = ['breakfast', 'lunch', 'dinner', 'snack'];
  var MEAL_NAME = { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', snack: '點心' };
  var SRC_NAME = { label: '標示熱量', 'macro-estimate': '三大營養素推算', 'exchange-estimate': '代換份估算', unknown: '熱量未知' };
  var SRC_SHORT = { label: '標示', 'macro-estimate': '推算', 'exchange-estimate': '估算', unknown: '未知' };
  var PF_NAME = { low: '低脂（55 kcal/份）', mid: '中脂（75 kcal/份）', high: '高脂（120 kcal/份）' };
  var TAGS = [['dairy', '乳品'], ['raw', '生重'], ['cooked', '熟重'], ['eatout', '外食'], ['mark', 'NG食物']];
  var UNITS = ['g', 'mL', '份', '個', '顆', '片', '包', '杯'];
  var PLAN_NAME = { balanced: '每日均衡', cycling: '歷史碳循環', custom: '自訂', none: '不設定' };
  var DAYTYPE_NAME = { low: '低碳日', mid: '中碳日', high: '高碳日' };

  /* ---------- utils ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  /** 顯示到小數點後 d 位，並去掉多餘的 0。null 顯示「—」。 */
  function fmt(n, d) { if (!isNum(n)) return '—'; var r = C.round(n, d === undefined ? 1 : d); return String(r); }
  function numStr(n) { return isNum(n) ? String(C.round(n, 4)) : ''; }
  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function parseYmd(s) { var p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function addDays(s, n) { var d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); }
  function todayStr() { return ymd(new Date()); }
  var WD = '日一二三四五六';
  function dateLabel(s) { var d = parseYmd(s); return (d.getMonth() + 1) + '月' + d.getDate() + '日（' + WD[d.getDay()] + '）'; }
  function shortDate(s) { var d = parseYmd(s); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + WD[d.getDay()]; }
  function toast(msg) { var t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, 2200); }
  function copyObj(o) { return JSON.parse(JSON.stringify(o)); }

  /* ---------- data ---------- */
  function defaultTargets() { return { starch: 10, protein: 8, fruit: 0, vegetable: 5, fat: 5 }; }
  function defaultSettings() {
    return {
      plan: 'balanced',
      targets: {
        balanced: defaultTargets(),
        custom: defaultTargets(),
        cycling: {
          low: { starch: 4, protein: 12, fruit: 0, vegetable: 2, fat: 2 },
          mid: { starch: 5, protein: 12, fruit: 0, vegetable: 2, fat: 2 },
          high: { starch: 7, protein: 9, fruit: 0, vegetable: 2, fat: 2 }
        }
      },
      hideFruit: false, showCalories: true, showWeight: true, weightV: 1, proteinFat: 'mid'
    };
  }
  function seedFoods() {
    function ex(cat, basis, unit, name, opts) {
      opts = opts || {};
      var e = {}; e[cat] = 1;
      return {
        id: uid(), name: name, brand: '', unit: unit, basisAmount: basis, defaultAmount: opts.def || basis,
        per: { kcal: null, carbs: null, protein: null, fat: null }, exchangesPerBasis: e,
        proteinFat: opts.pf || 'mid', tags: opts.tags || [], note: opts.note || '標準代換估算，品牌與烹調方式會影響實際數值',
        favorite: false, lastUsed: 0, seed: true
      };
    }
    var milk = ex('protein', 100, 'mL', '鮮奶（全脂，參考值）', { def: 200, tags: ['dairy'], note: '參考值；請依實際包裝標示修改。蛋白質以 7 g = 1 份計入' });
    milk.per = { kcal: 63, carbs: 4.8, protein: 3.3, fat: 3.6 };
    milk.exchangesPerBasis = { protein: 3.3 / 7 };
    return [
      ex('starch', 50, 'g', '熟白飯', { def: 150 }), ex('starch', 60, 'g', '熟麵條', { def: 120 }),
      ex('starch', 20, 'g', '乾燕麥', { def: 40 }), ex('starch', 55, 'g', '地瓜', { def: 110 }),
      ex('starch', 90, 'g', '馬鈴薯'), ex('starch', 25, 'g', '吐司', { def: 50 }),
      ex('protein', 1, '顆', '雞蛋', { pf: 'mid', note: '約 1 份中脂肉類；天然脂肪已含在內，不另計油脂' }),
      ex('protein', 30, 'g', '生雞胸肉', { pf: 'low', def: 90 }), ex('protein', 35, 'g', '鮭魚（生）', { def: 70 }),
      ex('protein', 35, 'g', '生豬肉／牛肉', { def: 70 }), ex('protein', 80, 'g', '傳統豆腐', { def: 160 }),
      ex('protein', 190, 'mL', '無糖豆漿', { def: 380 }),
      milk,
      ex('vegetable', 100, 'g', '熟蔬菜（以生重計）', { tags: ['raw'] }),
      ex('fat', 5, 'g', '食用油／橄欖油', { def: 10 }), ex('fat', 6, 'g', '奶油'), ex('fat', 7, 'g', '美乃滋'),
      ex('fat', 10, 'g', '杏仁'), ex('fat', 10, 'g', '花生醬'), ex('fat', 30, 'g', '酪梨')
    ];
  }
  function freshDb() { return { version: 1, entries: [], foods: seedFoods(), days: {}, settings: defaultSettings() }; }
  function mergeSettings(base, s) {
    if (!s || typeof s !== 'object') return base;
    Object.keys(s).forEach(function (k) {
      if (k === 'targets' && s.targets && typeof s.targets === 'object') {
        ['balanced', 'custom'].forEach(function (p) { if (s.targets[p]) Object.assign(base.targets[p], s.targets[p]); });
        if (s.targets.cycling) ['low', 'mid', 'high'].forEach(function (d) { if (s.targets.cycling[d]) Object.assign(base.targets.cycling[d], s.targets.cycling[d]); });
      } else base[k] = s[k];
    });
    return base;
  }
  function normalizeDb(d) {
    return {
      version: 1,
      // 依最新規則重算（例如沒標示的食物改用份數估算營養素）
      entries: Array.isArray(d.entries) ? d.entries.map(function (e) { return e && e.date ? Object.assign(e, C.computeEntry(e)) : e; }) : [],
      foods: Array.isArray(d.foods) ? d.foods : seedFoods(),
      days: d.days && typeof d.days === 'object' ? d.days : {},
      settings: (function () {
        var st = mergeSettings(defaultSettings(), d.settings);
        if (!d.settings || !d.settings.weightV) { st.showWeight = true; st.weightV = 1; }
        return st;
      })()
    };
  }
  function load() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { return freshDb(); }
    if (!raw) return freshDb();
    try { return normalizeDb(JSON.parse(raw)); } catch (e) {
      try { localStorage.setItem(KEY + '.corrupt.' + Date.now(), raw); } catch (_) { /* ignore */ }
      return freshDb();
    }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) { toast('無法儲存到本機：' + e.message); return; }
    if (typeof scheduleSync === 'function') scheduleSync();
  }
  var db = load();
  var ui = { tab: 'today', date: todayStr(), calc: 'starch', range: 7, q: '' };

  /* ---------- PWA：加入主畫面、持久儲存、備份提醒 ---------- */
  // 與紀錄分開存：匯入／取代資料時不會蓋掉備份時間
  var META_KEY = 'fxlog.meta';
  var meta = (function () { try { return JSON.parse(localStorage.getItem(META_KEY)) || {}; } catch (e) { return {}; } })();
  function saveMeta(patch) { Object.assign(meta, patch); try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) { /* ignore */ } }
  if (!meta.firstSeen) saveMeta({ firstSeen: Date.now() });
  var DAY_MS = 864e5, BACKUP_EVERY = 7 * DAY_MS;
  var UA = navigator.userAgent;
  var pwa = {
    standalone: (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true,
    ios: /iP(hone|ad|od)/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
    android: /Android/.test(UA),
    persisted: null,   // null = 不支援或尚未查詢
    installEvt: null   // Android / 桌機 Chrome 的安裝事件
  };
  pwa.mobile = pwa.ios || pwa.android;
  function ago(ts) {
    if (!ts) return '從未';
    var d = Math.floor((Date.now() - ts) / DAY_MS);
    return d <= 0 ? '今天' : d === 1 ? '昨天' : d + ' 天前';
  }
  function unsavedCount() { var t = meta.lastBackup || 0; return db.entries.filter(function (e) { return (e.updatedAt || e.createdAt || 0) > t; }).length; }
  function backupDue() {
    if (!db.entries.length || Date.now() < (meta.snoozeUntil || 0)) return false;
    return Date.now() - Math.max(meta.lastBackup || 0, meta.firstSeen) > BACKUP_EVERY && unsavedCount() > 0;
  }
  /** 手機：叫出分享選單（可存到「檔案」、傳 LINE 給自己）；其他：直接下載 */
  function backupNow() {
    var name = '份數日誌-備份-' + todayStr() + '.json', text = JSON.stringify(db, null, 2);
    function done() { saveMeta({ lastBackup: Date.now(), snoozeUntil: 0 }); render(); toast('已備份'); }
    if (pwa.mobile && navigator.canShare && typeof File === 'function') {
      try {
        var file = new File([text], name, { type: 'application/json' });
        if (navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: name }).then(done, function (e) {
            if (e && e.name === 'AbortError') return;   // 使用者取消，不算備份
            download(name, text, 'application/json'); done();
          });
          return;
        }
      } catch (e) { /* 改用下載 */ }
    }
    download(name, text, 'application/json'); done();
  }
  function storageLine() {
    if (pwa.standalone) return '已加入主畫面，瀏覽器不會自動清除資料。';
    if (pwa.persisted === true) return '瀏覽器已允許持久保存，不會自動清除資料。';
    if (pwa.ios) return '⚠️ 在 Safari 中使用時，若連續 7 天沒開啟，iPhone 可能自動清除資料。請加入主畫面。';
    return '瀏覽器在空間不足時可能清除資料，建議加入主畫面並定期備份。';
  }
  function installSteps() {
    if (pwa.installEvt) return '<div class="btn-row"><button class="btn primary" data-act="install">安裝到主畫面</button></div>';
    if (pwa.ios) return '<ol class="steps"><li>用 <b>Safari</b> 開啟這個網頁</li><li>點下方的「分享」按鈕 <span class="share-ico" aria-hidden="true">⬆︎</span></li><li>往下滑，選「<b>加入主畫面</b>」→「新增」</li></ol>';
    if (pwa.android) return '<ol class="steps"><li>點 Chrome 右上角「⋮」</li><li>選「<b>加到主畫面</b>」或「安裝應用程式」</li></ol>';
    return '<p class="hint">在手機上開啟這個網址，即可加入主畫面。</p>';
  }
  function installCard(inSettings) {
    var h = '<div class="card install"><h2>加入主畫面' + (inSettings ? '' : '<button class="btn ghost small-btn" data-act="install-hide">不再顯示</button>') + '</h2>' +
      '<p class="hint" style="margin-top:0">像 App 一樣從桌面開啟、沒網路也能用，而且資料不會被瀏覽器自動清掉。</p>' + installSteps();
    if (pwa.ios && db.entries.length) {
      h += '<p class="hint warn">注意：加入主畫面後，資料和 Safari 是分開的。請先連上 Google Sheet（或按「立即備份」存成檔案），打開主畫面上的份數日誌後，再到「設定」從 Google Sheet 還原或匯入。</p>';
      if (!inSettings && !backupDue()) h += '<div class="btn-row"><button class="btn" data-act="backup">立即備份</button></div>';
    }
    return h + '</div>';
  }
  function backupCard() {
    if (sheetReady()) return '<div class="card backup"><h2>Google Sheet 備份沒有成功<span class="aside">上次：' + ago(meta.lastBackup) + '</span></h2>' +
      '<p class="hint" style="margin-top:0">' + esc(meta.sheetError || '最近幾天都沒有連上 Google Sheet。') + '</p>' +
      '<div class="btn-row"><button class="btn primary" data-act="sheet-sync">重試</button><button class="btn ghost" data-act="backup-later">3 天後再提醒</button></div></div>';
    return '<div class="card backup"><h2>該備份了<span class="aside">上次：' + ago(meta.lastBackup) + '</span></h2>' +
      '<p class="hint" style="margin-top:0">資料只存在這台手機，' + unsavedCount() + ' 筆紀錄還沒備份。建議到「設定」連上 Google Sheet 自動備份，或先存成檔案。</p>' +
      '<div class="btn-row"><button class="btn primary" data-act="backup">立即備份</button><button class="btn ghost" data-act="backup-later">3 天後再提醒</button></div></div>';
  }
  /* ---------- Google Sheet：每天的區塊＋完整備份 ---------- */
  // 設定存在 fxlog.meta（不在匯出的 JSON 裡，匯入／還原也不會蓋掉）
  var SHEET_CAT = { starch: '主食', protein: '肉類', fruit: '水果', vegetable: '蔬菜', fat: '油脂' };
  var sync = { busy: false, again: false, timer: null, progress: '' };
  function sheetCfg() { return (meta && meta.sheet) || {}; }
  function sheetReady() { var c = sheetCfg(); return !!(c.on && c.linked && c.url && c.token); }
  function hashStr(str) { var h = 5381; for (var i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + '.' + str.length; }
  function r2(v) { return isNum(v) && Math.abs(v) > 1e-9 ? Math.round(v * 100) / 100 : ''; }
  function entriesByDate() { var m = {}; db.entries.forEach(function (e) { (m[e.date] = m[e.date] || []).push(e); }); return m; }
  /** 與 iPhone App 相同的 payload（網頁版不讀健康資料，睡眠、用藥留白） */
  function dayPayload(date) {
    var list = entriesOn(date), sum = C.sumEntries(list), t = targetsFor(date), m = day(date), dt = parseYmd(date), w = weightOf(date);
    return {
      date: date,
      title: dt.getFullYear() + '年' + (dt.getMonth() + 1) + '月' + dt.getDate() + '日 星期' + WD[dt.getDay()],
      weight: w !== null ? w : '',
      cats: CATS.map(function (c) { return SHEET_CAT[c]; }),
      targets: CATS.map(function (c) { return t && isNum(t[c]) ? t[c] : ''; }),
      entries: list.map(function (e) {
        return { time: dispTime(e.time), text: e.name + (isNum(e.amount) ? ' ' + fmt(e.amount, 1) + (e.unit || '') : '') + (e.note ? '（' + e.note + '）' : ''),
          red: (e.tags || []).indexOf('mark') >= 0, ex: CATS.map(function (c) { return r2(e.exchanges && e.exchanges[c]); }) };
      }),
      exercise: m.exercise || '',
      remaining: CATS.map(function (c) { return t && isNum(t[c]) && list.length ? Math.round((t[c] - (sum.exchanges[c] || 0)) * 100) / 100 : ''; }),
      water: m.water || '', bowel: m.bowel || '', sleep: '', meds: ''
    };
  }
  // 比對用：不含參考份數，改方案時不會把過去每一天都重寫（與 App 相同，只同步有變動的日子）
  function daySig(date, byDate) {
    var m = day(date), es = (byDate[date] || []).map(function (e) { return [e.id, e.time, e.name, e.amount, e.unit, e.note, e.tags, e.exchanges]; });
    return hashStr(JSON.stringify([es, weightOf(date), m.exercise || '', m.water || '', m.bowel || '', m.dayType || '']));
  }
  function hasContent(date, byDate) { var m = day(date); return !!((byDate[date] || []).length || weightOf(date) !== null || m.exercise || m.water || m.bowel); }
  function dirtyDays() {
    var byDate = entriesByDate(), sigs = meta.sigs || {}, all = {};
    Object.keys(byDate).concat(Object.keys(db.days), Object.keys(sigs)).forEach(function (k) { all[k] = 1; });
    return Object.keys(all).sort().filter(function (d) {
      if (!sigs[d] && !hasContent(d, byDate)) return false;
      return sigs[d] !== daySig(d, byDate);
    });
  }
  function markAllSynced() {
    var byDate = entriesByDate(), sigs = {};
    Object.keys(byDate).concat(Object.keys(db.days)).forEach(function (d) { if (hasContent(d, byDate)) sigs[d] = daySig(d, byDate); });
    saveMeta({ sigs: sigs });
  }
  function sheetPost(body, cfg) {
    var c = cfg || sheetCfg();
    body.token = c.token;
    return fetch(c.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow' })
      .then(function (r) { if (!r.ok) throw new Error('伺服器回應錯誤（' + r.status + '）'); return r.text(); },
        function () { throw new Error('無法連線到 Google，請確認網路與網址'); })
      .then(function (t) {
        var o; try { o = JSON.parse(t); } catch (e) { throw new Error('Apps Script 沒有回傳結果，請確認部署的存取權是「任何人」'); }
        if (!o.ok) throw new Error(o.error || '同步失敗');
        return o;
      });
  }
  function scheduleSync(ms) {
    if (!sheetReady()) return;
    if (sync.busy) { sync.again = true; return; }
    clearTimeout(sync.timer); sync.timer = setTimeout(flushSync, ms == null ? 3000 : ms);
  }
  function fullBackup() {
    var data = JSON.stringify(db), h = hashStr(data);
    if (h === meta.backupHash) return Promise.resolve();
    sync.progress = '上傳完整備份…'; showSyncStatus();
    return sheetPost({ action: 'backup', data: data, entries: db.entries.length }).then(function (o) {
      saveMeta({ backupHash: h, lastBackup: o.savedAt || Date.now(), snoozeUntil: 0 });
    });
  }
  function flushSync() {
    clearTimeout(sync.timer);
    if (!sheetReady() || sync.busy) return Promise.resolve();
    if (navigator.onLine === false) { sync.progress = ''; showSyncStatus(); return Promise.resolve(); }
    sync.busy = true;
    var days = dirtyDays(), i = 0, sigs = meta.sigs || {};
    function next() {
      if (i >= days.length) return fullBackup();
      var d = days[i++];
      sync.progress = '同步中 ' + i + '／' + days.length + ' 天…'; showSyncStatus();
      return sheetPost(dayPayload(d)).then(function () {
        var byDate = entriesByDate();
        if (hasContent(d, byDate)) sigs[d] = daySig(d, byDate); else delete sigs[d];
        saveMeta({ sigs: sigs });
        return next();
      });
    }
    return next().then(function () { saveMeta({ sheetError: null, lastSync: Date.now() }); },
      function (e) { saveMeta({ sheetError: e.message }); })
      .then(function () {
        sync.busy = false; sync.progress = ''; showSyncStatus();
        if (sync.again) { sync.again = false; scheduleSync(500); }
      });
  }
  function timeStr(ts) { var d = new Date(ts); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function syncStatusText() {
    if (sync.progress) return sync.progress;
    var n = dirtyDays().length, c = sheetCfg();
    if (meta.sheetError) return '⚠️ 上次錯誤：' + meta.sheetError + (n ? '（' + n + ' 天待同步）' : '');
    if (navigator.onLine === false && n) return '目前離線，' + n + ' 天待同步，連上網路後會自動補上';
    return (meta.lastSync ? '上次同步：' + timeStr(meta.lastSync) : '尚未同步') + (n ? '（' + n + ' 天待同步）' : '') + (c.linked && meta.lastBackup ? ' · 完整備份：' + timeStr(meta.lastBackup) : '');
  }
  function showSyncStatus() {
    var el = $('#sheet-status'); if (el) { el.textContent = syncStatusText(); el.classList.toggle('warn', !!meta.sheetError && !sync.progress); }
    var card = $('.card.backup'); if (card && !backupDue()) card.remove();
  }
  function sheetCard() {
    var c = sheetCfg();
    var h = '<div class="card" id="sheet-card"><h2>Google Sheet 備份' + (sheetReady() ? '<span class="aside">已連線</span>' : '') + '</h2>' +
      '<p class="hint" style="margin-top:0">連上你自己的 Google 試算表後，每次修改都會自動寫進同一份試算表：每個月一個分頁、每天一個區塊（與 iPhone App 相同），並在隱藏分頁「_備份」存一份完整資料，換手機時可以還原。</p>';
    if (sheetReady()) {
      h += '<p class="hint' + (meta.sheetError ? ' warn' : '') + '" id="sheet-status">' + esc(syncStatusText()) + '</p>' +
        '<div class="btn-row"><button class="btn primary" data-act="sheet-sync">立即同步</button><button class="btn" data-act="sheet-restore">從 Google Sheet 還原</button></div>' +
        '<div class="btn-row"><button class="btn" data-act="sheet-resync">全部重新寫入</button><button class="btn danger" data-act="sheet-off">中斷連線</button></div>';
    } else {
      h += '<label class="f"><span>Apps Script 網頁應用程式網址</span><div class="settings-input"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.1.1l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1"></path><path d="M14 11a5 5 0 0 0-7.1-.1l-2 2a5 5 0 0 0 7.1 7.1l1.1-1.1"></path></svg>' +
        '<input type="url" id="sheet-url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="貼上 Apps Script 網址" value="' + esc(c.url || '') + '"></div></label>' +
        '<label class="f"><span>密鑰 <em>（與 Apps Script 裡的 TOKEN 相同）</em></span><div class="settings-input"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="3"></rect><path d="M8 10V7a4 4 0 0 1 8 0v3"></path></svg>' +
        '<input type="password" id="sheet-token" autocomplete="off" placeholder="輸入密鑰" value="' + esc(c.token || '') + '"><button type="button" data-act="sheet-token-toggle" aria-label="顯示密鑰">顯示</button></div></label>' +
        '<div class="btn-row"><button class="btn primary" data-act="sheet-connect">連線並開始備份</button></div>' +
        '<p class="hint">設定方式：專案內 google-sheet/設定說明.md。網址與密鑰只存在這台裝置，不會出現在匯出的備份檔裡。</p>';
    }
    return h + '</div>';
  }
  /** 第一次連線：先看 Google Sheet 上有沒有備份，避免用空資料蓋掉 */
  function sheetConnect() {
    var url = ($('#sheet-url').value || '').trim(), token = ($('#sheet-token').value || '').trim();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/.test(url)) { toast('網址格式應為 https://script.google.com/macros/s/…/exec'); return; }
    if (!token) { toast('請輸入密鑰'); return; }
    var cfg = { url: url, token: token };
    saveMeta({ sheet: cfg });
    var btn = $('[data-act=sheet-connect]'); btn.disabled = true; btn.textContent = '連線中…';
    sheetPost({ action: 'info' }, cfg).then(function (info) {
      var local = db.entries.length;
      if (info.entries > 0 && info.entries >= local) {
        var msg = 'Google Sheet 上已有備份：' + info.entries + ' 筆紀錄（' + timeStr(info.savedAt) + '）。\n這台裝置目前有 ' + local + ' 筆。\n\n按「確定」：用 Google Sheet 的備份還原到這台裝置\n按「取消」：保留這台裝置的資料';
        if (confirm(msg)) return sheetRestore(cfg, true);
        if (!confirm('確定要用這台裝置的 ' + local + ' 筆紀錄覆蓋 Google Sheet 上的備份嗎？\n（前一天的備份仍會留在隱藏分頁「_備份-前一天」）')) throw new Error('已取消連線');
      }
      saveMeta({ sheet: Object.assign(cfg, { on: true, linked: true }), sheetError: null, sigs: {}, backupHash: null });
      toast('已連線，開始同步');
      render(); flushSync();
    }).catch(function (e) {
      toast(e.message);
      if (!sheetReady()) { btn.disabled = false; btn.textContent = '連線並開始備份'; }
    });
  }
  /** 還原：預設「取代」；從設定頁手動還原時讓使用者選取代或合併 */
  function sheetRestore(cfg, replaceAll) {
    toast('正在下載 Google Sheet 的備份…');
    return sheetPost({ action: 'restore' }, cfg).then(function (o) {
      var d; try { d = JSON.parse(o.data); } catch (e) { throw new Error('Google Sheet 上的備份已損壞'); }
      var how = importData(d, replaceAll ? 'replace' : null);
      if (!how) return;
      if (cfg) saveMeta({ sheet: Object.assign(cfg, { on: true, linked: true }), sheetError: null });
      if (how === 'replace') {
        // 整份取代：試算表本來就有這些日子，不用重寫；完整備份也一致
        markAllSynced();
        saveMeta({ backupHash: hashStr(JSON.stringify(db)), lastBackup: o.savedAt || Date.now(), lastSync: Date.now() });
      } else scheduleSync(500);   // 合併：把這台裝置多出來的紀錄寫回去
      render(); toast('已從 Google Sheet ' + (how === 'replace' ? '還原 ' : '合併，共 ') + db.entries.length + ' 筆紀錄');
    });
  }
  function showInstallOnToday() { return !pwa.standalone && !meta.installHidden && (pwa.mobile || pwa.installEvt); }
  function initPwa() {
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('sw.js?v=29', { updateViaCache: 'none' }).catch(function () { /* 離線功能失效，不影響使用 */ });
    }
    if (navigator.storage && navigator.storage.persisted) {
      navigator.storage.persisted().then(function (p) { return p || !navigator.storage.persist ? p : navigator.storage.persist(); })
        .then(function (p) { pwa.persisted = !!p; if (ui.tab === 'settings') render(); }, function () { /* ignore */ });
    }
    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); pwa.installEvt = e; if (ui.tab === 'today' || ui.tab === 'settings') render(); });
    window.addEventListener('online', function () { scheduleSync(500); });
    window.addEventListener('offline', showSyncStatus);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') scheduleSync(800); });
    scheduleSync(1500);
    window.addEventListener('appinstalled', function () { pwa.installEvt = null; toast('已加入主畫面'); render(); });
  }

  function entriesOn(date) { return db.entries.filter(function (e) { return e.date === date; }).sort(function (a, b) { var ta = a.time || '~', tb = b.time || '~'; return ta < tb ? -1 : ta > tb ? 1 : (a.createdAt || 0) - (b.createdAt || 0); }); }
  function nowTime() { var d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function dispTime(t) { return t ? t.replace(/^0(\d)/, '$1') : ''; }
  function day(date) { return db.days[date] || {}; }
  function setDay(date, patch) { db.days[date] = Object.assign({}, db.days[date] || {}, patch); save(); }
  function targetsFor(date) {
    var s = db.settings;
    if (s.plan === 'none') return null;
    if (s.plan === 'cycling') { var t = day(date).dayType; return t ? s.targets.cycling[t] : null; }
    return s.targets[s.plan] || null;
  }
  function visibleCats() { return CATS.filter(function (c) { return !(c === 'fruit' && db.settings.hideFruit); }); }

  /* ---------- rendering shell ---------- */
  function render() {
    $$('#tabbar button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === ui.tab); });
    var fab = $('.fab'); if (fab) fab.remove();
    var top = $('#topbar'), view = $('#view');
    if (ui.tab === 'today') {
      top.innerHTML = dateBar();
      view.innerHTML = viewToday();
      document.body.insertAdjacentHTML('beforeend', '<button class="fab" data-act="add">＋ 新增食物</button>');
    } else if (ui.tab === 'history') { top.innerHTML = '<h1>歷史</h1>'; view.innerHTML = viewHistory(); bindWeightChart(); }
    else if (ui.tab === 'settings') { top.innerHTML = '<h1>設定</h1>'; view.innerHTML = viewSettings(); }
  }
  function dateBar() {
    var isToday = ui.date === todayStr();
    return '<div class="datebar"><button class="icon-btn" data-act="prev" aria-label="前一天">‹</button>' +
      '<label class="date-btn">' + dateLabel(ui.date) + '<small>' + (isToday ? '今天' : '<span data-act="today">回到今天</span>') + '</small>' +
      '<input type="date" id="date-pick" value="' + ui.date + '"></label>' +
      '<button class="icon-btn" data-act="next" aria-label="後一天">›</button></div>';
  }

  /* ---------- 隔天確認 ----------
     當天只記錄；過了午夜，有紀錄但還沒處理的日子變成「待確認」，
     今日頁最上方請你回頭檢查。complete：true = 已確認、false = 不完整、未設定 = 待確認 */
  function reviewStatus(date) {
    if (date >= todayStr()) return 'recording';
    if (!entriesOn(date).length) return 'empty';
    var c = day(date).complete;
    return c === true ? 'confirmed' : c === false ? 'incomplete' : 'pending';
  }
  function pendingDays() {
    var out = [];
    for (var i = 1; i <= 14; i++) { var d = addDays(todayStr(), -i); if (reviewStatus(d) === 'pending') out.push(d); }
    return out;
  }
  function reviewCard() {
    var days = pendingDays(); if (!days.length) return '';
    var shown = ui.reviewAll ? days : days.slice(0, 3), yest = addDays(todayStr(), -1);
    var h = '<div class="card review"><h2>回頭檢查<span class="aside">' + (days.length > 1 ? days.length + ' 天待確認' : '待確認') + '</span></h2>';
    shown.forEach(function (d, i) {
      var list = entriesOn(d), sum = C.sumEntries(list), t = targetsFor(d);
      var missing = ['breakfast', 'lunch', 'dinner'].filter(function (m) { return !list.some(function (e) { return e.meal === m; }); });
      h += (i ? '<hr class="sep">' : '') + '<div class="review-day"><div class="meal-head"><h3>' + (d === yest ? '昨天 · ' : '') + shortDate(d) + '</h3><span class="small muted">' + list.length + ' 筆</span></div>' +
        '<div class="chips">' + visibleCats().map(function (c) {
          var tv = t ? t[c] : null;
          return '<span class="badge"><span class="dot" style="display:inline-block;width:7px;height:7px;background:var(--' + c + ');margin-right:3px"></span>' + CAT_SHORT[c] + ' ' + fmt(sum.exchanges[c], 1) + (isNum(tv) ? '/' + fmt(tv, 1) : '') + '</span>';
        }).join(' ') + '</div>' +
        (db.settings.showCalories ? '<p class="hint">約 ' + fmt(sum.kcal, 0) + ' kcal' + (sum.kcalUnknown ? '（另 ' + sum.kcalUnknown + ' 筆熱量未知）' : '') + '</p>' : '') +
        (missing.length ? '<p class="hint warn">' + missing.map(function (m) { return MEAL_NAME[m]; }).join('、') + '沒有紀錄，是沒吃還是漏記？</p>' : '') +
        '<div class="btn-row"><button class="btn primary" data-act="review" data-id="' + d + '" data-v="1">確認完整</button>' +
        '<button class="btn" data-act="review-goto" data-id="' + d + '">補記</button>' +
        '<button class="btn" data-act="review" data-id="' + d + '" data-v="0">不完整</button></div></div>';
    });
    if (days.length > 3 && !ui.reviewAll) h += '<button class="btn ghost" data-act="review-all">再顯示 ' + (days.length - 3) + ' 天</button>';
    return h + '</div>';
  }
  function dayStatusCard(date) {
    var st = reviewStatus(date), h = '<div class="card"><div class="toggle-row"><div>';
    if (st === 'recording') h += '記錄中<div class="small muted">明天會請你回頭檢查一次，確認完整後才列入歷史平均。</div></div>';
    else if (st === 'empty') h += '未記錄<div class="small muted">這天沒有飲食紀錄，不列入平均。</div></div>';
    else if (st === 'pending') h += '待確認<div class="small muted">檢查一下有沒有漏記，確認後才列入歷史平均。</div></div>' +
      '<div class="btn-row" style="margin:0;flex:0 0 auto"><button class="btn primary" data-act="review" data-id="' + date + '" data-v="1">確認完整</button><button class="btn" data-act="review" data-id="' + date + '" data-v="0">不完整</button></div>';
    else if (st === 'confirmed') h += '已確認完整<div class="small muted">列入歷史平均。</div></div><button class="btn ghost" data-act="review" data-id="' + date + '" data-v="">取消</button>';
    else h += '不完整<div class="small muted">不列入歷史平均。</div></div><button class="btn ghost" data-act="review" data-id="' + date + '" data-v="1">改為完整</button>';
    return h + '</div></div>';
  }

  /* ---------- 今日 ---------- */
  function viewToday() {
    var s = db.settings, list = entriesOn(ui.date), sum = C.sumEntries(list), d = day(ui.date), t = targetsFor(ui.date);
    var h = '';
    if (ui.date === todayStr()) h += reviewCard();
    if (backupDue()) h += backupCard();
    if (showInstallOnToday()) h += installCard(false);
    if (s.plan === 'cycling') {
      h += '<div class="card"><h2>今日類型 <span class="aside">歷史碳循環方案，請自行選擇</span></h2><div class="seg">' +
        ['low', 'mid', 'high'].map(function (k) { return '<button data-act="daytype" data-v="' + k + '" class="' + (d.dayType === k ? 'on' : '') + '">' + DAYTYPE_NAME[k] + '</button>'; }).join('') + '</div></div>';
    }
    // 份數
    h += '<div class="card"><h2>食物代換份數<span class="aside">' + (t ? '參考份數，非上限' : (s.plan === 'cycling' ? '選擇日類型以顯示參考' : '未設定參考份數')) + '</span></h2>';
    visibleCats().forEach(function (c) {
      var v = sum.exchanges[c], tv = t ? t[c] : null;
      var pct = (isNum(tv) && tv > 0) ? Math.min(100, v / tv * 100) : 0;
      var over = isNum(tv) && v - tv >= 0.005;   // 剛好等於不算超過
      var extra = over ? '<div class="over">比參考多 ' + fmt(v - tv, 2) + ' 份</div>' : '';
      h += '<div class="portion"><span class="dot" style="background:var(--' + c + ')"></span><span class="name">' + CAT_NAME[c] + extra + '</span>' +
        '<span class="val' + (over ? ' is-over' : '') + '"><b>' + fmt(v, 2) + '</b>' + (isNum(tv) ? '<span> / ' + fmt(tv, 2) + '</span>' : '') + '</span>' +
        (isNum(tv) ? '<div class="bar' + (over ? ' is-over' : '') + '"><i style="width:' + (over ? Math.max(0, tv) / v * 100 : pct) + '%;background:var(--' + c + ')"></i></div>' : '') + '</div>';
    });
    if (sum.unassigned) h += '<p class="hint">另有 ' + sum.unassigned + ' 筆未分配類別（營養素與熱量仍有計入）</p>';
    h += '</div>';

    // 熱量與營養素
    h += '<div class="card"><h2>實際營養<span class="aside">依各筆紀錄加總，熱量每筆只計一次</span></h2>';
    if (!list.length) {
      h += '<div class="empty">今天還沒有紀錄。<br>未記錄不等於 0。</div>';
    } else {
      if (s.showCalories) {
        h += '<div class="kcal-big">' + fmt(sum.kcal, 0) + ' <small>kcal' + (sum.kcalUnknown ? '（已知部分）' : '') + '</small></div>';
        if (sum.kcalUnknown) h += '<p class="hint warn">另有 ' + sum.kcalUnknown + ' 筆熱量未知，未計入上方數字。</p>';
      }
      h += '<div class="stats" style="margin-top:10px">' +
        [['carbs', '碳水'], ['protein', '蛋白質'], ['fat', '脂肪']].map(function (m) {
          var u = sum.macroUnknown[m[0]];
          return '<div class="stat"><div class="k">' + m[1] + '</div><div class="v">' + fmt(sum.macros[m[0]], 1) + '<small> g</small></div>' +
            (u ? '<div class="src">' + u + ' 筆未知</div>' : '') + '</div>';
        }).join('') + '</div>';
      if (sum.macrosEstimated) h += '<p class="hint">其中 ' + sum.macrosEstimated + ' 筆沒有營養標示，依份數估算（主食每份約碳水 15 g、蛋白質 2 g）。</p>';
      h += '<details class="more"><summary>營養素當量（分析用）</summary>' +
        '<div class="stats" style="margin-top:8px"><div class="stat"><div class="k">碳水 ÷ 15</div><div class="v">' + fmt(sum.equivalents.carbs, 2) + '</div></div>' +
        '<div class="stat"><div class="k">蛋白質 ÷ 7</div><div class="v">' + fmt(sum.equivalents.protein, 2) + '</div></div>' +
        '<div class="stat"><div class="k">脂肪 ÷ 5</div><div class="v">' + fmt(sum.equivalents.fat, 2) + '</div></div></div>' +
        '<p class="hint">僅由已知營養素克數換算，與上方「食物代換份數」是不同概念：不可相加，也不可再乘以代換熱量。</p></details>';
    }
    h += '</div>';

    // 餐別
    h += '<div class="card"><h2>飲食紀錄</h2>';
    MEALS.forEach(function (m) {
      var es = list.filter(function (e) { return e.meal === m; });
      h += '<div class="meal-block"><div class="meal-head"><h3>' + MEAL_NAME[m] + '</h3><button class="add-mini" data-act="add" data-meal="' + m + '">＋ 新增</button></div>';
      if (es.length) h += es.map(entryRow).join('');
      h += '</div>';
    });
    h += '</div>';

    // 完整度與感受
    h += dayStatusCard(ui.date);
    if (s.showWeight) h += weightCard(d);
    h += '<div class="card"><details class="more" style="border:0;margin:0;padding:0" ' + (d.fullness || d.energy || d.headache || d.note || d.exercise || d.water || d.bowel ? 'open' : '') + '><summary>身體感受（選填）</summary>' +
      feelScale('fullness', '飽足感', ['很餓', '有點餓', '剛好', '飽', '很撐'], d.fullness) +
      feelScale('energy', '精神', ['很差', '差', '普通', '好', '很好'], d.energy) +
      feelScale('headache', '頭痛', ['無', '輕微', '中等', '明顯'], d.headache) +
      '<label class="f"><span>運動／計步</span><input type="text" data-day="exercise" value="' + esc(d.exercise || '') + '" placeholder="例如：散步 30 分鐘、8000 步"></label>' +
      '<div class="grid2"><label class="f"><span>喝水</span><input type="text" data-day="water" value="' + esc(d.water || '') + '" placeholder="例如：2000 mL"></label>' +
      '<label class="f"><span>排便</span><input type="text" data-day="bowel" value="' + esc(d.bowel || '') + '" placeholder="例如：1 次"></label></div>' +
      '<label class="f"><span>備註</span><textarea data-day="note" placeholder="聚餐、旅行、心情…">' + esc(d.note || '') + '</textarea></label>' +
      '</details></div>';
    return h;
  }
  /* ---------- 體重 ---------- */
  function weightOf(date) { var w = day(date).weight; if (typeof w === 'string') w = C.parseNum(w).value; return isNum(w) ? w : null; }
  function weighedDates() { return Object.keys(db.days).filter(function (k) { return weightOf(k) !== null; }).sort(); }
  function weightCard(d) {
    var w = weightOf(ui.date), prev = weighedDates().filter(function (k) { return k < ui.date; }).pop();
    var morning = d.weightTime ? d.weightTime === 'morning' : true;
    return '<div class="card"><h2>體重<span class="aside">選填，不需每天量</span></h2>' +
      '<div class="weight-row"><div class="unit-in"><input class="num" inputmode="decimal" id="weight-in" value="' + (w !== null ? w : '') + '" placeholder="例如 73.5"><i>kg</i></div>' +
      '<label class="check"><input type="checkbox" id="weight-morning" ' + (morning ? 'checked' : '') + '>早晨空腹</label></div>' +
      '<p class="hint">' + (prev ? '上次：' + fmt(weightOf(prev), 1) + ' kg（' + shortDate(prev) + '）。' : '') +
      '單日數字會受水分、鹽分、碳水、排便與生理期影響，看趨勢就好。</p>' +
      '<div class="btn-row"><button class="btn primary" data-act="weight-save">儲存體重</button></div></div>';
  }
  function saveWeight() {
    var el = $('#weight-in'); if (!el) return;
    var r = C.parseNum(el.value);
    if (r.error) { toast('體重：' + r.error); el.classList.add('bad'); return; }
    if (r.value !== null && (r.value < 20 || r.value > 300)) { toast('請確認體重（kg）'); el.classList.add('bad'); return; }
    el.classList.remove('bad');
    setDay(ui.date, { weight: r.value, weightTime: $('#weight-morning').checked ? 'morning' : 'other' });
    toast(r.value === null ? '已清除體重' : '已記錄 ' + fmt(r.value, 1) + ' kg');
  }
  /** 指定日期範圍內的體重點，含 7 日移動平均（該日往前 7 天內有量的平均）。 */
  function weightSeries(start, end) {
    var all = weighedDates();
    return all.filter(function (k) { return k >= start && k <= end; }).map(function (k) {
      var from = addDays(k, -6), win = all.filter(function (x) { return x >= from && x <= k; });
      var t = 0; win.forEach(function (x) { t += weightOf(x); });
      return { date: k, w: weightOf(k), avg: t / win.length, n: win.length, time: day(k).weightTime };
    });
  }
  var weightPts = null;
  function weightChart(pts, start, days) {
    var W = 340, H = 180, L = 38, R = 12, T = 12, B = 26;
    var vals = []; pts.forEach(function (p) { vals.push(p.w, p.avg); });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    var pad = Math.max(0.5, (hi - lo) * 0.15); lo = Math.floor((lo - pad) * 2) / 2; hi = Math.ceil((hi + pad) * 2) / 2;
    var span = days - 1 || 1;
    function x(date) { var i = Math.round((parseYmd(date) - parseYmd(start)) / 864e5); return L + (W - L - R) * i / span; }
    function y(v) { return T + (H - T - B) * (hi - v) / (hi - lo); }
    pts.forEach(function (p) { p.x = x(p.date); p.y = y(p.w); p.ya = y(p.avg); });
    weightPts = { pts: pts, W: W, H: H, T: T, B: B };
    var g = '';
    [lo, (lo + hi) / 2, hi].forEach(function (v) {
      g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" style="stroke:var(--chart-grid)" stroke-width="1"/>' +
        '<text x="' + (L - 6) + '" y="' + (y(v) + 3.5) + '" text-anchor="end" class="ax">' + fmt(v, 1) + '</text>';
    });
    var end = addDays(start, days - 1);
    g += '<text x="' + L + '" y="' + (H - 8) + '" class="ax">' + shortDate(start).split(' ')[0] + '</text>' +
      '<text x="' + (W - R) + '" y="' + (H - 8) + '" text-anchor="end" class="ax">' + shortDate(end).split(' ')[0] + '</text>';
    if (pts.length > 1) g += '<path d="' + pts.map(function (p, i) { return (i ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.ya.toFixed(1); }).join('') + '" fill="none" style="stroke:var(--chart-line)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
    g += pts.map(function (p) { return '<circle cx="' + p.x + '" cy="' + p.y + '" r="4" style="fill:var(--chart-dot);stroke:var(--card)" stroke-width="2"/>'; }).join('');
    g += '<line id="wx" y1="' + T + '" y2="' + (H - B) + '" style="stroke:var(--muted)" stroke-width="1" stroke-dasharray="3 3" visibility="hidden"/>' +
      '<rect id="whit" x="' + L + '" y="0" width="' + (W - L - R) + '" height="' + H + '" fill="transparent"/>';
    return '<div class="wchart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="體重趨勢圖">' + g + '</svg><div class="wtip" id="wtip"></div></div>' +
      '<div class="legend" style="margin-top:4px"><span style="--c:var(--chart-dot)">每次測量</span>' + (pts.length > 1 ? '<span style="--c:var(--chart-line)">7 日平均</span>' : '') + '</div>';
  }
  function bindWeightChart() {
    var hit = $('#whit'); if (!hit || !weightPts) return;
    var svg = hit.ownerSVGElement, tip = $('#wtip'), line = $('#wx');
    function move(ev) {
      var r = svg.getBoundingClientRect(), sx = (ev.clientX - r.left) * weightPts.W / r.width, best = null;
      weightPts.pts.forEach(function (p) { if (!best || Math.abs(p.x - sx) < Math.abs(best.x - sx)) best = p; });
      if (!best) return;
      line.setAttribute('x1', best.x); line.setAttribute('x2', best.x); line.setAttribute('visibility', 'visible');
      tip.innerHTML = '<b>' + shortDate(best.date) + '</b><br>' + fmt(best.w, 1) + ' kg' + (best.time === 'other' ? '（非晨起）' : '') +
        '<br><span class="muted">7 日平均 ' + fmt(best.avg, 1) + ' kg（' + best.n + ' 次）</span>';
      var px = best.x * r.width / weightPts.W;
      tip.style.left = Math.min(Math.max(px, 70), r.width - 70) + 'px'; tip.style.opacity = 1;
    }
    function leave() { tip.style.opacity = 0; line.setAttribute('visibility', 'hidden'); }
    hit.addEventListener('pointermove', move); hit.addEventListener('pointerdown', move); hit.addEventListener('pointerleave', leave);
  }

  function feelScale(key, label, opts, val) {
    return '<label class="f"><span>' + label + '</span></label><div class="feel-scale">' + opts.map(function (o, i) {
      var v = i + 1; return '<button data-act="feel" data-k="' + key + '" data-v="' + v + '" class="' + (val === v ? 'on' : '') + '">' + o + '</button>';
    }).join('') + '</div>';
  }
  function exChips(ex) {
    return CATS.filter(function (c) { return ex && isNum(ex[c]) && ex[c] > 0; }).map(function (c) {
      return '<span class="chip c-' + c + '">' + CAT_SHORT[c] + ' ' + fmt(ex[c], 2) + '</span>';
    }).join('');
  }
  function entryRow(e) {
    var chips = exChips(e.exchanges);
    if (!chips) chips = '<span class="chip">未分配類別</span>';
    if (e.exchangeStatus === 'estimated') chips += '<span class="chip">估算</span>';
    if ((e.tags || []).indexOf('dairy') >= 0) chips += '<span class="chip">乳品</span>';
    var amt = (e.time ? dispTime(e.time) + ' · ' : '') + (isNum(e.amount) ? fmt(e.amount, 1) + ' ' + esc(e.unit || '') : '');
    if ((e.tags || []).indexOf('mark') >= 0) chips += '<span class="chip" style="color:var(--mark)">NG食物</span>';
    return '<div class="entry" data-act="edit" data-id="' + e.id + '"><div><div class="t">' + esc(e.name) + '</div>' +
      '<div class="s">' + amt + (e.brand ? ' · ' + esc(e.brand) : '') + '</div><div class="chips">' + chips + '</div></div>' +
      '<div class="r">' + (db.settings.showCalories ? '<div>' + (isNum(e.actualCalories) ? fmt(e.actualCalories, 0) + ' kcal' : '— kcal') + '</div><div class="src">' + SRC_SHORT[e.calorieSource || 'unknown'] + '</div>' : '') + '</div></div>';
  }

  /* ---------- 換算器 ---------- */
  var CALC_DEF = {
    starch: { title: '主食', main: 'carbs', mainLabel: '碳水化合物', jp: '炭水化物', cat: 'starch', div: 15, others: ['protein', 'fat'],
      desc: '1 份主食 = 15 g 碳水化合物',
      ref: [['熟白飯', '50 g'], ['熟麵條', '60 g'], ['乾燕麥', '20 g'], ['地瓜', '55 g'], ['馬鈴薯', '90 g'], ['吐司', '25 g']] },
    protein: { title: '蛋白質', main: 'protein', mainLabel: '蛋白質', jp: 'たんぱく質', cat: 'protein', div: 7, others: ['carbs', 'fat'],
      desc: '1 份 = 7 g 蛋白質。蛋、肉的天然脂肪已含在份數裡，不另計油脂。',
      ref: [['生雞胸肉', '30 g'], ['生牛／豬肉、鮭魚', '約 35 g'], ['雞蛋', '1 顆'], ['傳統豆腐', '80 g'], ['無糖豆漿', '190–200 mL'], ['鮮奶', '約 210 mL'], ['高蛋白希臘優格', '約 70–90 g']] },
    fruit: { title: '水果', main: 'carbs', mainLabel: '碳水化合物', jp: '炭水化物', cat: 'fruit', div: 15, others: ['protein', 'fat'],
      desc: '1 份水果 = 15 g 碳水化合物（不強迫記錄，可在設定隱藏首頁卡片）', ref: [] },
    vegetable: { title: '蔬菜', cat: 'vegetable', desc: '1 份 ≈ 100 g 可食生重，約 25 kcal（不含烹調油）' },
    fat: { title: '油脂／堅果', main: 'fat', mainLabel: '脂肪', jp: '脂質', cat: 'fat', div: 5, others: ['carbs', 'protein'],
      desc: '1 份油脂／堅果 = 5 g 脂肪，約 45 kcal',
      ref: [['食用油、橄欖油', '5 g'], ['奶油', '6 g'], ['美乃滋', '7 g'], ['杏仁', '10 g'], ['核桃', '7–8 g'], ['花生醬', '10 g'], ['酪梨', '30–35 g']] },
    mixed: { title: '綜合標示', desc: '便利商店三明治、飯糰、便當、優格、蛋白棒等，依營養標示換算' }
  };
  var MACRO_NAME = { carbs: '碳水化合物', protein: '蛋白質', fat: '脂肪' };
  var MACRO_JP = { carbs: '炭水化物', protein: 'たんぱく質', fat: '脂質' };
  var calcState = {};
  function cs(type) {
    if (!calcState[type]) calcState[type] = { B: '100', W: '', unit: 'g', main: '', carbs: '', protein: '', fat: '', K: '', pf: db.settings.proteinFat, dairy: false, raw: '', servings: '', cooked: false };
    return calcState[type];
  }
  function viewCalc() {
    var h = '<div class="seg scroll" style="margin-top:4px">' + ['starch', 'protein', 'fruit', 'vegetable', 'fat', 'mixed'].map(function (k) {
      return '<button data-act="calc" data-v="' + k + '" class="' + (ui.calc === k ? 'on' : '') + '">' + CALC_DEF[k].title + '</button>';
    }).join('') + '</div>';
    var def = CALC_DEF[ui.calc], s = cs(ui.calc);
    h += '<div class="card" id="calc-card"><h2>' + def.title + '換算器</h2><p class="hint" style="margin-top:-4px">' + def.desc + '</p>';
    if (ui.calc === 'vegetable') {
      h += '<label class="f"><span>可食生重</span><div class="unit-in"><input class="num" inputmode="decimal" data-c="raw" value="' + esc(s.raw) + '" placeholder="例如 250"><i>g</i></div></label>' +
        '<label class="f"><span>或直接輸入份數 <em>（只知熟重或外食時）</em></span><div class="unit-in"><input class="num" inputmode="decimal" data-c="servings" value="' + esc(s.servings) + '"><i>份</i></div></label>' +
        '<div class="checks"><label class="check"><input type="checkbox" data-c="cooked" ' + (s.cooked ? 'checked' : '') + '>份數為估算（熟重或目測）</label></div>' +
        '<p class="hint">熟重不可直接當生重。南瓜、玉米、馬鈴薯、芋頭請用主食換算。</p>';
    } else {
      h += '<div class="grid2"><label class="f"><span>標示基準量 <em>（每…）</em></span><input class="num" inputmode="decimal" data-c="B" value="' + esc(s.B) + '"></label>' +
        '<label class="f"><span>單位</span><select data-c="unit">' + UNITS.map(function (u) { return '<option ' + (s.unit === u ? 'selected' : '') + '>' + u + '</option>'; }).join('') + '</select></label></div>' +
        '<label class="f"><span>實際食用量 <em>（與基準量同單位）</em></span><div class="unit-in"><input class="num" inputmode="decimal" data-c="W" value="' + esc(s.W) + '"><i class="u-lbl">' + esc(s.unit) + '</i></div></label>';
      if (ui.calc === 'mixed') {
        h += '<div class="grid3">' + ['carbs', 'protein', 'fat'].map(function (m) {
          return '<label class="f"><span>' + MACRO_NAME[m].replace('化合物', '') + ' <em>' + MACRO_JP[m] + '</em></span><div class="unit-in"><input class="num" inputmode="decimal" data-c="' + m + '" value="' + esc(s[m]) + '"><i>g</i></div></label>';
        }).join('') + '</div>' +
          '<label class="f"><span>熱量 <em>エネルギー（選填，標示有就填）</em></span><div class="unit-in"><input class="num" inputmode="decimal" data-c="K" value="' + esc(s.K) + '"><i>kcal</i></div></label>' +
          '<p class="hint">所有營養素皆為「每基準量」的標示數值。</p>';
      } else {
        h += '<label class="f"><span>' + def.mainLabel + ' <em>' + def.jp + '（每基準量）</em></span><div class="unit-in"><input class="num" inputmode="decimal" data-c="main" value="' + esc(s.main) + '"><i>g</i></div></label>';
        if (ui.calc === 'protein') {
          h += '<label class="f"><span>脂肪等級 <em>（只在沒有標示熱量時用來估算）</em></span><select data-c="pf">' + ['low', 'mid', 'high'].map(function (k) { return '<option value="' + k + '" ' + (s.pf === k ? 'selected' : '') + '>' + PF_NAME[k] + '</option>'; }).join('') + '</select></label>' +
            '<div class="checks"><label class="check"><input type="checkbox" data-c="dairy" ' + (s.dairy ? 'checked' : '') + '>乳品（牛奶、優格等）</label></div>';
        }
        h += '<details class="more" ' + (s.K || s[def.others[0]] || s[def.others[1]] ? 'open' : '') + '><summary>其他標示（選填，讓熱量更準確）</summary>' +
          '<div class="grid3">' + def.others.map(function (m) {
            return '<label class="f"><span>' + MACRO_NAME[m].replace('化合物', '') + ' <em>' + MACRO_JP[m] + '</em></span><div class="unit-in"><input class="num" inputmode="decimal" data-c="' + m + '" value="' + esc(s[m]) + '"><i>g</i></div></label>';
          }).join('') +
          '<label class="f"><span>熱量</span><div class="unit-in"><input class="num" inputmode="decimal" data-c="K" value="' + esc(s.K) + '"><i>kcal</i></div></label></div>' +
          '<p class="hint">有標示熱量時優先採用；三大營養素齊全時以 4/4/9 推算；都沒有才用代換份參考熱量估算。</p></details>';
      }
    }
    h += '<div id="calc-out"></div><div class="btn-row"><button class="btn" data-act="calc-clear">清除</button><button class="btn" data-act="calc-food">存為常用</button><button class="btn primary" data-act="calc-log">加入紀錄</button></div></div>';
    if (def.ref && def.ref.length) {
      h += '<div class="card"><h2>約 1 份參考<span class="aside">估算值</span></h2><table class="mini">' +
        def.ref.map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>'; }).join('') + '</table></div>';
    }
    return h;
  }
  /** 計算目前換算器，回傳 {errors, html, draft}。 */
  function computeCalc(type) {
    var s = cs(type), errs = [], bad = {};
    function p(k, label) { var r = C.parseNum(s[k]); if (r.error) { errs.push(label + '：' + r.error); bad[k] = 1; } return r.value; }
    if (type === 'vegetable') {
      var raw = p('raw', '生重'), sv = p('servings', '份數');
      var serv = sv !== null ? sv : (raw !== null ? C.vegetableExchange(raw) : null);
      if (errs.length || serv === null) return { errors: errs, bad: bad, empty: serv === null && !errs.length };
      var kcal = C.exchangeKcal({ vegetable: serv });
      var html = '<div class="result"><div class="hero">' + fmt(serv, 2) + ' <small>份蔬菜</small></div>' +
        '<div class="row"><span>估算熱量（不含油）</span><b>' + fmt(kcal, 1) + ' kcal</b></div>' +
        (sv !== null ? '<p class="hint">使用手動輸入的份數</p>' : '') + '</div>';
      return {
        errors: [], bad: bad, html: html, draft: {
          name: '', amount: sv !== null ? null : raw, basisAmount: sv !== null ? null : 100, unit: 'g',
          per: {}, exchanges: { vegetable: serv }, estimated: s.cooked || sv !== null,
          tags: sv !== null || s.cooked ? ['cooked'] : ['raw'], proteinFat: db.settings.proteinFat
        }
      };
    }
    var B = p('B', '基準量'), W = p('W', '實際食用量');
    if (B === 0) { errs.push('標示基準量須大於零'); bad.B = 1; }
    var def = CALC_DEF[type], vals = { carbs: null, protein: null, fat: null };
    if (type === 'mixed') { ['carbs', 'protein', 'fat'].forEach(function (m) { vals[m] = p(m, MACRO_NAME[m]); }); }
    else { vals[def.main] = p('main', def.mainLabel); def.others.forEach(function (m) { vals[m] = p(m, MACRO_NAME[m]); }); }
    var K = p('K', '熱量');
    if (errs.length) return { errors: errs, bad: bad };
    if (B === null || W === null) return { errors: [], bad: bad, empty: true };
    var lab = C.computeLabel({ B: B, W: W, C: vals.carbs, P: vals.protein, F: vals.fat, K: K });
    var u = esc(s.unit), h = '<div class="result">', draft;
    if (type === 'mixed') {
      var any = vals.carbs !== null || vals.protein !== null || vals.fat !== null || K !== null;
      if (!any) return { errors: [], bad: bad, empty: true };
      h += '<div class="row"><span>碳水化合物</span><b>' + fmt(lab.carbs, 1) + ' g</b></div>' +
        '<div class="row"><span>蛋白質</span><b>' + fmt(lab.protein, 1) + ' g</b></div>' +
        '<div class="row"><span>脂肪</span><b>' + fmt(lab.fat, 1) + ' g</b></div>' +
        '<div class="row" style="margin-top:6px"><span>熱量</span><b>' + (lab.calories !== null ? fmt(lab.calories, 1) + ' kcal' : '未知') + '</b></div>' +
        '<div class="src" style="text-align:right">' + SRC_NAME[lab.calorieSource] + '</div>';
      if (lab.labelKcal !== null && lab.macroKcal !== null && Math.abs(lab.labelKcal - lab.macroKcal) >= 1) {
        h += '<p class="hint">4/4/9 推算為 ' + fmt(lab.macroKcal, 1) + ' kcal；與標示差異可能來自纖維、糖醇或四捨五入，採用標示值。</p>';
      }
      if (lab.ratio) {
        h += '<div class="ratio"><i style="width:' + lab.ratio.carbs * 100 + '%;background:var(--starch)"></i><i style="width:' + lab.ratio.protein * 100 + '%;background:var(--protein)"></i><i style="width:' + lab.ratio.fat * 100 + '%;background:var(--fat)"></i></div>' +
          '<div class="legend"><span style="--c:var(--starch)">碳水 ' + fmt(lab.ratio.carbs * 100, 0) + '%</span><span style="--c:var(--protein)">蛋白質 ' + fmt(lab.ratio.protein * 100, 0) + '%</span><span style="--c:var(--fat)">脂肪 ' + fmt(lab.ratio.fat * 100, 0) + '%</span></div>';
      }
      h += '<div class="section-t">營養素當量（分析用）</div><div class="row"><span>碳水 ÷ 15</span><b>' + fmt(lab.equivalents.carbs, 2) + '</b></div>' +
        '<div class="row"><span>蛋白質 ÷ 7</span><b>' + fmt(lab.equivalents.protein, 2) + '</b></div>' +
        '<div class="row"><span>脂肪 ÷ 5</span><b>' + fmt(lab.equivalents.fat, 2) + '</b></div>' +
        '<p class="hint">三個當量不是可直接相加的食物份數。加入紀錄時，食物類別預設「未分配」，可自行拆解填入份數。</p></div>';
      draft = { name: '', amount: W, basisAmount: B, unit: s.unit, per: { kcal: K, carbs: vals.carbs, protein: vals.protein, fat: vals.fat }, exchanges: {}, estimated: true, tags: [], proteinFat: db.settings.proteinFat };
      return { errors: [], bad: bad, html: h, draft: draft };
    }
    var mainAct = lab[def.main];
    if (mainAct === null) return { errors: [], bad: bad, empty: true };
    var serv = mainAct / def.div, ex = {}; ex[def.cat] = serv;
    var dairy = type === 'protein' && s.dairy;
    var cal = C.resolveCalories({ labelKcal: lab.labelKcal, carbs: lab.carbs, protein: lab.protein, fat: lab.fat, exchanges: ex, dairy: dairy, proteinFat: s.pf });
    h += '<div class="hero">' + fmt(serv, 2) + ' <small>份' + CAT_SHORT[def.cat] + '</small></div>' +
      '<div class="row"><span>實際' + def.mainLabel + '</span><b>' + fmt(mainAct, 1) + ' g</b></div>';
    def.others.forEach(function (m) { if (lab[m] !== null) h += '<div class="row"><span>實際' + MACRO_NAME[m] + '</span><b>' + fmt(lab[m], 1) + ' g</b></div>'; });
    h += '<div class="row"><span>熱量</span><b>' + (cal.kcal !== null ? fmt(cal.kcal, 1) + ' kcal' : '未知') + '</b></div><div class="src" style="text-align:right">' + SRC_NAME[cal.source] + '</div>';
    if (dairy && cal.kcal === null) h += '<p class="hint warn">乳品不以肉類每份熱量替代，請在「其他標示」填入熱量或完整營養素。</p>';
    if (type === 'protein' && !dairy) h += '<p class="hint">脂肪已含在蛋白質份數的參考熱量裡，不需另記油脂份數。</p>';
    h += '<p class="hint">食用 ' + fmt(W, 1) + ' ' + u + '，換算比例 ' + fmt(lab.r, 3) + '</p></div>';
    draft = { name: '', amount: W, basisAmount: B, unit: s.unit, per: { kcal: K, carbs: vals.carbs, protein: vals.protein, fat: vals.fat }, exchanges: ex, estimated: false, tags: dairy ? ['dairy'] : [], proteinFat: s.pf };
    return { errors: [], bad: bad, html: h, draft: draft };
  }
  function updateCalc() {
    var out = $('#calc-out'); if (!out) return;
    var r = computeCalc(ui.calc);
    $$('#calc-card input.num').forEach(function (i) { i.classList.toggle('bad', !!(r.bad && r.bad[i.dataset.c])); });
    if (r.errors.length) out.innerHTML = '<div class="result">' + r.errors.map(function (e) { return '<div class="err">' + esc(e) + '</div>'; }).join('') + '</div>';
    else if (!r.html) out.innerHTML = '<div class="result"><span class="muted small">輸入數值後即時顯示結果。空白不會被當作 0。</span></div>';
    else out.innerHTML = r.html;
    $$('[data-act=calc-food],[data-act=calc-log]').forEach(function (b) { b.disabled = !r.draft; });
    var ul = $('.u-lbl'); if (ul) ul.textContent = cs(ui.calc).unit;
  }

  /* ---------- 常用食品 ---------- */
  function viewFoods() {
    var q = ui.q.trim().toLowerCase();
    var foods = db.foods.filter(function (f) { return !q || (f.name + ' ' + (f.brand || '')).toLowerCase().indexOf(q) >= 0; })
      .sort(function (a, b) { return (b.favorite - a.favorite) || ((b.lastUsed || 0) - (a.lastUsed || 0)) || a.name.localeCompare(b.name, 'zh-Hant'); });
    var h = '<input type="text" id="food-q" placeholder="搜尋食品或品牌" value="' + esc(ui.q) + '" style="margin-top:4px">';
    // 最近使用
    if (!q) {
      var seen = {}, recent = [];
      db.entries.slice().sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); }).forEach(function (e) {
        var k = e.name + '|' + (e.brand || ''); if (!seen[k] && recent.length < 6) { seen[k] = 1; recent.push(e); }
      });
      if (recent.length) {
        h += '<div class="card"><h2>最近使用<span class="aside">點選以相同內容新增到 ' + shortDate(ui.date) + '</span></h2>' + recent.map(function (e) {
          return '<div class="food"><div class="main" data-act="recent" data-id="' + e.id + '"><div>' + esc(e.name) + '</div><div class="small muted">' + (isNum(e.amount) ? fmt(e.amount, 1) + ' ' + esc(e.unit) : '') + '</div><div class="chips">' + exChips(e.exchanges) + '</div></div></div>';
        }).join('') + '</div>';
      }
    }
    h += '<div class="card"><h2>食品庫<button class="add-mini" data-act="food-new">＋ 新增</button></h2>';
    if (!foods.length) h += '<div class="empty">找不到符合的食品</div>';
    h += foods.map(function (f) {
      var ex = scaleEx(f.exchangesPerBasis, f.defaultAmount / f.basisAmount);
      return '<div class="food"><button class="star ' + (f.favorite ? '' : 'off') + '" data-act="fav" data-id="' + f.id + '" aria-label="收藏">★</button>' +
        '<div class="main" data-act="food-use" data-id="' + f.id + '"><div>' + esc(f.name) + (f.brand ? ' <span class="small muted">' + esc(f.brand) + '</span>' : '') + '</div>' +
        '<div class="small muted">' + fmt(f.defaultAmount, 1) + ' ' + esc(f.unit) + (isNum(f.per && f.per.kcal) ? ' · 每 ' + fmt(f.basisAmount, 1) + ' ' + esc(f.unit) + ' ' + fmt(f.per.kcal, 1) + ' kcal' : '') + '</div>' +
        '<div class="chips">' + exChips(ex) + '</div></div>' +
        '<button class="add-mini" data-act="food-edit" data-id="' + f.id + '">編輯</button></div>';
    }).join('');
    h += '</div><p class="hint">預設食品為標準代換估算，可自行修改或刪除。日本標示：たんぱく質＝蛋白質、脂質＝脂肪、炭水化物＝碳水化合物、エネルギー＝熱量。</p>';
    return h;
  }
  function scaleEx(ex, r) {
    var o = {}; if (!ex || !isNum(r)) return o;
    CATS.forEach(function (c) { if (isNum(ex[c])) o[c] = ex[c] * r; }); return o;
  }

  /* ---------- 歷史 ---------- */
  function viewHistory() {
    var end = todayStr(), n = ui.range, days = [];
    // 從第一筆飲食紀錄那天開始，之前沒記錄的日子不列出
    var first = db.entries.reduce(function (m, e) { return e.date && e.date < m ? e.date : m; }, end);
    for (var i = 0; i < n; i++) { var dd = addDays(end, -i); if (dd >= first) days.push(dd); }
    var cats = visibleCats();
    var info = days.map(function (d) { var es = entriesOn(d); return { date: d, list: es, sum: C.sumEntries(es), meta: day(d) }; });
    var complete = info.filter(function (x) { return x.meta.complete && x.list.length; });
    var h = '<div class="btn-row" style="margin-top:4px"><button class="btn" data-act="export-sheet">匯出日誌表格（近 ' + n + ' 天，Excel）</button></div>';
    h += '<div class="seg" style="margin-top:10px">' + [7, 14, 28, 90].map(function (k) { return '<button data-act="range" data-v="' + k + '" class="' + (ui.range === k ? 'on' : '') + '">近 ' + k + ' 天</button>'; }).join('') + '</div>';
    // 摘要
    h += '<div class="card"><h2>平均每日<span class="aside">依 ' + complete.length + ' 天已確認的紀錄</span></h2>';
    if (!complete.length) h += '<div class="empty">還沒有確認完整的日子。<br>未記錄或不完整的日子不列入平均，也不視為 0。</div>';
    else {
      h += '<table class="mini"><tr>' + cats.map(function (c) { return '<th>' + CAT_SHORT[c] + '</th>'; }).join('') + '</tr><tr>' +
        cats.map(function (c) { return '<td>' + fmt(avg(complete, function (x) { return x.sum.exchanges[c]; }), 1) + '</td>'; }).join('') + '</tr></table>';
      if (db.settings.showCalories) {
        var kd = complete.filter(function (x) { return !x.sum.kcalUnknown; });
        h += '<p class="small" style="margin:10px 0 0">熱量：' + (kd.length ? fmt(avg(kd, function (x) { return x.sum.kcal; }), 0) + ' kcal（' + kd.length + ' 天熱量完整）' : '熱量資料不完整') + '</p>';
      }
      h += '<p class="small" style="margin:6px 0 0">蛋白質：' + fmt(avg(complete.filter(function (x) { return !x.sum.macroUnknown.protein; }), function (x) { return x.sum.macros.protein; }), 1) + ' g（僅計入蛋白質已知的日子）</p>';
    }
    h += '</div>';
    // 體重
    if (db.settings.showWeight) {
      var start = days[days.length - 1], pts = weightSeries(start, end);
      h += '<div class="card"><h2>體重趨勢<span class="aside">' + pts.length + ' 次測量</span></h2>';
      if (!pts.length) h += '<div class="empty">這段期間沒有體重紀錄。<br>可在「今日」頁記錄，不需要每天量。</div>';
      else {
        var last = pts[pts.length - 1], first = pts[0];
        h += '<div class="stats"><div class="stat"><div class="k">最近一次</div><div class="v">' + fmt(last.w, 1) + '<small> kg</small></div><div class="src">' + shortDate(last.date) + '</div></div>' +
          '<div class="stat"><div class="k">7 日平均</div><div class="v">' + fmt(last.avg, 1) + '<small> kg</small></div><div class="src">' + last.n + ' 次測量</div></div>' +
          '<div class="stat"><div class="k">平均變化</div><div class="v">' + (pts.length > 1 ? (last.avg - first.avg > 0 ? '+' : '') + fmt(last.avg - first.avg, 1) + '<small> kg</small>' : '—') + '</div><div class="src">區間首尾 7 日平均</div></div></div>';
        h += weightChart(pts, start, n);
        h += '<p class="hint">碳水、鹽分與水分會讓單日體重上下 1–2 kg，這不等於脂肪增減。看 7 日平均的方向就好。</p>';
        h += '<details class="more"><summary>全部體重紀錄（' + pts.length + '）</summary><table class="mini"><tr><th>日期</th><th>體重</th><th>時間</th><th>7 日平均</th></tr>' +
          pts.slice().reverse().map(function (p) { return '<tr data-act="goto" data-v="' + p.date + '" style="cursor:pointer"><td>' + shortDate(p.date) + '</td><td>' + fmt(p.w, 1) + ' kg</td><td>' + (p.time === 'other' ? '其他' : '晨起') + '</td><td>' + fmt(p.avg, 1) + '</td></tr>'; }).join('') +
          '</table></details>';
      }
      h += '</div>';
    }
    // 每週
    var weeks = {};
    info.forEach(function (x) { var d = parseYmd(x.date), wd = (d.getDay() + 6) % 7; var mon = addDays(x.date, -wd); (weeks[mon] = weeks[mon] || []).push(x); });
    h += '<div class="card"><h2>每週摘要<span class="aside">平均只計完整日</span></h2><table class="mini"><tr><th>週（一起）</th><th>記錄</th><th>完整</th>' + cats.map(function (c) { return '<th>' + CAT_SHORT[c].slice(0, 2) + '</th>'; }).join('') + '</tr>';
    Object.keys(weeks).sort().reverse().forEach(function (w) {
      var xs = weeks[w], comp = xs.filter(function (x) { return x.meta.complete && x.list.length; });
      h += '<tr><td>' + shortDate(w).split(' ')[0] + '</td><td>' + xs.filter(function (x) { return x.list.length; }).length + '</td><td>' + comp.length + '</td>' +
        cats.map(function (c) { return '<td>' + (comp.length ? fmt(avg(comp, function (x) { return x.sum.exchanges[c]; }), 1) : '—') + '</td>'; }).join('') + '</tr>';
    });
    h += '</table></div>';
    // 每日
    h += '<div class="card"><h2>每日</h2>';
    info.forEach(function (x) {
      var badge = !x.list.length ? '<span class="badge none">未記錄</span>' : (x.meta.complete === true ? '<span class="badge ok">已確認</span>' : x.meta.complete === false ? '<span class="badge">不完整</span>' : x.date >= todayStr() ? '<span class="badge none">記錄中</span>' : '<span class="badge pending">待確認</span>');
      var body = x.list.length ? '<div class="chips">' + exChips(x.sum.exchanges) + '</div>' +
        (db.settings.showCalories ? '<div class="src">' + fmt(x.sum.kcal, 0) + ' kcal' + (x.sum.kcalUnknown ? '＋' + x.sum.kcalUnknown + ' 筆未知' : '') + '</div>' : '') : '<span class="small muted">—</span>';
      var wv = db.settings.showWeight ? weightOf(x.date) : null;
      if (wv !== null) body += '<div class="src">體重 ' + fmt(wv, 1) + ' kg</div>';
      h += '<div class="hist-day" data-act="goto" data-v="' + x.date + '"><div class="d">' + shortDate(x.date) + '</div><div>' + body + '</div>' + badge + '</div>';
    });
    h += '</div>';
    return h;
  }
  function avg(arr, f) { if (!arr.length) return null; var t = 0; arr.forEach(function (x) { t += f(x); }); return t / arr.length; }

  /* ---------- 個人參考份數 ---------- */
  var GUIDE_PLANS = [
    { kcal: 1200, starch: 6, protein: 3, fruit: 2, vegetable: 3, fat: 4 },
    { kcal: 1500, starch: 10, protein: 4, fruit: 2, vegetable: 3, fat: 4 },
    { kcal: 1800, starch: 12, protein: 5, fruit: 2, vegetable: 3, fat: 5 },
    { kcal: 2000, starch: 12, protein: 6, fruit: 3, vegetable: 4, fat: 6 },
    { kcal: 2200, starch: 14, protein: 6, fruit: 3.5, vegetable: 4, fat: 6 },
    { kcal: 2500, starch: 16, protein: 7, fruit: 4, vegetable: 5, fat: 7 },
    { kcal: 2700, starch: 16, protein: 8, fruit: 4, vegetable: 5, fat: 8 }
  ];
  function guidePlanFor(kcal) {
    var bounded = Math.max(GUIDE_PLANS[0].kcal, Math.min(GUIDE_PLANS[GUIDE_PLANS.length - 1].kcal, kcal));
    var lo = GUIDE_PLANS[0], hi = GUIDE_PLANS[GUIDE_PLANS.length - 1];
    for (var i = 1; i < GUIDE_PLANS.length; i++) {
      if (bounded <= GUIDE_PLANS[i].kcal) { lo = GUIDE_PLANS[i - 1]; hi = GUIDE_PLANS[i]; break; }
    }
    var ratio = hi.kcal === lo.kcal ? 0 : (bounded - lo.kcal) / (hi.kcal - lo.kcal);
    var out = { kcal: Math.round(bounded / 10) * 10 };
    CATS.forEach(function (c) { out[c] = Math.round((lo[c] + (hi[c] - lo[c]) * ratio) * 2) / 2; });
    return out;
  }
  function profileRecommendation(p) {
    if (!p || (p.sex !== 'female' && p.sex !== 'male') || !isNum(p.age) || !isNum(p.height) || !isNum(p.weight)) return null;
    // 國健署「衛公式–2」：先估安靜代謝率；缺少活動資料時採輕度活動 1.4 倍作為介面預設。
    var sex = p.sex === 'male' ? 1 : 0;
    var rate = 23.1811 + 2.2589 * sex - 0.01807 * p.age - 0.1448 * p.weight + 0.03797 * p.height;
    var resting = rate * p.weight, maintenance = resting * 1.4;
    var bmi = p.weight / Math.pow(p.height / 100, 2);
    var bmiText = bmi < 18.5 ? '過輕' : bmi < 24 ? '健康範圍' : bmi < 27 ? '過重' : '肥胖範圍';
    var targetBmi = isNum(p.targetWeight) ? p.targetWeight / Math.pow(p.height / 100, 2) : bmi;
    var delta = isNum(p.targetWeight) ? p.targetWeight - p.weight : 0;
    var direction = delta < -0.5 ? 'loss' : delta > 0.5 ? 'gain' : 'maintain';
    var weeklyChange = p.weeklyChange === 0.5 ? 0.5 : 0.25;
    var dailyAdjust = weeklyChange * 7000 / 7;
    var estimated = maintenance;
    var calorieFloor = false;
    if (direction === 'loss' && targetBmi >= 18.5) { calorieFloor = maintenance - dailyAdjust < 1200; estimated = Math.max(1200, maintenance - dailyAdjust); }
    if (direction === 'gain') estimated = maintenance + dailyAdjust;
    var plan = guidePlanFor(estimated);
    var proteinMode = p.proteinMode === 'muscle16' ? 'muscle16' : p.proteinMode === 'muscle12' ? 'muscle12' : 'balanced';
    var proteinRate = proteinMode === 'muscle16' ? 1.6 : proteinMode === 'muscle12' ? 1.2 : null;
    var proteinGoal = null, starchFloor = false;
    if (proteinRate) {
      var proteinWeight = isNum(p.targetWeight) ? p.targetWeight : p.weight;
      proteinGoal = proteinWeight * proteinRate;
      // 乳品約 12 g、主食每份約 2 g、蔬菜每份約 1 g，其餘由豆魚蛋肉類補足。
      var otherProtein = 12 + plan.starch * 2 + plan.vegetable;
      var neededProteinServings = Math.ceil(Math.max(plan.protein, (proteinGoal - otherProtein) / 7) * 2) / 2;
      var extraProteinServings = Math.max(0, neededProteinServings - plan.protein);
      var adjustedStarch = Math.round((plan.starch - extraProteinServings * 55 / 70) * 2) / 2;
      starchFloor = adjustedStarch < 2;
      plan.starch = Math.max(2, adjustedStarch); plan.protein = neededProteinServings;
    }
    var stagedTarget = direction === 'loss' && p.targetWeight < p.weight * 0.9 ? p.weight * 0.9 : null;
    return { resting: resting, maintenance: maintenance, estimated: estimated, plan: plan, bmi: bmi, bmiText: bmiText,
      targetBmi: targetBmi, direction: direction, weeklyChange: weeklyChange, weeks: direction === 'maintain' ? 0 : Math.ceil(Math.abs(delta) / weeklyChange),
      proteinMode: proteinMode, proteinRate: proteinRate, proteinGoal: proteinGoal, starchFloor: starchFloor,
      stagedTarget: stagedTarget, calorieFloor: calorieFloor, unsafeLow: direction === 'loss' && targetBmi < 18.5 };
  }
  function profileCard() {
    var p = db.settings.profile || {}, r = profileRecommendation(p);
    var h = '<div class="card" id="profile-card"><h2>個人參考份數<span class="aside">18 歲以上成人</span></h2>' +
      '<p class="hint" style="margin-top:0">依生理性別、年齡、身高與體重估算。未詢問活動量，因此暫以輕度活動計算，只供一般飲食規劃參考。</p>' +
      '<div class="grid2"><div class="f custom-select"><span>生理性別</span><input type="hidden" id="profile-sex" value="' + esc(p.sex || '') + '">' +
      '<button type="button" class="custom-select-trigger ' + (p.sex ? 'selected' : '') + '" data-act="profile-sex-toggle" aria-haspopup="listbox" aria-expanded="false"><span>' + (p.sex === 'female' ? '女性' : p.sex === 'male' ? '男性' : '請選擇') + '</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"></path></svg></button>' +
      '<div class="custom-select-menu" role="listbox" hidden><button type="button" role="option" data-act="profile-sex" data-v="female" aria-selected="' + (p.sex === 'female' ? 'true' : 'false') + '"><span>女性</span><i>✓</i></button>' +
      '<button type="button" role="option" data-act="profile-sex" data-v="male" aria-selected="' + (p.sex === 'male' ? 'true' : 'false') + '"><span>男性</span><i>✓</i></button></div></div>' +
      '<label class="f"><span>年齡</span><div class="unit-in"><input class="num" inputmode="numeric" id="profile-age" value="' + numStr(p.age) + '" placeholder="例如 35"><i>歲</i></div></label>' +
      '<label class="f"><span>身高</span><div class="unit-in"><input class="num" inputmode="decimal" id="profile-height" value="' + numStr(p.height) + '" placeholder="例如 165"><i>cm</i></div></label>' +
      '<label class="f"><span>目前體重</span><div class="unit-in"><input class="num" inputmode="decimal" id="profile-weight" value="' + numStr(p.weight) + '" placeholder="例如 60"><i>kg</i></div></label>' +
      '<label class="f"><span>目標體重</span><div class="unit-in"><input class="num" inputmode="decimal" id="profile-target-weight" value="' + numStr(p.targetWeight) + '" placeholder="例如 55"><i>kg</i></div></label>' +
      '<div class="f custom-select"><span>每週體重變化</span><input type="hidden" id="profile-weekly-change" value="' + (p.weeklyChange === 0.5 ? '0.5' : '0.25') + '">' +
      '<button type="button" class="custom-select-trigger selected" data-act="profile-weekly-toggle" aria-haspopup="listbox" aria-expanded="false"><span>' + (p.weeklyChange === 0.5 ? '0.5 kg／週' : '0.25 kg／週（較溫和）') + '</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"></path></svg></button>' +
      '<div class="custom-select-menu" role="listbox" hidden><button type="button" role="option" data-act="profile-weekly" data-v="0.25" aria-selected="' + (p.weeklyChange !== 0.5 ? 'true' : 'false') + '"><span>0.25 kg／週（較溫和）</span><i>✓</i></button>' +
      '<button type="button" role="option" data-act="profile-weekly" data-v="0.5" aria-selected="' + (p.weeklyChange === 0.5 ? 'true' : 'false') + '"><span>0.5 kg／週</span><i>✓</i></button></div></div></div>' +
      '<div class="f custom-select"><span>蛋白質目標</span><input type="hidden" id="profile-protein-mode" value="' + esc(p.proteinMode || 'balanced') + '">' +
      '<button type="button" class="custom-select-trigger selected" data-act="profile-protein-toggle" aria-haspopup="listbox" aria-expanded="false"><span>' + (p.proteinMode === 'muscle16' ? '加強維持肌肉（1.6 g/kg）' : p.proteinMode === 'muscle12' ? '維持肌肉（1.2 g/kg）' : '官方均衡份數') + '</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"></path></svg></button>' +
      '<div class="custom-select-menu" role="listbox" hidden><button type="button" role="option" data-act="profile-protein" data-v="balanced" aria-selected="' + (!p.proteinMode || p.proteinMode === 'balanced' ? 'true' : 'false') + '"><span>官方均衡份數</span><i>✓</i></button>' +
      '<button type="button" role="option" data-act="profile-protein" data-v="muscle12" aria-selected="' + (p.proteinMode === 'muscle12' ? 'true' : 'false') + '"><span>維持肌肉（1.2 g/kg）</span><i>✓</i></button>' +
      '<button type="button" role="option" data-act="profile-protein" data-v="muscle16" aria-selected="' + (p.proteinMode === 'muscle16' ? 'true' : 'false') + '"><span>加強維持肌肉（1.6 g/kg）</span><i>✓</i></button></div></div>' +
      '<div class="btn-row"><button class="btn primary" data-act="profile-calc">計算參考方案</button></div>';
    if (r) {
      var t = r.plan;
      h += '<div class="result profile-result"><div class="row"><span>' + (r.direction === 'loss' ? '減重' : r.direction === 'gain' ? '增重' : '維持') + '參考熱量</span><b>約 ' + fmt(r.estimated, 0) + ' kcal</b></div>' +
        '<div class="row small"><span>目前 BMI ' + fmt(r.bmi, 1) + '（' + r.bmiText + '）</span><span>目標 BMI ' + fmt(r.targetBmi, 1) + '</span></div>' +
        '<div class="row small"><span>估算維持熱量約 ' + fmt(r.maintenance, 0) + ' kcal</span><span>依 ' + t.kcal + ' kcal 換算份數</span></div>' +
        (r.direction !== 'maintain' ? '<div class="row small"><span>預計每週' + (r.direction === 'loss' ? '減少 ' : '增加 ') + fmt(r.weeklyChange, 2) + ' kg</span><span>約 ' + r.weeks + ' 週</span></div>' : '<p class="hint">目標與目前體重接近，建議採維持方案。</p>') +
        (r.calorieFloor ? '<p class="hint warn">依所選速度計算會低於 1200 kcal，已自動停在 1200 kcal；實際每週變化可能較慢。</p>' : '') +
        (r.proteinGoal ? '<p class="hint">蛋白質目標約 ' + fmt(r.proteinGoal, 0) + ' g／日（以目標體重 × ' + fmt(r.proteinRate, 1) + ' g/kg）；增加的低脂豆魚蛋肉份數會替換部分主食。</p>' : '') +
        (r.starchFloor ? '<p class="hint warn">此熱量與蛋白質目標會把主食壓得過低，已保留至少 2 份；建議降低減重速度或由營養師調整。</p>' : '') +
        (r.unsafeLow ? '<p class="hint warn">此目標體重的 BMI 低於 18.5，不建議套用減重方案。請與醫師或營養師確認合適目標。</p>' : '') +
        (r.stagedTarget ? '<p class="hint warn">目標差距超過目前體重的 10%，建議先以 ' + fmt(r.stagedTarget, 1) + ' kg 為第一階段，再重新評估。</p>' : '') +
        '<div class="stats profile-stats">' + CATS.map(function (c) { return '<div class="stat"><div class="k">' + CAT_SHORT[c] + '</div><div class="v">' + fmt(t[c], 1) + '<small> 份</small></div></div>'; }).join('') + '</div>' +
        '<p class="hint">份數依國健署相鄰熱量級距換算並以半份呈現。另建議乳品 1.5 杯／日；乳品目前不在首頁五類份數中。主食由官方「碗」約略換算為本 App 的 15 g 碳水代換份。</p>' +
        '<div class="btn-row"><button class="btn primary" data-act="profile-apply" ' + (r.unsafeLow ? 'disabled' : '') + '>套用為每日均衡方案</button></div></div>';
    }
    return h + '<p class="hint warn">懷孕、哺乳、未滿 18 歲、慢性病、飲食失調或有特殊醫療需求者，請由醫師或營養師個別評估。腎臟病或需限制蛋白質者不可自行使用高蛋白選項。</p></div>';
  }
  function readProfile() {
    function read(id, label, lo, hi) {
      var el = $(id), r = C.parseNum(el.value);
      if (r.error || !isNum(r.value) || r.value < lo || r.value > hi) throw new Error(label + '請填 ' + lo + '～' + hi);
      return r.value;
    }
    var sex = $('#profile-sex').value;
    if (sex !== 'female' && sex !== 'male') throw new Error('請選擇生理性別');
    return { sex: sex, age: read('#profile-age', '年齡', 18, 100), height: read('#profile-height', '身高', 120, 220),
      weight: read('#profile-weight', '目前體重', 30, 300), targetWeight: read('#profile-target-weight', '目標體重', 30, 300),
      weeklyChange: +$('#profile-weekly-change').value, proteinMode: $('#profile-protein-mode').value };
  }

  /* ---------- 設定 ---------- */
  function viewSettings() {
    var s = db.settings;
    var h = profileCard();
    h += '<div class="card"><h2>參考份數方案</h2><div class="seg">' + ['balanced', 'cycling', 'custom', 'none'].map(function (k) {
      return '<button data-act="plan" data-v="' + k + '" class="' + (s.plan === k ? 'on' : '') + '">' + PLAN_NAME[k] + '</button>';
    }).join('') + '</div>';
    if (s.plan === 'balanced') h += '<p class="hint">五類暫存參考（10／8／0／5／5）是介面草案，並非營養師核准方案；實際熱量依食品紀錄計算。</p>' + targetTable([['每日', 'balanced']]);
    if (s.plan === 'custom') h += targetTable([['每日', 'custom']]);
    if (s.plan === 'cycling') h += '<p class="hint">這是過去體重停滯期使用、搭配每週 2–3 次運動的歷史方案。不會自動套用，每天需自行選擇日類型。</p>' + targetTable([['低碳', 'low'], ['中碳', 'mid'], ['高碳', 'high']], true);
    if (s.plan === 'none') h += '<p class="hint">只記錄、不顯示參考份數。</p>';
    h += '<p class="hint">所有份數都是參考，不是上限。超過時不會出現警告。</p></div>';

    var look = fenshuTheme.get();
    h += '<div class="card"><h2>顯示</h2>' +
      '<div class="f" style="margin:0 0 6px"><span>外觀</span><div class="seg">' + [['system', '跟隨系統'], ['light', '淺色'], ['dark', '深色']].map(function (o) {
        return '<button data-act="appearance" data-v="' + o[0] + '" class="' + (look === o[0] ? 'on' : '') + '" aria-pressed="' + (look === o[0]) + '">' + o[1] + '</button>';
      }).join('') + '</div></div>' +
      toggle('hideFruit', '隱藏首頁水果卡片', '水果仍可在飲食紀錄中使用') +
      toggle('showCalories', '顯示熱量', '') +
      toggle('showWeight', '記錄體重', '今日頁顯示體重欄位、歷史頁顯示趨勢；不強迫量體重') +
      '<label class="f"><span>蛋白質份數的預設脂肪等級 <em>（只在沒有標示熱量或完整營養素時用來估算）</em></span><select data-set="proteinFat">' +
      ['low', 'mid', 'high'].map(function (k) { return '<option value="' + k + '" ' + (s.proteinFat === k ? 'selected' : '') + '>' + PF_NAME[k] + '</option>'; }).join('') + '</select></label></div>';

    h += sheetCard();

    h += '<div class="card"><h2>資料<span class="aside">' + db.entries.length + ' 筆紀錄 · ' + db.foods.length + ' 項食品</span></h2>' +
      '<p class="hint" style="margin-top:0">' + (sheetReady() ? '資料存在這台裝置的瀏覽器，並自動備份到你的 Google Sheet。' : '所有資料只存在這台裝置的瀏覽器，不會上傳。換手機或清除瀏覽器資料時會一併消失，請連上 Google Sheet 或定期備份。') + '</p>' +
      '<div class="row"><span>上次備份</span><b>' + ago(meta.lastBackup) + (meta.lastBackup && unsavedCount() ? '（之後 ' + unsavedCount() + ' 筆未備份）' : '') + '</b></div>' +
      '<p class="hint' + (!pwa.standalone && pwa.persisted !== true && pwa.ios ? ' warn' : '') + '">' + storageLine() + '</p>' +
      '<div class="btn-row"><button class="btn' + (sheetReady() ? '' : ' primary') + '" data-act="backup">備份成檔案（JSON）</button></div>' +
      '<div class="btn-row"><button class="btn" data-act="export-csv">匯出飲食 CSV</button></div>' +
      '<div class="btn-row"><button class="btn" data-act="export-sheet">匯出日誌表格 Excel（近 ' + ui.range + ' 天）</button></div>' +
      '<div class="btn-row"><button class="btn" data-act="export-weight">匯出體重 CSV</button></div>' +
      '<div class="btn-row"><label class="btn" style="text-align:center;cursor:pointer">匯入 JSON<input type="file" id="import-file" accept="application/json,.json" hidden></label></div>' +
      '<div class="btn-row"><button class="btn danger" data-act="wipe">清除所有資料</button></div></div>';

    if (!pwa.standalone) h += installCard(true);

    h += '<div class="card"><h2>關於份數</h2><table class="mini">' +
      [['主食', '15 g 碳水', '70'], ['低／中／高脂肉類', '7 g 蛋白質', '55／75／120'], ['水果', '15 g 碳水', '60'], ['蔬菜', '100 g 生重', '25'], ['油脂／堅果', '5 g 脂肪', '45']]
        .map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td><td>' + r[2] + ' kcal</td></tr>'; }).join('') + '</table>' +
      '<p class="hint">熱量每筆只取一個來源：標示熱量 → 三大營養素 4/4/9 推算 → 代換份參考熱量 → 未知。份數方案不是醫療處方，建議由營養師確認鈣質、纖維、維生素 C 與總熱量是否足夠。</p></div>';
    return h;
  }
  function toggle(k, label, sub) {
    return '<div class="toggle-row"><div>' + label + (sub ? '<div class="small muted">' + sub + '</div>' : '') + '</div><input type="checkbox" data-set="' + k + '" ' + (db.settings[k] ? 'checked' : '') + '></div>';
  }
  function targetTable(rows, cycling) {
    var cats = CATS;
    return '<table class="mini" style="margin-top:10px"><tr><th></th>' + cats.map(function (c) { return '<th style="text-align:center">' + CAT_SHORT[c] + '</th>'; }).join('') + '</tr>' +
      rows.map(function (r) {
        var t = cycling ? db.settings.targets.cycling[r[1]] : db.settings.targets[r[1]];
        return '<tr><td>' + r[0] + '</td>' + cats.map(function (c) {
          return '<td><input class="num" inputmode="decimal" data-target="' + (cycling ? 'cycling.' : '') + r[1] + '.' + c + '" value="' + numStr(t[c]) + '"></td>';
        }).join('') + '</tr>';
      }).join('') + '</table>';
  }

  /* ---------- 新增／編輯表單（底部面板） ---------- */
  var form = null; // {mode, id, ex:{}, prevAmount, ...}
  function foodKey(x) { return (x.name || '').trim().toLowerCase() + '|' + (x.brand || '').trim().toLowerCase(); }
  function recentFoods(limit) {
    var seen = {}, out = [];
    db.entries.slice().sort(function (a, b) { return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0); }).forEach(function (e) {
      var k = foodKey(e); if (!seen[k] && out.length < limit) { seen[k] = true; out.push(e); }
    });
    return out;
  }
  function pickerFoodRow(f) {
    var ex = scaleEx(f.exchangesPerBasis, f.defaultAmount / f.basisAmount);
    return '<div class="pick-food"><button type="button" class="star ' + (f.favorite ? '' : 'off') + '" data-act="picker-fav" data-id="' + f.id + '" aria-label="' + (f.favorite ? '取消常用' : '加入常用') + '">★</button>' +
      '<button type="button" class="pick-main" data-act="picker-use" data-id="' + f.id + '"><b>' + esc(f.name) + '</b>' + (f.brand ? '<span>' + esc(f.brand) + '</span>' : '') +
      '<small>' + fmt(f.defaultAmount, 1) + ' ' + esc(f.unit) + ' · ' + (exChips(ex) || '未設定份數') + '</small></button></div>';
  }
  function foodPickerHtml(q) {
    var raw = (q || '').trim(); // 保留原本大小寫，搜尋不到時要帶進食品名稱
    q = raw.toLowerCase();
    var foods = db.foods.filter(function (f) { return !q || (f.name + ' ' + (f.brand || '')).toLowerCase().indexOf(q) >= 0; })
      .sort(function (a, b) { return (+b.favorite - +a.favorite) || ((b.lastUsed || 0) - (a.lastUsed || 0)) || a.name.localeCompare(b.name, 'zh-Hant'); });
    var h = '<div class="food-picker"><div class="section-t picker-title">選擇食物<span>搜尋後點一下即可帶入</span></div>' +
      '<div class="food-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"></circle><path d="m16 16 4 4"></path></svg>' +
      '<input type="search" id="entry-food-q" aria-label="搜尋食物" placeholder="搜尋食物或品牌" value="' + esc(raw) + '" autocomplete="off">' +
      (q ? '<button type="button" data-act="picker-clear" aria-label="清除搜尋">×</button>' : '') + '</div>';
    if (q) {
      h += '<div class="picker-list">' + (foods.length ? foods.slice(0, 12).map(pickerFoodRow).join('') : '<div class="picker-none"><p>找不到「' + esc(raw) + '」</p><button type="button" data-act="picker-new">＋ 用「' + esc(raw) + '」新增紀錄</button></div>') + '</div>';
    } else {
      var recent = recentFoods(8), favorites = foods.filter(function (f) { return f.favorite; }).slice(0, 8);
      if (recent.length) h += '<div class="picker-label">最近使用</div><div class="quick-foods">' + recent.map(function (e) {
        return '<button type="button" data-act="picker-recent" data-id="' + e.id + '"><b>' + esc(e.name) + '</b><small>' + (isNum(e.amount) ? fmt(e.amount, 1) + ' ' + esc(e.unit) : '直接套用') + '</small></button>';
      }).join('') + '</div>';
      h += '<div class="picker-label">我的常用</div>' + (favorites.length ? '<div class="picker-list">' + favorites.map(pickerFoodRow).join('') + '</div>' : '<p class="hint">尚未加入常用。可搜尋食物後點星號，或儲存紀錄時點愛心。</p>');
    }
    return h + '<div class="picker-divider"><span>或手動輸入</span></div></div>';
  }
  function renderFoodPicker() {
    var el = $('#entry-food-picker'); if (!el || !form) return;
    el.innerHTML = foodPickerHtml(form.foodQ || '');
    var q = $('#entry-food-q'); if (q && form.foodQ) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  }
  function currentEntryContext() {
    var root = $('#sheet-root'), meal = $('#meal-seg button.on', root);
    return { date: ($('[data-f=date]', root) || {}).value || ui.date, meal: meal ? meal.dataset.v : guessMeal() };
  }
  function usePickerDraft(draft, foodId) {
    var ctx = currentEntryContext();
    // 套用既有食物時只帶食物資料，不複製食品庫或上一筆紀錄的備註。
    openForm(Object.assign(draft, { date: ctx.date, meal: ctx.meal, time: undefined, note: '' }));
    if (foodId) form.foodId = foodId;
  }
  /** 搜尋不到時，把輸入的字帶進食品名稱。原本已有別的食物就整筆換掉，名稱還空著時保留已填的內容。 */
  function usePickerText() {
    var name = form ? (form.foodQ || '').trim() : ''; if (!name) return;
    var el = $('#sheet-root [data-f=name]');
    if (el.value.trim()) usePickerDraft({ name: name });
    else { el.value = name; form.foodQ = ''; renderFoodPicker(); updateForm(); }
    $('#sheet-root [data-f=name]').scrollIntoView({ block: 'center' });
  }
  function openForm(draft, opts) {
    opts = opts || {};
    var mode = opts.mode || 'entry';
    form = { mode: mode, id: opts.id || null, ex: {}, prevAmount: isNum(draft.amount) && draft.amount > 0 ? draft.amount : null };
    CATS.forEach(function (c) { form.ex[c] = draft.exchanges && isNum(draft.exchanges[c]) ? draft.exchanges[c] : null; });
    var per = copyObj(draft.per || {});
    // 表單不再要求另一個「標示基準量」；舊資料先換算成這次食用量的營養值。
    if (isNum(draft.amount) && draft.amount > 0 && isNum(draft.basisAmount) && draft.basisAmount > 0 && draft.amount !== draft.basisAmount) {
      var perScale = draft.amount / draft.basisAmount;
      ['kcal', 'carbs', 'protein', 'fat'].forEach(function (k) { if (isNum(per[k])) per[k] *= perScale; });
    }
    var title = mode === 'food' ? (form.id ? '編輯常用食品' : '新增常用食品') : (form.id ? '編輯紀錄' : '新增紀錄');
    var tags = draft.tags || [];
    var h = '<div class="sheet-backdrop" data-act="close-bg"><div class="sheet" role="dialog" aria-label="' + title + '"><div class="grab"></div>' +
      '<div class="sheet-head"><h2>' + title + '</h2><button class="btn ghost" data-act="close">取消</button></div>' +
      (mode === 'entry' && !form.id ? '<div id="entry-food-picker">' + foodPickerHtml('') + '</div>' : '') +
      (mode === 'entry'
        // 存為常用：名稱左邊的愛心，儲存時一併存進常用（同名的會更新，不重複新增）
        ? '<div class="f"><span>食品名稱</span><div class="name-row"><button type="button" class="heart-btn" data-act="toggle-fav" aria-pressed="false" aria-label="存為常用食品">♡</button>' +
          '<input type="text" data-f="name" value="' + esc(draft.name || '') + '" placeholder="例如：鮭魚飯糰"></div><div class="fav-hint" hidden></div></div>'
        : '<label class="f"><span>食品名稱</span><input type="text" data-f="name" value="' + esc(draft.name || '') + '" placeholder="例如：鮭魚飯糰"></label>') +
      '<label class="f"><span>品牌 <em>（選填）</em></span><input type="text" data-f="brand" value="' + esc(draft.brand || '') + '"></label>';
    if (mode === 'entry') {
      var tm = (form.id && draft.time !== undefined) ? draft.time : nowTime(); // 新增時一律先帶入現在時間，可自行調整
      h += '<div class="grid2"><label class="f"><span>日期</span><input type="date" data-f="date" value="' + (draft.date || ui.date) + '"></label>' +
        '<label class="f"><span>時間 <em>（選填）</em></span><input type="time" data-f="time" value="' + esc(tm || '') + '"></label></div>' +
        '<div class="section-t">餐別</div><div class="seg" id="meal-seg">' + MEALS.map(function (m) {
          return '<button data-act="meal" data-v="' + m + '" class="' + ((draft.meal || guessMeal()) === m ? 'on' : '') + '">' + MEAL_NAME[m] + '</button>';
        }).join('') + '</div>';
    }
    h += '<div class="section-t">份量</div><div class="grid2">' +
      '<label class="f"><span>' + (mode === 'food' ? '預設食用量' : '實際食用量') + '</span><input class="num" inputmode="decimal" data-f="amount" value="' + numStr(draft.amount) + '"></label>' +
      '<label class="f"><span>單位</span><select data-f="unit">' + UNITS.map(function (u) { return '<option value="' + u + '" ' + ((draft.unit || 'g') === u ? 'selected' : '') + '>' + u + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="section-t">食物代換份數' + (mode === 'food' ? '（以預設食用量計）' : '') + '</div><div class="grid3">' +
      CATS.map(function (c) {
        return '<label class="f"><span><span class="dot" style="display:inline-block;width:8px;height:8px;background:var(--' + c + ');margin-right:4px"></span>' + CAT_SHORT[c] + '</span><input class="num" inputmode="decimal" data-ex="' + c + '" value="' + (form.ex[c] !== null ? fmt(form.ex[c], 2) : '') + '"></label>';
      }).join('') +
      '<label class="f"><span>肉類脂肪等級</span><select data-f="proteinFat">' + ['low', 'mid', 'high'].map(function (k) { return '<option value="' + k + '" ' + ((draft.proteinFat || db.settings.proteinFat) === k ? 'selected' : '') + '>' + PF_NAME[k].split('（')[0] + '</option>'; }).join('') + '</select></label></div>' +
      '<p class="hint">一顆蛋約 1 份中脂肉類，肉、蛋本身的天然脂肪已包含，不另計油脂／堅果份數；只有額外烹調用油與堅果才記在這類。混合食品可手動拆解，或留空為「未分配」。改變食用量時份數會等比例調整。</p>' +
      '<div class="section-t">營養標示（本次食用量，選填）</div><div class="grid2">' +
      '<label class="f"><span>熱量 <em>エネルギー</em></span><div class="unit-in"><input class="num" inputmode="decimal" data-f="kcal" value="' + numStr(per.kcal) + '"><i>kcal</i></div></label>' +
      '<label class="f"><span>碳水化合物 <em>炭水化物</em></span><div class="unit-in"><input class="num" inputmode="decimal" data-f="carbs" value="' + numStr(per.carbs) + '"><i>g</i></div></label>' +
      '<label class="f"><span>蛋白質 <em>たんぱく質</em></span><div class="unit-in"><input class="num" inputmode="decimal" data-f="protein" value="' + numStr(per.protein) + '"><i>g</i></div></label>' +
      '<label class="f"><span>脂肪 <em>脂質</em></span><div class="unit-in"><input class="num" inputmode="decimal" data-f="fat" value="' + numStr(per.fat) + '"><i>g</i></div></label></div>' +
      '<div class="checks"><label class="check"><input type="checkbox" data-f="estimated" ' + (draft.estimated ? 'checked' : '') + '>份數為估算</label>' +
      TAGS.map(function (t) { return '<label class="check"><input type="checkbox" data-tag="' + t[0] + '" ' + (tags.indexOf(t[0]) >= 0 ? 'checked' : '') + '>' + t[1] + '</label>'; }).join('') + '</div>' +
      '<div id="form-preview"></div>' +
      '<label class="f"><span>備註</span><input type="text" data-f="note" value="' + esc(draft.note || '') + '"></label>';
    h += '<div class="btn-row">';
    if (form.id) h += '<button class="btn danger" data-act="form-del">刪除</button>';
    if (form.id && mode === 'entry') h += '<button class="btn" data-act="form-copy">複製</button>';
    h += '<button class="btn primary" data-act="form-save">儲存</button></div></div></div>';
    $('#sheet-root').innerHTML = h;
    document.body.style.overflow = 'hidden';
    updateForm();
  }
  function guessMeal() { var hr = new Date().getHours(); return hr < 10 ? 'breakfast' : hr < 15 ? 'lunch' : hr < 17 ? 'snack' : 'dinner'; }
  function closeForm() { $('#sheet-root').innerHTML = ''; document.body.style.overflow = ''; form = null; }
  /** 讀取表單，回傳 {errors, v}。 */
  function readForm() {
    var root = $('#sheet-root'), errs = [], v = {};
    function g(k) { var el = $('[data-f=' + k + ']', root); return el ? el.value : ''; }
    function n(k, label) { var el = $('[data-f=' + k + ']', root), r = C.parseNum(el.value); el.classList.toggle('bad', !!r.error); if (r.error) errs.push(label + '：' + r.error); return r.value; }
    v.name = g('name').trim(); v.brand = g('brand').trim(); v.unit = g('unit').trim() || 'g'; v.note = g('note').trim();
    v.date = form.mode === 'entry' ? g('date') : null;
    v.time = form.mode === 'entry' ? g('time') : null;
    var mealBtn = $('#meal-seg button.on', root); v.meal = mealBtn ? mealBtn.dataset.v : 'snack';
    v.amount = n('amount', '食用量'); v.basisAmount = v.amount;
    v.per = { kcal: n('kcal', '熱量'), carbs: n('carbs', '碳水'), protein: n('protein', '蛋白質'), fat: n('fat', '脂肪') };
    v.proteinFat = g('proteinFat');
    v.estimated = $('[data-f=estimated]', root).checked;
    v.tags = $$('[data-tag]', root).filter(function (i) { return i.checked; }).map(function (i) { return i.dataset.tag; });
    v.saveFood = !!form.saveFood;
    $$('[data-ex]', root).forEach(function (el) { var r = C.parseNum(el.value); el.classList.toggle('bad', !!r.error); if (r.error) errs.push(CAT_SHORT[el.dataset.ex] + '份數：' + r.error); });
    v.exchanges = {}; CATS.forEach(function (c) { if (isNum(form.ex[c]) && form.ex[c] > 0) v.exchanges[c] = form.ex[c]; });
    var hasPer = ['kcal', 'carbs', 'protein', 'fat'].some(function (k) { return v.per[k] !== null; });
    if (form.mode === 'food') {
      if (v.amount === null || v.amount <= 0) errs.push('請輸入大於零的預設食用量');
    } else if (hasPer && v.amount === null) errs.push('填了營養標示時，需要實際食用量');
    if (form.mode === 'entry' && !/^\d{4}-\d{2}-\d{2}$/.test(v.date || '')) errs.push('請選擇日期');
    return { errors: errs, v: v };
  }
  function updateForm() {
    if (form && form.saveFood) updateFavBtn();
    var r = readForm(), out = $('#form-preview'); if (!out) return;
    if (r.errors.length) { out.innerHTML = '<div class="result">' + r.errors.map(function (e) { return '<div class="err">' + esc(e) + '</div>'; }).join('') + '</div>'; return; }
    var v = r.v, comp = C.computeEntry(v), m = comp.actualMacros;
    var h = '<div class="result"><div class="row"><span>熱量</span><b>' + (comp.actualCalories !== null ? fmt(comp.actualCalories, 1) + ' kcal' : '未知') + '</b></div>' +
      '<div class="src" style="text-align:right">' + SRC_NAME[comp.calorieSource] + '（只計一次）</div>' +
      '<div class="row small"><span>碳水 ' + fmt(m.carbs, 1) + ' g · 蛋白質 ' + fmt(m.protein, 1) + ' g · 脂肪 ' + fmt(m.fat, 1) + ' g</span></div>';
    if (comp.calorieSource === 'unknown' && v.tags.indexOf('dairy') >= 0 && C.hasExchanges(v.exchanges)) h += '<p class="hint warn">乳品不以肉類每份熱量替代；填入標示熱量即可計算。</p>';
    if (v.exchanges.protein && v.exchanges.fat && comp.calorieSource === 'exchange-estimate') h += '<p class="hint">提醒：油脂／堅果份數只計額外用油與堅果，肉／蛋本身的脂肪已含在蛋白質份數中。</p>';
    if (!C.hasExchanges(v.exchanges)) h += '<p class="hint">未填份數：此筆將標記為「未分配類別」，營養素與熱量仍會計入。</p>';
    out.innerHTML = h + '</div>';
  }
  function saveForm(asCopy) {
    var r = readForm();
    if (r.errors.length) { toast(r.errors[0]); return; }
    var v = r.v, now = Date.now(), comp = C.computeEntry(v);
    if (form.mode === 'food') {
      var ratio = v.basisAmount / v.amount;
      var food = {
        id: form.id || uid(), name: v.name || '未命名食品', brand: v.brand, unit: v.unit, basisAmount: v.basisAmount, defaultAmount: v.amount,
        per: v.per, exchangesPerBasis: scaleEx(v.exchanges, ratio), proteinFat: v.proteinFat, tags: v.tags, note: v.note, estimated: v.estimated
      };
      var i = db.foods.findIndex(function (f) { return f.id === food.id; });
      if (i >= 0) { food.favorite = db.foods[i].favorite; food.lastUsed = db.foods[i].lastUsed; db.foods[i] = food; }
      else { food.favorite = true; food.lastUsed = now; db.foods.push(food); }
      save(); closeForm(); toast('已存為常用食品'); render(); return;
    }
    var entry = {
      id: (form.id && !asCopy) ? form.id : uid(), date: v.date, time: v.time || '', meal: v.meal, name: v.name || '未命名食品', brand: v.brand,
      amount: v.amount, basisAmount: v.basisAmount, unit: v.unit, per: v.per, exchanges: v.exchanges, estimated: v.estimated,
      proteinFat: v.proteinFat, tags: v.tags, note: v.note,
      actualMacros: comp.actualMacros, actualCalories: comp.actualCalories, calorieSource: comp.calorieSource, exchangeStatus: comp.exchangeStatus,
      updatedAt: now
    };
    var idx = db.entries.findIndex(function (e) { return e.id === entry.id; });
    if (idx >= 0) { entry.createdAt = db.entries[idx].createdAt; db.entries[idx] = entry; }
    else { entry.createdAt = now; db.entries.push(entry); }
    var savedFood = false;
    if (v.saveFood) {
      // 沒填食用量（例如外食只估份數）就當作「1 份」存
      var amt = v.amount > 0 ? v.amount : 1, b = v.basisAmount || amt;
      var unit = v.amount > 0 ? v.unit : (v.unit === 'g' || v.unit === 'mL' ? '份' : v.unit);
      var old = findFood(entry.name, v.brand);
      var food = { id: old ? old.id : uid(), name: entry.name, brand: v.brand, unit: unit, basisAmount: b, defaultAmount: amt, per: v.per,
        exchangesPerBasis: scaleEx(v.exchanges, b / amt), proteinFat: v.proteinFat, tags: v.tags, note: v.note, estimated: v.estimated,
        favorite: old ? old.favorite : true, lastUsed: now };
      if (old) db.foods[db.foods.indexOf(old)] = food; else db.foods.push(food);
      savedFood = true;
    }
    if (form.foodId) { var f = db.foods.find(function (x) { return x.id === form.foodId; }); if (f) f.lastUsed = now; }
    save(); closeForm();
    toast((asCopy ? '已複製到 ' + shortDate(entry.date) : (idx >= 0 ? '已更新' : '已加入 ' + shortDate(entry.date) + ' ' + MEAL_NAME[entry.meal])) + (savedFood ? '，並存為常用' : ''));
    if (ui.tab !== 'today') { ui.tab = 'today'; }
    ui.date = entry.date; render();
  }
  function findFood(name, brand) {
    name = (name || '').trim(); brand = (brand || '').trim();
    return name ? db.foods.find(function (f) { return f.name === name && (f.brand || '') === brand; }) : null;
  }
  function updateFavBtn() {
    var root = $('#sheet-root'), btn = root && $('.heart-btn', root); if (!btn) return;
    var on = !!form.saveFood, nameEl = $('[data-f=name]', root), brandEl = $('[data-f=brand]', root);
    btn.textContent = on ? '♥' : '♡'; btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    var hint = $('.fav-hint', root), old = on && findFood(nameEl && nameEl.value, brandEl && brandEl.value);
    hint.hidden = !on; hint.textContent = old ? '儲存時會更新常用裡的「' + old.name + '」' : '儲存時一併加入常用';
  }
  function entryToDraft(e) {
    return { name: e.name, brand: e.brand, date: e.date, time: e.time || '', meal: e.meal, amount: e.amount, basisAmount: e.basisAmount, unit: e.unit,
      per: e.per || {}, exchanges: e.exchanges, estimated: e.exchangeStatus === 'estimated' || e.estimated, proteinFat: e.proteinFat, tags: e.tags, note: e.note };
  }
  function foodToDraft(f) {
    return { name: f.name, brand: f.brand, amount: f.defaultAmount, basisAmount: f.basisAmount, unit: f.unit, per: copyObj(f.per || {}),
      exchanges: scaleEx(f.exchangesPerBasis, f.defaultAmount / f.basisAmount), estimated: f.seed || f.estimated, proteinFat: f.proteinFat, tags: (f.tags || []).slice(), note: f.note };
  }

  /* ---------- export / import ---------- */
  function download(name, text, type) {
    var blob = new Blob([text], { type: type }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function exportCsv() {
    var cols = ['date', 'time', 'meal', 'name', 'brand', 'amount', 'unit', 'basisAmount', 'carbs_g', 'protein_g', 'fat_g', 'kcal', 'calorieSource',
      'ex_starch', 'ex_protein', 'ex_fruit', 'ex_vegetable', 'ex_fat', 'exchangeStatus', 'tags', 'note'];
    function q(v) { if (v === null || v === undefined) return ''; var s = String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
    var rows = db.entries.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.createdAt - b.createdAt); }).map(function (e) {
      var m = e.actualMacros || {}, x = e.exchanges || {};
      return [e.date, e.time || '', MEAL_NAME[e.meal], e.name, e.brand, e.amount, e.unit, e.basisAmount, r4(m.carbs), r4(m.protein), r4(m.fat), r4(e.actualCalories), e.calorieSource,
        r4(x.starch), r4(x.protein), r4(x.fruit), r4(x.vegetable), r4(x.fat), e.exchangeStatus, (e.tags || []).join(' '), e.note].map(q).join(',');
    });
    download('份數日誌-' + todayStr() + '.csv', '﻿' + cols.join(',') + '\n' + rows.join('\n'), 'text/csv');
  }
  /** 匯出與手寫日誌相同版型的 .xlsx：每天一個區塊，由舊到新。 */
  function exportSheet(nDays) {
    var end = todayStr(), dates = [];
    for (var i = nDays - 1; i >= 0; i--) { var d = addDays(end, -i); var m = day(d); if (entriesOn(d).length || weightOf(d) !== null || m.exercise || m.water || m.bowel) dates.push(d); }
    if (!dates.length) { toast('這段期間沒有紀錄可匯出'); return; }
    var cats = CATS, ncol = 2 + cats.length, last = XLSX.col(ncol - 1);
    var rows = [], merges = [];
    // 樣式索引：見 styles.xml
    var S = { title: 1, head: 2, text: 3, red: 4, num: 5, label: 6, plain: 7, note: 8 };
    function cell(v, s) { return { v: v, s: s }; }
    function exNum(v) { return isNum(v) && Math.abs(v) > 1e-9 ? C.round(v, 2) : null; }
    var CAT_SHEET = { starch: '主食', protein: '肉類', fruit: '水果', vegetable: '蔬菜', fat: '油脂' };
    dates.forEach(function (d) {
      var meta = day(d), list = entriesOn(d), sum = C.sumEntries(list), t = targetsFor(d), r;
      var dt = parseYmd(d);
      r = rows.length + 1;
      rows.push({ height: 30, cells: [cell(dt.getFullYear() + '年' + (dt.getMonth() + 1) + '月' + dt.getDate() + '日 星期' + WD[dt.getDay()], S.title)].concat(Array(ncol - 1).fill(cell('', S.title))) });
      merges.push('A' + r + ':' + last + r);
      var w = weightOf(d);
      rows.push({ height: 26, cells: [cell('體重:', S.label), cell(w !== null ? w : '', S.plain)].concat(cats.map(function (c) { return cell(t && isNum(t[c]) ? t[c] : '', S.plain); })) });
      rows.push({ height: 26, cells: [cell('時間', S.head), cell('食物內容、烹調方式', S.head)].concat(cats.map(function (c) { return cell(CAT_SHEET[c], S.head); })) });
      list.forEach(function (e) {
        var desc = e.name + (isNum(e.amount) ? ' ' + fmt(e.amount, 1) + (e.unit || '') : '') + (e.note ? '（' + e.note + '）' : '');
        var red = (e.tags || []).indexOf('mark') >= 0;
        rows.push({ height: 26, cells: [cell(dispTime(e.time), S.label), cell(desc, red ? S.red : S.text)].concat(cats.map(function (c) { return cell(exNum(e.exchanges && e.exchanges[c]), S.num); })) });
      });
      for (var k = list.length; k < 9; k++) rows.push({ height: 26, cells: [cell('', S.label), cell('', S.text)].concat(cats.map(function () { return cell('', S.num); })) });
      rows.push({ height: 26, cells: [cell('運動/計步', S.label), cell(meta.exercise || '', S.text)].concat(cats.map(function (c) {
        return cell(t && isNum(t[c]) && list.length ? C.round(t[c] - sum.exchanges[c], 2) : '', S.num);
      })) });
      r = rows.length + 1;
      rows.push({ height: 26, cells: [cell('水', S.label), cell(meta.water || '', S.text), cell('便( ' + (meta.bowel || '  ') + ' )', S.label)].concat(Array(cats.length - 1).fill(cell('', S.label))) });
      merges.push('C' + r + ':' + last + r);
      rows.push({ height: 14, cells: [] });
    });
    rows.push({ cells: [cell('「運動/計步」列的數字 = 參考份數 − 當日已記錄份數（參考值，非上限）。', S.note)] });
    var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<numFmts count="1"><numFmt numFmtId="164" formatCode="0.0"/></numFmts>' +
      '<fonts count="5"><font><sz val="12"/><name val="Arial"/></font><font><b/><sz val="12"/><name val="Arial"/></font><font><b/><sz val="14"/><name val="Arial"/></font><font><b/><sz val="12"/><color rgb="FFD93025"/><name val="Arial"/></font><font><sz val="10"/><color rgb="FF888888"/><name val="Arial"/></font></fonts>' +
      '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EEF9"/><bgColor indexed="64"/></patternFill></fill></fills>' +
      '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color auto="1"/></left><right style="thin"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="thin"><color auto="1"/></bottom><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="9">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="164" fontId="1" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
      '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    var bytes = XLSX.build({ name: '飲食日誌', cols: [11, 40].concat(cats.map(function () { return 7; })), rows: rows, merges: merges }, styles);
    var blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = '飲食日誌-' + dates[0] + '_' + dates[dates.length - 1] + '.xlsx';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    window.__lastSheet = bytes; // 供測試檢查
  }
  function r4(n) { return isNum(n) ? C.round(n, 4) : null; }
  function importJson(file) {
    var rd = new FileReader();
    rd.onload = function () {
      var d;
      try { d = JSON.parse(rd.result); } catch (e) { toast('檔案不是有效的 JSON'); return; }
      if (importData(d)) { render(); toast('匯入完成'); }
    };
    rd.readAsText(file);
  }
  /** mode：'replace' 直接取代；省略則詢問取代或合併。回傳 'replace'／'merge'，失敗回傳 false */
  function importData(d, mode) {
      if (!d || !Array.isArray(d.entries)) { toast('找不到紀錄資料（entries）'); return false; }
      var inc = normalizeDb(d);
      inc.entries = inc.entries.filter(function (e) { return e && e.id && e.date; }).map(function (e) { return Object.assign(e, C.computeEntry(e)); });
      var replace = mode === 'replace' || confirm('匯入 ' + inc.entries.length + ' 筆紀錄。\n\n按「確定」：取代目前全部資料\n按「取消」：合併（相同 ID 以匯入檔為準）');
      if (replace) db = inc;
      else {
        var byId = {}; db.entries.forEach(function (e) { byId[e.id] = e; }); inc.entries.forEach(function (e) { byId[e.id] = e; });
        db.entries = Object.keys(byId).map(function (k) { return byId[k]; });
        var fb = {}; db.foods.forEach(function (f) { fb[f.id] = f; }); (Array.isArray(d.foods) ? d.foods : []).forEach(function (f) { if (f && f.id) fb[f.id] = f; });
        db.foods = Object.keys(fb).map(function (k) { return fb[k]; });
        Object.keys(inc.days).forEach(function (k) { db.days[k] = Object.assign({}, db.days[k] || {}, inc.days[k]); });
      }
      save();
      return replace ? 'replace' : 'merge';
  }

  /* ---------- events ---------- */
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-tab],[data-act]'); if (!t) return;
    if (t.dataset.tab) { ui.tab = t.dataset.tab; render(); window.scrollTo(0, 0); return; }
    var a = t.dataset.act, id = t.dataset.id;
    if (a === 'close-bg' && ev.target !== t) return;
    switch (a) {
      case 'prev': ui.date = addDays(ui.date, -1); render(); break;
      case 'next': ui.date = addDays(ui.date, 1); render(); break;
      case 'today': ev.preventDefault(); ui.date = todayStr(); render(); break;
      case 'add': openForm({ meal: t.dataset.meal, date: ui.date, unit: 'g', proteinFat: db.settings.proteinFat }); break;
      case 'edit': var e = db.entries.find(function (x) { return x.id === id; }); if (e) openForm(entryToDraft(e), { id: e.id }); break;
      case 'daytype': setDay(ui.date, { dayType: t.dataset.v }); render(); break;
      case 'review':
        setDay(id, { complete: t.dataset.v === '1' ? true : t.dataset.v === '0' ? false : undefined });
        if (t.dataset.v === '1') toast(shortDate(id) + ' 已確認'); else if (t.dataset.v === '0') toast(shortDate(id) + ' 標為不完整，不列入平均');
        render(); break;
      case 'review-goto': ui.date = id; render(); window.scrollTo(0, 0); break;
      case 'review-all': ui.reviewAll = true; render(); break;
      case 'toggle-fav': if (form) { form.saveFood = !form.saveFood; updateFavBtn(); } break;
      case 'picker-use':
        var pf = db.foods.find(function (x) { return x.id === id; });
        if (pf) usePickerDraft(foodToDraft(pf), pf.id);
        break;
      case 'picker-recent':
        var pe = db.entries.find(function (x) { return x.id === id; });
        if (pe) usePickerDraft(entryToDraft(pe));
        break;
      case 'picker-new': usePickerText(); break;
      case 'picker-fav':
        var pff = db.foods.find(function (x) { return x.id === id; });
        if (pff) { pff.favorite = !pff.favorite; save(); renderFoodPicker(); }
        break;
      case 'picker-clear': if (form) { form.foodQ = ''; renderFoodPicker(); } break;
      case 'weight-save': saveWeight(); break;
      case 'profile-calc':
        try { db.settings.profile = readProfile(); save(); render(); toast('已產生參考方案'); }
        catch (profileErr) { toast(profileErr.message); }
        break;
      case 'profile-sex-toggle':
        var sexSelect = t.closest('.custom-select'), sexMenu = $('.custom-select-menu', sexSelect), opening = sexMenu && sexMenu.hidden;
        $$('.custom-select-menu').forEach(function (m) { if (m !== sexMenu) m.hidden = true; });
        $$('.custom-select-trigger').forEach(function (b) { if (b !== t) b.setAttribute('aria-expanded', 'false'); });
        if (sexMenu) sexMenu.hidden = !opening;
        t.setAttribute('aria-expanded', opening ? 'true' : 'false');
        break;
      case 'profile-sex':
        var sexInput = $('#profile-sex');
        if (sexInput) {
          sexInput.value = t.dataset.v;
          var sexRoot = t.closest('.custom-select'), trigger = $('.custom-select-trigger', sexRoot), menu = $('.custom-select-menu', sexRoot);
          trigger.querySelector('span').textContent = t.dataset.v === 'female' ? '女性' : '男性'; trigger.classList.add('selected'); trigger.setAttribute('aria-expanded', 'false');
          $$('.custom-select-menu button', sexRoot).forEach(function (b) { b.setAttribute('aria-selected', b === t ? 'true' : 'false'); });
          menu.hidden = true;
        }
        break;
      case 'profile-weekly-toggle':
        var weeklySelect = t.closest('.custom-select'), weeklyMenu = $('.custom-select-menu', weeklySelect), weeklyOpening = weeklyMenu && weeklyMenu.hidden;
        $$('.custom-select-menu').forEach(function (m) { if (m !== weeklyMenu) m.hidden = true; });
        $$('.custom-select-trigger').forEach(function (b) { if (b !== t) b.setAttribute('aria-expanded', 'false'); });
        if (weeklyMenu) weeklyMenu.hidden = !weeklyOpening;
        t.setAttribute('aria-expanded', weeklyOpening ? 'true' : 'false');
        break;
      case 'profile-weekly':
        var weeklyInput = $('#profile-weekly-change');
        if (weeklyInput) {
          weeklyInput.value = t.dataset.v;
          var weeklyRoot = t.closest('.custom-select'), weeklyTrigger = $('.custom-select-trigger', weeklyRoot), weeklyList = $('.custom-select-menu', weeklyRoot);
          weeklyTrigger.querySelector('span').textContent = t.dataset.v === '0.5' ? '0.5 kg／週' : '0.25 kg／週（較溫和）'; weeklyTrigger.setAttribute('aria-expanded', 'false');
          $$('.custom-select-menu button', weeklyRoot).forEach(function (b) { b.setAttribute('aria-selected', b === t ? 'true' : 'false'); });
          weeklyList.hidden = true;
        }
        break;
      case 'profile-protein-toggle':
        var proteinSelect = t.closest('.custom-select'), proteinMenu = $('.custom-select-menu', proteinSelect), proteinOpening = proteinMenu && proteinMenu.hidden;
        $$('.custom-select-menu').forEach(function (m) { if (m !== proteinMenu) m.hidden = true; });
        $$('.custom-select-trigger').forEach(function (b) { if (b !== t) b.setAttribute('aria-expanded', 'false'); });
        if (proteinMenu) proteinMenu.hidden = !proteinOpening;
        t.setAttribute('aria-expanded', proteinOpening ? 'true' : 'false');
        break;
      case 'profile-protein':
        var proteinInput = $('#profile-protein-mode');
        if (proteinInput) {
          proteinInput.value = t.dataset.v;
          var proteinRoot = t.closest('.custom-select'), proteinTrigger = $('.custom-select-trigger', proteinRoot), proteinList = $('.custom-select-menu', proteinRoot);
          proteinTrigger.querySelector('span').textContent = t.dataset.v === 'muscle16' ? '加強維持肌肉（1.6 g/kg）' : t.dataset.v === 'muscle12' ? '維持肌肉（1.2 g/kg）' : '官方均衡份數';
          proteinTrigger.setAttribute('aria-expanded', 'false');
          $$('.custom-select-menu button', proteinRoot).forEach(function (b) { b.setAttribute('aria-selected', b === t ? 'true' : 'false'); });
          proteinList.hidden = true;
        }
        break;
      case 'profile-apply':
        var pr = profileRecommendation(db.settings.profile);
        if (pr) {
          CATS.forEach(function (c) { db.settings.targets.balanced[c] = pr.plan[c]; });
          db.settings.plan = 'balanced'; db.settings.hideFruit = false; save(); render(); toast('已套用每日均衡方案');
        }
        break;
      case 'feel': var k = t.dataset.k, v = +t.dataset.v; var p = {}; p[k] = day(ui.date)[k] === v ? null : v; setDay(ui.date, p); render(); break;
      case 'calc': ui.calc = t.dataset.v; render(); break;
      case 'calc-clear': delete calcState[ui.calc]; render(); break;
      case 'calc-log': var r1 = computeCalc(ui.calc); if (r1.draft) openForm(Object.assign({ date: ui.date }, r1.draft)); break;
      case 'calc-food': var r2 = computeCalc(ui.calc); if (r2.draft) { var d2 = r2.draft; if (!isNum(d2.amount)) { d2.amount = 1; d2.unit = '份'; d2.basisAmount = 1; } openForm(d2, { mode: 'food' }); } break;
      case 'food-new': openForm({ unit: 'g', proteinFat: db.settings.proteinFat }, { mode: 'food' }); break;
      case 'food-edit': var f = db.foods.find(function (x) { return x.id === id; }); if (f) openForm(foodToDraft(f), { mode: 'food', id: f.id }); break;
      case 'food-use': var f2 = db.foods.find(function (x) { return x.id === id; }); if (f2) { openForm(Object.assign(foodToDraft(f2), { date: ui.date })); form.foodId = f2.id; } break;
      case 'recent': var e2 = db.entries.find(function (x) { return x.id === id; }); if (e2) openForm(Object.assign(entryToDraft(e2), { date: ui.date, meal: guessMeal(), time: undefined })); break;
      case 'fav': var f3 = db.foods.find(function (x) { return x.id === id; }); if (f3) { f3.favorite = !f3.favorite; save(); render(); } break;
      case 'range': ui.range = +t.dataset.v; render(); break;
      case 'goto': ui.date = t.dataset.v; ui.tab = 'today'; render(); window.scrollTo(0, 0); break;
      case 'appearance': fenshuTheme.set(t.dataset.v); render(); break;
      case 'plan': db.settings.plan = t.dataset.v; save(); render(); break;
      case 'export-json': case 'backup': backupNow(); break;
      case 'sheet-connect': sheetConnect(); break;
      case 'sheet-token-toggle':
        var tokenInput = $('#sheet-token');
        if (tokenInput) {
          var reveal = tokenInput.type === 'password'; tokenInput.type = reveal ? 'text' : 'password';
          t.textContent = reveal ? '隱藏' : '顯示'; t.setAttribute('aria-label', reveal ? '隱藏密鑰' : '顯示密鑰');
        }
        break;
      case 'sheet-sync': saveMeta({ sheetError: null }); flushSync().then(function () { toast(meta.sheetError ? meta.sheetError : '已同步'); if (ui.tab === 'today') render(); }); showSyncStatus(); break;
      case 'sheet-resync':
        if (confirm('把所有日子重新寫入 Google Sheet？天數多時需要幾分鐘，請保持網頁開著。')) { saveMeta({ sigs: {}, backupHash: null, sheetError: null }); flushSync(); showSyncStatus(); }
        break;
      case 'sheet-restore':
        sheetRestore(null, false).catch(function (e) { toast(e.message); });
        break;
      case 'sheet-off':
        if (confirm('中斷與 Google Sheet 的連線？已寫入的資料會留在試算表裡。')) { saveMeta({ sheet: { url: sheetCfg().url }, sheetError: null }); render(); }
        break;
      case 'backup-later': saveMeta({ snoozeUntil: Date.now() + 3 * DAY_MS }); render(); break;
      case 'install-hide': saveMeta({ installHidden: true }); render(); toast('之後可在「設定」找到加入主畫面的說明'); break;
      case 'install':
        if (pwa.installEvt) { var ie = pwa.installEvt; pwa.installEvt = null; ie.prompt(); ie.userChoice.then(function () { render(); }); }
        break;
      case 'export-csv': exportCsv(); break;
      case 'export-sheet': exportSheet(ui.range); break;
      case 'export-weight':
        download('體重-' + todayStr() + '.csv', '\ufeffdate,weight_kg,timing\n' + weighedDates().map(function (k) { return k + ',' + weightOf(k) + ',' + (day(k).weightTime === 'other' ? 'other' : 'morning'); }).join('\n'), 'text/csv');
        break;
      case 'wipe':
        if (confirm('確定要清除所有紀錄、常用食品與設定嗎？此動作無法復原，建議先匯出備份。') && confirm('再次確認：永久清除所有資料？')) { db = freshDb(); save(); render(); toast('已清除'); }
        break;
      case 'close': case 'close-bg': closeForm(); break;
      case 'meal': $$('#meal-seg button').forEach(function (b) { b.classList.toggle('on', b === t); }); break;
      case 'form-save': saveForm(false); break;
      case 'form-copy': saveForm(true); break;
      case 'form-del':
        if (form.mode === 'food') { if (confirm('刪除這項常用食品？（不影響已記錄的資料）')) { db.foods = db.foods.filter(function (x) { return x.id !== form.id; }); save(); closeForm(); render(); toast('已刪除'); } }
        else if (confirm('刪除這筆紀錄？')) { db.entries = db.entries.filter(function (x) { return x.id !== form.id; }); save(); closeForm(); render(); toast('已刪除'); }
        break;
    }
  });
  document.addEventListener('input', function (ev) {
    var t = ev.target;
    if (t.id === 'date-pick') { if (t.value) { ui.date = t.value; render(); } return; }
    if (t.id === 'entry-food-q' && form) {
      form.foodQ = t.value;
      // 中文／日文輸入法選字期間不可重建欄位，否則 composition 會被中斷。
      if (!ev.isComposing) renderFoodPicker();
      return;
    }
    if (t.id === 'food-q') { ui.q = t.value; var pos = t.selectionStart; render(); var q = $('#food-q'); q.focus(); q.setSelectionRange(pos, pos); return; }
    if (t.dataset.c) { var s = cs(ui.calc); s[t.dataset.c] = t.type === 'checkbox' ? t.checked : t.value; updateCalc(); return; }
    if (t.dataset.day) {
      var p = {}; p[t.dataset.day] = t.value; setDay(ui.date, p); return;
    }
    if (form && t.closest('#sheet-root')) {
      if (t.dataset.ex) { var r = C.parseNum(t.value); form.ex[t.dataset.ex] = r.error ? null : r.value; }
      if (t.dataset.f === 'amount') {
        var na = C.parseNum(t.value).value;
        if (isNum(na) && na > 0) {
          if (form.prevAmount) {
            var k = na / form.prevAmount;
            CATS.forEach(function (c) {
              if (isNum(form.ex[c])) { form.ex[c] *= k; $('[data-ex=' + c + ']').value = fmt(form.ex[c], 2); }
            });
            // 營養標示現在代表「本次食用量」，調整份量時一起等比例更新。
            ['kcal', 'carbs', 'protein', 'fat'].forEach(function (m) {
              var el = $('[data-f=' + m + ']'), r = el && C.parseNum(el.value);
              if (r && isNum(r.value)) el.value = fmt(r.value * k, 2);
            });
          }
          form.prevAmount = na;
        }
      }
      updateForm();
    }
  });
  document.addEventListener('change', function (ev) {
    var t = ev.target;
    if (t.dataset.set) { db.settings[t.dataset.set] = t.type === 'checkbox' ? t.checked : t.value; save(); return; }
    if (t.dataset.target) {
      var path = t.dataset.target.split('.'), r = C.parseNum(t.value);
      if (r.error) { toast(r.error); t.value = ''; return; }
      var obj = db.settings.targets; for (var i = 0; i < path.length - 1; i++) obj = obj[path[i]];
      obj[path[path.length - 1]] = r.value; save(); return;
    }
    if (t.id === 'import-file' && t.files[0]) { importJson(t.files[0]); t.value = ''; }
    if (form && t.closest('#sheet-root')) updateForm();
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && form) { closeForm(); return; }
    // 單行輸入框按 Enter／完成 → 收起鍵盤
    var t = ev.target;
    if (ev.key === 'Enter' && t.tagName === 'INPUT' && !ev.isComposing) {
      ev.preventDefault(); t.blur();
      if (t.id === 'entry-food-q' && $('#entry-food-picker [data-act=picker-new]')) usePickerText(); // 找不到時按 Enter 直接帶入
    }
  });
  document.addEventListener('compositionend', function (ev) {
    var t = ev.target;
    if (t.id === 'entry-food-q' && form) { form.foodQ = t.value; renderFoodPicker(); }
  });
  // 點畫面其他地方（非輸入框、非按鈕）→ 收起鍵盤
  document.addEventListener('pointerdown', function (ev) {
    if (!ev.target.closest('.custom-select')) {
      $$('.custom-select-menu').forEach(function (menu) { menu.hidden = true; });
      $$('.custom-select-trigger').forEach(function (trigger) { trigger.setAttribute('aria-expanded', 'false'); });
    }
    var a = document.activeElement;
    if (!a || !/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
    if (ev.target.closest('input,textarea,select,label,button,a,[data-act],[data-tab],[contenteditable]')) return;
    a.blur();
  });
  window.addEventListener('storage', function (ev) { if (ev.key === KEY) { db = load(); render(); } });

  initPwa();
  render();
})();
