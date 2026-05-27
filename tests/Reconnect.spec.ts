import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { WsClient } from '../src';
import { Server } from 'mock-socket';

describe('WsClient Reconnection', () => {
  const url = 'ws://localhost:1235';
  const token = 'test-token';
  let mockServer: Server;

  beforeEach(() => {
    mockServer = new Server(url);
  });

  afterEach(() => {
    mockServer.stop();
  });

  it('should attempt to reconnect when connection is lost', async () => {
    let connectionCount = 0;
    mockServer.on('connection', (socket) => {
      connectionCount++;
      socket.on('message', (data) => {
        const msg = JSON.parse(data as string);
        if (msg.type === 'auth') {
          socket.send(JSON.stringify({ status: 'ok', correlation_id: msg.correlation_id, data: {} }));
        }
      });
    });

    const client = new WsClient({ 
      url, 
      connectionToken: token,
      reconnect: {
        enabled: true,
        baseDelay: 10,
        retries: 5
      },
      debug: true,
    });

    const reconnectingSpy = vi.fn();
    client.on('reconnecting', reconnectingSpy);

    await client.connect();
    await new Promise(resolve => setTimeout(resolve, 10));
    expect(connectionCount).toBe(1);

    // Simulate server closing connection
    mockServer.close();

    // Wait for the client to detect disconnection and start reconnecting
    // Increased wait time to ensure handleClose and first attemptReconnect are triggered
    await new Promise(resolve => setTimeout(resolve, 50));

    expect(reconnectingSpy).toHaveBeenCalled();

    // Start server again
    mockServer = new Server(url);
    mockServer.on('connection', (socket) => {
      connectionCount++;
      socket.on('message', (data) => {
        const msg = JSON.parse(data as string);
        if (msg.type === 'auth') {
          socket.send(JSON.stringify({ status: 'ok', correlation_id: msg.correlation_id, data: {} }));
        }
      });
    });

    // Wait for successful reconnect (increased)
    await new Promise(resolve => setTimeout(resolve, 800));

    expect(connectionCount).toBe(2);
    
    client.disconnect();
  });

  it('should not reconnect if isIntentionalDisconnect is true', async () => {
    mockServer.on('connection', (socket) => {
      socket.on('message', (data) => {
        const msg = JSON.parse(data as string);
        if (msg.type === 'auth') {
          socket.send(JSON.stringify({ status: 'ok', correlation_id: msg.correlation_id, data: {} }));
        }
      });
    });

    const client = new WsClient({ url, connectionToken: token });
    await client.connect();
    
    const reconnectingSpy = vi.fn();
    client.on('reconnecting', reconnectingSpy);

    client.disconnect();
    
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(reconnectingSpy).not.toHaveBeenCalled();
  });
});
