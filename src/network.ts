import { Peer } from 'peerjs';
import type { DataConnection } from 'peerjs';
import type { GameSimulation } from './simulation.ts';
import type { Tribute } from './tribute.ts';
import type { FloatingText, Item, KillfeedEntry, PlayerInput, Projectile } from './types.ts';

export interface JoinRequest {
  districtId: number;
  tributeIndex: number;
}

export interface StartPacket {
  type: 'START';
  seed: number;
  state: SyncState;
}

export interface SyncState {
  countdown: number;
  gameTime: number;
  gameOver: boolean;
  winnerName: string | null;
  winnerDistrict: number | null;
  explodedPedestals: number[];
  tributes: Pick<Tribute, 'id' | 'x' | 'y' | 'angle' | 'health' | 'stamina' | 'weapon' | 'arrows' |
    'medkits' | 'bread' | 'alive' | 'isSprinting' | 'swingProgress' | 'attackWindup' | 'isStealthed'>[];
  items: Item[];
  projectiles: Pick<Projectile, 'x' | 'y' | 'vx' | 'vy'>[];
  floatingTexts: FloatingText[];
  killfeed: KillfeedEntry[];
}

function isJoinRequest(data: Record<string, unknown>): data is Record<string, unknown> & JoinRequest {
  const { districtId, tributeIndex } = data;
  return typeof districtId === 'number' && Number.isInteger(districtId) && districtId >= 1 && districtId <= 12 &&
    (tributeIndex === 0 || tributeIndex === 1);
}

function isPlayerInput(data: Record<string, unknown>): data is Record<string, unknown> & PlayerInput {
  const { moveX, moveY, angle, sprint, attack, eatBread, useMed } = data;
  return [moveX, moveY].every(axis => axis === -1 || axis === 0 || axis === 1) &&
    typeof angle === 'number' && Math.abs(angle) <= Math.PI &&
    [sprint, attack, eatBread, useMed].every(flag => typeof flag === 'boolean');
}

function snapshot(sim: GameSimulation): SyncState {
  return {
    countdown: sim.countdown,
    gameTime: sim.gameTime,
    gameOver: sim.gameOver,
    winnerName: sim.winnerName,
    winnerDistrict: sim.winnerDistrict,
    explodedPedestals: sim.arena.pedestals.filter(p => p.exploded).map(p => p.index),
    tributes: sim.tributes.map(t => ({
      id: t.id, x: t.x, y: t.y, angle: t.angle, health: t.health, stamina: t.stamina,
      weapon: t.weapon, arrows: t.arrows, medkits: t.medkits, bread: t.bread, alive: t.alive,
      isSprinting: t.isSprinting, swingProgress: t.swingProgress, isStealthed: t.isStealthed,
      attackWindup: t.attackWindup && { ...t.attackWindup }
    })),
    items: sim.items,
    projectiles: sim.projectiles.map(({ x, y, vx, vy }) => ({ x, y, vx, vy })),
    floatingTexts: sim.floatingTexts,
    killfeed: sim.killfeed
  };
}

export class NetworkManager {
  private peer: Peer | null = null;
  private connections = new Map<string, DataConnection>();
  private hostConn: DataConnection | null = null;
  private connectionTimeout?: ReturnType<typeof setTimeout>;

  public onClientJoining?: (peerId: string, request: JoinRequest) => string | undefined;
  public onClientLeft?: (peerId: string) => void;
  public onClientInput?: (peerId: string, input: PlayerInput) => void;
  public onStart?: (packet: StartPacket) => void;
  public onStateSync?: (state: SyncState) => void;

  public initHost(onReady: (code: string) => void, onError: (message: string) => void) {
    this.disconnect();
    const roomCode = `panem-${Math.floor(1000 + Math.random() * 9000)}`;
    const peer = this.peer = new Peer(roomCode);
    const fail = this.watchConnection(peer, onError);

    peer.on('open', (id) => {
      if (this.peer !== peer) return;
      clearTimeout(this.connectionTimeout);
      onReady(id);
    });

    peer.on('connection', (conn) => {
      if (this.peer !== peer) return;
      conn.on('data', (data) => {
        if (this.peer !== peer || !data || typeof data !== 'object') return;
        const packet = data as Record<string, unknown>;
        const accepted = this.connections.get(conn.peer);
        if (packet.type === 'JOIN_REQ' && !accepted && isJoinRequest(packet) && this.onClientJoining) {
          const reason = this.onClientJoining(conn.peer, packet);
          if (reason) {
            conn.send({ type: 'REJECT', reason });
          } else {
            this.connections.set(conn.peer, conn);
            conn.send({ type: 'JOINED' });
          }
        } else if (packet.type === 'INPUT' && accepted === conn && isPlayerInput(packet)) {
          this.onClientInput?.(conn.peer, packet);
        }
      });
      const remove = () => {
        if (this.peer !== peer || this.connections.get(conn.peer) !== conn) return;
        this.connections.delete(conn.peer);
        this.onClientLeft?.(conn.peer);
      };
      conn.on('close', remove);
      conn.on('error', remove);
    });
    peer.on('error', (error) => {
      if (error.type === 'peer-unavailable') return;
      fail(error.message);
    });
  }

  public initClient(hostCode: string, request: JoinRequest, onJoined: () => void, onError: (message: string) => void) {
    this.disconnect();
    const peer = this.peer = new Peer();
    const fail = this.watchConnection(peer, onError);
    let joined = false;
    peer.on('open', () => {
      if (this.peer !== peer) return;
      const conn = this.hostConn = peer.connect(hostCode, { reliable: true });
      conn.on('open', () => {
        if (this.peer === peer) conn.send({ type: 'JOIN_REQ', ...request });
      });
      conn.on('data', (data) => {
        if (this.peer !== peer || !data || typeof data !== 'object') return;
        const packet = data as { type?: string; reason?: string; state?: SyncState };
        if (packet.type === 'REJECT') {
          fail(packet.reason || 'Värden nekade anslutningen.');
        } else if (packet.type === 'JOINED' && !joined) {
          joined = true;
          clearTimeout(this.connectionTimeout);
          onJoined();
        } else if (packet.type === 'START' && joined && packet.state) {
          this.onStart?.(data as StartPacket);
        } else if (packet.type === 'SYNC' && joined && packet.state) {
          this.onStateSync?.(packet.state);
        }
      });
      conn.on('error', (error) => fail(error.message));
      conn.on('close', () => fail('Anslutningen till värden bröts.'));
    });
    peer.on('error', (error) => fail(error.type === 'peer-unavailable' ? 'Rummet hittades inte.' : error.message));
  }

  private watchConnection(peer: Peer, onError: (message: string) => void) {
    const fail = (message: string) => {
      if (this.peer !== peer) return;
      this.disconnect();
      onError(message);
    };
    this.connectionTimeout = setTimeout(() => fail('Anslutningen tog för lång tid.'), 12_000);
    peer.on('disconnected', () => fail('Anslutningen till rumstjänsten bröts.'));
    return fail;
  }

  public sendInput(input: PlayerInput) {
    if (this.hostConn?.open) this.hostConn.send({ type: 'INPUT', ...input });
  }

  public startMatch(seed: number, sim: GameSimulation) {
    this.broadcast({ type: 'START', seed, state: snapshot(sim) });
  }

  public broadcastSync(sim: GameSimulation) {
    if (this.connections.size > 0) this.broadcast({ type: 'SYNC', state: snapshot(sim) });
  }

  private broadcast(packet: StartPacket | { type: 'SYNC'; state: SyncState }) {
    for (const conn of this.connections.values()) {
      if (conn.open) conn.send(packet);
    }
  }

  public disconnect() {
    clearTimeout(this.connectionTimeout);
    const peer = this.peer;
    this.peer = null;
    this.connections.clear();
    this.hostConn = null;
    peer?.destroy();
  }
}
