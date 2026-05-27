export type WsMessageType = 'auth' | 'user_auth' | 'subscribe' | 'unsubscribe' | 'logout' | 'custom' | string;

export interface WsRequest<T = any> {
  type: WsMessageType;
  correlation_id?: string;
  token?: string;
  event?: string;
  data?: T;
}

export interface WsResponse<T = any> {
  status: string;
  correlation_id: string;
  data: T | string;
}

export interface SystemResponseData {
  code?: string;
  message?: string;
  [key: string]: any;
}

export type WsSystemResponse = WsResponse<SystemResponseData>;

export interface WsEvents {
  connected: void;
  disconnected: { code: number; reason: string; wasClean: boolean };
  reconnecting: { attempt: number; delay: number };
  reconnected: { attempt: number };
  message: WsResponse;
  raw_message: MessageEvent;
  error: Error;
  auth_success: WsSystemResponse;
  auth_failed: Error;
  user_auth: WsSystemResponse;
  logout: WsSystemResponse;
  subscribe: WsSystemResponse;
  unsubscribe: WsSystemResponse;
  [key: string]: any;
}

export interface ReconnectOptions {
  enabled?: boolean;
  retries?: number;
  baseDelay?: number;
  maxDelay?: number;
  jitter?: boolean;
}

export interface WsClientOptions {
  url: string;
  connectionToken: string;
  reconnect?: ReconnectOptions;
  timeout?: number;
  heartbeatInterval?: number;
  maxQueueSize?: number;
  debug?: boolean;
  serializer?: (data: any) => string;
  deserializer?: (data: string) => any;
}

export type Interceptor<T> = (data: T) => T | Promise<T>;

export interface Interceptors {
  request: InterceptorManager<WsRequest>;
  response: InterceptorManager<WsResponse>;
  error: InterceptorManager<Error | WsResponse>;
}

export interface InterceptorManager<T> {
  use(interceptor: Interceptor<T>): number;
  eject(id: number): void;
}
