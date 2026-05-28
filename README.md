# Q.Sockets TS Client

Production-ready WebSocket SDK for Q.Sockets. Isomorphic, typed, and extensible. https://qsockets.ru/en

[![GitHub](https://img.shields.io/github/stars/qstart-soft/qsockets-ts-client.svg?style=social)](https://github.com/qstart-soft/qsockets-ts-client)
https://github.com/qstart-soft/qsockets-ts-client


[![npm version](https://img.shields.io/npm/v/@qstart/qsockets-client.svg)](https://www.npmjs.com/package/@qstart/qsockets-client)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

[Русская версия (Russian Version)](./README.ru.md)

## Features

- **Isomorphic**: Works in Node.js, Browsers, and React Native.
- **Connection Lifecycle**: Auto-reconnect with exponential backoff and jitter.
- **Authentication**: Built-in support for connection and user-level auth.
- **Typed API**: Full TypeScript support with generics for requests and responses.
- **Interceptors**: Axios-like request/response/error interceptors.
- **Message Queue**: Buffers messages when offline.
- **Subscription Management**: Automated resubscribe after reconnection.
- **Custom Messages**: Support for correlation_id matching and timeouts.

## Installation

### Node.js / TypeScript / JavaScript

```bash
npm install @qstart/qsockets-client
# or
yarn add @qstart/qsockets-client
# or
pnpm add @qstart/qsockets-client
```

### React

The SDK is framework-agnostic, but you can easily use it with React hooks:

```typescript
import { useEffect, useState } from 'react';
import { WsClient } from '@qstart/qsockets-client';

const client = new WsClient({
  url: 'wss://api.example.com/ws',
  connectionToken: 'your-token'
});

function App() {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    client.on('connected', () => setConnected(true));
    client.on('disconnected', () => setConnected(false));
    client.connect();
    
    return () => {
      client.disconnect();
    };
  }, []);

  return <div>Status: {connected ? 'Connected' : 'Disconnected'}</div>;
}
```

## Quick Start

```typescript
import { WsClient } from '@qstart/qsockets-client';

const client = new WsClient({
  url: 'wss://api.example.com/ws',
  connectionToken: 'SECRET_TOKEN',
  reconnect: {
    enabled: true,
    retries: 5
  }
});

// 1. Connect
await client.connect();

// 2. User Authentication (Optional)
await client.authUser('USER_JWT');

// 3. Subscribe to events
await client.subscribe('orders.updates');

client.on('message', (msg) => {
  console.log('Received:', msg);
});

// 4. Send Request (with correlation_id matching)
const response = await client.request({
  type: 'get_profile',
  data: { id: '123' }
});
```

## API Reference

### WsClient Configuration

```typescript
const client = new WsClient({
  url: string;               // WebSocket URL
  connectionToken: string;    // Secret connection token
  reconnect?: {
    enabled?: boolean;       // Enable auto-reconnect (default: true)
    retries?: number;       // Max retries (default: 10)
    baseDelay?: number;     // Initial delay in ms (default: 1000)
    maxDelay?: number;      // Max delay in ms (default: 30000)
    jitter?: boolean;       // Add randomness to delay (default: true)
  };
  timeout?: number;          // Request timeout in ms (default: 10000)
  debug?: boolean;           // Enable logging (default: false)
});
```

### Core Methods

- `await client.connect()`: Connect and authenticate the connection.
- `await client.authUser(token)`: Authenticate the user session.
- `await client.logout()`: Logout the user.
- `await client.subscribe(event)`: Subscribe to an event/channel.
- `await client.unsubscribe(event)`: Unsubscribe from an event.
- `await client.request(type, payload)`: Send a custom request and wait for a response.
- `client.disconnect()`: Gracefully disconnect.
- `client.destroy()`: Cleanup all listeners and disconnect.

### Events

The `WsClient` extends a typed EventEmitter. Available events:

- `connected`: Successfully connected and authenticated.
- `disconnected`: Connection lost.
- `reconnecting`: Attempting to reconnect.
- `reconnected`: Successfully reconnected.
- `message`: Incoming data message (not a response to a request).
- `raw_message`: Raw WebSocket message event.
- `error`: Protocol or connection error.
- `auth_success` / `auth_failed`: Connection auth status.
- `user_auth`: User authentication status.
- `logout`: User logout status.
- `subscribe` / `unsubscribe`: Subscription status.

### Interceptors

Axios-like interceptors for requests, responses, and errors.

```typescript
// Request Interceptor
client.interceptors.request.use(async (config) => {
  console.log('Sending request:', config.type);
  return config;
});

// Response Interceptor
client.interceptors.response.use((response) => {
  console.log('Global response handler:', response);
  return response;
});

// Error Interceptor
client.interceptors.error.use((error) => {
  console.error('Intercepted error:', error);
  return error;
});
```

## Advanced Examples

Check the [examples](./examples) directory for production-grade usage scenarios:
- [Basic Usage](./examples/basic-usage.ts)
- [React Integration](./examples/react-integration.tsx)
- [Error Handling & Interceptors](./examples/interceptors-errors.ts)

## License

MIT
