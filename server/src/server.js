import { once } from 'node:events';
import { createServer } from 'node:http';
import { createApp } from './app.js';
import { ConfigError, loadEnvFile, readConfig } from './platform/config.js';
import { connectDb, disconnectDb } from './platform/db.js';
import { createRooms } from './platform/rooms.js';
import { createSocketServer } from './platform/socket.js';
import { registerSocketHandlers } from './sockets.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

async function start() {
  loadEnvFile();
  const config = readConfig();

  await connectDb(config.mongoUri).catch((error) => {
    throw new Error(`Could not connect to MongoDB: ${error.message}`);
  });

  const io = createSocketServer(config);
  const rooms = createRooms(io);
  registerSocketHandlers(io, { rooms });

  const server = createServer(createApp({ config, rooms }));
  io.attach(server);
  server.listen(config.port);
  await once(server, 'listening');
  console.info(`Droply API listening on port ${config.port}`);

  let stopping = false;
  async function shutdown(signal) {
    if (stopping) return;
    stopping = true;
    console.info(`${signal} received, shutting down`);
    setTimeout(() => {
      console.error('Shutdown timed out');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS).unref();

    // Disconnects every socket, then closes the HTTP server too.
    await io.close();
    await disconnectDb();
    console.info('Shutdown complete');
    process.exit(0);
  }
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((error) => {
  console.error(error instanceof ConfigError ? error.message : `Startup failed: ${error.message}`);
  process.exit(1);
});
