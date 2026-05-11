const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// --- Game Configuration ---
const GRID_SIZE = 20;
const MAP_WIDTH = 2000; // Large map
const MAP_HEIGHT = 2000;
const MAX_PLAYERS = 10;
const ADMIN_PASSWORD = process.env.ADMIN_PASS || 'secret123'; // Use env variable in production

// --- Game State ---
let players = {};
let food = spawnFood();

// Serve static files from the 'public' directory
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// --- Admin Routes ---
app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.post('/admin/action', (req, res) => {
    const { password, action, targetId } = req.body;
    if (password !== ADMIN_PASSWORD) return res.status(401).send('Unauthorized');

    if (action === 'reset') {
        players = {};
        food = spawnFood();
        io.emit('kickAll', 'Server reset by admin.');
        console.log('[ADMIN] Game Reset');
    } else if (action === 'kick' && targetId) {
        io.to(targetId).emit('kickAll', 'You have been kicked by an admin.');
        delete players[targetId];
        console.log(`[ADMIN] Kicked player: ${targetId}`);
    }
    res.sendStatus(200);
});

// --- Socket.io Logic ---
io.on('connection', (socket) => {
    console.log(`User connected: ${socket.id}`);

    socket.on('joinGame', (nickname) => {
        if (Object.keys(players).length >= MAX_PLAYERS) {
            socket.emit('gameFull', 'The lobby is currently full (10/10).');
            return;
        }

        players[socket.id] = {
            id: socket.id,
            name: nickname.substring(0, 15), // limit name length
            x: Math.floor(Math.random() * (MAP_WIDTH / GRID_SIZE)) * GRID_SIZE,
            y: Math.floor(Math.random() * (MAP_HEIGHT / GRID_SIZE)) * GRID_SIZE,
            body: [], // Array of {x, y} coordinates
            dx: GRID_SIZE,
            dy: 0,
            score: 0,
            color: `hsl(${Math.random() * 360}, 80%, 50%)` // Random snake color
        };
    });

    socket.on('changeDirection', (dir) => {
        let p = players[socket.id];
        if (!p) return;
        
        // Prevent reversing directly into themselves
        if (dir === 'up' && p.dy === 0) { p.dx = 0; p.dy = -GRID_SIZE; }
        if (dir === 'down' && p.dy === 0) { p.dx = 0; p.dy = GRID_SIZE; }
        if (dir === 'left' && p.dx === 0) { p.dx = -GRID_SIZE; p.dy = 0; }
        if (dir === 'right' && p.dx === 0) { p.dx = GRID_SIZE; p.dy = 0; }
    });

    socket.on('disconnect', () => {
        console.log(`User disconnected: ${socket.id}`);
        delete players[socket.id];
    });
});

// --- Game Loop (15 times per second) ---
setInterval(() => {
    updateGameState();
    io.emit('gameState', { players, food, MAP_WIDTH, MAP_HEIGHT });
}, 1000 / 15);

function updateGameState() {
    const playerIds = Object.keys(players);
    let deadPlayers = new Set();

    // 1. Move all players
    playerIds.forEach(id => {
        let p = players[id];
        
        // Move body
        p.body.unshift({ x: p.x, y: p.y });
        
        // Move head
        p.x += p.dx;
        p.y += p.dy;

        // Map Boundaries (Wrap around or die? Let's make them die if they hit the edge for a challenge)
        if (p.x < 0 || p.x >= MAP_WIDTH || p.y < 0 || p.y >= MAP_HEIGHT) {
            deadPlayers.add(id);
        }

        // Check Food Collision
        if (p.x === food.x && p.y === food.y) {
            p.score += 10;
            food = spawnFood();
        } else {
            p.body.pop(); // Remove tail if no food eaten
        }
    });

    // 2. Check Player Collisions (Head against any body, including own)
    playerIds.forEach(idA => {
        let pA = players[idA];
        if (deadPlayers.has(idA)) return;

        playerIds.forEach(idB => {
            let pB = players[idB];
            
            // Check pA's head against pB's body
            for (let segment of pB.body) {
                if (pA.x === segment.x && pA.y === segment.y) {
                    deadPlayers.add(idA);
                    if (idA !== idB) deadPlayers.add(idB); // Both die if they hit each other
                }
            }
        });
    });

    // 3. Handle Deaths
    deadPlayers.forEach(id => {
        io.to(id).emit('death');
        delete players[id];
    });
}

function spawnFood() {
    return {
        x: Math.floor(Math.random() * (MAP_WIDTH / GRID_SIZE)) * GRID_SIZE,
        y: Math.floor(Math.random() * (MAP_HEIGHT / GRID_SIZE)) * GRID_SIZE
    };
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));