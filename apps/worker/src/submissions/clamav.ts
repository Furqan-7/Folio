import net from "node:net";

export type ScanResult = { status: "clean" } | { status: "infected"; signature: string } | { status: "error"; message: string };

/**
 * Scans a file with ClamAV's daemon (clamd) over TCP using its INSTREAM command: the file is sent in
 * chunks, each prefixed with its length, and ended with a zero-length chunk.
 */
export function clamScan(host: string, port: number, data: Buffer, timeoutMs = 60_000): Promise<ScanResult> {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    let reply = "";
    let settled = false;
    const done = (r: ScanResult) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(r);
    };
    socket.setTimeout(timeoutMs, () => done({ status: "error", message: "ClamAV did not answer in time." }));
    socket.on("error", (err) => done({ status: "error", message: `Couldn't reach ClamAV: ${err.message}` }));
    socket.on("data", (chunk) => {
      reply += chunk.toString("utf8");
    });
    socket.on("end", () => {
      const text = reply.replace(/\0/g, "").trim();
      if (/:\s*OK$/.test(text)) done({ status: "clean" });
      else if (/FOUND$/.test(text)) done({ status: "infected", signature: text.replace(/^stream:\s*/, "").replace(/\s*FOUND$/, "") });
      else done({ status: "error", message: text || "ClamAV gave no answer." });
    });
    socket.on("connect", () => {
      socket.write("zINSTREAM\0");
      const size = 64 * 1024;
      for (let i = 0; i < data.length; i += size) {
        const part = data.subarray(i, i + size);
        const len = Buffer.alloc(4);
        len.writeUInt32BE(part.length);
        socket.write(len);
        socket.write(part);
      }
      socket.end(Buffer.alloc(4));
    });
  });
}
