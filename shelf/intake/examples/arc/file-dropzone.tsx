"use client";
import { FileDropzone } from "../arc/file-dropzone/file-dropzone";
import { wait } from "./wait";

export function FileDropzoneExample() {
  return (
    <FileDropzone accept=".pdf,image/*" maxFiles={3} maxSize={10 * 1024 * 1024} onUpload={async (_, { onProgress }) => { for (let done = 0; done <= 100; done += 20) { onProgress(done); await wait(180); } }} />
  );
}
