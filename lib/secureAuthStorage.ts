import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

type AuthStorage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

const CHUNK_MANIFEST_PREFIX = '__secure_auth_chunks_v1__:';
const MAX_SECURE_STORE_CHUNK_BYTES = 1800;
let generationCounter = 0;

interface ChunkManifest {
  generation: string;
  count: number;
}

function getChunkManifest(value: string): ChunkManifest | null {
  if (!value.startsWith(CHUNK_MANIFEST_PREFIX)) {
    return null;
  }

  const match = /^__secure_auth_chunks_v1__:([a-z0-9-]+):([1-9]\d*)$/.exec(value);
  if (!match) {
    throw new Error('The saved authentication session has an invalid chunk manifest.');
  }

  const count = Number(match[2]);
  if (!Number.isSafeInteger(count)) {
    throw new Error('The saved authentication session has an invalid chunk count.');
  }

  return { generation: match[1], count };
}

function getChunkKey(key: string, generation: string, index: number): string {
  return `${key}.chunk.${generation}.${index}`;
}

function getChunkKeys(key: string, manifest: ChunkManifest): string[] {
  return Array.from({ length: manifest.count }, (_, index) =>
    getChunkKey(key, manifest.generation, index),
  );
}

function splitUtf8(value: string): string[] {
  const bytes = new TextEncoder().encode(value);
  const decoder = new TextDecoder();
  const chunks: string[] = [];

  for (let start = 0; start < bytes.length;) {
    let end = Math.min(start + MAX_SECURE_STORE_CHUNK_BYTES, bytes.length);
    while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) {
      end -= 1;
    }

    chunks.push(decoder.decode(bytes.subarray(start, end)));
    start = end;
  }

  return chunks;
}

function createGeneration(): string {
  generationCounter += 1;
  return `${Date.now().toString(36)}-${generationCounter.toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

async function removeChunks(key: string, manifest: ChunkManifest): Promise<void> {
  await Promise.all(
    getChunkKeys(key, manifest).map((chunkKey) =>
      SecureStore.deleteItemAsync(chunkKey),
    ),
  );
}

async function readSecureValue(key: string): Promise<string | null> {
  const value = await SecureStore.getItemAsync(key);
  if (value === null) {
    return null;
  }

  const manifest = getChunkManifest(value);
  if (!manifest) {
    return value;
  }

  const chunks = await Promise.all(
    getChunkKeys(key, manifest).map((chunkKey) =>
      SecureStore.getItemAsync(chunkKey),
    ),
  );
  if (chunks.some((chunk) => chunk === null)) {
    throw new Error('The saved authentication session is incomplete.');
  }

  return chunks.join('');
}

async function writeSecureValue(key: string, value: string): Promise<void> {
  const previousValue = await SecureStore.getItemAsync(key);
  const previousManifest = previousValue
    ? getChunkManifest(previousValue)
    : null;
  const encodedValue = new TextEncoder().encode(value);

  if (encodedValue.length <= MAX_SECURE_STORE_CHUNK_BYTES) {
    await SecureStore.setItemAsync(key, value);
    if (previousManifest) {
      await removeChunks(key, previousManifest);
    }
    return;
  }

  const generation = createGeneration();
  const chunks = splitUtf8(value);
  const manifest = `${CHUNK_MANIFEST_PREFIX}${generation}:${chunks.length}`;
  const chunkKeys = chunks.map((_, index) =>
    getChunkKey(key, generation, index),
  );

  try {
    await Promise.all(
      chunks.map((chunk, index) =>
        SecureStore.setItemAsync(chunkKeys[index], chunk),
      ),
    );
    await SecureStore.setItemAsync(key, manifest);
  } catch (writeError) {
    try {
      await Promise.all(
        chunkKeys.map((chunkKey) => SecureStore.deleteItemAsync(chunkKey)),
      );
    } catch (cleanupError) {
      throw new Error(
        'The authentication session could not be stored, and partial secure-storage chunks could not be removed.',
        { cause: new AggregateError([writeError, cleanupError]) },
      );
    }
    throw writeError;
  }

  if (previousManifest) {
    await removeChunks(key, previousManifest);
  }
}

export function createSecureAuthStorage(): AuthStorage {
  if (Platform.OS === 'web') {
    return {
      getItem: (key) => AsyncStorage.getItem(key),
      setItem: (key, value) => AsyncStorage.setItem(key, value),
      removeItem: (key) => AsyncStorage.removeItem(key),
    };
  }

  return {
    async getItem(key) {
      const secureValue = await readSecureValue(key);
      if (secureValue !== null) {
        return secureValue;
      }

      const legacyValue = await AsyncStorage.getItem(key);
      if (legacyValue === null) {
        return null;
      }

      await writeSecureValue(key, legacyValue);
      await AsyncStorage.removeItem(key);
      return legacyValue;
    },
    async setItem(key, value) {
      await writeSecureValue(key, value);
      await AsyncStorage.removeItem(key);
    },
    async removeItem(key) {
      const secureValue = await SecureStore.getItemAsync(key);
      const manifest = secureValue ? getChunkManifest(secureValue) : null;
      await SecureStore.deleteItemAsync(key);
      if (manifest) {
        await removeChunks(key, manifest);
      }
      await AsyncStorage.removeItem(key);
    },
  };
}
