import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { recoveryValidityMs } from "../config/recovery.config";

// A chave só é entregue no WhatsApp. O servidor mantém a cópia cifrada em memória.
export class RecoveryDownloads {
  private readonly entries = new Map<string, {
    id: string; hash: string; iv: Buffer; encrypted: Buffer; tag: Buffer;
    createdAt: Date; timer: NodeJS.Timeout;
  }>();

  issue(id: string, hash: string, password: string) {
    const key = randomBytes(32);
    const digest = createHash("sha256").update(key).digest("hex");
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const encrypted = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
    const timer = setTimeout(() => this.entries.delete(digest), recoveryValidityMs).unref();
    this.entries.set(digest, { id, hash, iv, encrypted, tag: cipher.getAuthTag(), createdAt: new Date(), timer });
    return key.toString("base64url");
  }

  take(code: string) {
    const key = Buffer.from(code, "base64url");
    const digest = createHash("sha256").update(key).digest("hex");
    const entry = this.entries.get(digest);
    if (!entry) return null;
    this.entries.delete(digest);
    clearTimeout(entry.timer);
    const decipher = createDecipheriv("aes-256-gcm", key, entry.iv);
    decipher.setAuthTag(entry.tag);
    const password = Buffer.concat([decipher.update(entry.encrypted), decipher.final()]).toString();
    return { id: entry.id, hash: entry.hash, createdAt: entry.createdAt, password };
  }
}
