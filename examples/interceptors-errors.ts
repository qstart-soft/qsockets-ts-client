import { WsClient, TimeoutError, ProtocolError } from '../src';

/**
 * Advanced example demonstrating interceptors for logging,
 * token refreshing, and custom error handling.
 */
async function runInterceptorsExample() {
  const client = new WsClient({
    url: 'wss://api.example.com/ws',
    connectionToken: 'SECRET_TOKEN',
  });

  // --- REQUEST INTERCEPTOR ---
  // Useful for adding dynamic metadata or logging
  client.interceptors.request.use(async (config) => {
    console.log(`[Request] Outgoing: ${config.type}`);
    // You could also modify the config here (e.g., refresh a token)
    return config;
  });

  // --- RESPONSE INTERCEPTOR ---
  // Useful for global data transformation or analytics
  client.interceptors.response.use((response) => {
    console.log(`[Response] Incoming for ID: ${response.correlation_id}`);
    if (response.status === 'ok' && typeof response.data === 'object') {
      // Add a client-side timestamp to all successful responses
      (response.data as any)._receivedAt = Date.now();
    }
    return response;
  });

  // --- ERROR INTERCEPTOR ---
  // Centralized error handling and logging
  client.interceptors.error.use((error) => {
    if (error instanceof TimeoutError) {
      console.warn('⚠️ Request timed out. Checking network...');
    } else if (error instanceof ProtocolError) {
      console.error(`❌ Protocol Error [${error.code}]: ${error.message}`);
    } else {
      console.error('❌ Unexpected Error:', error);
    }
    return error;
  });

  try {
    await client.connect();

    // This request will pass through all interceptors
    const response = await client.request('get_stats');
    console.log('Stats data:', response.data);

  } catch (err) {
    // Errors are already logged by the interceptor, 
    // but you can still handle them here.
  }
}

runInterceptorsExample();
