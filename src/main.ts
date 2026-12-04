import { DISTRICTS, getDistrict } from './districts.ts';
import { GameSimulation } from './simulation.ts';
import { CanvasRenderer } from './renderer.ts';
import { soundEngine } from './audio.ts';
import { NetworkManager, PlayerInputPacket } from './network.ts';
import { WEAPONS } from './weapons.ts';
import { WeaponType } from './types.ts';

// Setup Canvas and Renderer
const canvas = document.getElementById('gameCanvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const renderer = new CanvasRenderer(ctx);

function handleResize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  renderer.resize();
}
window.addEventListener('resize', handleResize);
handleResize();

// DOM Elements
const lobbyScreen = document.getElementById('lobbyScreen')!;
const hudOverlay = document.getElementById('hudOverlay')!;
const endModal = document.getElementById('endModal')!;
const endTitle = document.getElementById('endTitle')!;
const endSubtitle = document.getElementById('endSubtitle')!;
const btnRestart = document.getElementById('btnRestart')!;

const btnModeSolo = document.getElementById('btnModeSolo')!;
const btnModeHost = document.getElementById('btnModeHost')!;
const btnModeJoin = document.getElementById('btnModeJoin')!;
const hostCodeSection = document.getElementById('hostCodeSection')!;
const hostCodeDisplay = document.getElementById('hostCodeDisplay') as HTMLInputElement;
const btnCopyCode = document.getElementById('btnCopyCode')!;
const joinCodeSection = document.getElementById('joinCodeSection')!;
const joinCodeInput = document.getElementById('joinCodeInput') as HTMLInputElement;

const districtsGrid = document.getElementById('districtsGrid')!;
const tribRadio0 = document.getElementById('tribRadio0') as HTMLInputElement;
const tribRadio1 = document.getElementById('tribRadio1') as HTMLInputElement;
const tribLabel0 = document.getElementById('tribLabel0')!;
const tribLabel1 = document.getElementById('tribLabel1')!;
const partnerInfo = document.getElementById('partnerInfo')!;
const btnStartGame = document.getElementById('btnStartGame')!;
const btnToggleSound = document.getElementById('btnToggleSound')!;

// HUD Elements
const aliveCounter = document.getElementById('aliveCounter')!;
const countdownBox = document.getElementById('countdownBox')!;
const countdownNum = document.getElementById('countdownNum')!;
const killfeedList = document.getElementById('killfeedList')!;
const hpFill = document.getElementById('hpFill')!;
const hpText = document.getElementById('hpText')!;
const staFill = document.getElementById('staFill')!;
const staText = document.getElementById('staText')!;
const partnerHudStatus = document.getElementById('partnerHudStatus')!;
const hudWeaponIcon = document.getElementById('hudWeaponIcon')!;
const hudWeaponName = document.getElementById('hudWeaponName')!;
const hudAmmoCount = document.getElementById('hudAmmoCount')!;
const hudBreadCount = document.getElementById('hudBreadCount')!;
const hudMedCount = document.getElementById('hudMedCount')!;

// Game State
let currentMode: 'solo' | 'host' | 'join' = 'solo';
let selectedDistrictId = 12; // Katniss & Peeta default
let selectedTributeIndex = 1; // Katniss (index 1)
let simulation: GameSimulation | null = null;
let network: NetworkManager = new NetworkManager();
let isGameRunning = false;

// Input tracking
const keys: Record<string, boolean> = {};
let mouseX = window.innerWidth / 2;
let mouseY = window.innerHeight / 2;
let isMouseDown = false;
let wantAttack = false;
let wantEatBread = false;
let wantUseMed = false;

window.addEventListener('keydown', (e) => {
  keys[e.key.toLowerCase()] = true;
  if (e.key.toLowerCase() === 'q') wantEatBread = true;
  if (e.key.toLowerCase() === 'f') wantUseMed = true;
});

window.addEventListener('keyup', (e) => {
  keys[e.key.toLowerCase()] = false;
});

window.addEventListener('mousemove', (e) => {
  mouseX = e.clientX;
  mouseY = e.clientY;
});

window.addEventListener('mousedown', (e) => {
  if (e.button === 0) {
    isMouseDown = true;
    wantAttack = true;
    soundEngine.unlock();
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) {
    isMouseDown = false;
  }
});

// Sound toggle
btnToggleSound.addEventListener('click', () => {
  const muted = soundEngine.toggleMute();
  btnToggleSound.textContent = muted ? '🔇' : '🔊';
});

// Render Districts in Lobby
function renderDistrictsUI() {
  districtsGrid.innerHTML = '';
  DISTRICTS.forEach((d) => {
    const card = document.createElement('div');
    card.className = `district-card ${d.id === selectedDistrictId ? 'selected' : ''}`;
    card.style.borderLeftColor = d.color;
    card.innerHTML = `
      <div class="d-name" style="color:${d.color}">${d.name}</div>
      <div class="d-ind">${d.industry}</div>
    `;
    card.addEventListener('click', () => {
      selectedDistrictId = d.id;
      document.querySelectorAll('.district-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      updateTributeSelector();
    });
    districtsGrid.appendChild(card);
  });
  updateTributeSelector();
}

function updateTributeSelector() {
  const d = getDistrict(selectedDistrictId);
  tribLabel0.textContent = `${d.tributes[0].name} (${d.tributes[0].gender})`;
  tribLabel1.textContent = `${d.tributes[1].name} (${d.tributes[1].gender})`;

  const partnerIdx = selectedTributeIndex === 0 ? 1 : 0;
  const partnerName = d.tributes[partnerIdx].name;
  partnerInfo.textContent = `🤝 Din allierade partner: ${partnerName} (${d.name}) — ${d.bonus.description}`;
}

tribRadio0.addEventListener('change', () => {
  selectedTributeIndex = 0;
  updateTributeSelector();
});

tribRadio1.addEventListener('change', () => {
  selectedTributeIndex = 1;
  updateTributeSelector();
});

// Mode buttons
btnModeSolo.addEventListener('click', () => {
  currentMode = 'solo';
  btnModeSolo.classList.add('active');
  btnModeHost.classList.remove('active');
  btnModeJoin.classList.remove('active');
  hostCodeSection.style.display = 'none';
  joinCodeSection.style.display = 'none';
});

btnModeHost.addEventListener('click', () => {
  currentMode = 'host';
  btnModeHost.classList.add('active');
  btnModeSolo.classList.remove('active');
  btnModeJoin.classList.remove('active');
  hostCodeSection.style.display = 'flex';
  joinCodeSection.style.display = 'none';

  network.initHost((code) => {
    hostCodeDisplay.value = code;
  });
});

btnCopyCode.addEventListener('click', () => {
  navigator.clipboard.writeText(hostCodeDisplay.value);
  btnCopyCode.textContent = 'Kopierad!';
  setTimeout(() => { btnCopyCode.textContent = 'Kopiera'; }, 1500);
});

btnModeJoin.addEventListener('click', () => {
  currentMode = 'join';
  btnModeJoin.classList.add('active');
  btnModeSolo.classList.remove('active');
  btnModeHost.classList.remove('active');
  hostCodeSection.style.display = 'none';
  joinCodeSection.style.display = 'flex';
});

// Start Game
btnStartGame.addEventListener('click', () => {
  soundEngine.unlock();

  if (currentMode === 'join') {
    const code = joinCodeInput.value.trim();
    if (!code) {
      alert('Vänligen fyll i en rumskod först!');
      return;
    }
    const d = getDistrict(selectedDistrictId);
    network.initClient(
      code,
      {
        type: 'JOIN_REQ',
        name: d.tributes[selectedTributeIndex].name,
        districtId: selectedDistrictId,
        tributeIndex: selectedTributeIndex
      },
      () => {
        startGame();
      },
      (err) => {
        alert('Kunde inte ansluta till rummet: ' + (err.message || 'Okänt fel'));
      }
    );
  } else {
    // Solo or Host
    startGame();
  }
});

function startGame() {
  lobbyScreen.style.display = 'none';
  hudOverlay.style.display = 'flex';
  endModal.style.display = 'none';

  simulation = new GameSimulation();
  simulation.setPlayerDistrict(selectedDistrictId, selectedTributeIndex);

  isGameRunning = true;
  lastTime = performance.now();
  requestAnimationFrame(gameLoop);
}

btnRestart.addEventListener('click', () => {
  endModal.style.display = 'none';
  hudOverlay.style.display = 'none';
  lobbyScreen.style.display = 'flex';
  isGameRunning = false;
  network.disconnect();
});

// Main Loop
let lastTime = performance.now();

function gameLoop(now: number) {
  if (!isGameRunning) return;
  const dt = Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;

  if (simulation) {
    const player = simulation.getPlayerTribute();

    if (player && player.alive) {
      // 1. Calculate player movement from keyboard
      let mx = 0;
      let my = 0;
      if (keys['w'] || keys['arrowup']) my -= 1;
      if (keys['s'] || keys['arrowdown']) my += 1;
      if (keys['a'] || keys['arrowleft']) mx -= 1;
      if (keys['d'] || keys['arrowright']) mx += 1;

      const wantSprint = !!keys['shift'];
      player.updateStamina(dt, wantSprint);

      // Aim angle toward mouse in world coordinates
      const screenCenterX = window.innerWidth / 2;
      const screenCenterY = window.innerHeight / 2;
      const aimAngle = Math.atan2(mouseY - screenCenterY, mouseX - screenCenterX);
      player.angle = aimAngle;

      // Attacks
      if (wantAttack || isMouseDown) {
        const wep = WEAPONS[player.weapon];
        if (now - player.lastAttackTime >= wep.attackCooldownMs) {
          simulation.executeAttack(player, aimAngle);
        }
        wantAttack = false;
      }

      // Quick Items
      if (wantEatBread) {
        player.eatBread();
        wantEatBread = false;
      }
      if (wantUseMed) {
        player.useMedkit();
        wantUseMed = false;
      }

      // Move player
      player.applyMovement(mx, my, dt, simulation.arena);

      // Camera smoothly tracks player
      renderer.updateCamera(player.x, player.y, dt);
    }

    // Update authoritative simulation
    simulation.update(dt);

    // Host syncs state to remote players
    if (network.isHost) {
      network.broadcastSync(simulation);
    }

    // Render arena, tributes, items, projectiles
    renderer.render(
      simulation.arena,
      simulation.tributes,
      simulation.items,
      simulation.projectiles,
      simulation.particles,
      simulation.floatingTexts,
      player?.id
    );

    // Update HUD
    updateHUD(simulation, player);

    // Check End Game
    if (simulation.gameOver) {
      handleGameOver(simulation, player);
    }
  }

  requestAnimationFrame(gameLoop);
}

function updateHUD(sim: GameSimulation, player?: any) {
  // Alive count
  const aliveTributes = sim.tributes.filter(t => t.alive).length;
  aliveCounter.textContent = `💀 ${aliveTributes} / 24 TRIBUTER VID LIV`;

  // Countdown Overlay
  if (sim.countdown > 0) {
    countdownBox.style.display = 'block';
    countdownNum.textContent = `${Math.ceil(sim.countdown)}`;
  } else {
    countdownBox.style.display = 'none';
  }

  // Player stats
  if (player) {
    const hpPct = Math.max(0, (player.health / player.maxHealth) * 100);
    hpFill.style.width = `${hpPct}%`;
    hpText.textContent = `${Math.round(player.health)} / ${player.maxHealth}`;

    const staPct = Math.max(0, (player.stamina / player.maxStamina) * 100);
    staFill.style.width = `${staPct}%`;
    staText.textContent = `${Math.round(staPct)}%`;

    // Weapon & Ammo
    const currentWep = WEAPONS[player.weapon as WeaponType];
    hudWeaponIcon.textContent = currentWep.icon;
    hudWeaponName.textContent = currentWep.name;
    hudAmmoCount.textContent = currentWep.isRanged ? `(${player.arrows} pilar)` : '';

    hudBreadCount.textContent = `${player.bread}`;
    hudMedCount.textContent = `${player.medkits}`;

    // Partner Status
    const partner = sim.tributes.find(t => t.id === player.partnerId);
    if (partner) {
      if (partner.alive) {
        partnerHudStatus.style.color = '#10b981';
        partnerHudStatus.textContent = `🤝 Partner: ${partner.name} - ${Math.round(partner.health)} HP`;
      } else {
        partnerHudStatus.style.color = '#ef4444';
        partnerHudStatus.textContent = `💀 Partner: ${partner.name} - FÖLL I STRID`;
      }
    }
  }

  // Killfeed list
  killfeedList.innerHTML = '';
  sim.killfeed.slice(0, 5).forEach((kf) => {
    const item = document.createElement('div');
    item.className = 'killfeed-item';
    item.textContent = kf.text;
    killfeedList.appendChild(item);
  });
}

function handleGameOver(sim: GameSimulation, player?: any) {
  endModal.style.display = 'grid';
  if (player && player.alive) {
    endTitle.textContent = '🏆 SEGRARE AV DE 74:E HUNGERSPELEN!';
    endTitle.style.color = '#ffd700';
    endSubtitle.textContent = `Grattis ${player.name} från Distrikt ${player.districtId}! Du är arenans ensamma överlevare.`;
  } else {
    endTitle.textContent = '💀 DU BLEV ELIMINERAD';
    endTitle.style.color = '#ef4444';
    endSubtitle.textContent = `Vinnare blev ${sim.winnerName || 'en okänd tribut'} från Distrikt ${sim.winnerDistrict || '?'}.`;
  }
}

// Initial UI setup
renderDistrictsUI();

// Spawn ember particles for lobby background
function spawnEmbers() {
  const container = document.getElementById('lobbyEmbers');
  if (!container) return;
  const count = 30;
  for (let i = 0; i < count; i++) {
    const ember = document.createElement('div');
    ember.className = 'ember';
    ember.style.left = `${Math.random() * 100}%`;
    ember.style.bottom = `${-10 + Math.random() * 10}%`;
    ember.style.animationDuration = `${4 + Math.random() * 6}s`;
    ember.style.animationDelay = `${Math.random() * 8}s`;
    ember.style.width = `${2 + Math.random() * 3}px`;
    ember.style.height = ember.style.width;
    container.appendChild(ember);
  }
}
spawnEmbers();
