import React, { useEffect, useState, useCallback } from 'react';
import { WsClient }  from '../src';

// 1. Create a single client instance (or use a Provider)
const client = new WsClient({
  url: 'wss://api.example.com/ws',
  connectionToken: 'YOUR_TOKEN',
});

export const QSocketsComponent: React.FC = () => {
  const [isConnected, setIsConnected] = useState(false);
  const [messages, setMessages] = useState<any[]>([]);
  const [lastError, setLastError] = useState<string | null>(null);

  // 2. Handle connection lifecycle
  useEffect(() => {
    const onConnected = () => {
      setIsConnected(true);
      setLastError(null);
    };
    const onDisconnected = () => setIsConnected(false);
    const onError = (err: Error) => setLastError(err.message);
    const onMessage = (msg: any) => {
      setMessages((prev) => [...prev.slice(-19), msg]); // Keep last 20 messages
    };

    client.on('connected', onConnected);
    client.on('disconnected', onDisconnected);
    client.on('error', onError);
    client.on('message', onMessage);

    client.connect();

    // 3. Cleanup on unmount
    return () => {
      client.off('connected', onConnected);
      client.off('disconnected', onDisconnected);
      client.off('error', onError);
      client.off('message', onMessage);
      // We don't call client.disconnect() here if we want the connection 
      // to persist across page navigations (if client is global).
    };
  }, []);

  const handleSubscribe = useCallback(async () => {
    try {
      await client.subscribe('updates.realtime');
      alert('Subscribed successfully!');
    } catch (err: any) {
      setLastError(err.message);
    }
  }, []);

  return (
    <div style={{ padding: '20px', fontFamily: 'sans-serif' }}>
      <h1>Q.Sockets React Example</h1>
      
      <div style={{ marginBottom: '10px' }}>
        Status: 
        <span style={{ color: isConnected ? 'green' : 'red', fontWeight: 'bold' }}>
          {isConnected ? ' Connected' : ' Disconnected'}
        </span>
      </div>

      {lastError && (
        <div style={{ color: 'white', background: 'red', padding: '10px', marginBottom: '10px' }}>
          Error: {lastError}
        </div>
      )}

      <button onClick={handleSubscribe} disabled={!isConnected}>
        Subscribe to Updates
      </button>

      <h3>Recent Messages:</h3>
      <ul>
        {messages.map((m, i) => (
          <li key={i}>{JSON.stringify(m)}</li>
        ))}
      </ul>
    </div>
  );
};
