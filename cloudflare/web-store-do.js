import { DurableObject } from 'cloudflare:workers';
import { HSoCrackWebStoreCore } from './web-store-core.js';

/**
 * Cloudflare SQLite-backed Durable Object. The storage implementation is
 * isolated in a runtime-neutral core so its SQL and crypto behavior can be
 * unit-tested with Node's built-in SQLite engine.
 */
export class HSoCrackWebStore extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.store = new HSoCrackWebStoreCore(ctx, env);
  }

  getUser(...args) { return this.store.getUser(...args); }
  saveUser(...args) { return this.store.saveUser(...args); }
  createSession(...args) { return this.store.createSession(...args); }
  getUserForSession(...args) { return this.store.getUserForSession(...args); }
  deleteSession(...args) { return this.store.deleteSession(...args); }
  revokeSessions(...args) { return this.store.revokeSessions(...args); }
  isAccessBanned(...args) { return this.store.isAccessBanned(...args); }
  addAccessBan(...args) { return this.store.addAccessBan(...args); }
  getAccessBanCounts(...args) { return this.store.getAccessBanCounts(...args); }
  removeExpiredSessions(...args) { return this.store.removeExpiredSessions(...args); }
}
