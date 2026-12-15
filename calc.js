/* 份數日誌 — 計算核心（無 DOM 依賴，可在 Node 測試） */
(function (root) {
  'use strict';

  var CATS = ['starch', 'protein', 'fruit', 'vegetable', 'fat'];
  // 代換份參考熱量（已含該類典型天然營養素）
  var REF_KCAL = { starch: 70, fruit: 60, vegetable: 25, fat: 45 };
  var PROTEIN_KCAL = { low: 55, mid: 75, high: 120 };
  var DIVISOR = { carbs: 15, protein: 7, fat: 5 };
  var PROTEIN_NATURAL_FAT = { low: 3, mid: 5, high: 10 };

  function isNum(v) { return typeof v === 'number' && isFinite(v); }

  /** 解析使用者輸入：空值 → null（不是 0），支援全形數字。 */
  function parseNum(raw) {
    if (raw === null || raw === undefined) return { value: null, error: null };
    if (typeof raw === 'number') {
      if (!isFinite(raw)) return { value: null, error: '請輸入數字' };
      if (raw < 0) return { value: null, error: '不可為負數' };
      return { value: raw, error: null };
    }
    var s = String(raw).trim();
    if (s === '') return { value: null, error: null };
    s = s.replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
      .replace(/[．。]/g, '.').replace(/[－ー−]/g, '-').replace(/[,，\s]/g, '');
    if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s)) return { value: null, error: '請輸入數字' };
    var n = Number(s);
    if (!isFinite(n)) return { value: null, error: '請輸入數字' };
    if (n < 0) return { value: null, error: '不可為負數' };
    return { value: n, error: null };
  }

  /** actualNutrient = N * W / B；任一為 null 則結果為 null。 */
  function scale(n, basis, eaten) {
    if (n === null || basis === null || eaten === null || n === undefined || basis === undefined || eaten === undefined) return null;
    if (![n, basis, eaten].every(isNum) || n < 0 || basis <= 0 || eaten < 0) {
      throw new Error('請輸入有效的非負數值，且標示基準量須大於零');
    }
    return n * eaten / basis;
  }

  function eq(g, div) { return g === null ? null : g / div; }
  var carbEquivalent = function (g) { return eq(g, 15); };
  var proteinEquivalent = function (g) { return eq(g, 7); };
  var fatEquivalent = function (g) { return eq(g, 5); };
  var vegetableExchange = function (rawG) { return rawG === null ? null : rawG / 100; };
  var macroCalories = function (c, p, f) { return 4 * c + 4 * p + 9 * f; };

  /**
   * 綜合營養標示換算。輸入皆為 number 或 null。
   * B 必須 > 0（若提供）。缺值時對應輸出為 null。
   */
  function computeLabel(o) {
    var B = o.B, W = o.W;
    if (B !== null && B !== undefined && B <= 0) throw new Error('標示基準量須大於零');
    var r = (isNum(B) && isNum(W)) ? W / B : null;
    function s(n) { return (r === null || n === null || n === undefined) ? null : n * r; }
    var carbs = s(o.C), protein = s(o.P), fat = s(o.F), labelKcal = s(o.K);
    var macroKcal = (carbs !== null && protein !== null && fat !== null) ? macroCalories(carbs, protein, fat) : null;
    var ratio = null;
    if (macroKcal !== null && macroKcal > 0) {
      ratio = { carbs: 4 * carbs / macroKcal, protein: 4 * protein / macroKcal, fat: 9 * fat / macroKcal };
    }
    return {
      r: r, carbs: carbs, protein: protein, fat: fat,
      labelKcal: labelKcal, macroKcal: macroKcal,
      calories: labelKcal !== null ? labelKcal : macroKcal,
      calorieSource: labelKcal !== null ? 'label' : (macroKcal !== null ? 'macro-estimate' : 'unknown'),
      equivalents: { carbs: carbEquivalent(carbs), protein: proteinEquivalent(protein), fat: fatEquivalent(fat) },
      ratio: ratio
    };
  }

  function hasExchanges(ex) {
    if (!ex) return false;
    return CATS.some(function (c) { return isNum(ex[c]) && ex[c] > 0; });
  }

  /**
   * 沒有營養標示時，用代換份數估算三大營養素（每份）：
   * 主食 碳水 15、蛋白質 2；水果 碳水 15；蔬菜 碳水 5、蛋白質 1；蛋白質類 蛋白質 7＋天然脂肪；油脂 脂肪 5
   */
  function exchangeMacros(ex, proteinFat) {
    if (!hasExchanges(ex)) return null;
    function g(c) { return isNum(ex[c]) && ex[c] > 0 ? ex[c] : 0; }
    var nf = PROTEIN_NATURAL_FAT[proteinFat] || PROTEIN_NATURAL_FAT.mid;
    return {
      carbs: 15 * g('starch') + 15 * g('fruit') + 5 * g('vegetable'),
      protein: 2 * g('starch') + 7 * g('protein') + g('vegetable'),
      fat: nf * g('protein') + 5 * g('fat')
    };
  }

  /** 以食物代換份數估算熱量（僅在沒有標示熱量、也沒有完整三大營養素時使用）。 */
  function exchangeKcal(ex, proteinFat) {
    if (!hasExchanges(ex)) return null;
    var pk = PROTEIN_KCAL[proteinFat] || PROTEIN_KCAL.mid;
    var t = 0;
    CATS.forEach(function (c) {
      var v = ex[c];
      if (!isNum(v) || v <= 0) return;
      t += v * (c === 'protein' ? pk : REF_KCAL[c]);
    });
    return t;
  }

  /**
   * 熱量只取一個來源，絕不相加：標示 > 三大營養素推算 > 代換估算 > 未知。
   * 乳品不以肉類每份熱量替代，缺資料時為未知。
   */
  function resolveCalories(o) {
    if (isNum(o.labelKcal)) return { kcal: o.labelKcal, source: 'label' };
    if (isNum(o.carbs) && isNum(o.protein) && isNum(o.fat)) {
      return { kcal: macroCalories(o.carbs, o.protein, o.fat), source: 'macro-estimate' };
    }
    if (!o.dairy) {
      var k = exchangeKcal(o.exchanges, o.proteinFat);
      if (k !== null) return { kcal: k, source: 'exchange-estimate' };
    }
    return { kcal: null, source: 'unknown' };
  }

  /** 由紀錄的原始輸入算出實際營養素與熱量。 */
  function computeEntry(e) {
    var per = e.per || {};
    var lab = computeLabel({ B: e.basisAmount, W: e.amount, C: per.carbs, P: per.protein, F: per.fat, K: per.kcal });
    var cal = resolveCalories({
      labelKcal: lab.labelKcal, carbs: lab.carbs, protein: lab.protein, fat: lab.fat,
      exchanges: e.exchanges, dairy: (e.tags || []).indexOf('dairy') >= 0, proteinFat: e.proteinFat
    });
    var macros = { carbs: lab.carbs, protein: lab.protein, fat: lab.fat }, est = false;
    // 完全沒有標示營養素（外食、手作）時，依份數估算，讓「實際營養」跟份數掛勾；乳品維持未知
    var dairy = (e.tags || []).indexOf('dairy') >= 0;
    if (!isNum(lab.carbs) && !isNum(lab.protein) && !isNum(lab.fat) && !isNum(lab.labelKcal) && !dairy) {
      var em = exchangeMacros(e.exchanges, e.proteinFat);
      if (em) { macros = em; est = true; }
    }
    return {
      actualMacros: macros,
      macrosEstimated: est || undefined,
      actualCalories: cal.kcal,
      calorieSource: cal.source,
      exchangeStatus: !hasExchanges(e.exchanges) ? 'unassigned' : (e.estimated ? 'estimated' : 'assigned')
    };
  }

  /** 加總一天的紀錄。未知值不當作 0，而是計數。 */
  function sumEntries(entries) {
    var out = {
      count: entries.length,
      exchanges: { starch: 0, protein: 0, fruit: 0, vegetable: 0, fat: 0 },
      kcal: 0, kcalUnknown: 0,
      macros: { carbs: 0, protein: 0, fat: 0 },
      macroUnknown: { carbs: 0, protein: 0, fat: 0 },
      unassigned: 0, macrosEstimated: 0
    };
    entries.forEach(function (e) {
      CATS.forEach(function (c) {
        var v = e.exchanges && e.exchanges[c];
        if (isNum(v)) out.exchanges[c] += v;
      });
      if (isNum(e.actualCalories)) out.kcal += e.actualCalories; else out.kcalUnknown++;
      ['carbs', 'protein', 'fat'].forEach(function (k) {
        var v = e.actualMacros && e.actualMacros[k];
        if (isNum(v)) out.macros[k] += v; else out.macroUnknown[k]++;
      });
      if (!hasExchanges(e.exchanges)) out.unassigned++;
      if (e.macrosEstimated) out.macrosEstimated++;
    });
    out.equivalents = {
      carbs: out.macros.carbs / 15, protein: out.macros.protein / 7, fat: out.macros.fat / 5
    };
    return out;
  }

  function round(n, d) {
    if (!isNum(n)) return null;
    var m = Math.pow(10, d === undefined ? 1 : d);
    return Math.round((n + Number.EPSILON) * m) / m;
  }

  var api = {
    CATS: CATS, REF_KCAL: REF_KCAL, PROTEIN_KCAL: PROTEIN_KCAL, DIVISOR: DIVISOR,
    parseNum: parseNum, scale: scale, computeLabel: computeLabel,
    carbEquivalent: carbEquivalent, proteinEquivalent: proteinEquivalent, fatEquivalent: fatEquivalent,
    vegetableExchange: vegetableExchange, macroCalories: macroCalories,
    exchangeKcal: exchangeKcal, exchangeMacros: exchangeMacros, resolveCalories: resolveCalories, hasExchanges: hasExchanges,
    computeEntry: computeEntry, sumEntries: sumEntries, round: round
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Calc = api;
})(typeof window !== 'undefined' ? window : this);
