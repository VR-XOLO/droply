# Droply: Project State

This file is the source of truth for the project. If code and this file disagree, fix one of them in the same change.

- **Product:** peer-to-peer file sharing in the browser, inspired by ToffeeShare. "Droply" is a working name.
- **Current phase:** v1 and v2 are live at https://droply-psi.vercel.app (API: https://droply-send-api.onrender.com). The manual release check is still open.
- **Next ticket:** SH-3 check between two networks, then the rest of section 5 for SH-4 and SH-5
- **Last updated:** 2026-12-24

## How to use this file

- Status: `[ ]` todo, `[~]` in progress, `[x]` done, `[!]` blocked (add the reason)
- Mark a ticket done only after its **Check** passes by hand.
- Update "Next ticket" and "Last updated" whenever a status changes.
- Record any change to a decision in the decision log, with the reason.

## Running locally

1. `npm install`
2. Copy `server/.env.example` to `server/.env`
3. Put your MongoDB Atlas connection string in `server/.env`, including the database name `/droply`. In Atlas, create a database user and allow your IP address under network access. Some office networks switch between several public addresses, and then each one has to be allowed.
4. `npm run dev` starts the client on port 5173 and the API on port 4000

Also: `npm run lint`, `npm run format`, `npm run build`. To put it online, follow `docs/DEPLOYMENT.md`.

## 1. Scope

**v1, the clone**
- Drag and drop files or folders, get a link and a QR code
- Direct browser-to-browser transfer, up to 5 receivers at once
- Live progress, speed, time remaining and cancel
- Encryption with a key that only exists in the link
- Integrity check on every file

**v2, AI with Gemini (opt-in per share)**
- File summary shown before download
- Sensitive data warning
- Smart title, file name and tag suggestions

**Not planned:** accounts, transfer history, cloud file storage, share passwords, resume after disconnect, TURN relay (optional later), chat with a file, automated tests.

## 2. Decisions

| # | Topic | Decision | Source |
|---|---|---|---|
| D1 | Transfer | Pure P2P over WebRTC data channels. The sender's tab must stay open. | Agreed |
| D2 | Accounts | None. MongoDB holds short-lived share records and anonymous stats. | Agreed |
| D3 | Receivers | Several at once, one peer connection each | Agreed |
| D4 | Large files | Stream to disk where supported, otherwise build in memory with a warning | Agreed |
| D5 | NAT traversal | STUN only in v1, no relay. Show a friendly message when a direct connection fails. TURN is an optional later ticket (BE-8). | Agreed |
| D6 | Encryption | AES-GCM on top of WebRTC, key in the URL `#` part, no password | Agreed |
| D7 | v1 extras | Multiple files and folders, QR code, integrity check | Agreed |
| D8 | AI consent | Off by default, enabled by the sender for each share | Agreed |
| D9 | AI data path | Browser to our API to Gemini. File content is never stored by us. Results are saved until the share expires. | Agreed |
| D10 | Hosting | Vercel (client), Render (API and sockets), MongoDB Atlas | Agreed |
| D11 | Testing | Manual checks only | Agreed |
| D12 | Backend layout | Vertical slices | Agreed |
| D13 | Language | JavaScript, no TypeScript | Agreed |
| D14 | Signaling | Socket.IO | Default |
| D15 | Limits | 5 receivers, 2,000 files per share, links last at most 24 hours, memory warning above 500 MB | Default |
| D16 | Sender drops | 30-second grace period to reconnect the socket, then the share closes | Default |
| D17 | File names | Sent only over the encrypted peer channel, never to our server in v1 | Default |
| D18 | AI results | Reviewed by the sender, then encrypted with the link key before saving | Default |
| D19 | AI file limits | PDF, PNG, JPEG, WebP and text files, up to 5 files and 10 MB together per request | Default |

"Default" rows were chosen without asking and are easy to change.

## 3. Architecture

```
 Sender browser  <==== encrypted file data (WebRTC) ====>  Receiver browser
       |                 direct connection only                   |
       |                                                          |
       +------ REST + Socket.IO ---> Droply API <-----------------+
                                       |      |
                                   MongoDB   Gemini (v2, opt-in only)
```

The API introduces the two browsers. It never receives the link key. It sees file content and names only when the sender asks for AI, and does not store them.

### Stack

| Part | Choice |
|---|---|
| Client | React, Vite, React Router 7 (version 8 needs Node 22), Tailwind, shadcn/ui (JavaScript mode) |
| Server | Node 20 or later, Express, Socket.IO, Mongoose |
| Validation | Zod, with schemas shared by both sides |
| Hashing | `hash-wasm`, because Web Crypto cannot hash a file incrementally |
| ZIP and QR | `client-zip` and `qrcode.react`, both run in the browser |
| AI | Gemini through Google's official JavaScript SDK, model name set by env var |

### Folder structure

Each backend slice owns its route, validation, logic and database access. Slices do not import each other. Code used by several slices goes in `platform/`. The one exception is `share.model.js`, which the signaling and stats slices also use to look up shares. Request schemas live in `shared/`, because the client uses them too.

```
droply/
  state.MD  README.md
  render.yaml  .node-version
  docs/                     deployment guide, demo
  scripts/check-deploy.mjs  checks a live deployment
  client/vercel.json        site hosting
  client/src/
    app/                    router, layout, providers
    components/ui/          shadcn components
    features/
      send/                 file picking, share panel, receiver list
      receive/              file list, download, saving
      transfer/             WebRTC, protocol, encryption, hashing
      ai/                   local scan, opt-in, review, description shown to receivers
    lib/                    API and socket clients
  server/src/
    app.js  sockets.js  server.js
    platform/               config, db, socket, rooms, errors, host token, daily stats, rate limits, logs
    features/
      shares/
        share.model.js      share lookup and token checks
        create-share/       route.js  handler.js
        get-share/
        close-share/
      signaling/
        host-share/
        join-share/
        relay-signal/
        leave-share/
      stats/
        record-transfer/
        get-stats/
      ai/
        analyze-files/      route.js  handler.js  gemini.js
        save-result/
        get-result/
  shared/                   event names, limits, Zod schemas
```

### Data model

**shares**

| Field | Notes |
|---|---|
| `shareId` | Random, unguessable, unique index |
| `hostTokenHash` | Proves who the sender is. The raw token stays in the sender's tab. |
| `status` | `waiting` until the sender first connects, then `active`, then `closed` |
| `fileCount`, `totalBytes` | Shown before connecting |
| `createdAt`, `expiresAt` | TTL index removes records one day after `expiresAt`, so an old link says "expired" instead of "not found". Every read checks the expiry itself. |
| `aiResult` | The approved description, encrypted with the link key. Deleted when sharing stops. |

Host token over HTTP: `Authorization: Bearer <token>`.

**dailystats:** `_id` (the UTC date), `sharesCreated`, `transfersCompleted`, `bytesTransferred`, `aiRequests`. A transfer is one person's download, however many files it holds.

Live connections are kept in server memory, so v1 runs as a **single server instance**. Scaling out would need a shared Socket.IO adapter.

### REST API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Health check, also wakes the server |
| POST | `/api/shares` | Create a share, returns `shareId`, host token and `aiAvailable` |
| GET | `/api/shares/:id` | Status, file count, total size, `hasAiResult` |
| DELETE | `/api/shares/:id` | Close a share (host token) |
| POST | `/api/shares/:id/transfers` | Record a completed transfer, `{ bytes }` (host token) |
| GET | `/api/stats` | Public totals |
| POST | `/api/shares/:id/ai/analyze` | Ask Gemini about files, `{ files: [{ name, type, data }] }` with base64 data (host token) |
| PUT | `/api/shares/:id/ai/result` | Save the encrypted description, `{ data }` (host token) |
| GET | `/api/shares/:id/ai/result` | Read the encrypted description |

### Socket events

| Event | Direction | Purpose |
|---|---|---|
| `share:host` | sender to server | Attach or reattach with the host token |
| `share:join` | receiver to server | Join. Refused if full, closed or expired. |
| `share:described` | server to receivers | A description was saved, fetch it |
| `receiver:joined`, `receiver:left` | server to sender | Start or clean up a peer connection |
| `signal` | both ways | Relay offers, answers and ICE candidates between the sender and one receiver |
| `share:closed` | server to receivers | The sender left or closed the share |

Client events are answered with `{ ok: true, data }` or `{ ok: false, error: { code, message } }`. `share:host` returns the ids of receivers already waiting. `share:join` returns `hostConnected`. A receiver whose socket reconnects gets a new id, so FE-4 must not end a healthy transfer just because `receiver:left` arrives.

### Protection

| Limit, per IP address | Value |
|---|---|
| All API requests, except the health check | 300 a minute |
| Creating shares | 30 per 10 minutes |
| Recording transfers | 120 per 10 minutes |
| Asking for AI suggestions | 10 per 10 minutes, 3 at once for the whole server, 100 a day for everyone |
| Saving a description | 30 per 10 minutes |
| New socket connections | 120 a minute, 60 open at once |
| Events on one socket | 300 per 10 seconds |

- IPv6 addresses are grouped by /56 network. Counts are in memory and reset when the server restarts.
- `TRUSTED_PROXIES` says how many proxies add to `X-Forwarded-For`. `npm run check:deploy` tells whether it is right.
- Sockets are only accepted from the site's own origin, because browsers do not apply CORS to them.
- The site's content security policy is built into the page by `client/vite.config.js`, as it needs the API address. Other headers are in `client/vercel.json`.
- Logs hold route patterns, never real URLs, addresses or tokens.

### Transfer protocol

1. The sender generates a random 256-bit link key. The link is `/s/<shareId>#<key>`. Browsers do not send the `#` part to the server.
2. When a receiver joins, the sender opens a peer connection and one reliable, ordered data channel.
3. Both sides exchange random salts and derive fresh keys for this connection with HKDF, one for each direction.
4. Every frame after that is AES-GCM encrypted. The nonce is a frame counter and must never repeat for a key. A failed decryption ends the transfer.
5. The sender sends a manifest: file ids, relative paths (including the name), sizes and types. The receiver refuses paths that could leave the chosen folder, replaces unsafe characters and numbers duplicates.
6. The receiver clicks download, picks where to save, and requests the files.
7. For each file: `file-start`, data chunks, then `file-end` with its SHA-256 hash.
8. The receiver compares hashes and replies `file-ok` or `file-failed`.

Each download has its own id, so files are sent one at a time in the order requested and a cancelled one can be ignored safely. Long file lists are split over several manifest messages. The sender can cancel too, with the same `cancel` message. The first byte of the connection is the protocol version, now 2.

**Flow control:** frames stay at or below 64 KiB, including overhead. The sender pauses when the channel's `bufferedAmount` is high. The receiver also acknowledges written bytes, and the sender stays at most 16 MB ahead, so a slow disk cannot fill its memory.

**Saving files**

| Case | Method |
|---|---|
| Single file, supported browser | Save picker, stream to disk |
| Several files or folders, supported browser | Folder picker, stream each file |
| Other browsers, single file | Build in memory, then download |
| Other browsers, several files | Build a ZIP in memory, then download |

- Files are hashed as they stream. A streamed file only appears on disk once its hash matches; until then the browser keeps it in a temporary file.
- Saving to a folder never touches what is already there. If `photos` exists, the new one is saved as `photos (1)`.
- If some files fail, the others are still kept, in the folder or in the ZIP.

## 4. Tickets

`SH` = shared or infrastructure, `BE` = backend, `FE` = frontend.

### Milestone 1: Foundation

- [x] **SH-1 Repository setup.** Git, npm workspaces (`client`, `server`, `shared`), ESLint, Prettier, `.gitignore`, `.env.example`.
  **Check:** one command starts client and server.
- [x] **SH-2 Shared contracts.** Event names, limits and Zod schemas. *Needs SH-1.*
  **Check:** both client and server import from `shared`.
- [x] **BE-1 Server platform.** Express, validated config, Mongo connection, error format, CORS, health route, clean shutdown. *Needs SH-1.*
  **Check:** health returns 200; a missing env var stops startup with a clear message.
- [x] **FE-1 Client shell.** Vite, Tailwind, shadcn/ui, routes `/` and `/s/:shareId`, layout, light and dark theme, not-found page. *Needs SH-1.*
  **Check:** both routes load on desktop and phone widths.

### Milestone 2: Shares and signaling

- [x] **BE-2 Create share.** Slice, share model, TTL index, hashed host token. *Needs BE-1, SH-2.*
  **Check:** creating a share returns an id and token; the raw token is not in MongoDB.
- [x] **BE-3 Get share.** *Needs BE-2.*
  **Check:** unknown, expired and closed shares each return a distinct error.
- [x] **BE-4 Close share.** Requires the host token, notifies receivers. *Needs BE-2, BE-6.*
  **Check:** a wrong token is refused; receivers see the share close.
- [x] **BE-5 Socket platform.** Socket.IO setup, payload validation, in-memory room registry. *Needs BE-1, SH-2.*
  **Check:** an invalid payload is rejected without crashing the server.
- [x] **BE-6 Host, join and leave slices.** Receiver cap and 30-second sender grace period. *Needs BE-2, BE-5.*
  **Check:** a sixth receiver is refused; a brief sender disconnect does not close the share.
- [x] **BE-7 Relay signal.** Relay only between a sender and a receiver in the same share. *Needs BE-6.*
  **Check:** a message aimed at another share is dropped.

### Milestone 3: First working transfer

- [x] **FE-2 File picker.** Drag and drop plus browse, list with sizes, remove, total. *Needs FE-1.*
  **Check:** add and remove files, including an empty file.
- [x] **FE-3 Create share flow.** Generate the link key, create the share, show the link and copy button. Warn before closing the tab. *Needs FE-2, BE-2, BE-6.*
  **Check:** the network tab never shows the link key.
- [x] **FE-4 Peer connection module.** Connection setup, ICE handling, state changes and cleanup, separate from React. STUN server list comes from client config. Report a distinct "direct connection failed" state when ICE fails or takes longer than 20 seconds. *Needs BE-7.*
  **Check:** two browsers open a data channel; blocking the direct path gives the failed state, not an endless spinner.
- [x] **FE-5 Encryption module.** Link key, HKDF, frame encryption, counters. *Needs SH-2.*
  **Check:** a wrong key or altered frame fails cleanly.
- [x] **FE-6 Transfer protocol.** Manifest, chunks, flow control, cancel, progress events. *Needs FE-4, FE-5.*
  **Check:** a 1 GB file transfers with steady memory use on the sender.
- [x] **FE-7 Receive page.** Connect, show the file list, download, handle every error state. *Needs FE-6, BE-3.*
  **Check:** a single file arrives and opens correctly.

- [x] **FE-18 Connection help message.** Shown to both sides when a direct connection fails, with a retry button. *Needs FE-4, FE-7.*
  Text: "We couldn't connect your devices directly. This can happen on office, school or some mobile networks. Try putting both devices on the same Wi-Fi, using a mobile hotspot, or turning off your VPN."
  **Check:** the message appears when the connection is blocked; retry works after switching networks.

### Milestone 4: Complete v1

- [x] **FE-8 Saving files.** The four cases in "Saving files", with a warning above 500 MB for in-memory downloads. Reject unsafe paths. *Needs FE-7.*
  **Check:** a multi-GB file streams to disk in Chrome; Firefox uses the fallback.
- [x] **FE-9 Multiple files and folders.** Folder picking and dropping, structure kept, per-file and total progress. *Needs FE-8.*
  **Check:** a nested folder arrives with the same structure.
- [x] **FE-10 Integrity check.** Hash while streaming, show a verified badge, discard a streamed file that fails. *Needs FE-6, FE-8.*
  **Check:** a deliberately corrupted chunk hash is reported as failed.
- [x] **FE-11 Several receivers.** Receiver list with separate progress and cancel. One failure must not affect the others. *Needs FE-6.*
  **Check:** three receivers download while one cancels.
- [x] **FE-12 QR code.** Generated in the browser so the key is not sent anywhere. *Needs FE-3.*
  **Check:** scanning it on a phone opens the full link.
- [x] **BE-9 Stats slices.** Record transfers and return totals. Client-reported sizes are capped at the share's size. *Needs BE-2.*
  **Check:** totals rise after a transfer.
- [x] **FE-13 Landing page and polish.** How it works, privacy explanation, public totals, accessibility and mobile pass. *Needs FE-7, BE-9.*
  **Check:** the whole flow works with a keyboard only.

### Milestone 5: Ship v1

- [x] **BE-10 Hardening.** Rate limits, security headers, payload limits, and logs without IP addresses or tokens. *Needs BE-2 to BE-7, BE-9.*
  **Check:** repeated share creation is throttled.
- [~] **SH-3 Deployment.** Deployed, and `npm run check:deploy` passes. Two browsers on one computer exchanged a 30 MB file through the live site. Still to check: two different networks. Vercel, Render and Atlas, production env vars, client route rewrites, "waking the server" message. *Needs milestone 4, BE-10.*
  **Check:** transfer between two different networks over HTTPS.
- [~] **SH-4 v1 release check and README.** README is written. The release check is not done. Run section 5, then write the README with a diagram, demo GIF and design trade-offs. *Needs SH-3.*
  **Check:** someone new can run the project from the README.

### Milestone 6: v2 AI

- [x] **BE-11 Analyze files.** Accept files in memory only, enforce D19 limits, call Gemini, validate structured output. Return summaries, sensitive findings, title, names and tags. *Needs SH-4.*
  **Check:** no file is written to disk or MongoDB; content never appears in logs.
- [x] **BE-12 Save and get result.** Store only encrypted text, removed with the share. *Needs BE-11.*
  **Check:** the stored value is unreadable in MongoDB.
- [x] **BE-13 AI limits.** Per-client rate limit, daily budget and an off switch. *Needs BE-11.*
  **Check:** when AI is off or over budget, normal sharing still works.
- [x] **FE-14 Local sensitive data scan.** Pattern checks for keys, passwords and ID numbers in text files, run in the browser. Never blocks sharing. *Needs SH-4.*
  **Check:** a sample `.env` file triggers a warning with no network request.
- [x] **FE-15 AI opt-in.** Off by default. Names the files that will be sent and to whom. Runs after the local scan so the sender is warned first. *Needs BE-11, FE-14.*
  **Check:** without opting in, no request reaches the AI routes.
- [x] **FE-16 Review suggestions.** Sender edits or accepts the title, names, tags and summary, then the result is encrypted and saved. *Needs FE-15, BE-12.*
  **Check:** rejected suggestions never reach the receiver.
- [x] **FE-17 Receiver summary.** Show title, tags and summary before download, labelled as AI-generated and rendered as plain text. *Needs FE-16.*
  **Check:** HTML inside a summary is not executed.
- [~] **SH-5 v2 release.** Deployed, and a live AI request with real Gemini worked. Section 5 is not finished. Update the README and privacy text, then deploy. *Needs BE-13, FE-17.*
  **Check:** section 5 passes again with AI on and off.

### Optional, later

- [ ] **BE-8 TURN relay.** API route for short-lived credentials, off switch, rate limits, relayed-size limit. Confirm the provider's card and overage rules first. *Needs SH-4.*
  **Check:** a blocked connection succeeds through the relay; switching it off returns to STUN only.

## 5. Manual release checklist

- [ ] Chrome to Chrome, Chrome to Firefox, desktop to phone
- [ ] Safari on macOS or iOS, if a device is available
- [ ] Save one file and a whole folder with Chrome's real save windows
- [ ] Scan the QR code with a phone (needs the deployed site or a tunnel)
- [ ] Two different networks, and one blocked connection that shows the help message
- [ ] Empty file, file over 2 GB, 100 small files, nested folder, non-English file name
- [ ] Sender closes the tab mid-transfer
- [ ] Receiver cancels mid-transfer
- [ ] Wrong key, missing key, expired link, sixth receiver

## 6. Risks and open items

| Item | Plan |
|---|---|
| Files are sent one at a time and each waits for a reply, so thousands of small files are slow over a distant connection (2,000 took 15 seconds on one computer) | Accepted for v1. Send the next file before the reply arrives if it becomes a problem. |
| Public totals come from senders' browsers, so they can be inflated | Sizes are capped at the share's size and requests are rate limited |
| Firefox: files arrived correctly in both directions, but automated runs connected unreliably, also without Droply's code. Safari not tested. | Check both by hand in the release checklist |
| The real save and folder windows cannot be driven by a script; tests replaced only those windows | Check by hand in the release checklist |
| Render does not document how many proxies it puts in front of a service, and could change it | The live value passed `npm run check:deploy` on 2026-12-24. Run it again after hosting changes. |
| Browsers may load styles from the page itself (`style-src 'unsafe-inline'`), which the dialog component needs | Accepted. Scripts have no such exception. |
| Render's free tier may sleep when idle | The site wakes it on arrival and explains a long wait. Free plan: sleeps after 15 quiet minutes, 750 hours a month (checked 2026-12-24). |
| Some networks block direct connections | Accepted for v1. Show the FE-18 message. Add TURN (BE-8) if it affects real users or demos. |
| Upload speed is shared between receivers | Cap at 5 and explain it in the UI |
| Encryption and streaming APIs need HTTPS outside `localhost` | Use an HTTPS tunnel for phone testing |
| Anyone with the full link can download | Explain it in the UI; the sender can close the share at any time |
| Scripts on the page could read the link key | No third-party analytics or scripts |
| On Gemini's free plan Google may use and read what is sent (terms checked 2026-12-24) | The opt-in text says so. Requests ask Google not to store them (`store: false`), which does not change the free plan's terms. |
| Gemini's free plan may not be offered in the EEA, UK or Switzerland, and its terms exclude consumer use | People confirm their age and region before sending, which cannot be verified. Use the paid plan before promoting the site. |
| The local scan only knows common patterns | The warning says it can miss things |
| `@google/genai` 3 needs Node 22, so version 2 is used | Upgrade when development moves to Node 22 or later |
| Files may contain text that tries to steer Gemini | Treat output as untrusted, validate it, and have the sender review it |
| No automated tests | Manual checks per ticket; reconsider for the encryption and protocol modules |

## 7. Decision log

| Date | Change |
|---|---|
| 2026-12-24 | v1 and v2 deployed together. |
| 2026-12-24 | Milestone 6 built before the v1 release check, at the owner's request. |
| 2026-12-24 | D19 changed from 10 MB per file to 10 MB per request, because Google caps a request at 20 MB and the free server has little memory. |
| 2026-12-24 | Approved file names are applied in the receiver's browser, as the original names are already part of the transfer. |
| 2026-12-24 | Descriptions are deleted when sharing stops, and the sender can remove one earlier. |
| 2026-12-24 | Initial scope and architecture agreed |
| 2026-12-24 | Milestone 1 built. React Router 7 chosen because development uses Node 20. |
| 2026-12-24 | `vercel.json` moved into `client/`, because Vercel imports that folder as the project root. |
| 2026-12-24 | BE-10 built. Hosting runs on Node 24. Render region set to Singapore, the closest to the Atlas cluster in Mumbai. |
| 2026-12-24 | Milestone 4 built. Daily stats live in `platform/`, because creating a share and recording a transfer both update them. |
| 2026-12-24 | A person who loses both the server and the direct connection is shown as left after about 5 seconds, instead of waiting for WebRTC to give up. |
| 2026-12-24 | Milestone 3 built. After a failed connection both sides stay connected to the server, so either one can retry. |
| 2026-12-24 | Milestone 2 built. Expired share records kept for one extra day so old links give a clear message. |
| 2026-12-24 | Development uses MongoDB Atlas too. Local Docker database removed. |
| 2026-12-24 | D5 changed from managed TURN to STUN only, to avoid relay costs. Added FE-18, moved BE-8 to optional. |
