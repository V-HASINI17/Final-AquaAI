import mongoose from 'mongoose';

let connected = false;
let connectionAttempted = false;
let lastDbError: string | null = null;

export function getMongoDbName(): string {
  const configured = process.env.MONGODB_DB_NAME?.trim();
  return configured || 'aquafarm_ai';
}

export function isMongoConfigured(): boolean {
  return Boolean((process.env.MONGODB_URI || process.env.MONGO_URI)?.trim());
}

export function isMongoConnected(): boolean {
  return connected && mongoose.connection.readyState === 1;
}

export function getMongoStatus(): {
  configured: boolean;
  connected: boolean;
  dbName: string;
  mode: 'mongodb' | 'memory';
  error: string | null;
} {
  return {
    configured: isMongoConfigured(),
    connected: isMongoConnected(),
    dbName: getMongoDbName(),
    mode: isMongoConnected() ? 'mongodb' : 'memory',
    error: lastDbError,
  };
}

export async function connectDatabase(): Promise<boolean> {
  if (isMongoConnected()) return true;
  if (connectionAttempted && !isMongoConfigured()) return false;
  connectionAttempted = true;

  const rawUri = (process.env.MONGODB_URI || process.env.MONGO_URI)?.trim();
  if (!rawUri) {
    lastDbError = null;
    console.log('[AquaFarm DB] MONGODB_URI not set — running with in-memory fallback store.');
    return false;
  }

  const dbName = getMongoDbName();
  try {
    mongoose.set('bufferCommands', false);
    mongoose.set('strictQuery', true);
    mongoose.connection.on('disconnected', () => {
      connected = false;
    });
    mongoose.connection.on('connected', () => {
      connected = true;
      lastDbError = null;
    });
    mongoose.connection.on('error', (err) => {
      connected = false;
      lastDbError = err instanceof Error ? err.message : 'Connection error';
    });

    await mongoose.connect(rawUri, {
      dbName,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 20000,
      maxPoolSize: 10,
    });

    connected = true;
    lastDbError = null;
    console.log(`[AquaFarm DB] Connected to MongoDB database "${dbName}".`);
    return true;
  } catch (err) {
    connected = false;
    lastDbError = err instanceof Error ? err.message : 'Unable to reach MongoDB server.';
    // Never log the connection URI or credentials.
    console.warn(`[AquaFarm DB] Could not connect to MongoDB (${lastDbError}). Falling back to in-memory store.`);
    return false;
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect().catch(() => {});
  }
  connected = false;
}
