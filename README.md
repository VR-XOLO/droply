# Droply

Send files straight from your browser to someone else's. Pick files or folders, share a link, and the data travels directly between the two browsers, encrypted with a key our server never sees.

![Two browser windows. The left one shares a folder and a video, and the right one downloads and verifies them.](docs/demo.gif)

Inspired by [ToffeeShare](https://toffeeshare.com/).

## Features

- Files and whole folders, sent over WebRTC to up to 5 people at once
- End-to-end encryption, with the key kept in the part of the link browsers never send to a server
- Large files stream straight to disk in Chrome and Edge. Other browsers use a normal download, or a ZIP for several files.
- A SHA-256 check on every file, and damaged files are thrown away
- Live progress, speed, cancel and retry for each person
- QR code, light and dark themes, and full keyboard use
- No accounts, and no files or file names on the server

## How it works

```mermaid
sequenceDiagram
    participant S as Sender's browser
    participant A as Droply API
    participant R as Receiver's browser
    S->>S: Generate a 256-bit link key
    S->>A: Create share (file count and total size only)
    A-->>S: Share id
    Note over S,R: The sender shares /s/id#key. The #key part never reaches the API.
    R->>A: Join share
    A-->>S: Someone joined
    S->>A: Connection offer
    A->>R: Relay offer
    R->>A: Connection answer
    A->>S: Relay answer
    S->>R: Encrypted file list (direct)
    R->>S: Ask for files (direct)
    S->>R: Encrypted data, then SHA-256 (direct)
    R->>S: File verified (direct)
```

The API only introduces the two browsers. After that it can restart without interrupting a transfer.

| Part | Built with |
|---|---|
| Client | React, Vite, Tailwind, shadcn/ui |
| Server | Node, Express, Socket.IO, Zod, MongoDB with Mongoose |
| Transfer | WebRTC data channels, Web Crypto (HKDF, AES-GCM), hash-wasm, File System Access API |
| Hosting | Vercel, Render and MongoDB Atlas |

## Design choices

**Direct connections, no relay.** Files cost nothing to host and stay private. The price is that some office, school and mobile networks block direct connections. Droply explains this and offers a retry. A TURN relay would fix it but costs money per gigabyte.

**Encryption on top of WebRTC.** WebRTC already encrypts, but it trusts the server that introduces the browsers. Encrypting again with a key from the link means a dishonest server could not read the files. Each connection gets fresh keys, and any changed, repeated or reordered frame ends the transfer.

**Flow control in both directions.** The sender watches its own send buffer and also waits for the receiver to confirm what it has written. Without the second part, a slow disk would fill the receiver's memory. In testing on one computer, a 2.2 GB file streamed to disk with steady memory use.

**Vertical slices on the server.** Each feature folder holds its own route, validation and logic, such as `create-share` or `relay-signal`. Adding a feature rarely touches another one.

**One server instance.** Who is connected to what lives in memory, which keeps signaling simple. Running several instances would need a shared Socket.IO adapter.

## Limits

- The sender's tab has to stay open, and links last at most 24 hours.
- An interrupted file starts again from the beginning.
- Anyone with the full link can download, so share it like a password.
- Both people can see each other's IP address, as in a video call.
- Thousands of small files are slow over long distances, because they are sent one at a time.

## Run it locally

You need Node 20.19 to 24 and a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster.

1. Install the packages:

   ```bash
   npm install
   ```

2. Create your settings file:

   ```bash
   cp server/.env.example server/.env
   ```

3. In `server/.env`, set `MONGODB_URI` to your Atlas connection string. Keep the database name `/droply`. In Atlas, create a database user and allow your IP address.

4. Start the client and the API together:

   ```bash
   npm run dev
   ```

5. Open http://localhost:5173, create a link, and open it in a second browser window.

Other commands: `npm run lint`, `npm run format`, `npm run build`. To put it online, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Project layout

```
client/   React app. features/transfer holds the WebRTC, encryption and saving code.
server/   API and signaling, one folder per feature
shared/   Limits, event names, error codes and Zod schemas used by both
state.MD  Scope, decisions, protocol and tickets
```
