const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;
app.use(express.static(path.join(__dirname, "public")));

const rooms = new Map();
const ranks = ["2","3","4","5","6","7","8","9","10","J","Q","K","A"];

function shuffledDeck() {
  const suits = ["♠","♥","♦","♣"];
  const deck = [];
  for (const rank of ranks) for (const suit of suits) deck.push({rank, suit});
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function roomCode() { return crypto.randomBytes(3).toString("hex").toUpperCase(); }

function publicState(room, viewerId) {
  return {
    code: room.code,
    status: room.status,
    players: room.players.map(p => ({
      id: p.id, name: p.name, cardCount: p.hand.length,
      isYou: p.id === viewerId
    })),
    hand: room.players.find(p => p.id === viewerId)?.hand || [],
    turn: room.players[room.turn]?.id || null,
    turnName: room.players[room.turn]?.name || "",
    rank: room.specialAceMode ? "A" : (room.lastPlay?.claimedRank || "Välj första kort"),
    specialAceMode: room.specialAceMode,
    pileCount: room.pile.length,
    lastPlay: room.lastPlay,
    message: room.message,
    loser: room.loser
  };
}

function emitRoom(room) {
  for (const p of room.players) io.to(p.id).emit("state", publicState(room, p.id));
}

function current(room, socket) {
  return room.players[room.turn]?.id === socket.id;
}

function finishIfOneLeft(room) {
  if (room.players.length !== 1) return false;
  room.status = "finished";
  room.loser = room.players[0].name;
  room.message = `${room.loser} är sist kvar och förlorar!`;
  room.lastPlay = null;
  return true;
}

function notifyEliminated(players) {
  for (const p of players) io.to(p.id).emit("eliminated", {message:"Du har blivit utslagen ur spelet."});
}

function removePlayer(room, id) {
  const index = room.players.findIndex(p => p.id === id);
  if (index < 0) return;
  room.players.splice(index, 1);

  if (room.status === "playing") {
    if (room.players.length === 0) {
      room.status = "finished";
      room.loser = null;
      room.message = "Spelet avslutades eftersom ingen spelare är kvar.";
    } else {
      if (index < room.turn) room.turn--;
      else if (index === room.turn) room.turn %= room.players.length;
      finishIfOneLeft(room);
    }
  } else if (index < room.turn) {
    room.turn--;
  } else if (index === room.turn && room.players.length) {
    room.turn %= room.players.length;
  }
  emitRoom(room);
}

io.on("connection", socket => {
  socket.on("createRoom", ({name}) => {
    const clean = String(name || "").trim().slice(0, 18);
    if (!clean) return socket.emit("errorMessage", "Skriv ett namn först.");
    let code; do { code = roomCode(); } while (rooms.has(code));
    const room = {
      code,
      players:[{id:socket.id,name:clean,hand:[]}],
      status:"lobby",
      turn:0,
      pile:[],
      lastPlay:null,
      specialAceMode:false,
      message:"Väntar på spelare…",
      loser:null
    };
    rooms.set(code, room);
    socket.join(code);
    socket.data.room = code;
    emitRoom(room);
  });

  socket.on("joinRoom", ({code,name}) => {
    const clean = String(name || "").trim().slice(0,18);
    const room = rooms.get(String(code || "").toUpperCase());
    if (!clean) return socket.emit("errorMessage","Skriv ett namn först.");
    if (!room) return socket.emit("errorMessage","Rummet hittades inte.");
    if (room.status !== "lobby") return socket.emit("errorMessage","Spelet har redan startat.");
    if (room.players.length >= 6) return socket.emit("errorMessage","Rummet är fullt (max 6 spelare).");
    room.players.push({id:socket.id,name:clean,hand:[]});
    socket.join(room.code);
    socket.data.room = room.code;
    room.message = `${clean} gick med i rummet.`;
    emitRoom(room);
  });

  socket.on("startGame", () => {
    const room = rooms.get(socket.data.room);
    if (!room || room.players[0]?.id !== socket.id || room.status !== "lobby") return;
    if (room.players.length < 2) return socket.emit("errorMessage","Minst två spelare behövs.");
    const deck = shuffledDeck();
    room.players.forEach(p => p.hand = []);
    deck.forEach((card,i) => room.players[i % room.players.length].hand.push(card));
    room.status = "playing";
    room.turn = 0;
    room.pile = [];
    room.lastPlay = null;
    room.specialAceMode = false;
    room.loser = null;
    room.message = "Spelet har börjat! Välj själv valören genom ditt första valda kort.";
    emitRoom(room);
  });

  socket.on("playCards", ({cards}) => {
    const room = rooms.get(socket.data.room);
    if (!room || room.status !== "playing" || !current(room,socket) || room.lastPlay) return;
    const player = room.players[room.turn];
    if (!Array.isArray(cards) || cards.length < 1 || cards.length > 4 || cards.length > player.hand.length) {
      return socket.emit("errorMessage","Du får lägga mellan 1 och 4 kort.");
    }

    const indexes = [...new Set(cards.map(Number))];
    if (indexes.length !== cards.length || indexes.some(i => !Number.isInteger(i) || i < 0 || i >= player.hand.length)) {
      return socket.emit("errorMessage","Kortvalet är ogiltigt. Försök igen.");
    }

    // The first card clicked sets the claimed rank, unless Ace mode is active.
    const selected = indexes.map(i => player.hand[i]);
    const claimedRank = room.specialAceMode ? "A" : selected[0].rank;

    indexes.slice().sort((a,b)=>b-a).forEach(i => player.hand.splice(i,1));
    room.pile.push(...selected);

    if (claimedRank === "A") room.specialAceMode = true;

    room.lastPlay = {
      playerId:socket.id,
      playerName:player.name,
      count:selected.length,
      claimedRank,
      cards:selected,
      canChallenge:true
    };
    room.message = `${player.name} lade ${selected.length} kort och säger ${claimedRank}.`;
    emitRoom(room);
  });

  socket.on("challenge", () => {
    const room = rooms.get(socket.data.room);
    if (!room || room.status !== "playing" || !room.lastPlay || current(room,socket)) return;
    const play = room.lastPlay;
    const liar = play.cards.some(c => c.rank !== play.claimedRank);
    const target = room.players.find(p => p.id === play.playerId);
    const challenger = room.players.find(p => p.id === socket.id);
    if (!target || !challenger) return;

    const taker = liar ? target : challenger;
    taker.hand.push(...room.pile);
    room.message = liar
      ? `${challenger.name} synade rätt! ${target.name} bluffade och tar högen.`
      : `${challenger.name} synade fel! ${target.name} talade sanning och ${challenger.name} tar högen.`;

    room.lastPlay = null;
    room.pile = [];
    // Keep Ace mode after a truthful challenge; reset it only when a bluff is exposed.
    if (liar) room.specialAceMode = false;

    const eliminated = room.players.filter(p => p.id !== taker.id && p.hand.length === 0);
    notifyEliminated(eliminated);
    room.players = room.players.filter(p => p.hand.length > 0);
    if (finishIfOneLeft(room)) {
      emitRoom(room);
      return;
    }
    room.turn = room.players.findIndex(p => p.id === taker.id);
    if (room.turn < 0) room.turn = 0;
    emitRoom(room);
  });

  socket.on("passChallenge", () => {
    const room = rooms.get(socket.data.room);
    if (!room || room.status !== "playing" || !room.lastPlay || !current(room,socket)) return;

    const currentPlayer = room.players[room.turn];
    const nextPlayer = room.players[(room.turn + 1) % room.players.length];
    room.lastPlay = null;

    // A player who has no cards left is out once the chance to challenge has passed.
    const eliminated = room.players.filter(p => p.hand.length === 0);
    notifyEliminated(eliminated);
    room.players = room.players.filter(p => p.hand.length > 0);

    if (finishIfOneLeft(room)) {
      emitRoom(room);
      return;
    }

    const nextIndex = room.players.findIndex(p => p.id === nextPlayer?.id);
    room.turn = nextIndex >= 0 ? nextIndex : 0;
    room.message = eliminated.length
      ? `${eliminated.map(p => p.name).join(", ")} åkte ut. Spelet fortsätter!`
      : "Ingen synade. Nästa spelare är på tur.";
    emitRoom(room);
  });

  socket.on("disconnect", () => {
    const code = socket.data.room, room = rooms.get(code);
    if (!room) return;
    removePlayer(room, socket.id);
    if (!room.players.length) rooms.delete(code);
  });
});

server.listen(PORT, () => console.log(`Bluff körs på port ${PORT}`));
