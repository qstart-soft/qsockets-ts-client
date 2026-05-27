import {
  WsClientOptions,
  WsRequest,
  WsResponse,
  WsEvents,
  Interceptors,
  WsSystemResponse,
} from '../types';
import { EventEmitter } from '../events/EventEmitter';
import { InterceptorManagerImpl } from '../interceptors/InterceptorManager';
import { MessageQueue } from '../queue/MessageQueue';
import { ReconnectStrategy } from '../reconnect/ReconnectStrategy';
import { getWebSocketImplementation } from '../transport/isomorphic';
import {
  ConnectionError,
  AuthError,
  TimeoutError,
  ProtocolError,
} from '../errors';

export class WsClient extends EventEmitter<WsEvents> {
  private ws: WebSocket | null = null;
  private options: Required<WsClientOptions>;
  private reconnectStrategy: ReconnectStrategy;
  private reconnecting = false;
  private connecting = false;
  private queue: MessageQueue;
  private pendingRequests = new Map<
    string,
    {
      resolve: (res: WsResponse) => void;
      reject: (err: Error) => void;
      timeoutId: ReturnType<typeof setTimeout>;
    }
  >();

  public readonly interceptors: Interceptors;
  private isIntentionalDisconnect = false;
  private isAuthenticated = false;
  private subscriptions = new Set<string>();

  constructor(options: WsClientOptions) {
    super();
    this.options = {
      url: options.url,
      connectionToken: options.connectionToken,
      reconnect: {
        enabled: true,
        retries: 10,
        baseDelay: 1000,
        maxDelay: 30000,
        jitter: true,
        ...options.reconnect,
      },
      timeout: options.timeout ?? 10000,
      heartbeatInterval: options.heartbeatInterval ?? 10000,
      maxQueueSize: options.maxQueueSize ?? 1000,
      debug: options.debug ?? false,
      serializer: options.serializer ?? JSON.stringify,
      deserializer: options.deserializer ?? JSON.parse,
    };

    this.reconnectStrategy = new ReconnectStrategy(this.options.reconnect);
    this.queue = new MessageQueue(this.options.maxQueueSize);
    this.interceptors = {
      request: new InterceptorManagerImpl<WsRequest>(),
      response: new InterceptorManagerImpl<WsResponse>(),
      error: new InterceptorManagerImpl<Error | WsResponse>(),
    };
  }

  public async connect(): Promise<void> {
    if (this.connecting || this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.connecting = true;

    this.reconnectStrategy.reset();
    this.isAuthenticated = false;
    this.isIntentionalDisconnect = false;
    try {
      await this.establishConnection();
    } catch (error) {
      // If the first connection attempt fails, we don't auto-reconnect 
      // by default, unless the user wants to.
      // But typically connect() should throw if it fails.
      throw error;
    } finally {
      this.connecting = false;
    }
  }

  private async establishConnection(): Promise<void> {
    if (this.ws && (this.ws.readyState === WebSocket.CONNECTING || this.ws.readyState === WebSocket.OPEN)) {
      return;
    }

    // Cleanup previous instance just in case
    this.cleanupWebSocket();

    try {
      const WS = await getWebSocketImplementation();
      this.ws = new WS(this.options.url);

      if (!this.ws) throw new ConnectionError('Failed to initialize WebSocket');

      return new Promise((resolve, reject) => {
        const onOpen = async () => {
          if (!this.ws) return;

          this.ws.onopen = null;
          this.ws.onerror = null;

          try {
            await this.handleOpen();
            resolve();
          } catch (e) {
            reject(e);
          }
        };

        const onError = (error: any) => {
          if (!this.ws) return;

          this.ws.onopen = null;
          this.ws.onerror = null;

          this.handleError(error);
          reject(error);
        };

        const onClose = (event: CloseEvent) => {
          if (!this.ws) return;

          this.cleanupWebSocket();
          this.handleClose(event);
          reject(new ConnectionError('Connection closed during handshake'));
        };

        this.ws!.onopen = onOpen;
        this.ws!.onmessage = (event) => this.handleMessage(event);
        this.ws!.onerror = onError;
        this.ws!.onclose = onClose;
      });
    } catch (error) {
      this.emit('error', error as Error);
      throw error;
    }
  }

  private cleanupWebSocket() {
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onerror = null;
      this.ws.onclose = null;
      try {
        if (this.ws.readyState === 0 || this.ws.readyState === 1) {
          this.ws.close();
        }
      } catch (e) {
        // Ignore close errors
      }
      this.ws = null;
    }
  }

  private async handleOpen() {
    this.log('WebSocket connected, authenticating...');
    try {
      const authResponse = await this.sendSystemRequest('auth', {
        token: this.options.connectionToken,
      });

      if (authResponse.status !== 'ok') {
        throw new AuthError(
          (authResponse.data as any)?.message || 'Auth failed',
          (authResponse.data as any)?.code
        );
      }

      this.isAuthenticated = true;
      this.reconnectStrategy.reset();
      this.emit('connected', undefined);
      this.emit('auth_success', authResponse as WsSystemResponse);

      await this.resubscribe();
      this.flushQueue();
    } catch (error) {
      this.isAuthenticated = false;
      this.emit('auth_failed', error as Error);

      if (this.ws) {
        this.ws.close();
      }

      throw error;
    }
  }

  private async handleMessage(event: MessageEvent) {
    this.emit('raw_message', event);

    let response;

    try {
      response = this.options.deserializer(event.data) as WsResponse;
    } catch (error) {
      this.log('Failed to parse message', error);
      this.emit('error', new ProtocolError('Invalid JSON response'));

      return;
    }

    try {
      await this.processResponse(response);
    } catch (error) {
      this.emit('error', error as Error);
    }
  }

  private async processResponse(response: WsResponse) {
    const correlationId = response.correlation_id;

    // Run response interceptors
    try {
      response = await (
        this.interceptors.response as InterceptorManagerImpl<WsResponse>
      ).run(response);
    } catch (error) {
      await this.handleProcessedError(error as Error, correlationId);
      return;
    }

    if (correlationId && this.pendingRequests.has(correlationId)) {
      const pending = this.pendingRequests.get(correlationId)!;
      clearTimeout(pending.timeoutId);
      this.pendingRequests.delete(correlationId);

      if (response.status === 'error') {
        const error = new ProtocolError(
          (response.data as any)?.message || 'Unknown error',
          (response.data as any)?.code
        );
        const interceptedError = await (
          this.interceptors.error as InterceptorManagerImpl<Error | WsResponse>
        ).run(error);
        pending.reject(interceptedError as Error);
      } else {
        pending.resolve(response);
      }
    } else {
      this.emit('message', response);
    }
  }

  private async handleProcessedError(error: Error, correlationId?: string) {
    const interceptedError = await (
      this.interceptors.error as InterceptorManagerImpl<Error | WsResponse>
    ).run(error);
    if (correlationId && this.pendingRequests.has(correlationId)) {
      const pending = this.pendingRequests.get(correlationId)!;
      clearTimeout(pending.timeoutId);
      this.pendingRequests.delete(correlationId);
      pending.reject(interceptedError as Error);
    } else {
      this.emit('error', interceptedError as Error);
    }
  }

  private handleError(error: any) {
    this.log('WebSocket error', error);
    this.emit('error', error);
  }

  private handleClose(event: CloseEvent) {
    this.isAuthenticated = false;
    this.cleanupWebSocket();

    if (this.pendingRequests.size > 0) {
      this.rejectAllPending(new ConnectionError('Connection closed'));
    }

    this.emit('disconnected', {
      code: event.code,
      reason: event.reason,
      wasClean: event.wasClean,
    });

    if (!this.isIntentionalDisconnect && this.reconnectStrategy.isEnabled) {
      this.log('Scheduling reconnect...');
      this.attemptReconnect();
    }
  }

  private async attemptReconnect() {
    if (this.isIntentionalDisconnect || !this.reconnectStrategy.canReconnect) {
      this.log('Reconnect aborted: intentional or max attempts reached');
      return;
    }

    if (this.reconnecting) return;

    this.reconnecting = true;

    const delay = this.reconnectStrategy.getNextDelay();
    const attempt = this.reconnectStrategy.currentAttempt + 1;

    this.emit('reconnecting', { attempt, delay });
    this.log(`Attempting reconnect ${attempt} in ${delay}ms`);

    try {
      await this.reconnectStrategy.schedule(() => this.establishConnection());
      this.log(`Reconnect attempt ${attempt} successful`);
      this.emit('reconnected', { attempt });
    } catch (error) {
      this.reconnecting = false;
      this.log(`Reconnect attempt ${attempt} failed:`, error);
      // Logic moved to next tick to avoid deep recursion if delay is 0
      setTimeout(() => this.attemptReconnect(), 0);
    }

    this.reconnecting = false;
  }

  public async request<TReq = any, TRes = any>(
    type: string,
    payload: Omit<WsRequest<TReq>, 'type' | 'correlation_id'> = {}
  ): Promise<WsResponse<TRes>> {
    let request: WsRequest = {
      type,
      correlation_id: crypto.randomUUID(),
      ...payload,
    };

    // Run request interceptors
    request = await (
      this.interceptors.request as InterceptorManagerImpl<WsRequest>
    ).run(request);

    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.isAuthenticated) {
      if (this.isIntentionalDisconnect) {
        throw new ConnectionError('Client is disconnected');
      }
      this.log('Socket not ready, queuing request', request.type);
      return new Promise((resolve, reject) => {
        this.queue.enqueue(request);
        // Note: For queued requests, the promise won't resolve until they are actually sent and a response is received.
        // This is a simple implementation. In a more complex one, we might need a way to track these.
        // For now, we'll just queue them and flush them after reconnect.
        // However, the caller expects a Promise.
        // We need a map for queued requests too if we want to resolve them.
        // Let's simplify: only allow request() when connected, or use a sophisticated queue.
        // Given requirements, let's use a simpler approach:
        this.pendingRequests.set(request.correlation_id!, {
          resolve: resolve as any,
          reject,
          timeoutId: setTimeout(() => {
            this.pendingRequests.delete(request.correlation_id!);
            reject(new TimeoutError('Request timed out in queue'));
          }, this.options.timeout),
        });
      });
    }

    return this.send(request);
  }

  private send<TRes = any>(request: WsRequest): Promise<WsResponse<TRes>> {
    return new Promise((resolve, reject) => {
      const correlationId = request.correlation_id!;

      const timeoutId = setTimeout(() => {
        if (this.pendingRequests.has(correlationId)) {
          this.pendingRequests.delete(correlationId);
          reject(new TimeoutError('Request timed out'));
        }
      }, this.options.timeout);

      this.pendingRequests.set(correlationId, {
        resolve: resolve as any,
        reject,
        timeoutId,
      });

      try {
        this.ws!.send(this.options.serializer(request));
      } catch (error) {
        clearTimeout(timeoutId);
        this.pendingRequests.delete(correlationId);
        reject(error);
      }
    });
  }

  private async sendSystemRequest(
    type: string,
    payload: any = {}
  ): Promise<WsResponse> {
    const request: WsRequest = {
      type,
      correlation_id: crypto.randomUUID(),
      ...payload,
    };
    return new Promise((resolve, reject) => {
      const correlationId = request.correlation_id!;
      const timeoutId = setTimeout(() => {
        this.pendingRequests.delete(correlationId);
        reject(new TimeoutError(`System request ${type} timed out`));
      }, this.options.timeout);

      this.pendingRequests.set(correlationId, {
        resolve,
        reject,
        timeoutId,
      });

      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        reject(new ConnectionError('Socket not connected'))
        return;
      }

      this.ws.send(this.options.serializer(request));
    });
  }

  private flushQueue() {
    const items = this.queue.flush();
    items.forEach((request) => {
      this.log('Flushing queued request', request.type);
      try {
        this.ws!.send(this.options.serializer(request));
      } catch (error) {
        this.handleProcessedError(
          error as Error,
          request.correlation_id
        );
      }
    });
  }

  private async resubscribe() {
    for (const event of this.subscriptions) {
      this.log('Auto-resubscribing to', event);
      await this.request('subscribe', { event }).catch((err) => {
        this.log(`Failed to resubscribe to ${event}`, err);
      });
    }
  }

  public async authUser(token: string): Promise<WsSystemResponse> {
    const res = await this.request('user_auth', { token });
    if (res.status === 'ok') {
      this.emit('user_auth', res as WsSystemResponse);
    }
    return res as WsSystemResponse;
  }

  public async logout(): Promise<WsSystemResponse> {
    const res = await this.request('logout');
    if (res.status === 'ok') {
      this.emit('logout', res as WsSystemResponse);
    }
    return res as WsSystemResponse;
  }

  public async subscribe(event: string): Promise<WsSystemResponse> {
    const res = await this.request('subscribe', { event });
    if (res.status === 'ok') {
      this.subscriptions.add(event);
      this.emit('subscribe', res as WsSystemResponse);
    }
    return res as WsSystemResponse;
  }

  public async unsubscribe(event: string): Promise<WsSystemResponse> {
    const res = await this.request('unsubscribe', { event });
    if (res.status === 'ok') {
      this.subscriptions.delete(event);
      this.emit('unsubscribe', res as WsSystemResponse);
    }
    return res as WsSystemResponse;
  }

  public disconnect() {
    this.isIntentionalDisconnect = true;
    this.reconnectStrategy.stop();
    if (this.ws) {
      const socket = this.ws;
      this.cleanupWebSocket();
      try {
        if (socket.readyState === 0 || socket.readyState === 1) {
          socket.close(1000, 'Intentional disconnect');
        }
      } catch (e) {
        // Ignore
      }
    }
    
    if (this.pendingRequests.size > 0) {
      this.rejectAllPending(new ConnectionError('Client disconnected'));
    }
  }

  public destroy() {
    this.disconnect();
    this.removeAllListeners();
    this.subscriptions.clear();
    this.queue.clear();
  }

  private rejectAllPending(error: Error) {
    for (const { reject, timeoutId } of this.pendingRequests.values()) {
      clearTimeout(timeoutId);
      reject(error);
    }
    this.pendingRequests.clear();
  }

  private log(message: string, ...args: any[]) {
    if (this.options.debug) {
      console.log(`[WsClient] ${message}`, ...args);
    }
  }
}
