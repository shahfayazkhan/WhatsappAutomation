<p align="center">
  <img src="https://nestjs.com/img/logo-small.svg" width="100" alt="Nest Logo" />
</p>

# 🚀 WA-Auto: WhatsApp Automation Platform

A complete, high-performance WhatsApp Automation platform built with **NestJS**, **SQLite**, **Prisma ORM**, **Socket.io**, and **@whiskeysockets/baileys**. It features a modern dark-mode glassmorphic user interface to manage sessions, chatbots, message scheduling, webhooks, and log audit streams in real-time.

---

## 📸 Web Dashboard Preview

Here is a preview of the built-in, responsive dark-mode dashboard template:

![Web Dashboard Interface](screenshots/dashboard_preview.png)

---

## 🗺️ System Flow Diagram

The following Mermaid diagram shows how the NestJS backend handles HTTP endpoints, Socket.io events, the SQLite Prisma client, and the Baileys connection engine to communicate with the WhatsApp servers:

```mermaid
graph TD
    %% Clients
    UI[Web Dashboard UI] <-->|HTTP REST Requests| Controller[NestJS REST API Controllers]
    UI <-->|WebSockets Gateway| Gateway[NestJS Socket.io Gateway]
    
    %% Core Services
    Controller -->|Session/Log/Bot/Schedule Operations| DBService[(SQLite DB via Prisma)]
    Controller -->|Start / Stop / Send Messages| WAService[WhatsApp Service]
    Gateway -->|Pairing Listeners| WAService
    
    %% WhatsApp Connections
    WAService <-->|Auth State & Log Management| DBService
    WAService <-->|Direct WebSocket Connection| Baileys[Baileys Multi-Device Connection]
    Baileys <-->|Message / Sync Events| WA[WhatsApp Servers]
    
    %% Background Workflows
    Scheduler[Interval Message Queue Scheduler] -->|Query Pending Messages| DBService
    Scheduler -->|Send Timed Outgoing Messages| WAService
    
    WAService -->|Trigger Real-time Events| Webhook[Webhook Dispatch Service]
    Webhook -->|HTTP POST Payload with secret verification| ThirdParty[External Callback APIs]
```

---

## ⚡ Core Features

*   **Multi-Device Session Manager**: Dynamically create, disconnect, and delete WhatsApp connection sockets. Session authorization folders are isolated and stored securely under `/data/sessions/` (fully git-ignored).
*   **Real-time QR Pairing Overlay**: Broadcasts authentication QR codes in real-time via Socket.io WebSockets directly to the web dashboard modal.
*   **Chatbot Auto-Responder**: Configure keyword reply triggers with `EXACT`, `CONTAINS`, or `REGEX` matches, featuring natural messaging delays and media attachment support.
*   **Message Scheduler**: Queue single or bulk text/media messages for future dates, processed dynamically every 10 seconds via background service intervals.
*   **Live Message Log Stream**: Keep track of all incoming and outgoing messages stored inside a local relational SQLite table.
*   **Secure Webhook Integrations**: Dispatch callbacks on incoming messages or state changes to external endpoints, secured with custom secret hash authentication (`X-Webhook-Secret`).
*   **API Sandbox**: Test endpoint capabilities immediately using a built-in sandbox form.
*   **Interactive API Docs**: Explore the complete Swagger API description directly from your browser.

---

## 🛠️ Technology Stack

*   **Core Framework**: [NestJS](https://nestjs.com/) (TypeScript)
*   **WhatsApp Engine**: [@whiskeysockets/baileys](https://github.com/WhiskeySockets/Baileys) (WebSocket WhatsApp Web reverse-engineered client)
*   **Database ORM**: [Prisma ORM](https://www.prisma.io/) with a lightweight, zero-configuration [SQLite](https://www.sqlite.org/) provider
*   **Real-time WebSockets**: [@nestjs/websockets](https://docs.nestjs.com/websockets/gateways) & Socket.io
*   **Static Serving**: [@nestjs/serve-static](https://docs.nestjs.com/recipes/serve-static) (Dashboard assets)
*   **Documentation**: [@nestjs/swagger](https://docs.nestjs.com/openapi/introduction) (OpenAPI standard)
*   **API Client**: [Axios](https://axios-http.com/) (Webhook dispatching)

---

## 🚀 Getting Started

### Prerequisites
Make sure you have [Node.js](https://nodejs.org/) (v18 or higher) and [npm](https://www.npmjs.com/) installed on your local development machine.

### 1. Clone & Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
A default `.env` is initialized at the root of the project:
```env
DATABASE_URL="file:../data/dev.db"
```

### 3. Initialize the Database Schema
Generate the Prisma Client and migrate the schema models directly to SQLite:
```bash
npx prisma db push
```
This command automatically creates a `/data/` folder in the root and establishes the local SQLite file: `data/dev.db`.

### 4. Launch the Server
Start the NestJS backend in development mode with hot-reloading:
```bash
npm run start:dev
```

Once launched, access these portals:
*   **Web Dashboard UI**: [http://localhost:3000](http://localhost:3000)
*   **Interactive Swagger Specs**: [http://localhost:3000/api/docs](http://localhost:3000/api/docs)

---

## 📑 API Endpoints Map

All REST endpoints require the `/api` prefix. Below is a summary of the core paths available:

### WhatsApp Sessions & Messaging
| Method | Route | Description |
| :--- | :--- | :--- |
| `POST` | `/api/whatsapp/sessions` | Create / startup a WhatsApp profile session |
| `GET` | `/api/whatsapp/sessions` | List all configured sessions with statuses |
| `POST` | `/api/whatsapp/sessions/:id/stop` | Disconnect and close a running session connection |
| `DELETE` | `/api/whatsapp/sessions/:id` | Delete session settings and clean up session directories |
| `GET` | `/api/whatsapp/sessions/:id/qr` | Retrieve connection QR code as a PNG stream |
| `POST` | `/api/whatsapp/messages/send` | Send text or media message using a session |
| `GET` | `/api/whatsapp/logs` | Fetch the 100 most recent incoming/outgoing conversation logs |

### Chatbot (Auto-responder)
| Method | Route | Description |
| :--- | :--- | :--- |
| `POST` | `/api/chatbot/rules` | Register a new chatbot keyword matching rule |
| `GET` | `/api/chatbot/rules` | Fetch rules (optional `sessionId` query filter) |
| `DELETE` | `/api/chatbot/rules/:id` | Remove a chatbot rule |
| `PATCH` | `/api/chatbot/rules/:id/toggle` | Enable or disable a rule |

### Message Scheduler
| Method | Route | Description |
| :--- | :--- | :--- |
| `POST` | `/api/scheduler` | Schedule a future message dispatch |
| `GET` | `/api/scheduler` | View message queues (optional `sessionId` query filter) |
| `DELETE` | `/api/scheduler/:id` | Cancel a scheduled message |

### Webhooks
| Method | Route | Description |
| :--- | :--- | :--- |
| `POST` | `/api/webhooks` | Register or update target URL webhook configuration |
| `GET` | `/api/webhooks` | View all configured webhooks |
| `DELETE` | `/api/webhooks/:id` | Remove a webhook callback target |
| `PATCH` | `/api/webhooks/:id/toggle` | Toggle webhook status |

---

## 🔒 Security & Best Practices

1. **Database & Auth Folder Isolation**: The `/data` directory holds the SQLite database file and raw session files containing pairing authorization keys. **Never commit the `/data` folder to GitHub**. It is included in the project `.gitignore`.
2. **Webhook Secret Checking**: Each webhook generates a unique `secret` UUID. When dispatching, callbacks include this key in the `X-Webhook-Secret` header so that your receiver endpoint can verify the sender.
3. **Safety / Anti-Ban**: Automation on standard personal numbers is a violation of WhatsApp terms of service. For testing, always use virtual testing accounts and respect rate limits.

---

## 📄 License

This project is [MIT licensed](LICENSE).
