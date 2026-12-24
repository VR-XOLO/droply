import mongoose from 'mongoose';

export async function connectDb(uri) {
  mongoose.connection.on('disconnected', () => console.warn('MongoDB disconnected'));
  mongoose.connection.on('reconnected', () => console.info('MongoDB reconnected'));
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
}

export function isDbReady() {
  return mongoose.connection.readyState === mongoose.ConnectionStates.connected;
}

export function disconnectDb() {
  return mongoose.disconnect();
}
