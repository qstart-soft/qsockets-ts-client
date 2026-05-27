import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { WsClient } from '../src';
import { Server } from 'mock-socket';

describe('WsClient User Auth & Lifecycle', () => {
  const url = 'ws://localhost:1237';
  const token = 'test-token';
  let mockServer: Server;

  beforeEach(() => {
    mockServer = new Server(url);
    mockServer.on('connection', (socket) => {
      socket.on('message', (data) => {
        const msg = JSON.parse(data as string);
        if (msg.type === 'auth') {
          socket.send(JSON.stringify({ status: 'ok', correlation_id: msg.correlation_id, data: {} }));
        } else if (msg.type === 'user_auth') {
          socket.send(JSON.stringify({ status: 'ok', correlation_id: msg.correlation_id, data: { user_id: '123' } }));
        } else if (msg.type === 'logout') {
          socket.send(JSON.stringify({ status: 'ok', correlation_id: msg.correlation_id, data: {} }));
        } else if (msg.type === 'subscribe') {
          socket.send(JSON.stringify({ status: 'ok', correlation_id: msg.correlation_id, data: { event: msg.event } }));
        }
      });
    });
  });

  afterEach(() => {
    mockServer.stop();
  });

  it('should authenticate user and emit event', async () => {
    const client = new WsClient({ url, connectionToken: token });
    await client.connect();

    const authSpy = vi.fn();
    client.on('user_auth', authSpy);

    const res = await client.authUser('user-jwt');
    expect(res.status).toBe('ok');
    expect(res.data.user_id).toBe('123');
    expect(authSpy).toHaveBeenCalled();

    client.disconnect();
  });

  it('should handle logout', async () => {
    const client = new WsClient({ url, connectionToken: token });
    await client.connect();

    const logoutSpy = vi.fn();
    client.on('logout', logoutSpy);

    const res = await client.logout();
    expect(res.status).toBe('ok');
    expect(logoutSpy).toHaveBeenCalled();

    client.disconnect();
  });

  it('should handle subscriptions', async () => {
    const client = new WsClient({ url, connectionToken: token });
    await client.connect();

    const subSpy = vi.fn();
    client.on('subscribe', subSpy);

    const res = await client.subscribe('test-event');
    expect(res.status).toBe('ok');
    expect(subSpy).toHaveBeenCalled();

    client.disconnect();
  });
});
