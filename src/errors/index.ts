export abstract class WsError extends Error {
  constructor(public message: string, public code?: string) {
    super(message);
    this.name = this.constructor.name;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class ConnectionError extends WsError {
  constructor(message: string, code?: string) {
    super(message, code);
  }
}

export class AuthError extends WsError {
  constructor(message: string, code?: string) {
    super(message, code);
  }
}

export class TimeoutError extends WsError {
  constructor(message: string) {
    super(message, 'timeout');
  }
}

export class ReconnectError extends WsError {
  constructor(message: string) {
    super(message, 'reconnect_failed');
  }
}

export class ProtocolError extends WsError {
  constructor(message: string, code?: string) {
    super(message, code);
  }
}

export class ValidationError extends WsError {
  constructor(message: string) {
    super(message, 'validation_error');
  }
}
