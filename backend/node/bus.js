import EventEmitter from 'eventemitter3';

export class EventBus extends EventEmitter {
  /**
   * Emit order-related events with strong naming conventions.
   * @param {string} eventName
   * @param {any} payload
   */
  emitEvent(eventName, payload) {
    this.emit(eventName, payload);
  }
}

export const bus = new EventBus();


