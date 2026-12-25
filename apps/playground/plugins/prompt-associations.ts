import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { readJsonStore, writeFileAtomic, writeJsonStore } from "./files";

import type { PromptRun } from "./prompt-runs-server";
import type { StoredAuthor } from "./comments-store";

export type PromptAssociation = PromptRun & {
  associationId: string;
  workspace: string;
  origin: string;
  requestedBy: StoredAuthor;
  callbackSent?: boolean;
  files?: string[];
};

const PRIVATE = { mode: 0o600 };

export class PromptAssociations {
  private readonly file: string;
  private readonly inputs: string;
  private readonly key: Buffer;
  constructor(readonly dir: string) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    this.file = join(dir, "prompt-associations.json");
    this.inputs = join(dir, "prompt-inputs");
    mkdirSync(this.inputs, { recursive: true, mode: 0o700 });
    const keyPath = join(this.inputs, ".key");
    if (!existsSync(keyPath)) writeFileAtomic(keyPath, randomBytes(32), PRIVATE);
    this.key = readFileSync(keyPath);
    if (this.key.length !== 32)
      throw new Error("invalid protected prompt-input key");
  }
  all(): PromptAssociation[] {
    return readJsonStore(this.file, {
      empty: () => [],
      parse: (value, file) => {
        if (!Array.isArray(value)) throw new Error(`${file}: prompt association store must contain an array`);
        return value as PromptAssociation[];
      },
    });
  }
  save(association: PromptAssociation): void {
    const records = this.all();
    const index = records.findIndex(
      (entry) => entry.associationId === association.associationId,
    );
    if (index < 0) records.unshift(association);
    else records[index] = association;
    writeJsonStore(this.file, records, PRIVATE);
  }
  protect(id: string, input: unknown): void {
    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, nonce);
    const ciphertext = Buffer.concat([
      cipher.update(JSON.stringify(input), "utf8"),
      cipher.final(),
    ]);
    writeFileAtomic(
      this.inputPath(id),
      Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]),
      PRIVATE,
    );
  }
  input<T>(id: string): T {
    const data = readFileSync(this.inputPath(id));
    const cipher = createDecipheriv(
      "aes-256-gcm",
      this.key,
      data.subarray(0, 12),
    );
    cipher.setAuthTag(data.subarray(12, 28));
    return JSON.parse(
      Buffer.concat([
        cipher.update(data.subarray(28)),
        cipher.final(),
      ]).toString("utf8"),
    ) as T;
  }
  forget(id: string): void {
    const path = this.inputPath(id);
    if (existsSync(path)) unlinkSync(path);
  }
  private inputPath(id: string): string {
    if (!/^[a-f0-9-]{36}$/.test(id))
      throw new Error("invalid prompt association identity");
    return join(this.inputs, `${id}.bin`);
  }
}
