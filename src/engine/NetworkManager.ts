import { joinRoom, selfId } from 'trystero/nostr';
import type { ActionSender, Room } from 'trystero';
import { ChatMessage, RemotePlayerPacket, WeaponId } from '../types/game';

export interface NetworkShotEvent {
  shooterId: string;
  shooterName: string;
  origin: [number, number, number];
  dir: [number, number, number];
  weapon: WeaponId;
  hitPlayerId?: string;
  damage?: number;
}

export interface NetworkCallbacks {
  onRemoteState: (packet: RemotePlayerPacket) => void;
  onRemoteLeave: (playerId: string) => void;
  onRemoteShot: (shot: NetworkShotEvent) => void;
  onChat: (msg: ChatMessage) => void;
  onSystemEvent: (text: string) => void;
}

type JsonMap = { [key: string]: string | number | boolean | null | number[] };

export class NetworkManager {
  public readonly localId: string;
  public roomCode = 'VICE-GLOBAL';

  private room: Room | null = null;
  private sendStateRtc: ActionSender<JsonMap> | null = null;
  private sendShotRtc: ActionSender<JsonMap> | null = null;
  private sendChatRtc: ActionSender<JsonMap> | null = null;
  private peerToPlayerId = new Map<string, string>();

  private bc: BroadcastChannel | null = null;
  private callbacks: NetworkCallbacks;

  constructor(callbacks: NetworkCallbacks) {
    this.localId = `${selfId || Math.random().toString(36).slice(2, 8)}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    this.callbacks = callbacks;
  }

  public connect(roomCode: string) {
    this.disconnect();
    this.roomCode = (roomCode || 'VICE-GLOBAL').trim().toUpperCase();

    // 1. Local Multi-Tab Instant Sync via BroadcastChannel
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.bc = new BroadcastChannel(`leonida-vi-room-${this.roomCode}`);
        this.bc.onmessage = (ev) => {
          const msg = ev.data;
          if (!msg || msg.senderId === this.localId) return;
          if (msg.type === 'state') {
            this.callbacks.onRemoteState(msg.payload as RemotePlayerPacket);
          } else if (msg.type === 'shot') {
            this.callbacks.onRemoteShot(msg.payload as NetworkShotEvent);
          } else if (msg.type === 'chat') {
            this.callbacks.onChat(msg.payload as ChatMessage);
          } else if (msg.type === 'leave') {
            this.callbacks.onRemoteLeave(msg.senderId);
          }
        };
      } catch {
        // Ignore if blocked
      }
    }

    // 2. Global Serverless WebRTC P2P Mesh via Trystero Nostr Signaling
    try {
      this.room = joinRoom(
        {
          appId: 'leonida-vi-vice-online-2026',
          relayRedundancy: 3,
        },
        this.roomCode
      );

      const [sendState, getState] = this.room.makeAction<JsonMap>('pstate');
      const [sendShot, getShot] = this.room.makeAction<JsonMap>('pshot');
      const [sendChat, getChat] = this.room.makeAction<JsonMap>('pchat');

      this.sendStateRtc = sendState;
      this.sendShotRtc = sendShot;
      this.sendChatRtc = sendChat;

      getState((data, peerId) => {
        const pkt = data as unknown as RemotePlayerPacket;
        if (!pkt || pkt.id === this.localId) return;
        const isFirst = !this.peerToPlayerId.has(peerId);
        this.peerToPlayerId.set(peerId, pkt.id);
        if (isFirst) {
          this.callbacks.onSystemEvent(`${pkt.name} joined Leonida (${this.roomCode})`);
        }
        this.callbacks.onRemoteState(pkt);
      });

      getShot((data) => {
        const shot = data as unknown as NetworkShotEvent;
        if (!shot || shot.shooterId === this.localId) return;
        this.callbacks.onRemoteShot(shot);
      });

      getChat((data) => {
        const chat = data as unknown as ChatMessage;
        if (!chat) return;
        this.callbacks.onChat(chat);
      });

      this.room.onPeerLeave((peerId) => {
        const pid = this.peerToPlayerId.get(peerId);
        if (pid) {
          this.peerToPlayerId.delete(peerId);
          this.callbacks.onRemoteLeave(pid);
        }
      });
    } catch {
      // Offline / sandboxed mode still runs seamlessly with BroadcastChannel + AI NPCs
    }
  }

  public broadcastState(packet: RemotePlayerPacket) {
    if (this.bc) {
      try {
        this.bc.postMessage({ type: 'state', senderId: this.localId, payload: packet });
      } catch {}
    }
    if (this.sendStateRtc) {
      this.sendStateRtc(packet as unknown as JsonMap).catch(() => {});
    }
  }

  public broadcastShot(shot: NetworkShotEvent) {
    if (this.bc) {
      try {
        this.bc.postMessage({ type: 'shot', senderId: this.localId, payload: shot });
      } catch {}
    }
    if (this.sendShotRtc) {
      this.sendShotRtc(shot as unknown as JsonMap).catch(() => {});
    }
  }

  public broadcastChat(msg: ChatMessage) {
    if (this.bc) {
      try {
        this.bc.postMessage({ type: 'chat', senderId: this.localId, payload: msg });
      } catch {}
    }
    if (this.sendChatRtc) {
      this.sendChatRtc(msg as unknown as JsonMap).catch(() => {});
    }
  }

  public disconnect() {
    if (this.bc) {
      try {
        this.bc.postMessage({ type: 'leave', senderId: this.localId });
        this.bc.close();
      } catch {}
      this.bc = null;
    }
    if (this.room) {
      try {
        this.room.leave();
      } catch {}
      this.room = null;
    }
    this.sendStateRtc = null;
    this.sendShotRtc = null;
    this.sendChatRtc = null;
    this.peerToPlayerId.clear();
  }
}
