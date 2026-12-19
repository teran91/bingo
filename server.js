const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const QRCode = require('qrcode');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));

// Estado en memoria por sala (roomId)
const rooms = {};

function createRoom(roomId) {
  return {
    id: roomId,
    numbers: Array.from({ length: 75 }, (_, i) => i + 1),
    calledNumbers: [],
    lastNumber: null,
    players: {}, // socketId -> { id, name, card }
    winner: null,
    showQR: true
  };
}

function getLetter(n) {
  if (n <= 15) return 'B';
  if (n <= 30) return 'I';
  if (n <= 45) return 'N';
  if (n <= 60) return 'G';
  return 'O';
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function generateCard() {
  const ranges = [
    [1, 15],
    [16, 30],
    [31, 45],
    [46, 60],
    [61, 75]
  ];
  const columns = ranges.map(([min, max]) => {
    const pool = [];
    for (let i = min; i <= max; i++) pool.push(i);
    return shuffle(pool).slice(0, 5);
  });

  // Convertir a matriz 5x5 por filas y poner centro libre (0)
  const card = [];
  for (let r = 0; r < 5; r++) {
    const row = [];
    for (let c = 0; c < 5; c++) {
      row.push(r === 2 && c === 2 ? 0 : columns[c][r]);
    }
    card.push(row);
  }
  return card;
}

function checkBingo(card, calledSet) {
  const isMarked = (val) => val === 0 || calledSet.has(val);

  // Filas
  for (let r = 0; r < 5; r++) {
    if (card[r].every(isMarked)) return { win: true, type: 'Línea horizontal' };
  }
  // Columnas
  for (let c = 0; c < 5; c++) {
    let colOk = true;
    for (let r = 0; r < 5; r++) {
      if (!isMarked(card[r][c])) colOk = false;
    }
    if (colOk) return { win: true, type: 'Línea vertical' };
  }
  // Diagonales
  if ([0, 1, 2, 3, 4].every((i) => isMarked(card[i][i]))) {
    return { win: true, type: 'Diagonal' };
  }
  if ([0, 1, 2, 3, 4].every((i) => isMarked(card[i][4 - i]))) {
    return { win: true, type: 'Diagonal' };
  }
  return { win: false };
}

// Endpoint para generar QR de una sala
app.get('/api/qr/:roomId', async (req, res) => {
  const { roomId } = req.params;
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const joinUrl = `${baseUrl}/play.html?room=${encodeURIComponent(roomId)}`;
  try {
    const dataUrl = await QRCode.toDataURL(joinUrl, { width: 320, margin: 2 });
    res.json({ qr: dataUrl, url: joinUrl });
  } catch (err) {
    res.status(500).json({ error: 'No se pudo generar el QR' });
  }
});

// Rutas amigables
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public/index.html')));
app.get('/screen', (req, res) => res.sendFile(path.join(__dirname, 'public/screen.html')));
app.get('/host', (req, res) => res.sendFile(path.join(__dirname, 'public/host.html')));
app.get('/play', (req, res) => res.sendFile(path.join(__dirname, 'public/play.html')));

io.on('connection', (socket) => {
  socket.on('join_screen', ({ roomId }) => {
    if (!rooms[roomId]) rooms[roomId] = createRoom(roomId);
    socket.join(roomId);
    const room = rooms[roomId];
    socket.emit('room_state', {
      calledNumbers: room.calledNumbers,
      lastNumber: room.lastNumber,
      lastLetter: room.lastNumber ? getLetter(room.lastNumber) : null,
      playerCount: Object.keys(room.players).length,
      winner: room.winner,
      showQR: room.showQR
    });
  });

  socket.on('join_host', ({ roomId }) => {
    if (!rooms[roomId]) rooms[roomId] = createRoom(roomId);
    socket.join(roomId);
    const room = rooms[roomId];
    socket.emit('room_state', {
      calledNumbers: room.calledNumbers,
      lastNumber: room.lastNumber,
      lastLetter: room.lastNumber ? getLetter(room.lastNumber) : null,
      playerCount: Object.keys(room.players).length,
      winner: room.winner,
      showQR: room.showQR
    });
  });

  socket.on('join_player', ({ roomId, name }) => {
    if (!rooms[roomId]) rooms[roomId] = createRoom(roomId);
    socket.join(roomId);
    const room = rooms[roomId];
    const card = generateCard();
    room.players[socket.id] = { id: socket.id, name: name || 'Jugador', card };

    socket.emit('player_joined', {
      card,
      calledNumbers: room.calledNumbers,
      lastNumber: room.lastNumber,
      lastLetter: room.lastNumber ? getLetter(room.lastNumber) : null
    });

    io.to(roomId).emit('player_count', Object.keys(room.players).length);
  });

  socket.on('draw_number', ({ roomId }) => {
    const room = rooms[roomId];
    if (!room) return;
    const remaining = room.numbers.filter((n) => !room.calledNumbers.includes(n));
    if (remaining.length === 0) return;

    const next = remaining[Math.floor(Math.random() * remaining.length)];
    room.calledNumbers.push(next);
    room.lastNumber = next;
    room.winner = null;

    io.to(roomId).emit('number_drawn', {
      number: next,
      letter: getLetter(next),
      calledNumbers: room.calledNumbers
    });
  });

  socket.on('toggle_qr', ({ roomId }) => {
    const room = rooms[roomId];
    if (!room) return;
    room.showQR = !room.showQR;
    io.to(roomId).emit('qr_toggled', room.showQR);
  });

  socket.on('reset_game', ({ roomId }) => {
    const room = rooms[roomId];
    if (!room) return;
    room.calledNumbers = [];
    room.lastNumber = null;
    room.winner = null;
    Object.values(room.players).forEach((p) => {
      p.card = generateCard();
      io.to(p.id).emit('new_card', p.card);
    });
    io.to(roomId).emit('game_reset');
  });

  socket.on('claim_bingo', ({ roomId }) => {
    const room = rooms[roomId];
    if (!room || !room.players[socket.id]) return;
    const player = room.players[socket.id];
    const calledSet = new Set(room.calledNumbers);
    const result = checkBingo(player.card, calledSet);

    if (result.win) {
      room.winner = { name: player.name, type: result.type, card: player.card };
      io.to(roomId).emit('bingo_winner', room.winner);
    } else {
      socket.emit('bingo_invalid', 'Aún no tienes una línea o diagonal completa con los números sorteados.');
    }
  });

  socket.on('disconnect', () => {
    for (const roomId of Object.keys(rooms)) {
      if (rooms[roomId].players[socket.id]) {
        delete rooms[roomId].players[socket.id];
        io.to(roomId).emit('player_count', Object.keys(rooms[roomId].players).length);
      }
    }
  });
});

server.listen(PORT, () => {
  console.log(`Servidor Bingo Live corriendo en http://localhost:${PORT}`);
});
