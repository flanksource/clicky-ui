import { describe, expect, it } from "vitest";
import { formatFileSize, validateFile } from "./file-dropzone-model";

const file = (name: string, type: string, size = 10) => new File([new Uint8Array(size)], name, { type });

describe("validateFile", () => {
  const cases: { name: string; file: File; accept?: string; maxSize?: number; error: string | null }[] = [
    { name: "accepts anything without constraints", file: file("a.bin", ""), error: null },
    { name: "accepts a listed extension, ignoring case", file: file("Statement.PDF", "application/pdf"), accept: ".csv,.pdf", error: null },
    { name: "accepts an exact mime type", file: file("a.pdf", "application/pdf"), accept: "application/pdf", error: null },
    { name: "accepts a wildcard mime type", file: file("a.png", "image/png"), accept: "image/*", error: null },
    { name: "rejects a type that matches no token", file: file("a.exe", "application/x-msdownload"), accept: ".pdf,image/*", error: "a.exe is not an accepted file type (.pdf, image/*)" },
    { name: "does not match an extension inside the name", file: file("a.pdf.exe", ""), accept: ".pdf", error: "a.pdf.exe is not an accepted file type (.pdf)" },
    { name: "accepts a file exactly at the size limit", file: file("a.csv", "text/csv", 1024), maxSize: 1024, error: null },
    { name: "rejects a file over the size limit", file: file("big.csv", "text/csv", 2048), maxSize: 1024, error: "big.csv is 2.0 KB, over the 1.0 KB limit" },
    { name: "reports an empty file", file: file("empty.csv", "text/csv", 0), error: "empty.csv is empty" },
  ];

  it.each(cases)("$name", ({ file: candidate, accept, maxSize, error }) => {
    expect(validateFile(candidate, { ...(accept ? { accept } : {}), ...(maxSize ? { maxSize } : {}) })).toBe(error);
  });
});

describe("formatFileSize", () => {
  it.each([
    [0, "0 B"],
    [512, "512 B"],
    [1536, "1.5 KB"],
    [5 * 1024 * 1024, "5.0 MB"],
  ])("formats %d bytes as %s", (bytes, text) => {
    expect(formatFileSize(bytes)).toBe(text);
  });
});
