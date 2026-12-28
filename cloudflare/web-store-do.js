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

  async getUser(...args) { return this.store.getUser(...args); }
  async saveUser(...args) { return this.store.saveUser(...args); }
  async createSession(...args) { return this.store.createSession(...args); }
  async getUserForSession(...args) { return this.store.getUserForSession(...args); }
  async deleteSession(...args) { return this.store.deleteSession(...args); }
  async revokeSessions(...args) { return this.store.revokeSessions(...args); }
  async isAccessBanned(...args) { return this.store.isAccessBanned(...args); }
  async addAccessBan(...args) { return this.store.addAccessBan(...args); }
  async getAccessBanCounts(...args) { return this.store.getAccessBanCounts(...args); }
  async removeAccessBans(...args) { return this.store.removeAccessBans(...args); }
  async removeOwnerAccessBans(...args) { return this.store.removeOwnerAccessBans(...args); }
  async removeExpiredSessions(...args) { return this.store.removeExpiredSessions(...args); }
}
