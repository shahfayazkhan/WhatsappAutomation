import { WebSocketGateway, WebSocketServer, OnGatewayInit } from '@nestjs/websockets';
import { Server } from 'socket.io';
import { WhatsappService } from './whatsapp.service';

@WebSocketGateway({
  cors: {
    origin: '*',
  },
})
export class WhatsappGateway implements OnGatewayInit {
  @WebSocketServer()
  server: Server;

  constructor(private readonly whatsappService: WhatsappService) {}

  afterInit(server: Server) {
    // Listen to events from WhatsappService and broadcast them to all connected socket clients
    this.whatsappService.on('qr', (data) => {
      this.server.emit('qr', data);
    });

    this.whatsappService.on('connection.update', (data) => {
      this.server.emit('connection.update', data);
    });

    this.whatsappService.on('message.received', (data) => {
      this.server.emit('message.received', data);
    });

    this.whatsappService.on('message.sent', (data) => {
      this.server.emit('message.sent', data);
    });
  }
}
