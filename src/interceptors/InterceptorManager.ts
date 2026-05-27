import { Interceptor, InterceptorManager } from '../types';

export class InterceptorManagerImpl<T> implements InterceptorManager<T> {
  private interceptors: Map<number, Interceptor<T>> = new Map();
  private nextId = 0;

  public use(interceptor: Interceptor<T>): number {
    const id = this.nextId++;
    this.interceptors.set(id, interceptor);
    return id;
  }

  public eject(id: number): void {
    this.interceptors.delete(id);
  }

  public async run(data: T): Promise<T> {
    let result = data;
    for (const interceptor of this.interceptors.values()) {
      result = await interceptor(result);
    }
    return result;
  }
}
