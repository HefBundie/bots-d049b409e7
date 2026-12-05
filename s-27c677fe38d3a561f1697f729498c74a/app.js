(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const nf0 = new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 0 });
  const nf2 = new Intl.NumberFormat("nl-NL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nf4 = new Intl.NumberFormat("nl-NL", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  const nfPx = new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 8 });

  let latest = null;
  let sortKey = "pnl_total";
  let sortDir = -1;
  let tradeFilter = "all";
  let currentTab = "overzicht";

  function fmtNum(v, digits) {
    if (v === null || v === undefined || v === "") return "-";
    const n = Number(v);
    if (!Number.isFinite(n)) return "-";
    if (digits === 0) return nf0.format(n);
    if (digits === 4) return nf4.format(n);
    if (digits === "px") return nfPx.format(n);
    return nf2.format(n);
  }

  function fmtPnl(v, unit) {
    if (v === null || v === undefined || v === "") return "-";
    const n = Number(v);
    if (!Number.isFinite(n)) return "-";
    const sign = n > 0 ? "+" : "";
    const body = (unit === "SOL" ? nf4 : nf2).format(n);
    return sign + body + (unit ? " " + unit : "");
  }

  function clsPnl(v) {
    const n = Number(v);
    if (!Number.isFinite(n) || n === 0) return "neu";
    return n > 0 ? "pos" : "neg";
  }

  function shortTime(s) {
    if (!s) return "";
    const m = String(s).match(/(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})/);
    return m ? m[1].slice(5) + " " + m[2] : String(s).replace(" Europe/Amsterdam", "");
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function sideLabel(side) {
    if (side === "buy") return "Koop";
    if (side === "sell") return "Verkoop";
    return side || "";
  }

  function badge(on, onText, offText) {
    return '<span class="badge ' + (on ? "on" : "off") + '">' + (on ? (onText || "Draait") : (offText || "Gestopt")) + "</span>";
  }

  function statusBadge(status) {
    const s = (status || "").toLowerCase();
    if (s.startsWith("actief")) return '<span class="badge on">' + escapeHtml(status) + "</span>";
    if (s.indexOf("niet") >= 0) return '<span class="badge off">' + escapeHtml(status) + "</span>";
    return '<span class="badge warn">' + escapeHtml(status || "?") + "</span>";
  }

  function sparkSvg(points, width, height) {
    if (!points || points.length < 2) return "";
    const vals = points.map((p) => Number(p.eq)).filter((n) => Number.isFinite(n));
    if (vals.length < 2) return "";
    let min = Math.min.apply(null, vals);
    let max = Math.max.apply(null, vals);
    if (min === max) { min -= 1; max += 1; }
    const last = vals[vals.length - 1];
    const first = vals[0];
    const color = last > first ? "var(--green)" : last < first ? "var(--red)" : "var(--muted)";
    const step = (width - 4) / (vals.length - 1);
    const pts = vals.map((v, i) => {
      const x = 2 + i * step;
      const y = 2 + (1 - (v - min) / (max - min)) * (height - 4);
      return x.toFixed(1) + "," + y.toFixed(1);
    }).join(" ");
    return '<svg class="spark" viewBox="0 0 ' + width + ' ' + height + '" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="' + color + '" stroke-width="1.8" points="' + pts + '"/></svg>';
  }

  function renderPrices(p) {
    p = p || {};
    const rows = [["XAUUSD", "XAUUSD", 2], ["USTEC", "USTEC*", 2], ["SOL", "SOL", 4]];
    $("prices").innerHTML = rows.map(([k, label, d]) => {
      const rec = p[k];
      const v = rec && rec.price != null ? fmtNum(rec.price, d) : "n.v.t.";
      return '<div class="price-card"><div class="k">' + label + '</div><div class="v">' + v + "</div></div>";
    }).join("");
  }

  function stat(k, v, c) {
    return '<div class="stat"><div class="k">' + k + '</div><div class="v ' + (c || "neu") + '">' + v + "</div></div>";
  }

  function renderOverview(data) {
    const t = data.totals || {};
    const rows = (data.overview || []).filter(function (r) {
      const g = String(r.group || "").toLowerCase();
      const id = String(r.id || "").toLowerCase();
      const kind = String(r.kind || "").toLowerCase();
      if (id === "fomo" || kind === "fomo" || g === "fomo") return false;
      if (id === "hypecreator" || kind === "hype" || g === "hype" || g === "hypecreator") return false;
      return true;
    });
    rows.sort((a, b) => {
      const av = a[sortKey], bv = b[sortKey];
      if (sortKey === "label" || sortKey === "group") {
        return sortDir * String(av || "").localeCompare(String(bv || ""), "nl");
      }
      const an = av == null ? -Infinity * sortDir : Number(av);
      const bn = bv == null ? -Infinity * sortDir : Number(bv);
      if (an < bn) return -1 * sortDir;
      if (an > bn) return 1 * sortDir;
      return 0;
    });
    const mark = (k) => (sortKey === k ? (sortDir > 0 ? " \u2191" : " \u2193") : "");
    const body = rows.map((r) => {
      const unit = r.unit || "USD";
      return "<tr><td>" + escapeHtml(r.label) + '<div class="meta">' + escapeHtml(r.group) + "</div></td><td>" +
        (r.status ? statusBadge(r.status) : badge(r.running)) + "</td>" +
        "<td class='num'>" + (r.balance != null ? fmtNum(r.balance, unit === "SOL" ? 4 : 2) + " " + unit : "-") + "</td>" +
        "<td class='num " + clsPnl(r.pnl) + "'>" + escapeHtml(fmtPnl(r.pnl, unit)) + "</td>" +
        "<td class='num " + clsPnl(r.pnl_today) + "'>" + escapeHtml(fmtPnl(r.pnl_today, unit)) + "</td>" +
        "<td class='num " + clsPnl(r.unrealized) + "'>" + escapeHtml(fmtPnl(r.unrealized, unit)) + "</td>" +
        "<td class='num " + clsPnl(r.pnl_total) + "'>" + escapeHtml(fmtPnl(r.pnl_total, unit)) + "</td>" +
        "<td class='num'>" + (r.win_rate != null ? fmtNum(r.win_rate, 1) + "%" : "-") + "</td>" +
        "<td class='num'>" + (r.trades || 0) + "</td>" +
        "<td class='num'>" + (r.open_n || 0) + "</td></tr>";
    }).join("");

    const nBots = rows.length;
    const nRunning = rows.filter((r) => r.running).length;
    $("panel-overzicht").innerHTML =
      '<div class="section-head"><h2>Overzicht</h2><span class="tag">' + nRunning + " van " + nBots + " actief</span></div>" +
      '<div class="totals">' +
        stat("MT5 totaal", escapeHtml(fmtPnl(t.mt5_total, "USD")), clsPnl(t.mt5_total)) +
        stat("MT5 vandaag", escapeHtml(fmtPnl(t.mt5_today, "USD")), clsPnl(t.mt5_today)) +
        stat("Paper SOL totaal", escapeHtml(fmtPnl(t.paper_sol_total, "SOL")), clsPnl(t.paper_sol_total)) +
      "</div>" +
      '<p class="note">Totaal is gerealiseerd plus zwevend. Goud-zwevend is indicatief. Klik op een kolom om te sorteren.</p>' +
      '<div class="card" style="margin-top:0"><table><thead><tr>' +
        '<th class="sortable" data-k="label">Bot' + mark("label") + "</th>" +
        "<th>Status</th>" +
        "<th class='num'>Saldo</th>" +
        '<th class="num sortable" data-k="pnl">Gerealiseerd' + mark("pnl") + "</th>" +
        '<th class="num sortable" data-k="pnl_today">Vandaag' + mark("pnl_today") + "</th>" +
        '<th class="num sortable" data-k="unrealized">Zwevend' + mark("unrealized") + "</th>" +
        '<th class="num sortable" data-k="pnl_total">Totaal' + mark("pnl_total") + "</th>" +
        '<th class="num sortable" data-k="win_rate">Winrate' + mark("win_rate") + "</th>" +
        '<th class="num sortable" data-k="trades">Trades' + mark("trades") + "</th>" +
        '<th class="num sortable" data-k="open_n">Open' + mark("open_n") + "</th>" +
      "</tr></thead><tbody>" + body + "</tbody></table></div>";

    $("panel-overzicht").querySelectorAll("th.sortable").forEach((th) => {
      th.addEventListener("click", () => {
        const k = th.getAttribute("data-k");
        if (sortKey === k) sortDir *= -1;
        else { sortKey = k; sortDir = (k === "label" || k === "group") ? 1 : -1; }
        renderOverview(latest);
      });
    });
  }

  function openTable(rows, unit, kind) {
    if (!rows || !rows.length) return '<div class="card"><h3>Open posities</h3><div class="empty">Geen open posities.</div></div>';
    const isMt5 = kind === "mt5";
    const head = isMt5
      ? "<th>EA</th><th>Kant</th><th>Symbool</th><th class='num'>Lots</th><th class='num'>Instap</th><th class='num'>Nu</th><th class='num'>Zwevend</th><th class='num'>SL</th><th class='num'>TP</th><th>Geopend</th>"
      : "<th>Coin</th><th class='num'>Size</th><th class='num'>Instap</th><th class='num'>Nu</th><th class='num'>Zwevend</th><th class='num'>SL</th><th>Geopend</th>";
    const body = rows.map((p) => {
      if (isMt5) {
        return "<tr><td>" + escapeHtml(p.ea_id || "") + "</td><td>" + escapeHtml(sideLabel(p.side)) +
          "</td><td>" + escapeHtml(p.symbol || "") + "</td><td class='num'>" + fmtNum(p.lots, 2) +
          "</td><td class='num'>" + fmtNum(p.open_price, 2) + "</td><td class='num'>" + (p.current_price != null ? fmtNum(p.current_price, 2) : "-") +
          "</td><td class='num " + clsPnl(p.unrealized) + "'>" + escapeHtml(fmtPnl(p.unrealized, "USD")) +
          "</td><td class='num'>" + (p.sl_now != null ? fmtNum(p.sl_now, 2) : "-") +
          "</td><td class='num'>" + (p.tp != null ? fmtNum(p.tp, 2) : "-") +
          "</td><td>" + escapeHtml(shortTime(p.open_dt)) + "</td></tr>";
      }
      return "<tr><td>" + escapeHtml(p.s || "") + (p.m ? '<div class="meta">' + escapeHtml(p.m) + "</div>" : "") +
        "</td><td class='num'>" + fmtNum(p.size, unit === "SOL" ? 4 : 2) +
        "</td><td class='num'>" + (p.entry != null ? fmtNum(p.entry, "px") : "-") +
        "</td><td class='num'>" + (p.current != null ? fmtNum(p.current, "px") : "-") +
        "</td><td class='num " + clsPnl(p.unrealized) + "'>" + escapeHtml(fmtPnl(p.unrealized, unit)) +
        "</td><td class='num'>" + (p.sl != null ? fmtNum(p.sl, "px") : "-") +
        "</td><td>" + escapeHtml(shortTime(p.open_dt)) + "</td></tr>";
    }).join("");
    return '<div class="card"><h3>Open posities</h3><table><thead><tr>' + head + "</tr></thead><tbody>" + body + "</tbody></table></div>";
  }

  function closedTable(rows, unit, title) {
    if (!rows || !rows.length) return '<div class="card"><h3>' + title + '</h3><div class="empty">Nog geen gesloten trades.</div></div>';
    const body = rows.map((t) => {
      return "<tr><td>" + escapeHtml(shortTime(t.close_dt)) + "</td><td>" + escapeHtml(t.s || t.symbol || t.ea_id || "") +
        "</td><td>" + escapeHtml(sideLabel(t.side)) + "</td><td class='num'>" + fmtNum(t.size != null ? t.size : t.lots, 4) +
        "</td><td class='num " + clsPnl(t.pnl != null ? t.pnl : t.pnl_usd) + "'>" +
        escapeHtml(t.pnl_display || fmtPnl(t.pnl != null ? t.pnl : t.pnl_usd, unit)) +
        "</td><td>" + escapeHtml(t.reason || t.exit_reason || "") + "</td></tr>";
    }).join("");
    return '<div class="card"><h3>' + title + "</h3><table><thead><tr><th>Tijd</th><th>Markt</th><th>Kant</th><th class='num'>Size</th><th class='num'>PnL</th><th>Reden</th></tr></thead><tbody>" + body + "</tbody></table></div>";
  }

  function renderBotCard(b) {
    const unit = b.unit || "";
    const wr = b.win_rate != null ? fmtNum(b.win_rate, 1) + "%" : "n.v.t.";
    const rows = [
      "Saldo <span>" + fmtNum(b.balance, unit === "USD" ? 2 : 4) + " " + unit + "</span>",
      "Gerealiseerd <span class='" + clsPnl(b.pnl) + "'>" + escapeHtml(fmtPnl(b.pnl, unit)) + "</span>",
      "Vandaag <span class='" + clsPnl(b.pnl_today) + "'>" + escapeHtml(fmtPnl(b.pnl_today, unit)) + "</span>",
      "Zwevend <span class='" + clsPnl(b.unrealized) + "'>" + escapeHtml(fmtPnl(b.unrealized, unit)) + "</span>",
      "Trades <span>" + (b.trades || 0) + " · wr " + wr + "</span>",
      "Open <span>" + (b.open_n || 0) + "</span>",
    ];
    if (b.wallet) rows.push("Wallet <span>" + escapeHtml(b.wallet) + "</span>");
    if (b.size_pct != null) rows.push("Size <span>" + fmtNum(b.size_pct, 0) + "%</span>");
    let openHtml = "";
    if (b.open && b.open.length) {
      openHtml = '<div class="open-mini">' + b.open.map((o) => {
        return "<div><span>" + escapeHtml(o.s || "") + "</span><span class='" + clsPnl(o.unrealized) + "'>" +
          escapeHtml(fmtPnl(o.unrealized, unit)) + "</span></div>";
      }).join("") + "</div>";
    }
    let last = "";
    if (b.last_trade) {
      last = '<div class="rows"><div>Laatste <span class="' + clsPnl(b.last_trade.pnl) + '">' +
        escapeHtml(b.last_trade.s || "") + " " + fmtPnl(b.last_trade.pnl, unit) +
        (b.last_trade.pct != null ? " (" + (b.last_trade.pct > 0 ? "+" : "") + fmtNum(b.last_trade.pct, 1) + "%)" : "") +
        "</span></div></div>";
    }
    let ws = "";
    if (b.ws) {
      ws = '<div class="ws ' + (b.ws.connected ? "ok" : "bad") + '">Websocket ' +
        (b.ws.connected ? "verbonden" : "niet verbonden") +
        (b.ws.reconnects != null ? " · reconnects " + b.ws.reconnects : "") + "</div>";
    }
    return '<article class="bot"><div class="bot-head"><div><div class="name">' + escapeHtml(b.label) +
      '</div><div class="meta">' + escapeHtml((b.mode || "paper") + (b.kind === "copy" ? " · copy" : "")) +
      "</div></div>" + badge(b.running) + "</div>" +
      '<div class="pnl-lg ' + clsPnl(b.pnl_total) + '">' + escapeHtml(fmtPnl(b.pnl_total, unit)) + "</div>" +
      '<div class="pnl-sub">totaal · start ' + fmtNum(b.start, unit === "USD" ? 2 : 4) + " " + unit + "</div>" +
      sparkSvg(b.equity, 240, 48) +
      '<div class="rows">' + rows.map((x) => "<div>" + x + "</div>").join("") + "</div>" +
      openHtml + last + ws + "</article>";
  }

  function botByKind(data, kind, id) {
    return (data.paper && data.paper.bots || []).filter((b) => (id ? b.id === id : b.kind === kind));
  }

  function renderBotPanel(el, bots, title, tag, extra) {
    if (!bots.length) {
      el.innerHTML = '<div class="section-head"><h2>' + title + "</h2></div><div class='empty'>Geen data.</div>";
      return;
    }
    const unit = bots[0].unit;
    const allOpen = bots.flatMap((b) => (b.open || []).map((o) => Object.assign({ bot: b.label }, o)));
    const allRecent = bots.flatMap((b) => (b.recent || []).map((t) => Object.assign({ s: t.s, bot: b.label }, t)));
    el.innerHTML =
      '<div class="section-head"><h2>' + title + '</h2><span class="tag teal">' + tag + "</span></div>" +
      (extra || "") +
      '<div class="bots">' + bots.map(renderBotCard).join("") + "</div>" +
      openTable(allOpen, unit, "paper") +
      closedTable(allRecent, unit, "Recente trades");
  }

  function renderMt5(data) {
    const mt5 = data.mt5 || {};
    const acc = mt5.account || {};
    const term = acc.terminal_running ? "Aan" : "Uit";
    const auto = acc.autotrading || "onbekend";
    const eas = mt5.eas || [];
    const eaHtml = eas.map((ea) => {
      const extra = [];
      extra.push("Gerealiseerd <span class='" + clsPnl(ea.closed_pnl_usd) + "'>" + escapeHtml(ea.closed_pnl_display || fmtPnl(ea.closed_pnl_usd, "USD")) + "</span>");
      extra.push("Vandaag <span class='" + clsPnl(ea.pnl_today) + "'>" + escapeHtml(fmtPnl(ea.pnl_today, "USD")) + "</span>");
      extra.push("Zwevend <span class='" + clsPnl(ea.unrealized) + "'>" + escapeHtml(fmtPnl(ea.unrealized, "USD")) + "</span>");
      extra.push("Trades <span>" + (ea.trades_total || 0) + (ea.winrate_pct != null ? " · wr " + fmtNum(ea.winrate_pct, 0) + "%" : "") + (ea.profit_factor != null ? " · pf " + fmtNum(ea.profit_factor, 2) : "") + "</span>");
      extra.push("Open <span>" + (ea.open_positions || 0) + "</span>");
      if (ea.levels) extra.push("Levels <span>" + ea.levels.rows + " rijen</span>");
      if (ea.chart) extra.push("Chart <span>" + escapeHtml(ea.chart) + "</span>");
      if (ea.last_activity) extra.push("Activiteit <span>" + escapeHtml(shortTime(ea.last_activity)) + "</span>");
      return '<article class="ea"><div class="ea-head"><div><div class="name">' + escapeHtml(ea.name) +
        '</div><div class="meta">magic ' + escapeHtml(String(ea.magic || "")) +
        (ea.magic_note ? " · " + escapeHtml(ea.magic_note) : "") +
        "</div></div>" + statusBadge(ea.status) + "</div>" +
        '<div class="pnl-lg ' + clsPnl(ea.pnl_total) + '">' + escapeHtml(fmtPnl(ea.pnl_total, "USD")) + "</div>" +
        '<div class="pnl-sub">totaal (gerealiseerd + zwevend)</div>' +
        sparkSvg(ea.equity, 240, 48) +
        '<div class="rows">' + extra.map((x) => "<div>" + x + "</div>").join("") + "</div></article>";
    }).join("");

    $("panel-mt5").innerHTML =
      '<div class="section-head"><h2>MT5 demo</h2><span class="tag gold">MetaQuotes-Demo ' + escapeHtml(acc.login || "") + "</span></div>" +
      '<div class="stats">' +
        stat("Totaal", escapeHtml(fmtPnl(acc.pnl_total, "USD")), clsPnl(acc.pnl_total)) +
        stat("Gerealiseerd", escapeHtml(fmtPnl(acc.closed_pnl_usd, "USD")), clsPnl(acc.closed_pnl_usd)) +
        stat("Vandaag", escapeHtml(fmtPnl(acc.pnl_today, "USD")), clsPnl(acc.pnl_today)) +
        stat("Zwevend", escapeHtml(fmtPnl(acc.unrealized, "USD")), clsPnl(acc.unrealized)) +
      "</div>" +
      '<div class="stats">' +
        stat("Gesloten trades", (acc.closed_trades || 0) + "  (" + (acc.wins || 0) + " winst, " + (acc.losses || 0) + " verlies)") +
        stat("Open posities", String((mt5.open_positions || []).length)) +
        stat("Terminal / algo", term + " / " + auto, acc.terminal_running ? "pos" : "neg") +
        stat("Saldo / equity", (function () {
          if (acc.balance == null) return "niet in journal";
          var s = fmtNum(acc.balance, 2) + " USD";
          if (acc.equity != null) s += " / " + fmtNum(acc.equity, 2);
          s += " (laatst bekend)";
          return s;
        })()) +
      "</div>" +
      sparkSvg(mt5.equity, 800, 56) +
      '<p class="note">' + escapeHtml(acc.balance_note || "Saldo en equity staan niet in het journal.") +
        " Zwevende PnL is berekend met een publieke goud- of Nasdaq-prijs en kan iets van MT5 afwijken (indicatief). USTEC* is de Nasdaq-future als indicatie.</p>" +
      '<div class="eas">' + eaHtml + "</div>" +
      openTable(mt5.open_positions, "USD", "mt5") +
      closedTable((mt5.closed_trades || []).slice().reverse(), "USD", "Gesloten trades");
  }

  function renderPaperTrend(data) {
    const pt = data.paper_trend || {};
    const keys = ["btc", "gold", "btc_st_tqi", "btc_st_tqi_long"].filter((k) => pt[k]);
    if (!keys.length || !$("panel-mt5")) return;
    const cards = keys.map((k) => {
      const b = pt[k];
      if (b.error) return '<article class="ea"><div class="name">' + escapeHtml(b.label || k) + '</div><div class="meta">' + escapeHtml(b.error) + "</div></article>";
      const eq = Number(b.equity), pnl = Number.isFinite(eq) ? eq - 10000 : null;
      const isTqi = String(k).indexOf("btc_st_tqi") === 0;
      const dir = isTqi ? (b.st_dir === 1 ? "groen (long)" : b.st_dir === -1 ? "rood (short)" : "n.v.t.") : (b.st_dir === 1 ? "omhoog (long-trend)" : b.st_dir === -1 ? "omlaag (geen long)" : "n.v.t.");
      const fv = b.filter_value != null ? fmtNum(b.filter_value, isTqi ? 3 : (k === "gold" ? 2 : 0)) : "n.v.t.";
      const pos = b.position ? (b.position.dir === -1 ? "SHORT @ " : "LONG @ ") + fmtNum(b.position.entry, 2) + " (R " + fmtNum(b.position.R, 2) + ")" : "geen";
      const rows = [
        "Trend <span>" + dir + "</span>",
        "Filter <span class='" + (b.filter_ok ? "pos" : "neg") + "'>" + escapeHtml(b.filter_name || "") + " " + fv + (b.filter_ok ? " (open)" : " (dicht)") + "</span>",
        "Positie <span>" + escapeHtml(pos) + "</span>",
        "Trades <span>" + (b.n_trades || 0) + " (" + (b.wins || 0) + " w / " + (b.losses || 0) + " v)</span>",
        "Prijs <span>" + (b.price != null ? fmtNum(b.price, 2) : "n.v.t.") + "</span>",
      ];
      if (b.alerts && b.alerts.length) rows.push("Alert <span class='neg'>" + escapeHtml(b.alerts.join("; ")) + "</span>");
      return '<article class="ea"><div class="ea-head"><div><div class="name">' + escapeHtml(b.label) + '</div><div class="meta">PAPER · 10.000 USD virtueel · 1% risico · geen echte orders</div></div>' +
        statusBadge(b.running ? "actief (paper)" : "niet actief") + "</div>" +
        '<div class="pnl-lg ' + clsPnl(pnl) + '">' + escapeHtml(fmtPnl(pnl, "USD")) + "</div>" +
        '<div class="pnl-sub">equity ' + (Number.isFinite(eq) ? fmtNum(eq, 2) : "n.v.t.") + " USD</div>" +
        sparkSvg(b.equity_points, 240, 48) +
        '<div class="rows">' + rows.map((x) => "<div>" + x + "</div>").join("") + "</div></article>";
    }).join("");
    $("panel-mt5").insertAdjacentHTML("beforeend",
      '<div class="section-head" style="margin-top:24px"><h2>Trend paper-bots</h2><span class="tag">PAPER · alleen lezen</span></div>' +
      '<p class="note">Onderzoek: H4 Supertrend(10,3) met filter. BTC+CVD en goud zijn alleen long; BTC+TQI neemt long en short (alleen als TQI >= 0,5 op de signaalbar) en sluit bij de volgende trendwissel. Kosten en swap zoals in de backtest. Start plat, dus de eerste trade komt pas na de volgende trendwissel.</p>' +
      '<div class="eas">' + cards + "</div>");
  }

  function renderTrades(data) {
    const all = (data.trades || []).filter((t) => {
      const g = String(t.group || "").toLowerCase();
      const src = String(t.src_id || "").toLowerCase();
      if (g === "fomo" || src === "fomo") return false;
      if (g === "hype" || g === "hypecreator" || src === "hypecreator" || src === "hype") return false;
      return true;
    });
    const groups = [
      ["all", "Alles"],
      ["MT5", "MT5"],
      ["copy", "Copy"],
    ];
    const rows = all.filter((t) => {
      if (tradeFilter === "all") return true;
      const g = String(t.group || "");
      if (tradeFilter === "copy") return g === "copy" || g === "Copy";
      return g === tradeFilter || g.toLowerCase() === tradeFilter;
    });
    const chips = groups.map(([k, lab]) =>
      '<button type="button" class="chip' + (tradeFilter === k ? " on" : "") + '" data-f="' + k + '">' + lab + "</button>"
    ).join("");
    const body = rows.map((t) => {
      return "<tr><td>" + escapeHtml(shortTime(t.close_dt)) + "</td><td>" + escapeHtml(t.src || "") +
        "</td><td>" + escapeHtml(t.s || "") + "</td><td>" + escapeHtml(sideLabel(t.side)) +
        "</td><td class='num'>" + fmtNum(t.size, 4) + "</td><td class='num " + clsPnl(t.pnl) + "'>" +
        escapeHtml(fmtPnl(t.pnl, t.unit)) + "</td><td>" + escapeHtml(t.reason || "") + "</td></tr>";
    }).join("");
    $("panel-trades").innerHTML =
      '<div class="section-head"><h2>Recente trades</h2><span class="tag">' + rows.length + " getoond</span></div>" +
      '<div class="filters" id="trade-filters">' + chips + "</div>" +
      (rows.length
        ? '<div class="card" style="margin-top:0"><table><thead><tr><th>Tijd</th><th>Bot</th><th>Markt</th><th>Kant</th><th class="num">Size</th><th class="num">PnL</th><th>Reden</th></tr></thead><tbody>' + body + "</tbody></table></div>"
        : '<div class="empty">Geen trades in dit filter.</div>');
    $("trade-filters").querySelectorAll(".chip").forEach((ch) => {
      ch.addEventListener("click", () => {
        tradeFilter = ch.getAttribute("data-f");
        renderTrades(latest);
      });
    });
  }

  function render(data) {
    latest = data;
    renderPrices(data.prices);
    renderOverview(data);
    renderMt5(data);
    try { renderPaperTrend(data); } catch (e) {}
    renderBotPanel($("panel-copy"), botByKind(data, "copy"), "Copy-bots", "PAPER · SOL");
    renderTrades(data);
    $("updated").textContent = (data.generated_at || "").replace(" Europe/Amsterdam", " (Europe/Amsterdam)");
  }

  function showTab(name, setHash) {
    currentTab = name;
    document.querySelectorAll(".tab").forEach((t) => {
      t.setAttribute("aria-selected", t.getAttribute("data-tab") === name ? "true" : "false");
    });
    document.querySelectorAll(".panel").forEach((p) => {
      p.hidden = p.id !== "panel-" + name;
    });
    if (setHash !== false) {
      history.replaceState(null, "", "#" + name);
    }
  }

  document.querySelectorAll(".tab").forEach((t) => {
    t.addEventListener("click", () => showTab(t.getAttribute("data-tab")));
  });

  const first = (location.hash || "#overzicht").replace("#", "");
  if (document.getElementById("panel-" + first)) showTab(first, false);

  function setLive(on, text) {
    $("dot").className = "dot " + (on ? "on" : "off");
    $("status").textContent = text;
  }
  function showErr(msg) {
    $("err").style.display = msg ? "block" : "none";
    $("err").textContent = msg || "";
  }

  function normUrl(u) {
    try {
      const x = new URL(u, location.href);
      x.hash = "";
      let path = x.pathname;
      if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
      x.pathname = path;
      x.search = "";
      return x.toString();
    } catch (e) { return String(u || "").replace(/\/+$/, ""); }
  }

  let jumpLock = false;
  function fetchStableUrl() {
    const repo = window.LIVE_STABLE_REPO;
    const slug = window.LIVE_STABLE_SLUG;
    const readJson = (u) => fetch(u, { cache: "no-store" })
      .then((r) => { if (!r.ok) throw new Error("http"); return r.json(); })
      .then((d) => (d && d.url) || null);
    const fallbacks = () => {
      const endpoints = [window.LIVE_STABLE_JSON, window.LIVE_STABLE_RAW].filter(Boolean);
      const tryOne = (i) => {
        if (i >= endpoints.length) return Promise.resolve(null);
        return readJson(endpoints[i] + (endpoints[i].indexOf("?") >= 0 ? "&" : "?") + "t=" + Date.now())
          .catch(() => tryOne(i + 1));
      };
      return tryOne(0);
    };
    if (!repo || !slug) return fallbacks();
    return fetch("https://api.github.com/repos/" + repo + "/commits/main?per_page=1", { cache: "no-store" })
      .then((r) => { if (!r.ok) throw new Error("http"); return r.json(); })
      .then((d) => {
        const sha = Array.isArray(d) ? d[0].sha : d.sha;
        return readJson("https://raw.githubusercontent.com/" + repo + "/" + sha + "/" + slug + "/url.json?t=" + Date.now());
      })
      .catch(fallbacks);
  }

  function jumpIfUrlChanged() {
    if (jumpLock) return;
    jumpLock = true;
    fetchStableUrl()
      .then((u) => {
        if (u && normUrl(u) !== normUrl(location.href)) {
          location.replace(u);
          return;
        }
        if (!u && window.LIVE_STABLE_PAGE && normUrl(window.LIVE_STABLE_PAGE) !== normUrl(location.href)) {
          location.replace(window.LIVE_STABLE_PAGE + "?t=" + Date.now());
          return;
        }
        jumpLock = false;
      })
      .catch(function () { jumpLock = false; });
  }

  const SNAPSHOT_FAIL_MS = 90000;
  const FETCH_TIMEOUT_MS = 60000;
  const PAGES = /\.github\.io$/i.test(location.hostname);
  const PAGES_POLL_MS = 20000;
  const PAGES_API_MIN_MS = 90000;
  let es;
  let failSince = 0;
  let snapshotTimer = null;
  let pollInflight = false;
  let lastData = null;
  let lastPagesApiAt = 0;

  function pagesSnapshotUrl(useApi) {
    const repo = window.LIVE_STABLE_REPO;
    const ref = window.LIVE_DATA_REF || "live-data";
    if (!repo) return null;
    if (useApi) {
      return "https://api.github.com/repos/" + repo + "/contents/snapshot.json?ref=" + encodeURIComponent(ref);
    }
    return "https://raw.githubusercontent.com/" + repo + "/" + ref + "/snapshot.json?t=" + Date.now();
  }

  function fetchPagesSnapshot(useApi) {
    const u = pagesSnapshotUrl(useApi);
    if (!u) return Promise.reject(new Error("no repo"));
    const h = { cache: "no-store" };
    if (useApi) h.headers = { "Accept": "application/vnd.github.raw+json" };
    const ac = new AbortController();
    const t = setTimeout(function () { ac.abort(); }, FETCH_TIMEOUT_MS);
    h.signal = ac.signal;
    return fetch(u, h)
      .then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .finally(function () { clearTimeout(t); });
  }

  function goToStablePage() {
    const dest = window.LIVE_STABLE_PAGE;
    if (!dest) return;
    if (normUrl(dest) === normUrl(location.href)) return;
    location.replace(dest);
  }

  function fetchSnapshot() {
    const ac = new AbortController();
    const t = setTimeout(function () { ac.abort(); }, FETCH_TIMEOUT_MS);
    return fetch("api/snapshot", { cache: "no-store", signal: ac.signal })
      .then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .finally(function () { clearTimeout(t); });
  }

  function applyData(data) {
    lastData = data;
    render(data);
    noteHealthy();
  }

  function noteHealthy() {
    failSince = 0;
    if (snapshotTimer) { clearInterval(snapshotTimer); snapshotTimer = null; }
    setLive(true, "Live");
    showErr("");
  }

  function pollSnapshot() {
    if (pollInflight) return Promise.resolve(false);
    pollInflight = true;
    return fetchSnapshot()
      .then((data) => {
        applyData(data);
        return true;
      })
      .catch(function () {
        if (!failSince) failSince = Date.now();
        if (lastData) setLive(false, "Verbinding verbroken, laatst bekende data…");
        else setLive(false, "Verbinding verbroken, opnieuw proberen…");
        if (Date.now() - failSince >= SNAPSHOT_FAIL_MS) goToStablePage();
        return false;
      })
      .finally(function () { pollInflight = false; });
  }

  function startSnapshotWatch() {
    if (!failSince) failSince = Date.now();
    if (snapshotTimer) return;
    snapshotTimer = setInterval(function () {
      if (failSince && Date.now() - failSince >= SNAPSHOT_FAIL_MS) {
        goToStablePage();
        return;
      }
      pollSnapshot();
    }, 5000);
  }

  function connect() {
    if (es) { try { es.close(); } catch (e) {} }
    es = new EventSource("sse");
    es.onopen = function () {
      if (lastData) noteHealthy();
    };
    es.onmessage = function (ev) {
      try { applyData(JSON.parse(ev.data)); }
      catch (e) { showErr("Kon de data niet lezen."); }
    };
    es.onerror = function () {
      if (lastData) setLive(false, "Verbinding verbroken, laatst bekende data…");
      else setLive(false, "Verbinding verbroken, opnieuw proberen…");
      startSnapshotWatch();
    };
  }

  function pollPages() {
    if (pollInflight) return;
    pollInflight = true;
    const useApi = !lastData || (Date.now() - lastPagesApiAt >= PAGES_API_MIN_MS);
    fetchPagesSnapshot(useApi)
      .then((data) => {
        if (useApi) lastPagesApiAt = Date.now();
        applyData(data);
      })
      .catch(function () {
        if (useApi) return;
        // raw may be cached or missing; fall back to the API at most every 90s
        if (Date.now() - lastPagesApiAt < PAGES_API_MIN_MS) return;
        return fetchPagesSnapshot(true).then((data) => {
          lastPagesApiAt = Date.now();
          applyData(data);
        });
      })
      .catch(function () {
        if (!failSince) failSince = Date.now();
        if (lastData) setLive(false, "Verbinding verbroken, laatst bekende data…");
        else setLive(false, "Verbinding verbroken, opnieuw proberen…");
      })
      .finally(function () { pollInflight = false; });
  }

  function startPages() {
    setLive(false, "Data laden…");
    pollPages();
    if (snapshotTimer) clearInterval(snapshotTimer);
    snapshotTimer = setInterval(pollPages, PAGES_POLL_MS);
  }

  if (PAGES) {
    startPages();
    return;
  }

  setLive(false, "Data laden…");
  fetchSnapshot()
    .then((data) => { applyData(data); showErr(""); })
    .catch(() => {
      showErr("Kon het eerste overzicht niet laden.");
      startSnapshotWatch();
    })
    .finally(connect);
})();
