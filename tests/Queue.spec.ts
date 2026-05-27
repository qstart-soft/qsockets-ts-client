import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { WsClient } from '../src';
import { Server } from 'mock-socket';

describe('WsClient Message Queuing', () => {
  const url = 'ws://localhost:1236';
  const token = 'test-token';
  let mockServer: Server;

  beforeEach(() => {
    mockServer = new Server(url);
  });

  afterEach(() => {
    mockServer.stop();
  });

  it('should queue messages when disconnected and flush after connect', async () => {
    const client = new WsClient({ url, connectionToken: token });

    // Send request while disconnected
    const requestPromise = client.request('test_message', { data: { foo: 'bar' } });

    mockServer.on('connection', (socket) => {
      socket.on('message', (data) => {
        const msg = JSON.parse(data as string);
        if (msg.type === 'auth') {
          socket.send(JSON.stringify({ status: 'ok', correlation_id: msg.correlation_id, data: {} }));
        } else if (msg.type === 'test_message') {
          socket.send(JSON.stringify({ status: 'ok', correlation_id: msg.correlation_id, data: { received: true } }));
        }
      });
    });

    await client.connect();
    const response = await requestPromise;

    expect(response.status).toBe('ok');
    expect(response.data).toEqual({ received: true });
    
    client.disconnect();
  });

  it('should timeout queued messages if they stay too long', async () => {
    const client = new WsClient({ 
      url, 
      connectionToken: token,
      timeout: 100 
    });

    const requestPromise = client.request('test_timeout');

    await expect(requestPromise).rejects.toThrow('Request timed out in queue');
  });
});
