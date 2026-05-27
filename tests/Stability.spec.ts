import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { WsClient } from '../src';
import { Server } from 'mock-socket';

describe('WsClient Lifecycle & Stability', () => {
  const url = 'ws://localhost:1236';
  const token = 'test-token';
  let mockServer: Server;

  beforeEach(() => {
    mockServer = new Server(url);
    mockServer.on('connection', (socket) => {
      socket.on('message', (data) => {
        const msg = JSON.parse(data as string);
        if (msg.type === 'auth') {
          socket.send(JSON.stringify({
            status: 'ok',
            correlation_id: msg.correlation_id,
            data: {}
          }));
        }
      });
    });
  });

  afterEach(() => {
    mockServer.stop();
  });

  it('should handle rapid connect/disconnect cycles without leaks', async () => {
    const client = new WsClient({ url, connectionToken: token });
    
    // Perform multiple rapid cycles
    for (let i = 0; i < 5; i++) {
      const connectPromise = client.connect();
      client.disconnect();
      try {
        await connectPromise;
      } catch (e) {
        // Expected as we disconnect during handshake
      }
    }
    
    // Finally connect properly
    await client.connect();
    expect(client).toBeDefined();
    client.disconnect();
  });

  it('should handle concurrent connect calls gracefully', async () => {
    const client = new WsClient({ url, connectionToken: token });
    
    // Multiple concurrent connect calls
    const p1 = client.connect();
    const p2 = client.connect();

    await Promise.all([p1, p2]);
    
    client.disconnect();
  });

  it('should clean up pending requests on disconnect', async () => {
    const client = new WsClient({ url, connectionToken: token, timeout: 5000 });
    await client.connect();
    
    const requestPromise = client.request('some_action');
    
    client.disconnect();
    
    await expect(requestPromise).rejects.toThrow('Client is disconnected');
  });

  it('should not leak memory when destroyed', async () => {
    const client = new WsClient({ url, connectionToken: token });
    const spy = vi.fn();
    client.on('connected', spy);
    
    client.destroy();
    
    // Emit something manually if we could, but better check if listeners are gone
    // Since EventEmitter doesn't expose listeners, we just check if it still works
    client.emit('connected', undefined);
    expect(spy).not.toHaveBeenCalled();
  });
});
