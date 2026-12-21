"use strict";
// Online 2-player mode with coins. The server rolls the dice and keeps the coins.
(function () {
  const $ = id => document.getElementById(id);
  const views = { lobby: $("olLobby"), search: $("olSearch"), wait: $("olWait"), game: $("olGame") };
  const STAKES = [0, 10, 50, 100, 250, 500];
  let socket = null, room = null, busy = false, over = false;
  let coins = null, stake = 10;

  // ----- Solo / Online tabs -----
  function setMode(mode) {
    document.body.dataset.mode = mode;
    $("soloView").hidden = mode !== "solo";
    $("onlineView").hidden = mode !== "online";
    $("tabSolo").classList.toggle("active", mode === "solo");
    $("tabOnline").classList.toggle("active", mode === "online");
    if (mode === "online") connect();
  }
  $("tabSolo").onclick = () => setMode("solo");
  $("tabOnline").onclick = () => setMode("online");
  document.body.dataset.mode = "solo";

  function show(name) { Object.keys(views).forEach(k => views[k].hidden = k !== name); }
  function msg(t) { $("olMsg").textContent = t || ""; }

  // ----- identity (random ID kept on this device; the server keeps the coins for it) -----
  function getPid() {
    const make = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
    try {
      let p = localStorage.getItem("dicePid");
      if (!p || !/^[a-f0-9]{32}$/.test(p)) { p = make(); localStorage.setItem("dicePid", p); }
      return p;
    } catch (e) { return make(); }
  }
  try { $("olName").value = localStorage.getItem("diceName") || ""; } catch (e) {}
  function myName() {
    const n = $("olName").value.trim() || "Player";
    try { localStorage.setItem("diceName", n); } catch (e) {}
    return n;
  }

  // ----- coins & bet picker -----
  function setCoins(n) { coins = n; $("olCoins").textContent = n; renderChips(); $("olRefill").hidden = !(n < 10); }
  function renderChips() {
    const box = $("olStakes");
    box.innerHTML = "";
    if (coins !== null && stake > coins) stake = Math.max(0, ...STAKES.filter(s => s <= coins));
    STAKES.forEach(s => {
      const b = document.createElement("button");
      b.className = "chip" + (s === stake ? " selected" : "");
      b.textContent = s === 0 ? "Just for fun" : "🪙 " + s;
      b.disabled = coins !== null && s > coins;
      b.onclick = () => { stake = s; renderChips(); };
      box.appendChild(b);
    });
  }
  renderChips();

  // ----- connection -----
  function serverUrl() {
    const c = (window.DICE_SERVER_URL || "").trim();
    if (c) return c;
    return location.protocol.indexOf("http") === 0 ? location.origin : "";
  }

  function connect() {
    if (socket) return;
    const url = serverUrl();
    if (!url) { $("olConn").textContent = "⚠ Server address not set (www/config.js)"; return; }
    $("olConn").textContent = "Connecting…";
    socket = io(url, { auth: { playerId: getPid() } });
    socket.on("connect", () => { $("olConn").textContent = "● Connected"; });
    socket.on("disconnect", () => { $("olConn").textContent = "● Disconnected"; if (!views.lobby.hidden) return; backToLobby("Lost connection to the server."); });
    socket.on("connect_error", () => { $("olConn").textContent = "⚠ Can't reach the server"; });
    socket.on("wallet", w => setCoins(w.coins));
    socket.on("error:msg", e => msg(e.message));
    socket.on("kicked", () => { socket.close(); socket = null; $("olConn").textContent = "● Disconnected"; backToLobby("The game was opened in another window. Switch tabs to reconnect."); });
    socket.on("room:created", ({ code, stake: st }) => {
      $("olRoomCode").textContent = code;
      $("olWaitBet").textContent = st > 0 ? "Bet: 🪙 " + st + " each" : "Friendly match (no bet)";
      show("wait");
    });
    socket.on("queue:waiting", ({ stake: st }) => {
      $("olSearchNote").textContent = st > 0 ? "Looking for a player betting 🪙 " + st + "…" : "Looking for a friendly match…";
      show("search");
    });
    socket.on("start:failed", e => { room = null; backToLobby(e.message); });
    socket.on("game:start", s => { room = s; over = false; busy = false; startUI(); });
    socket.on("room:update", s => { room = s; if (!busy) refresh(); });
    socket.on("round:result", onResult);
    socket.on("rematch:asked", () => { if (over) setStatus("Your opponent wants a rematch!", ""); });
    socket.on("opponent:left", info => {
      room = null;
      if (info && info.forfeit) {
        setCoins(info.coins);
        backToLobby(info.stake > 0 ? "Your opponent left, so you win " + info.stake * 2 + " coins! 🎉" : "Your opponent left the game.");
      } else backToLobby("Your opponent left the game.");
    });
  }
  function ensure() { if (!socket) connect(); return socket; }

  // ----- lobby buttons -----
  $("olQuick").onclick = () => { msg(""); ensure() && socket.emit("queue", { name: myName(), stake }); };
  $("olCreate").onclick = () => { msg(""); ensure() && socket.emit("create", { name: myName(), stake }); };
  $("olJoin").onclick = () => {
    msg("");
    const code = $("olCode").value.trim();
    if (code.length !== 4) return msg("Enter the 4-letter room code.");
    ensure() && socket.emit("join", { name: myName(), code });
  };
  $("olRefill").onclick = () => { msg(""); socket && socket.emit("refill"); };
  $("olSearchCancel").onclick = () => { socket && socket.emit("queue:cancel"); show("lobby"); };
  $("olCancel").onclick = () => { socket && socket.emit("leave"); show("lobby"); };
  $("olLeave").onclick = () => {
    if (room && !over && room.stake > 0 && !confirm("Leave now? You will lose your bet of " + room.stake + " coins.")) return;
    socket && socket.emit("leave"); room = null; backToLobby("");
  };
  $("olRoll").onclick = () => {
    if (busy) return;
    $("olRoll").disabled = true;
    if (navigator.vibrate) navigator.vibrate(40);
    drawUnknown($("olMeDice"), true);
    socket.emit("roll");
  };
  $("olRematch").onclick = () => { socket.emit("rematch"); $("olRematch").disabled = true; setStatus("Waiting for your opponent…", ""); };

  function backToLobby(text) { show("lobby"); msg(text); }

  // ----- game UI -----
  function me() { return room.players.find(p => p.id === socket.id); }
  function opp() { return room.players.find(p => p.id !== socket.id); }

  function drawUnknown(el, shake) {
    el.innerHTML = "";
    for (let i = 0; i < 2; i++) {
      const d = document.createElement("div");
      d.className = "die unknown" + (shake ? " rolling" : "");
      d.textContent = "?";
      el.appendChild(d);
    }
  }
  function drawDice(el, values) {
    el.innerHTML = "";
    values.forEach(v => { const d = createDie(v); d.classList.add("rolling"); el.appendChild(d); });
  }
  function setStatus(t, cls) { const s = $("olStatus"); s.textContent = t; s.className = "status " + (cls || ""); }

  function startUI() {
    show("game");
    $("olRematch").hidden = true; $("olRematch").disabled = false;
    $("olRoll").hidden = false;
    $("olMeTotal").textContent = ""; $("olOppTotal").textContent = "";
    $("olPot").textContent = room.stake > 0 ? "Bet: 🪙 " + room.stake + " each · Winner takes 🪙 " + room.stake * 2 : "Friendly match (no bet)";
    drawUnknown($("olMeDice")); drawUnknown($("olOppDice"));
    refresh();
  }

  function refresh() {
    if (!room || !me() || !opp()) return;
    $("olMeName").textContent = me().name + " (you)";
    $("olOppName").textContent = opp().name;
    $("olOppLabel").textContent = opp().name;
    $("olMeScore").textContent = me().score;
    $("olOppScore").textContent = opp().score;
    $("olRound").textContent = "Round " + room.round + " / " + room.rounds;
    if (over) return;
    if (me().hasRolled) { setStatus("Waiting for " + opp().name + " to roll…", ""); $("olRoll").disabled = true; }
    else { setStatus(opp().hasRolled ? opp().name + " has rolled. Your turn!" : "Your turn: roll!", ""); $("olRoll").disabled = false; }
  }

  function onResult(r) {
    busy = true;
    room = r.state;
    const mine = r.rolls[socket.id], theirs = r.rolls[opp().id];
    drawDice($("olMeDice"), mine.dice);
    drawDice($("olOppDice"), theirs.dice);
    $("olMeTotal").textContent = "Total " + mine.total;
    $("olOppTotal").textContent = "Total " + theirs.total;
    $("olMeScore").textContent = me().score;
    $("olOppScore").textContent = opp().score;
    if (r.winnerId === socket.id) setStatus("You win this round! 🎉", "win");
    else if (r.winnerId) setStatus(opp().name + " wins this round.", "lose");
    else setStatus("It's a tie!", "");

    setTimeout(() => {
      busy = false;
      if (r.gameOver) {
        over = true;
        if (r.coins) setCoins(r.coins[socket.id]);
        $("olRoll").hidden = true; $("olRematch").hidden = false; $("olRematch").disabled = false;
        const st = room.stake;
        if (r.finalWinnerId === socket.id) setStatus("🏆 You won the match!" + (st ? " +" + st + " 🪙" : ""), "win");
        else if (r.finalWinnerId) setStatus(opp().name + " won the match." + (st ? " −" + st + " 🪙" : ""), "lose");
        else setStatus("The match is a draw!" + (st ? " Bet returned." : ""), "");
      } else {
        $("olMeTotal").textContent = ""; $("olOppTotal").textContent = "";
        drawUnknown($("olMeDice")); drawUnknown($("olOppDice"));
        refresh();
      }
    }, 2500);
  }
})();
