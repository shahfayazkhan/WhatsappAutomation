import { Injectable, OnModuleInit, OnModuleDestroy, Logger, InternalServerErrorException } from '@nestjs/common';
import { EventEmitter } from 'events';
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  WASocket,
  ConnectionState,
} from '@whiskeysockets/baileys';
import * as path from 'path';
import * as fs from 'fs';
import pino from 'pino';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class WhatsappService extends EventEmitter implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WhatsappService.name);
  private clients = new Map<string, WASocket>();
  private sessionStatuses = new Map<string, string>();
  private qrCodes = new Map<string, string>();

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async onModuleInit() {
    // Ensure sessions directory exists
    const sessionsDir = path.join(process.cwd(), 'data', 'sessions');
    if (!fs.existsSync(sessionsDir)) {
      fs.mkdirSync(sessionsDir, { recursive: true });
    }

    // Auto-restore previously active sessions on startup
    await this.restoreSessions();
  }

  async onModuleDestroy() {
    // Close all open socket connections
    for (const [sessionId, client] of this.clients.entries()) {
      try {
        client.ev.removeAllListeners('connection.update');
        client.ev.removeAllListeners('creds.update');
        client.ev.removeAllListeners('messages.upsert');
        client.end(undefined);
        this.logger.log(`Closed connection for session: ${sessionId}`);
      } catch (err) {
        this.logger.error(`Error closing connection for ${sessionId}:`, err);
      }
    }
  }

  private async restoreSessions() {
    try {
      const activeSessions = await this.prisma.session.findMany({
        where: {
          status: { in: ['CONNECTED', 'CONNECTING', 'SCAN_QR'] },
        },
      });

      this.logger.log(`Found ${activeSessions.length} active sessions to restore...`);
      for (const session of activeSessions) {
        this.logger.log(`Restoring session: ${session.id}`);
        // Run in background without blocking application startup
        this.initSession(session.id).catch((err) => {
          this.logger.error(`Failed to restore session ${session.id}:`, err);
        });
      }
    } catch (err) {
      this.logger.error('Error restoring sessions:', err);
    }
  }

  async startSession(sessionId: string, sessionName?: string) {
    // Check if session is already running
    if (this.clients.has(sessionId)) {
      const status = this.sessionStatuses.get(sessionId) || 'DISCONNECTED';
      if (status === 'CONNECTED') {
        return { status, message: 'Session is already connected.' };
      }
    }

    // Insert or update session in DB
    await this.prisma.session.upsert({
      where: { id: sessionId },
      update: { status: 'CONNECTING', name: sessionName },
      create: { id: sessionId, status: 'CONNECTING', name: sessionName },
    });

    // Initialize session in background
    this.initSession(sessionId).catch((err) => {
      this.logger.error(`Error starting session ${sessionId}:`, err);
    });

    return { status: 'CONNECTING', message: 'Session initialization started.' };
  }

  async stopSession(sessionId: string) {
    const client = this.clients.get(sessionId);
    if (!client) {
      await this.prisma.session.updateMany({
        where: { id: sessionId },
        data: { status: 'DISCONNECTED' },
      });
      return { status: 'DISCONNECTED', message: 'Session is not running.' };
    }

    try {
      client.ev.removeAllListeners('connection.update');
      client.ev.removeAllListeners('creds.update');
      client.ev.removeAllListeners('messages.upsert');
      client.end(undefined);
    } catch (e) {
      this.logger.error(`Error ending connection for stopSession ${sessionId}:`, e);
    }

    this.clients.delete(sessionId);
    this.sessionStatuses.set(sessionId, 'DISCONNECTED');
    this.qrCodes.delete(sessionId);

    await this.prisma.session.update({
      where: { id: sessionId },
      data: { status: 'DISCONNECTED' },
    });

    this.emit('connection.update', { sessionId, status: 'DISCONNECTED' });

    return { status: 'DISCONNECTED', message: 'Session stopped successfully.' };
  }

  async deleteSession(sessionId: string) {
    // Stop connection first
    await this.stopSession(sessionId);

    // Delete session auth files
    const sessionDir = path.join(process.cwd(), 'data', 'sessions', sessionId);
    if (fs.existsSync(sessionDir)) {
      try {
        fs.rmSync(sessionDir, { recursive: true, force: true });
        this.logger.log(`Deleted auth files for session: ${sessionId}`);
      } catch (err) {
        this.logger.error(`Failed to delete session files for ${sessionId}:`, err);
      }
    }

    // Delete from Database (Cascade deletes rules, schedules, logs)
    await this.prisma.session.delete({
      where: { id: sessionId },
    });

    return { message: `Session ${sessionId} deleted completely.` };
  }

  private async initSession(sessionId: string) {
    const sessionDir = path.join(process.cwd(), 'data', 'sessions', sessionId);
    const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
    const { version } = await fetchLatestBaileysVersion();

    this.logger.log(`Initializing Baileys v${version.join('.')} for session: ${sessionId}`);
    this.sessionStatuses.set(sessionId, 'CONNECTING');

    const sock = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: 'silent' }) as any,
      printQRInTerminal: false,
      defaultQueryTimeoutMs: undefined,
    });

    this.clients.set(sessionId, sock);

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update: Partial<ConnectionState>) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        this.qrCodes.set(sessionId, qr);
        this.sessionStatuses.set(sessionId, 'SCAN_QR');
        await this.updateDbSessionStatus(sessionId, 'SCAN_QR');
        this.emit('qr', { sessionId, qr });
      }

      if (connection === 'connecting') {
        this.sessionStatuses.set(sessionId, 'CONNECTING');
        await this.updateDbSessionStatus(sessionId, 'CONNECTING');
        this.emit('connection.update', { sessionId, status: 'CONNECTING' });
      }

      if (connection === 'open') {
        const jid = sock.user?.id;
        const rawPhone = jid?.split(':')[0] || jid?.split('@')[0] || '';
        this.qrCodes.delete(sessionId);
        this.sessionStatuses.set(sessionId, 'CONNECTED');

        await this.prisma.session.update({
          where: { id: sessionId },
          data: { status: 'CONNECTED', phoneNumber: rawPhone },
        });

        this.logger.log(`Session connected: ${sessionId} (${rawPhone})`);
        this.emit('connection.update', { sessionId, status: 'CONNECTED', phoneNumber: rawPhone });
      }

      if (connection === 'close') {
        this.qrCodes.delete(sessionId);
        const statusCode = (lastDisconnect?.error as any)?.output?.statusCode;
        const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

        this.logger.warn(
          `Connection closed for ${sessionId}. Reason: ${statusCode || 'unknown'}, Reconnecting: ${shouldReconnect}`,
        );

        if (shouldReconnect) {
          this.sessionStatuses.set(sessionId, 'CONNECTING');
          await this.updateDbSessionStatus(sessionId, 'CONNECTING');
          this.emit('connection.update', { sessionId, status: 'CONNECTING' });
          // Re-init session after a short delay
          setTimeout(() => this.initSession(sessionId), 5000);
        } else {
          this.sessionStatuses.set(sessionId, 'DISCONNECTED');
          await this.updateDbSessionStatus(sessionId, 'DISCONNECTED');
          this.clients.delete(sessionId);
          this.emit('connection.update', { sessionId, status: 'DISCONNECTED' });
          
          // Delete folder credentials as they are invalid now
          if (fs.existsSync(sessionDir)) {
            fs.rmSync(sessionDir, { recursive: true, force: true });
          }
        }
      }
    });

    sock.ev.on('messages.upsert', async (m) => {
      if (m.type === 'notify') {
        for (const msg of m.messages) {
          // Process message
          await this.handleIncomingMessage(sessionId, msg);
        }
      }
    });
  }

  private async updateDbSessionStatus(sessionId: string, status: string) {
    try {
      await this.prisma.session.update({
        where: { id: sessionId },
        data: { status },
      });
    } catch (e) {
      this.logger.error(`Error updating DB status for ${sessionId}:`, e);
    }
  }

  private async handleIncomingMessage(sessionId: string, msg: any) {
    const fromMe = msg.key?.fromMe;
    const remoteJid = msg.key?.remoteJid;
    if (!remoteJid) return;

    // We do not process group messages or status broadcasts in detail unless desired. Let's filter to direct messages
    const isGroup = remoteJid.endsWith('@g.us');
    const isStatus = remoteJid === 'status@broadcast';
    if (isStatus) return;

    const fromNumber = remoteJid.split('@')[0];
    const client = this.clients.get(sessionId);
    if (!client) return;

    // Extract message body
    const messageText = this.getMessageText(msg);
    const messageType = this.getMessageType(msg);

    // Save logs to DB (Incoming message)
    const log = await this.prisma.messageLog.create({
      data: {
        sessionId,
        direction: fromMe ? 'OUTGOING' : 'INCOMING',
        fromNumber: fromMe ? client.user?.id?.split(':')[0] || '' : fromNumber,
        toNumber: fromMe ? fromNumber : client.user?.id?.split(':')[0] || '',
        messageText,
        messageType,
        status: fromMe ? 'SENT' : 'RECEIVED',
        timestamp: new Date((msg.messageTimestamp as number) * 1000 || Date.now()),
      },
    });

    if (fromMe) {
      // Trigger event for outgoing messages
      this.emit('message.sent', { sessionId, message: log });
      return;
    }

    this.logger.log(`Message received on ${sessionId} from ${fromNumber}: ${messageText}`);
    this.emit('message.received', { sessionId, message: log });
  }

  private getMessageType(msg: any): string {
    if (!msg.message) return 'TEXT';
    const keys = Object.keys(msg.message);
    const mainKey = keys.find((key) =>
      ['conversation', 'extendedTextMessage', 'imageMessage', 'videoMessage', 'documentMessage', 'audioMessage'].includes(
        key,
      ),
    );
    if (!mainKey) return 'TEXT';
    if (mainKey === 'conversation' || mainKey === 'extendedTextMessage') return 'TEXT';
    if (mainKey === 'imageMessage') return 'IMAGE';
    if (mainKey === 'videoMessage') return 'VIDEO';
    if (mainKey === 'audioMessage') return 'AUDIO';
    if (mainKey === 'documentMessage') return 'DOCUMENT';
    return 'TEXT';
  }

  private getMessageText(msg: any): string {
    if (!msg.message) return '';
    if (msg.message.conversation) return msg.message.conversation;
    if (msg.message.extendedTextMessage) return msg.message.extendedTextMessage.text || '';
    if (msg.message.imageMessage) return msg.message.imageMessage.caption || '[Image]';
    if (msg.message.videoMessage) return msg.message.videoMessage.caption || '[Video]';
    if (msg.message.documentMessage) return msg.message.documentMessage.title || '[Document]';
    return '';
  }

  // API Message Send methods
  async sendTextMessage(sessionId: string, toPhone: string, text: string) {
    const client = this.clients.get(sessionId);
    if (!client || this.sessionStatuses.get(sessionId) !== 'CONNECTED') {
      throw new InternalServerErrorException(`Session ${sessionId} is not connected.`);
    }

    const jid = this.formatPhoneToJid(toPhone);
    const sent = await client.sendMessage(jid, { text });

    // DB Log will be captured automatically via `messages.upsert` because Baileys triggers messages.upsert for messages sent from ourselves as well!
    return sent;
  }

  async sendMediaMessage(sessionId: string, toPhone: string, mediaUrl: string, caption?: string, filename?: string) {
    const client = this.clients.get(sessionId);
    if (!client || this.sessionStatuses.get(sessionId) !== 'CONNECTED') {
      throw new InternalServerErrorException(`Session ${sessionId} is not connected.`);
    }

    const jid = this.formatPhoneToJid(toPhone);
    
    // Simple extension check
    const ext = mediaUrl.split('.').pop()?.toLowerCase();
    let messageBody: any = {};

    if (['jpg', 'jpeg', 'png', 'webp'].includes(ext || '')) {
      messageBody = { image: { url: mediaUrl }, caption };
    } else if (['mp4', 'mkv', 'avi'].includes(ext || '')) {
      messageBody = { video: { url: mediaUrl }, caption };
    } else if (['mp3', 'ogg', 'wav'].includes(ext || '')) {
      messageBody = { audio: { url: mediaUrl }, mimetype: ext === 'mp3' ? 'audio/mpeg' : `audio/${ext}` };
    } else {
      // Treat as document
      messageBody = { document: { url: mediaUrl }, fileName: filename || 'document', caption };
    }

    const sent = await client.sendMessage(jid, messageBody);
    return sent;
  }

  // Helpers
  formatPhoneToJid(phone: string): string {
    let clean = phone.replace(/\D/g, '');
    if (!clean.endsWith('@s.whatsapp.net')) {
      clean = `${clean}@s.whatsapp.net`;
    }
    return clean;
  }

  getClient(sessionId: string): WASocket | undefined {
    return this.clients.get(sessionId);
  }

  getStatus(sessionId: string): string {
    return this.sessionStatuses.get(sessionId) || 'DISCONNECTED';
  }

  getQrCode(sessionId: string): string | undefined {
    return this.qrCodes.get(sessionId);
  }

  async getAllSessions() {
    const sessions = await this.prisma.session.findMany();
    return sessions.map((s) => ({
      ...s,
      status: this.getStatus(s.id),
      qr: this.getQrCode(s.id),
    }));
  }

  async getMessageLogs() {
    return this.prisma.messageLog.findMany({
      orderBy: { timestamp: 'desc' },
      take: 100,
    });
  }
}

