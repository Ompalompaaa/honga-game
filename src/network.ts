import { Peer, DataConnection } from 'peerjs';
import { Tribute } from './tribute.ts';
import { GameSimulation } from './simulation.ts';

export interface PlayerInputPacket {
  type: 'INPUT';
  moveX: number;
  moveY: number;
  sprint: boolean;
  angle: number;
  attack: boolean;
  useMed: boolean;
  eatBread: boolean;
}

export interface JoinRequestPacket {
  type: 'JOIN_REQ';
  name: string;
  districtId: number;
  tributeIndex: number;
}

export interface SyncStatePacket {
  type: 'SYNC';
  countdown: number;
  gameTime: number;
  gameOver: boolean;
  winnerName: string | null;
  winnerDistrict: number | null;
  tributes: {
    id: string;
    x: number;
    y: number;
    angle: number;
    health: number;
    stamina: number;
    weapon: string;
    arrows: number;
    medkits: number;
    bread: number;
    alive: boolean;
    isSprinting: boolean;
    swingProgress: number;
    isStealthed: boolean;
  }[];
  items: {
    id: string;
    x: number;
    y: number;
    type: string;
    weaponType?: string;
    name: string;
    quantity: number;
    radius: number;
  }[];
  projectiles: {
    id: string;
    x: number;
    y: number;
    radius: number;
    color: string;
  }[];
  killfeed: {
    id: string;
    text: string;
    victimName: string;
    victimDistrict: number;
    isCannon: boolean;
    timestamp: number;
  }[];
}

export type NetworkPacket = PlayerInputPacket | JoinRequestPacket | SyncStatePacket;

export class NetworkManager {
  public peer: Peer | null = null;
  public connections: Map<string, DataConnection> = new Map();
  public hostConn: DataConnection | null = null;

  public isHost: boolean = false;
  public isConnected: boolean = false;
  public roomCode: string = '';

  public onPeerOpen?: (id: string) => void;
  public onClientJoined?: (conn: DataConnection, req: JoinRequestPacket) => void;
  public onStateSync?: (packet: SyncStatePacket) => void;
  public onClientInput?: (peerId: string, input: PlayerInputPacket) => void;

  public initHost(onReady: (code: string) => void) {
    this.isHost = true;
    // Generate clean 5-letter room code or let PeerJS assign an ID
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const customId = `panem-${randomSuffix}`;

    this.peer = new Peer(customId);

    this.peer.on('open', (id) => {
      this.roomCode = id;
      this.isConnected = true;
      onReady(id);
      if (this.onPeerOpen) this.onPeerOpen(id);
    });

    this.peer.on('connection', (conn) => {
      conn.on('open', () => {
        this.connections.set(conn.peer, conn);
      });

      conn.on('data', (data) => {
        const packet = data as NetworkPacket;
        if (packet.type === 'JOIN_REQ') {
          if (this.onClientJoined) this.onClientJoined(conn, packet);
        } else if (packet.type === 'INPUT') {
          if (this.onClientInput) this.onClientInput(conn.peer, packet);
        }
      });

      conn.on('close', () => {
        this.connections.delete(conn.peer);
      });
    });

    this.peer.on('error', (err) => {
      console.warn('PeerJS Host Error:', err);
    });
  }

  public initClient(hostCode: string, joinReq: JoinRequestPacket, onConnected: () => void, onError: (err: any) => void) {
    this.isHost = false;
    this.peer = new Peer();

    this.peer.on('open', (_id) => {
      const conn = this.peer!.connect(hostCode);
      this.hostConn = conn;

      conn.on('open', () => {
        this.isConnected = true;
        conn.send(joinReq);
        onConnected();
      });

      conn.on('data', (data) => {
        const packet = data as NetworkPacket;
        if (packet.type === 'SYNC') {
          if (this.onStateSync) this.onStateSync(packet);
        }
      });

      conn.on('error', (err) => {
        onError(err);
      });

      conn.on('close', () => {
        this.isConnected = false;
      });
    });

    this.peer.on('error', (err) => {
      onError(err);
    });
  }

  public sendInputToHost(input: PlayerInputPacket) {
    if (this.hostConn && this.hostConn.open) {
      this.hostConn.send(input);
    }
  }

  public broadcastSync(sim: GameSimulation) {
    if (!this.isHost || this.connections.size === 0) return;

    const packet: SyncStatePacket = {
      type: 'SYNC',
      countdown: sim.countdown,
      gameTime: sim.gameTime,
      gameOver: sim.gameOver,
      winnerName: sim.winnerName,
      winnerDistrict: sim.winnerDistrict,
      tributes: sim.tributes.map(t => ({
        id: t.id,
        x: t.x,
        y: t.y,
        angle: t.angle,
        health: t.health,
        stamina: t.stamina,
        weapon: t.weapon,
        arrows: t.arrows,
        medkits: t.medkits,
        bread: t.bread,
        alive: t.alive,
        isSprinting: t.isSprinting,
        swingProgress: t.swingProgress,
        isStealthed: t.isStealthed
      })),
      items: sim.items.map(it => ({
        id: it.id,
        x: it.x,
        y: it.y,
        type: it.type,
        weaponType: it.weaponType,
        name: it.name,
        quantity: it.quantity,
        radius: it.radius
      })),
      projectiles: sim.projectiles.map(p => ({
        id: p.id,
        x: p.x,
        y: p.y,
        radius: p.radius,
        color: p.color
      })),
      killfeed: sim.killfeed
    };

    for (const [_peerId, conn] of this.connections) {
      if (conn.open) {
        conn.send(packet);
      }
    }
  }

  public disconnect() {
    if (this.peer) {
      this.peer.destroy();
      this.peer = null;
    }
    this.connections.clear();
    this.hostConn = null;
    this.isConnected = false;
  }
}
