import { WsRequest } from '../types';
import { ValidationError } from '../errors';

export class MessageQueue {
  private queue: WsRequest[] = [];
  private maxSize: number;

  constructor(maxSize: number = 1000) {
    this.maxSize = maxSize;
  }

  public enqueue(request: WsRequest): void {
    if (this.queue.length >= this.maxSize) {
      throw new ValidationError('Queue size limit exceeded');
    }
    this.queue.push(request);
  }

  public flush(): WsRequest[] {
    const items = [...this.queue];
    this.queue = [];
    return items;
  }

  public clear(): void {
    this.queue = [];
  }

  public get size(): number {
    return this.queue.length;
  }
}
