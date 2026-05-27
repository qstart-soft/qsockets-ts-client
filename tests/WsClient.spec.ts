import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { WsClient } from '../src';
import { Server } from 'mock-socket';

describe('WsClient', () => {
  const url = 'ws://localhost:1234';
  const token = 'test-token';
  let mockServer: Server;

  beforeEach(() => {
    mockServer = new Server(url);
    vi.clearAllMocks();
  });

  afterEach(() => {
    mockServer.stop();
  });

  it('should connect and authenticate', async () => {
    mockServer.on('connection', (socket) => {
      socket.on('message', (data) => {
        const msg = JSON.parse(data as string);
        if (msg.type === 'auth' && msg.token === token) {
          socket.send(JSON.stringify({
            status: 'ok',
            correlation_id: msg.correlation_id,
            data: { code: 'connection_authenticated', message: 'Connected' }
          }));
        }
      });
    });

    const client = new WsClient({ url, connectionToken: token });
    await client.connect();
    expect(client).toBeDefined();
    await new Promise(resolve => setTimeout(resolve, 10));
    client.disconnect();
  });

  it('should handle custom requests', async () => {
    mockServer.on('connection', (socket) => {
      socket.on('message', (data) => {
        const msg = JSON.parse(data as string);
        if (msg.type === 'auth') {
          socket.send(JSON.stringify({ status: 'ok', correlation_id: msg.correlation_id, data: {} }));
        } else if (msg.type === 'custom') {
          socket.send(JSON.stringify({
            status: 'ok',
            correlation_id: msg.correlation_id,
            data: { result: 'success' }
          }));
        }
      });
    });

    const client = new WsClient({ url, connectionToken: token });
    await client.connect();
    const res = await client.request('custom', { data: { foo: 'bar' } });
    expect(res.data).toEqual({ result: 'success' });
    await new Promise(resolve => setTimeout(resolve, 10));
    client.disconnect();
  });

  it('should support interceptors', async () => {
    mockServer.on('connection', (socket) => {
      socket.on('message', (data) => {
        const msg = JSON.parse(data as string);
        if (msg.type === 'auth') {
          socket.send(JSON.stringify({ status: 'ok', correlation_id: msg.correlation_id, data: {} }));
        } else {
          socket.send(JSON.stringify({ status: 'ok', correlation_id: msg.correlation_id, data: msg.data }));
        }
      });
    });

    const client = new WsClient({ url, connectionToken: token });
    
    client.interceptors.request.use((req) => {
      if (req.type === 'custom') {
        req.data = { ...req.data, intercepted: true };
      }
      return req;
    });

    client.interceptors.response.use((res) => {
      if (typeof res.data === 'object') {
        res.data = { ...res.data, modified: true };
      }
      return res;
    });

    await client.connect();
    const res = await client.request('custom', { data: { original: true } });
    expect(res.data).toEqual({ original: true, intercepted: true, modified: true });
    await new Promise(resolve => setTimeout(resolve, 10));
    client.disconnect();
  });
});
