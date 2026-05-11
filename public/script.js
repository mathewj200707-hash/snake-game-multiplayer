const socket = io();
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const GRID_SIZE = 20;

// Resize canvas to fill the right column
function resizeCanvas() {
    canvas.width = canvas.parentElement.clientWidth - 40;
    canvas.height = canvas.parentElement.clientHeight - 40;
}
window.addEventListener('resize', resizeCanvas);

// UI Elements
const loginScreen = document.getElementById('login-screen');
const gameContainer = document.getElementById('game-container');
const nicknameInput = document.getElementById('nickname');
const leaderboardEl = document.getElementById('leaderboard');

let myId = null;

function joinGame() {
    const nickname = nicknameInput.value.trim() || 'Guest';
    socket.emit('joinGame', nickname);
    loginScreen.style.display = 'none';
    gameContainer.style.display = 'flex';
    resizeCanvas();
}

// Server Event Listeners
socket.on('connect', () => { myId = socket.id; });

socket.on('gameFull', (msg) => {
    alert(msg);
    window.location.reload();
});

socket.on('death', () => {
    alert('You died! Both players perish on collision.');
    window.location.reload();
});

socket.on('kickAll', (msg) => {
    alert(msg);
    window.location.reload();
});

socket.on('gameState', (state) => {
    if (loginScreen.style.display !== 'none') return;
    
    // 1. Update Leaderboard
    updateLeaderboard(state.players);

    // 2. Render Canvas
    drawGame(state);
});

function updateLeaderboard(players) {
    leaderboardEl.innerHTML = '';
    const sortedPlayers = Object.values(players).sort((a, b) => b.score - a.score);
    
    sortedPlayers.forEach(p => {
        const li = document.createElement('li');
        li.innerHTML = `<span style="color:${p.color}">${p.name}</span> <span>${p.score}</span>`;
        leaderboardEl.appendChild(li);
    });
}

function drawGame(state) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const myPlayer = state.players[myId];

    ctx.save();
    
    // --- CAMERA LOGIC ---
    if (myPlayer) {
        // Translate the canvas context so the player remains in the center of the screen
        const camX = (canvas.width / 2) - myPlayer.x - (GRID_SIZE / 2);
        const camY = (canvas.height / 2) - myPlayer.y - (GRID_SIZE / 2);
        ctx.translate(camX, camY);
    }

    // Draw Map Boundaries
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 5;
    ctx.strokeRect(0, 0, state.MAP_WIDTH, state.MAP_HEIGHT);

    // Draw Food
    ctx.fillStyle = 'red';
    ctx.fillRect(state.food.x, state.food.y, GRID_SIZE, GRID_SIZE);

    // Draw All Players
    Object.values(state.players).forEach(p => {
        ctx.fillStyle = p.color;
        
        // Draw Head
        ctx.fillRect(p.x, p.y, GRID_SIZE, GRID_SIZE);
        
        // Draw Body
        p.body.forEach(segment => {
            ctx.fillRect(segment.x, segment.y, GRID_SIZE, GRID_SIZE);
        });

        // Draw Nickname Tag
        ctx.fillStyle = 'white';
        ctx.font = '12px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(p.name, p.x + (GRID_SIZE/2), p.y - 10);
    });

    ctx.restore();
}

// Input Handling
window.addEventListener('keydown', (e) => {
    if (loginScreen.style.display !== 'none') return;
    
    // Prevent default scrolling behavior for arrow keys
    if (["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].indexOf(e.code) > -1) {
        e.preventDefault();
    }

    switch(e.key) {
        case 'ArrowUp': socket.emit('changeDirection', 'up'); break;
        case 'ArrowDown': socket.emit('changeDirection', 'down'); break;
        case 'ArrowLeft': socket.emit('changeDirection', 'left'); break;
        case 'ArrowRight': socket.emit('changeDirection', 'right'); break;
    }
});