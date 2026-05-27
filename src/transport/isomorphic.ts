/**
 * Detects the environment and returns the appropriate WebSocket implementation.
 */
export async function getWebSocketImplementation(): Promise<any> {
  if (typeof global !== 'undefined' && (global as any).WebSocket) {
    return (global as any).WebSocket;
  }

  if (typeof window !== 'undefined' && window.WebSocket) {
    return window.WebSocket;
  }

  try {
    // Dynamic import to avoid bundling 'ws' for the browser if not used
    const { WebSocket } = await import('ws');
    return WebSocket;
  } catch (e) {
    throw new Error(
      'WebSocket is not available in this environment. If you are using Node.js, please install the "ws" package.'
    );
  }
}
