"use strict";
// Dice Simulator – multiplayer server.
// The SERVER rolls the dice AND holds everyone's coins, so players cannot cheat.
const path = require("path");
const fs = require("fs");
const http = require("http");
const express = require("express");
const { Server } = require("socket.io");

const PORT = process.env.PORT || 3000;
const ROUNDS = 5;              // rounds per match
const DICE = 2;                // dice per player per round
const STAKES = [0, 10, 50, 100, 250, 500]; // allowed bets (0 = just for fun)
const START_COINS = 1000;      // coins every new player starts with
const REFILL_BELOW = 10;       // if you have less than this...
const REFILL_TO = 100;         // ...you can claim a free refill to this

// ---------- wallets (saved to a JSON file) ----------
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const WALLET_FILE = path.join(DATA_DIR, "wallets.json");
let wallets = {};
try { wallets = JSON.parse(fs.readFileSync(WALLET_FILE, "utf8")); } catch (e) { wallets = {}; }
let saveTimer = null;
function saveWallets() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(WALLET_FILE, JSON.stringify(wallets)); }
    catch (e) { console.error("Could not save wallets:", e.message); }
  }, 300);
}
function coinsOf(pid) {
  if (!Object.prototype.hasOwnProperty.call(wallets, pid)) { wallets[pid] = START_COINS; saveWallets(); }
  return wallets[pid];
}
function addCoins(pid, n) { wallets[pid] = coinsOf(pid) + n; saveWallets(); return wallets[pid]; }
function sendWallet(socket) { socket.emit("wallet", { coins: coinsOf(socket.data.pid) }); }

// ---------- web server ----------
const app = express();
const webDir = path.join(__dirname, "..", "www");
if (fs.existsSync(webDir)) app.use(express.static(webDir)); // handy for local testing
app.get("/health", (req, res) => res.send("ok"));
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

const rooms = new Map();   // code -> room
const queues = new Map();  // stake -> { socket, name } (one waiting player per bet size)
const active = new Map();  // playerId -> socket (one window per player)

function makeCode() {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  let code;
  do { code = Array.from({ length: 4 }, () => letters[Math.floor(Math.random() * letters.length)]).join(""); }
  while (rooms.has(code));
  return code;
}
function cleanName(n) { return String(n || "").replace(/[<>]/g, "").trim().slice(0, 12) || "Player"; }
function rollDie() { return Math.floor(Math.random() * 6) + 1; }

function publicState(room) {
  return {
    code: room.code, round: room.round, rounds: ROUNDS, state: room.state, stake: room.stake,
    players: room.players.map(p => ({ id: p.id, name: p.name, score: p.score, hasRolled: !!p.roll, roll: p.roll }))
  };
}
function broadcast(room) { io.to(room.code).emit("room:update", publicState(room)); }

function dequeue(socket) {
  const st = socket.data.queued;
  if (st != null) {
    const w = queues.get(st);
    if (w && w.socket === socket) queues.delete(st);
    socket.data.queued = null;
  }
}

function destroyRoom(room) {
  rooms.delete(room.code);
  room.players.forEach(p => { p.socket.leave(room.code); if (p.socket.data.room === room.code) p.socket.data.room = null; });
}

function leaveRoom(socket) {
  dequeue(socket);
  const code = socket.data.room;
  if (!code) return;
  const room = rooms.get(code);
  socket.leave(code);
  socket.data.room = null;
  if (!room) return;
  const stayer = room.players.find(p => p.id !== socket.id);
  let payload = { forfeit: false };
  // Leaving in the middle of a bet match = you forfeit and your opponent takes the pot
  if (stayer && room.state === "playing" && room.escrow) {
    room.escrow = false;
    if (room.stake > 0) addCoins(stayer.socket.data.pid, room.stake * 2);
    payload = { forfeit: true, stake: room.stake, coins: coinsOf(stayer.socket.data.pid) };
  }
  if (stayer) stayer.socket.emit("opponent:left", payload);
  destroyRoom(room);
}

function createRoom(players, stake) {
  const code = makeCode();
  const room = { code, players, stake, round: 1, state: "waiting", rematch: new Set(), escrow: false };
  rooms.set(code, room);
  players.forEach(p => { p.socket.join(code); p.socket.data.room = code; });
  return room;
}

function startGame(room) {
  // both players must be able to pay the bet
  if (room.stake > 0 && room.players.some(p => coinsOf(p.socket.data.pid) < room.stake)) {
    io.to(room.code).emit("start:failed", { message: "A player doesn't have enough coins for this bet." });
    destroyRoom(room);
    return;
  }
  if (room.stake > 0) room.players.forEach(p => { addCoins(p.socket.data.pid, -room.stake); sendWallet(p.socket); });
  room.escrow = true;
  room.state = "playing";
  room.round = 1;
  room.rematch = new Set();
  room.players.forEach(p => { p.score = 0; p.roll = null; });
  io.to(room.code).emit("game:start", publicState(room));
}

function newPlayer(socket, name) {
  return { id: socket.id, socket, name: cleanName(name), score: 0, roll: null };
}
function validStake(stake) { stake = Number(stake); return STAKES.includes(stake) ? stake : null; }

io.use((socket, next) => {
  const pid = socket.handshake.auth && socket.handshake.auth.playerId;
  if (typeof pid !== "string" || !/^[a-f0-9]{32}$/.test(pid)) return next(new Error("bad player id"));
  socket.data.pid = pid;
  next();
});

io.on("connection", socket => {
  const pid = socket.data.pid;
  const old = active.get(pid);
  if (old && old !== socket) { old.emit("kicked"); old.disconnect(true); }
  active.set(pid, socket);
  sendWallet(socket);

  socket.on("create", data => {
    let { name, stake } = data || {};
    stake = validStake(stake);
    if (stake === null) return socket.emit("error:msg", { message: "Pick a valid bet." });
    if (coinsOf(pid) < stake) return socket.emit("error:msg", { message: "You don't have enough coins for that bet." });
    leaveRoom(socket);
    const room = createRoom([newPlayer(socket, name)], stake);
    socket.emit("room:created", { code: room.code, stake });
  });

  socket.on("join", data => {
    let { name, code } = data || {};
    code = String(code || "").toUpperCase().trim();
    const room = rooms.get(code);
    if (!room || room.state !== "waiting") return socket.emit("error:msg", { message: room ? "That room is already full." : "Room not found. Check the code." });
    if (room.players.length >= 2) return socket.emit("error:msg", { message: "That room is already full." });
    if (room.players[0].socket.data.pid === pid) return socket.emit("error:msg", { message: "You can't play against yourself!" });
    if (coinsOf(pid) < room.stake) return socket.emit("error:msg", { message: "This room's bet is " + room.stake + " coins. You don't have enough." });
    leaveRoom(socket);
    room.players.push(newPlayer(socket, name));
    socket.join(code);
    socket.data.room = code;
    startGame(room);
  });

  // random opponent
  socket.on("queue", data => {
    let { name, stake } = data || {};
    stake = validStake(stake);
    if (stake === null) return socket.emit("error:msg", { message: "Pick a valid bet." });
    if (coinsOf(pid) < stake) return socket.emit("error:msg", { message: "You don't have enough coins for that bet." });
    leaveRoom(socket);
    const w = queues.get(stake);
    if (w && w.socket.connected && w.socket.data.pid !== pid && coinsOf(w.socket.data.pid) >= stake) {
      queues.delete(stake);
      w.socket.data.queued = null;
      const room = createRoom([newPlayer(w.socket, w.name), newPlayer(socket, name)], stake);
      startGame(room);
    } else {
      queues.set(stake, { socket, name });
      socket.data.queued = stake;
      socket.emit("queue:waiting", { stake });
    }
  });

  socket.on("refill", () => {
    if (socket.data.room || socket.data.queued != null) return socket.emit("error:msg", { message: "Finish or leave your game first." });
    if (coinsOf(pid) >= REFILL_BELOW) return socket.emit("error:msg", { message: "You still have enough coins!" });
    wallets[pid] = REFILL_TO; saveWallets();
    sendWallet(socket);
  });

  socket.on("roll", () => {
    const room = rooms.get(socket.data.room);
    if (!room || room.state !== "playing" || room.players.length < 2) return;
    const me = room.players.find(p => p.id === socket.id);
    if (!me || me.roll) return;
    const dice = Array.from({ length: DICE }, rollDie);
    me.roll = { dice, total: dice.reduce((a, b) => a + b, 0) };

    const [a, b] = room.players;
    if (!(a.roll && b.roll)) return broadcast(room);

    let winnerId = null;
    if (a.roll.total > b.roll.total) { a.score++; winnerId = a.id; }
    else if (b.roll.total > a.roll.total) { b.score++; winnerId = b.id; }
    const result = { round: room.round, winnerId, rolls: { [a.id]: a.roll, [b.id]: b.roll } };
    a.roll = b.roll = null;

    let gameOver = false, finalWinnerId = null, coins = null;
    if (room.round >= ROUNDS) {
      gameOver = true;
      room.state = "finished";
      if (a.score > b.score) finalWinnerId = a.id;
      else if (b.score > a.score) finalWinnerId = b.id;
      // pay out the pot
      if (room.escrow && room.stake > 0) {
        if (finalWinnerId) addCoins(room.players.find(p => p.id === finalWinnerId).socket.data.pid, room.stake * 2);
        else room.players.forEach(p => addCoins(p.socket.data.pid, room.stake)); // draw: money back
      }
      room.escrow = false;
      coins = { [a.id]: coinsOf(a.socket.data.pid), [b.id]: coinsOf(b.socket.data.pid) };
    } else room.round++;
    io.to(room.code).emit("round:result", { ...result, gameOver, finalWinnerId, coins, state: publicState(room) });
  });

  socket.on("rematch", () => {
    const room = rooms.get(socket.data.room);
    if (!room || room.state !== "finished" || room.players.length < 2) return;
    room.rematch.add(socket.id);
    if (room.rematch.size === 2) startGame(room);
    else socket.to(room.code).emit("rematch:asked");
  });

  socket.on("queue:cancel", () => dequeue(socket));
  socket.on("leave", () => leaveRoom(socket));
  socket.on("disconnect", () => {
    leaveRoom(socket);
    if (active.get(pid) === socket) active.delete(pid);
  });
});

server.listen(PORT, () => console.log("Dice server running on port " + PORT));
