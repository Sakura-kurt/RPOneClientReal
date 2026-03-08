const { createProxyMiddleware } = require("http-proxy-middleware");
const SftpClient = require("ssh2-sftp-client");
const fs = require("fs");

module.exports = function (app) {
  // ── Tripo API proxy ─────────────────────────────────────────────────────────
  // Routes /tripo/api/* → https://api.tripo3d.ai/v2/openapi/*
  // Injects the API key so it never reaches the browser bundle.
  app.use(
    "/tripo/api",
    createProxyMiddleware({
      target: "https://api.tripo3d.ai/v2/openapi",
      changeOrigin: true,
      pathRewrite: { "^/tripo/api": "" },
      onProxyReq: (proxyReq) => {
        proxyReq.setHeader(
          "Authorization",
          `Bearer ${process.env.TRIPO_API_KEY}`
        );
      },
    })
  );

  // ── RPone server upload ──────────────────────────────────────────────────────
  // POST /upload-to-server
  // Body: raw GLB bytes (application/octet-stream)
  // Header: X-Filename — desired filename on the server (e.g. "chair.glb")
  // SFTPs the file to SSH_REMOTE_PATH and returns { sReference: "/objects/<name>" }
  app.use(
    "/upload-to-server",
    require("express").raw({ type: "*/*", limit: "200mb" })
  );
  app.post("/upload-to-server", async (req, res) => {
    const filename = req.headers["x-filename"] || "model.glb";
    const remotePath = `${process.env.SSH_REMOTE_PATH}/${filename}`;

    // Build SSH auth — key file takes priority, password as fallback
    const connectConfig = {
      host: process.env.SSH_HOST,
      port: 22,
      username: process.env.SSH_USER,
    };
    if (process.env.SSH_KEY_PATH) {
      try {
        connectConfig.privateKey = fs.readFileSync(process.env.SSH_KEY_PATH);
      } catch {
        // key file missing — fall through to password
      }
    }
    if (!connectConfig.privateKey && process.env.SSH_PASSWORD) {
      connectConfig.password = process.env.SSH_PASSWORD;
    }

    const sftp = new SftpClient();
    try {
      await sftp.connect(connectConfig);
      await sftp.put(Buffer.from(req.body), remotePath);
      await sftp.end();
      res.json({ sReference: `/objects/${filename}` });
    } catch (err) {
      await sftp.end().catch(() => {});
      res.status(500).json({ error: err.message });
    }
  });

  // ── GLB download proxy ───────────────────────────────────────────────────────
  // Routes /tripo/download?url=<tripo-cdn-url> → fetches the GLB and pipes it
  // back, avoiding CORS restrictions on the Tripo CDN.
  app.get("/tripo/download", async (req, res) => {
    const { url } = req.query;
    if (!url) return res.status(400).json({ error: "url param required" });
    try {
      const upstream = await fetch(url);
      if (!upstream.ok) {
        return res.status(502).json({ error: "upstream fetch failed" });
      }
      res.set("Content-Type", "model/gltf-binary");
      const buffer = await upstream.arrayBuffer();
      res.send(Buffer.from(buffer));
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
};
