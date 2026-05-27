type Listener<T = any> = (data: T) => void;

export class EventEmitter<Events extends Record<string, any>> {
  private listeners: Map<keyof Events, Set<Listener>> = new Map();

  public on<K extends keyof Events>(event: K, listener: Listener<Events[K]>): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(listener);
  }

  public off<K extends keyof Events>(event: K, listener: Listener<Events[K]>): void {
    const eventListeners = this.listeners.get(event);
    if (eventListeners) {
      eventListeners.delete(listener);
      if (eventListeners.size === 0) {
        this.listeners.delete(event);
      }
    }
  }

  public once<K extends keyof Events>(event: K, listener: Listener<Events[K]>): void {
    const onceListener: Listener<Events[K]> = (data) => {
      this.off(event, onceListener);
      listener(data);
    };
    this.on(event, onceListener);
  }

  public emit<K extends keyof Events>(event: K, data: Events[K]): void {
    const eventListeners = this.listeners.get(event);
    if (eventListeners) {
      eventListeners.forEach((listener) => {
        try {
          listener(data);
        } catch (error) {
          console.error(`Error in event listener for ${String(event)}:`, error);
        }
      });
    }
  }

  public removeAllListeners(): void {
    this.listeners.clear();
  }
}
