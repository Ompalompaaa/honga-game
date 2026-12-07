import { DISTRICTS, getDistrict } from './districts.ts';
import { GameSimulation } from './simulation.ts';
import { CanvasRenderer } from './renderer.ts';
import { ArenaMap } from './arena-map.ts';
import { drawLobbyArena } from './lobby-arena.ts';
import { ALLY, GOLD } from './arena-visuals.ts';
import { paintHudIcon } from './game-icons.ts';
import { soundEngine } from './audio.ts';
import { NetworkManager } from './network.ts';
import type { JoinRequest, SyncState } from './network.ts';
import { WEAPONS } from './weapons.ts';
import type { Tribute } from './tribute.ts';
import type { PlayerInput } from './types.ts';

// Setup Canvas and Renderer
const canvas = document.getElementById('gameCanvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const renderer = new CanvasRenderer(ctx);

function handleResize() {
  renderer.resize();
}
window.addEventListener('resize', handleResize);
handleResize();

// DOM Elements
const lobbyScreen = document.getElementById('lobbyScreen')!;
drawLobbyArena(document.getElementById('lobbyArenaDial') as HTMLCanvasElement);
const hudOverlay = document.getElementById('hudOverlay')!;
const endModal = document.getElementById('endModal')!;
const endTitle = document.getElementById('endTitle')!;
const endSubtitle = document.getElementById('endSubtitle')!;
const btnRestart = document.getElementById('btnRestart')!;
const lobbyControls = document.getElementById('lobbyControls') as HTMLDialogElement;
const btnLobbySound = document.getElementById('btnLobbySound')!;
const lobbySoundIcon = document.getElementById('lobbySoundIcon') as HTMLCanvasElement;

const btnModeSolo = document.getElementById('btnModeSolo')!;
const btnModeHost = document.getElementById('btnModeHost')!;
const btnModeJoin = document.getElementById('btnModeJoin')!;
const hostCodeSection = document.getElementById('hostCodeSection')!;
const hostCodeDisplay = document.getElementById('hostCodeDisplay') as HTMLInputElement;
const btnCopyCode = document.getElementById('btnCopyCode') as HTMLButtonElement;
const joinCodeSection = document.getElementById('joinCodeSection')!;
const joinCodeInput = document.getElementById('joinCodeInput') as HTMLInputElement;
const roomStatus = document.getElementById('roomStatus')!;

const districtsGrid = document.getElementById('districtsGrid')!;
const tribRadio0 = document.getElementById('tribRadio0') as HTMLInputElement;
const tribRadio1 = document.getElementById('tribRadio1') as HTMLInputElement;
const tribLabel0 = document.getElementById('tribLabel0')!;
const tribLabel1 = document.getElementById('tribLabel1')!;
const selectedDistrict = document.getElementById('selectedDistrict')!;
const partnerInfo = document.getElementById('partnerInfo')!;
const districtBonus = document.getElementById('districtBonus')!;
const btnStartGame = document.getElementById('btnStartGame') as HTMLButtonElement;
const startGameLabel = document.getElementById('startGameLabel')!;
const btnToggleSound = document.getElementById('btnToggleSound')!;
const soundIcon = document.getElementById('soundIcon') as HTMLCanvasElement;
const btnLeaveGame = document.getElementById('btnLeaveGame')!;
const spectatorStatus = document.getElementById('spectatorStatus')!;
const btnArenaMap = document.getElementById('btnArenaMap')!;
const arenaMap = document.getElementById('arenaMap') as HTMLDialogElement;
const arenaMapCanvas = document.getElementById('arenaMapCanvas') as HTMLCanvasElement;
const mapContext = arenaMapCanvas.getContext('2d')!;
const overview = new ArenaMap();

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
const hudWeaponIcon = document.getElementById('hudWeaponIcon') as HTMLCanvasElement;
const breadIcon = document.getElementById('breadIcon') as HTMLCanvasElement;
const medIcon = document.getElementById('medIcon') as HTMLCanvasElement;
const hudWeaponName = document.getElementById('hudWeaponName')!;
const hudAmmoCount = document.getElementById('hudAmmoCount')!;
const hudBreadCount = document.getElementById('hudBreadCount')!;
const hudMedCount = document.getElementById('hudMedCount')!;

paintHudIcon(breadIcon, 'bread', GOLD);
paintHudIcon(medIcon, 'medkit', ALLY);

// Game State
type GameMode = 'solo' | 'host' | 'join';
let currentMode: GameMode = 'solo';
let selectedDistrictId = 12; // Katniss & Peeta default
let selectedTributeIndex = 1; // Katniss (index 1)
let simulation: GameSimulation | null = null;
const network = new NetworkManager();
let isGameRunning = false;
let hostReady = false;
let connecting = false;
let joinSelection: JoinRequest | null = null;
const clientSlots = new Map<string, JoinRequest>();
const remoteInputs = new Map<string, { input: PlayerInput; receivedAt: number }>();
let remoteProjectiles: SyncState['projectiles'] = [];
let lastKillfeedId: string | undefined;
let lastTime = 0;
let lastNetworkTick = -Infinity;
let frameId = 0;

// Input tracking
const keys = new Set<string>();
let mouseX = window.innerWidth / 2;
let mouseY = window.innerHeight / 2;
let isMouseDown = false;
let wantAttack = false;
let wantEatBread = false;
let wantUseMed = false;

window.addEventListener('keydown', (e) => {
  if (!isGameRunning || simulation?.gameOver || e.altKey || e.ctrlKey || e.metaKey) return;
  const key = e.key.toLowerCase();
  if (key === 'm') {
    if (!e.repeat) setMapOpen(!arenaMap.open);
    return;
  }
  if (arenaMap.open) return;
  keys.add(key);
  if (key.startsWith('arrow')) e.preventDefault();
  if (!e.repeat && key === 'q') wantEatBread = true;
  if (!e.repeat && key === 'f') wantUseMed = true;
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.key.toLowerCase());
});

window.addEventListener('mousemove', (e) => {
  mouseX = e.clientX;
  mouseY = e.clientY;
});

canvas.addEventListener('mousedown', (e) => {
  if (isGameRunning && !simulation?.gameOver && !arenaMap.open && e.button === 0) {
    isMouseDown = true;
    wantAttack = true;
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) {
    isMouseDown = false;
  }
});

function clearInput() {
  keys.clear();
  isMouseDown = false;
  wantAttack = wantEatBread = wantUseMed = false;
}

function setMapOpen(open: boolean) {
  if (open === arenaMap.open) return;
  clearInput();
  if (open) arenaMap.showModal();
  else {
    arenaMap.close();
    btnArenaMap.focus();
  }
  btnArenaMap.setAttribute('aria-expanded', String(open));
}

btnArenaMap.addEventListener('click', () => setMapOpen(true));
document.getElementById('btnCloseMap')!.addEventListener('click', () => setMapOpen(false));
arenaMap.addEventListener('cancel', (event) => {
  event.preventDefault();
  setMapOpen(false);
});

window.addEventListener('blur', clearInput);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearInput();
});

document.getElementById('btnLobbyControls')!.addEventListener('click', () => lobbyControls.showModal());

function updateSoundButtons() {
  const muted = soundEngine.getMuted();
  const label = muted ? 'Slå på ljud' : 'Stäng av ljud';
  for (const button of [btnToggleSound, btnLobbySound]) {
    button.setAttribute('aria-pressed', String(muted));
    button.setAttribute('aria-label', label);
    button.title = label;
  }
  paintHudIcon(soundIcon, muted ? 'muted' : 'sound', GOLD);
  paintHudIcon(lobbySoundIcon, muted ? 'muted' : 'sound', GOLD);
}

for (const button of [btnToggleSound, btnLobbySound]) {
  button.addEventListener('click', () => {
    soundEngine.toggleMute();
    updateSoundButtons();
  });
}
updateSoundButtons();

// Render Districts in Lobby
function renderDistrictsUI() {
  districtsGrid.innerHTML = '';
  DISTRICTS.forEach((d) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `district-card ${d.id === selectedDistrictId ? 'selected' : ''}`;
    card.setAttribute('aria-pressed', String(d.id === selectedDistrictId));
    card.setAttribute('aria-label', `${d.name}, ${d.industry}`);
    card.style.setProperty('--district-color', d.secondaryColor);
    card.innerHTML = `
      <span class="d-name">${String(d.id).padStart(2, '0')}</span>
      <span class="d-ind">${d.industry}</span>
    `;
    card.addEventListener('click', () => {
      selectedDistrictId = d.id;
      const previouslySelected = districtsGrid.querySelector('.selected');
      previouslySelected?.setAttribute('aria-pressed', 'false');
      previouslySelected?.classList.remove('selected');
      card.setAttribute('aria-pressed', 'true');
      card.classList.add('selected');
      updateTributeSelector();
    });
    districtsGrid.appendChild(card);
  });
  updateTributeSelector();
}

function updateTributeSelector() {
  const d = getDistrict(selectedDistrictId);
  selectedDistrict.textContent = d.name;
  tribLabel0.textContent = `${d.tributes[0].name} (${d.tributes[0].gender})`;
  tribLabel1.textContent = `${d.tributes[1].name} (${d.tributes[1].gender})`;

  const partnerIdx = selectedTributeIndex === 0 ? 1 : 0;
  partnerInfo.textContent = d.tributes[partnerIdx].name;
  districtBonus.textContent = d.bonus.description;
  if (currentMode === 'host' && hostReady) updateHostStatus();
}

tribRadio0.addEventListener('change', () => {
  selectedTributeIndex = 0;
  updateTributeSelector();
});

tribRadio1.addEventListener('change', () => {
  selectedTributeIndex = 1;
  updateTributeSelector();
});

const modeButtons = { solo: btnModeSolo, host: btnModeHost, join: btnModeJoin };
const startLabels = {
  solo: 'Kliv upp på startplattan',
  host: 'Starta matchen',
  join: 'Anslut till rummet'
};

function showRoomStatus(message = '') {
  roomStatus.textContent = message;
  roomStatus.hidden = !message;
}

function sameTribute(a: JoinRequest, b: JoinRequest) {
  return a.districtId === b.districtId && a.tributeIndex === b.tributeIndex;
}

function selectedTribute(): JoinRequest {
  return { districtId: selectedDistrictId, tributeIndex: selectedTributeIndex };
}

function updateHostStatus() {
  const taken = [...clientSlots.values()].some(slot => sameTribute(slot, selectedTribute()));
  btnStartGame.disabled = !hostReady || taken;
  if (taken) {
    showRoomStatus('En gäst har valt den här tributen. Välj en annan tribut för att starta.');
  } else if (hostReady) {
    const guests = clientSlots.size === 1 ? '1 gäst ansluten.' : `${clientSlots.size} gäster anslutna.`;
    showRoomStatus(`${guests} Dela rumskoden och starta när alla är redo.`);
  }
}

function selectMode(mode: GameMode) {
  network.disconnect();
  hostReady = connecting = false;
  joinSelection = null;
  clientSlots.clear();
  remoteInputs.clear();
  currentMode = mode;
  for (const [name, button] of Object.entries(modeButtons)) {
    button.classList.toggle('active', name === mode);
    button.setAttribute('aria-pressed', String(name === mode));
  }
  hostCodeSection.hidden = mode !== 'host';
  joinCodeSection.hidden = mode !== 'join';
  hostCodeDisplay.value = '';
  btnCopyCode.textContent = 'Kopiera';
  btnCopyCode.disabled = true;
  startGameLabel.textContent = startLabels[mode];
  btnStartGame.disabled = mode === 'host';
  districtsGrid.inert = false;
  tribRadio0.disabled = tribRadio1.disabled = joinCodeInput.disabled = false;
  showRoomStatus();

  if (mode === 'host') {
    connecting = true;
    showRoomStatus('Skapar rum…');
    network.initHost((code) => {
      connecting = false;
      hostReady = true;
      hostCodeDisplay.value = code;
      btnCopyCode.disabled = false;
      updateHostStatus();
    }, (message) => {
      connecting = hostReady = false;
      btnCopyCode.disabled = true;
      hostCodeDisplay.value = '';
      clientSlots.clear();
      remoteInputs.clear();
      for (const tribute of simulation?.tributes ?? []) tribute.isPeerPlayer = false;
      updateHostStatus();
      showRoomStatus(`Kunde inte hålla rummet öppet. ${message} Välj Skapa rum för att försöka igen.`);
    });
  }
}

for (const [name, button] of Object.entries(modeButtons)) {
  const mode = name as GameMode;
  button.addEventListener('click', () => {
    if (currentMode !== mode || (mode === 'host' && !hostReady && !connecting)) selectMode(mode);
  });
}

btnCopyCode.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(hostCodeDisplay.value);
    btnCopyCode.textContent = 'Kopierad!';
  } catch {
    hostCodeDisplay.select();
    showRoomStatus('Rumskoden är markerad. Kopiera den med tangentbordet.');
  }
});

function lockJoinSelection(locked: boolean) {
  btnStartGame.disabled = joinCodeInput.disabled = tribRadio0.disabled = tribRadio1.disabled = locked;
  districtsGrid.inert = locked;
}

network.onClientJoining = (peerId, request) => {
  if (simulation) return 'Matchen har redan startat.';
  if (sameTribute(request, selectedTribute()) || [...clientSlots.values()].some(slot => sameTribute(request, slot))) {
    return 'Tributen är upptagen. Välj en annan och försök igen.';
  }
  clientSlots.set(peerId, request);
  updateHostStatus();
};

network.onClientLeft = (peerId) => {
  const slot = clientSlots.get(peerId);
  clientSlots.delete(peerId);
  remoteInputs.delete(peerId);
  const tribute = slot && simulation?.tributes.find(t => sameTribute(t, slot));
  if (tribute) tribute.isPeerPlayer = false;
  if (!simulation) updateHostStatus();
};

network.onClientInput = (peerId, input) => {
  if (!isGameRunning || simulation?.gameOver) return;
  const previous = remoteInputs.get(peerId)?.input;
  remoteInputs.set(peerId, {
    input: {
      ...input,
      attack: input.attack || !!previous?.attack,
      eatBread: input.eatBread || !!previous?.eatBread,
      useMed: input.useMed || !!previous?.useMed
    },
    receivedAt: performance.now()
  });
};

network.onStart = ({ seed, state }) => {
  if (currentMode !== 'join' || !joinSelection || simulation) return;
  simulation = new GameSimulation(seed);
  simulation.setPlayerDistrict(joinSelection.districtId, joinSelection.tributeIndex);
  applySnapshot(state);
  beginMatch();
};

network.onStateSync = applySnapshot;

btnStartGame.addEventListener('click', () => {
  soundEngine.unlock();
  if (currentMode === 'join') {
    const code = joinCodeInput.value.trim().toLowerCase();
    if (!code) {
      showRoomStatus('Fyll i värdens rumskod.');
      joinCodeInput.focus();
      return;
    }
    joinSelection = selectedTribute();
    lockJoinSelection(true);
    showRoomStatus('Ansluter till rummet…');
    network.initClient(code, joinSelection, () => {
      showRoomStatus('Du är ansluten. Väntar på att värden startar matchen.');
    }, (message) => {
      if (simulation?.gameOver) return;
      if (simulation) returnToLobby('join');
      joinSelection = null;
      lockJoinSelection(false);
      showRoomStatus(message);
    });
    return;
  }

  const seed = Math.floor(Math.random() * 2 ** 32);
  const selection = selectedTribute();
  simulation = new GameSimulation(seed);
  simulation.setPlayerDistrict(selection.districtId, selection.tributeIndex);
  if (currentMode === 'host') {
    for (const slot of clientSlots.values()) {
      const tribute = simulation.tributes.find(t => sameTribute(t, slot));
      if (tribute) tribute.isPeerPlayer = true;
    }
    network.startMatch(seed, simulation);
  }
  beginMatch();
});

joinCodeInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') btnStartGame.click();
});

function beginMatch() {
  if (!simulation) return;
  const player = simulation.getPlayerTribute();
  if (player) renderer.updateCamera(player.x, player.y, 1);
  clearInput();
  lobbyScreen.style.display = 'none';
  hudOverlay.style.display = 'flex';
  endModal.style.display = 'none';
  spectatorStatus.hidden = true;
  killfeedList.replaceChildren();
  lastKillfeedId = undefined;
  isGameRunning = true;
  lastTime = performance.now();
  lastNetworkTick = -Infinity;
  frameId = requestAnimationFrame(gameLoop);
}

function returnToLobby(mode: GameMode = 'solo') {
  setMapOpen(false);
  isGameRunning = false;
  cancelAnimationFrame(frameId);
  simulation = null;
  remoteProjectiles = [];
  clearInput();
  endModal.style.display = 'none';
  hudOverlay.style.display = 'none';
  lobbyScreen.style.display = 'flex';
  selectMode(mode);
  modeButtons[mode].focus();
}

btnRestart.addEventListener('click', () => returnToLobby());
btnLeaveGame.addEventListener('click', () => returnToLobby());

function getPlayerInput(player: Tribute): PlayerInput {
  const mouseWorldX = mouseX - renderer.width / 2 + renderer.cameraX;
  const mouseWorldY = mouseY - renderer.height / 2 + renderer.cameraY;
  return {
    moveX: Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft')),
    moveY: Number(keys.has('s') || keys.has('arrowdown')) - Number(keys.has('w') || keys.has('arrowup')),
    sprint: keys.has('shift'),
    angle: arenaMap.open ? player.angle : Math.atan2(mouseWorldY - player.y, mouseWorldX - player.x),
    attack: wantAttack || isMouseDown,
    eatBread: wantEatBread,
    useMed: wantUseMed
  };
}

function applySnapshot(state: SyncState) {
  const sim = simulation;
  if (!sim || state.gameTime < sim.gameTime) return;
  const previousSecond = Math.ceil(sim.countdown);
  const second = Math.ceil(state.countdown);
  if (second < previousSecond) {
    if (second === 0) soundEngine.playGong();
    else soundEngine.playCountdownBeep(second <= 3);
  }
  const knownDeaths = new Set(sim.killfeed.map(entry => entry.id));
  for (const entry of state.killfeed) {
    if (entry.isCannon && !knownDeaths.has(entry.id)) soundEngine.playCannon();
  }
  for (const pedestal of sim.arena.pedestals) {
    const exploded = state.explodedPedestals.includes(pedestal.index);
    if (exploded && !pedestal.exploded) {
      soundEngine.playMineExplosion();
      sim.createExplosion(pedestal.x, pedestal.y);
    }
    pedestal.exploded = exploded;
    pedestal.hasMine = state.countdown > 0 && !exploded;
  }
  for (const [index, tribute] of sim.tributes.entries()) {
    const remote = state.tributes[index];
    if (remote?.id !== tribute.id) continue;
    if (tribute.isPlayer && remote.health < tribute.health) soundEngine.playHit();
    if (tribute.isPlayer && remote.weapon === 'bow' && remote.arrows < tribute.arrows) soundEngine.playArrowShoot();
    Object.assign(tribute, remote);
  }
  sim.countdown = state.countdown;
  sim.gameTime = state.gameTime;
  sim.gameOver = state.gameOver;
  sim.winnerName = state.winnerName;
  sim.winnerDistrict = state.winnerDistrict;
  sim.killfeed = state.killfeed;
  sim.items = state.items;
  sim.floatingTexts = state.floatingTexts;
  remoteProjectiles = state.projectiles;
}

function gameLoop(now: number) {
  const sim = simulation;
  if (!isGameRunning || !sim) return;
  const dt = Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;
  const networkTick = now - lastNetworkTick >= 50;
  if (networkTick) lastNetworkTick = now;
  const player = sim.getPlayerTribute();
  const cameraTarget = player?.alive ? player :
    sim.tributes.find(t => t.alive && t.id === player?.partnerId) ?? sim.tributes.find(t => t.alive);
  if (cameraTarget) renderer.updateCamera(cameraTarget.x, cameraTarget.y, dt);

  if (player?.alive && !sim.gameOver && (currentMode !== 'join' || networkTick)) {
    const input = getPlayerInput(player);
    if (currentMode === 'join') network.sendInput(input);
    else sim.applyInput(player, input, dt);
    wantAttack = wantEatBread = wantUseMed = false;
  }

  if (currentMode !== 'join') {
    for (const [peerId, slot] of clientSlots) {
      const tribute = sim.tributes.find(t => sameTribute(t, slot));
      const remote = remoteInputs.get(peerId);
      if (!tribute) continue;
      if (remote && now - remote.receivedAt < 400) {
        sim.applyInput(tribute, remote.input, dt);
        remote.input.eatBread = remote.input.useMed = false;
      } else {
        tribute.updateStamina(dt, false);
        tribute.applyMovement(0, 0, dt, sim.arena);
      }
    }
    sim.update(dt);
    if (currentMode === 'host' && (networkTick || sim.gameOver)) network.broadcastSync(sim);
  } else {
    sim.updateParticles(dt);
  }

  renderer.render(sim.arena, sim.tributes, sim.items,
    currentMode === 'join' ? remoteProjectiles : sim.projectiles,
    sim.particles, sim.floatingTexts, player?.id);
  if (arenaMap.open) drawOverview(sim, player);
  updateHUD(sim, player);
  if (sim.gameOver) {
    setMapOpen(false);
    handleGameOver(sim, player);
    return;
  }
  frameId = requestAnimationFrame(gameLoop);
}

function drawOverview(sim: GameSimulation, player?: Tribute) {
  const size = arenaMapCanvas.clientWidth;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const pixels = Math.round(size * dpr);
  if (arenaMapCanvas.width !== pixels || arenaMapCanvas.height !== pixels) {
    arenaMapCanvas.width = arenaMapCanvas.height = pixels;
  }
  mapContext.setTransform(dpr, 0, 0, dpr, 0, 0);
  mapContext.clearRect(0, 0, size, size);
  overview.draw(mapContext, sim.arena, size / 2, size / 2, size / 2 - 19, sim.tributes, sim.items, player, true);
}

function updateHUD(sim: GameSimulation, player?: Tribute) {
  // Alive count
  const aliveTributes = sim.tributes.filter(t => t.alive).length;
  aliveCounter.textContent = `${aliveTributes} / ${sim.tributes.length}`;
  spectatorStatus.hidden = !player || player.alive || sim.gameOver;

  // Countdown Overlay
  countdownBox.hidden = sim.countdown <= 0;
  if (!countdownBox.hidden) {
    const second = Math.ceil(sim.countdown);
    countdownBox.classList.toggle('is-urgent', second <= 3);
    countdownNum.textContent = String(second);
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
    const currentWep = WEAPONS[player.weapon];
    paintHudIcon(hudWeaponIcon, player.weapon, GOLD);
    hudWeaponName.textContent = currentWep.name;
    hudAmmoCount.textContent = currentWep.isRanged ?
      (player.arrows > 0 ? `${player.arrows} pilar` : '0 pilar · bara händer') : '';

    hudBreadCount.textContent = `${player.bread}`;
    hudMedCount.textContent = `${player.medkits}`;

    // Partner Status
    const partner = sim.tributes.find(t => t.id === player.partnerId);
    if (partner) {
      partnerHudStatus.classList.toggle('is-eliminated', !partner.alive);
      const status = partner.alive ? `${Math.round(partner.health)} HP` : 'Föll i strid';
      partnerHudStatus.textContent = `Partner · ${partner.name} · ${status}`;
    }
  }

  // Killfeed list
  if (lastKillfeedId !== sim.killfeed[0]?.id) {
    lastKillfeedId = sim.killfeed[0]?.id;
    killfeedList.replaceChildren(...sim.killfeed.slice(0, 5).map(entry => {
      const item = document.createElement('div');
      item.className = 'killfeed-item';
      item.textContent = entry.text;
      return item;
    }));
  }
}

function handleGameOver(sim: GameSimulation, player?: Tribute) {
  endModal.style.display = 'grid';
  endModal.classList.toggle('is-eliminated', Boolean(sim.winnerDistrict && !player?.alive));
  const winners = sim.tributes.filter(t => t.alive);
  if (!sim.winnerDistrict) {
    endTitle.textContent = 'MATCHEN ÄR SLUT';
    endSubtitle.textContent = 'Ingen tribut överlevde arenan.';
  } else if (player?.alive) {
    endTitle.textContent = winners.length > 1 ? 'NI VANN HUNGERSPELEN!' : 'DU VANN HUNGERSPELEN!';
    endSubtitle.textContent = `${sim.winnerName} från Distrikt ${sim.winnerDistrict} överlevde arenan.`;
  } else {
    endTitle.textContent = 'DU BLEV ELIMINERAD';
    endSubtitle.textContent = `Vinnare blev ${sim.winnerName} från Distrikt ${sim.winnerDistrict}.`;
  }
  btnRestart.focus();
}

// Initial UI setup
renderDistrictsUI();
