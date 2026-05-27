import { WsClient } from '../src';

/**
 * Basic usage example demonstrating connection, authentication,
 * subscriptions, and simple requests.
 */
async function runBasicExample() {
  // 1. Initialize the client
  const client = new WsClient({
    url: 'wss://api.example.com/ws',
    connectionToken: 'YOUR_CONNECTION_TOKEN',
    reconnect: {
      enabled: true,
      retries: 5,
    },
    debug: true, // Enable for detailed logs
  });

  // 2. Set up event listeners
  client.on('connected', () => {
    console.log('✅ Connection established and authenticated');
  });

  client.on('message', (payload) => {
    console.log('📩 Received broadcast message:', payload);
  });

  client.on('error', (error) => {
    console.error('❌ SDK Error:', error.message);
  });

  client.on('disconnected', ({ code, reason }) => {
    console.log(`🔌 Disconnected (Code: ${code}, Reason: ${reason})`);
  });

  try {
    // 3. Connect to the server
    await client.connect();

    // 4. Authenticate user (Optional)
    const authInfo = await client.authUser('USER_JWT_TOKEN');
    console.log('👤 User authenticated:', authInfo.data?.user_id);

    // 5. Subscribe to a channel
    await client.subscribe('notifications.global');
    console.log('🔔 Subscribed to global notifications');

    // 6. Send a request and wait for response (Correlation ID matching handled automatically)
    console.log('📤 Sending profile request...');
    const profile = await client.request('get_profile', {
      data: { userId: '123' }
    });
    console.log('📥 Profile received:', profile.data);

    // 7. Graceful disconnect (Optional)
    // client.disconnect();

  } catch (error) {
    console.error('💥 Example failed:', error);
  }
}

runBasicExample();
