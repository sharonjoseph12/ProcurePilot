#!/usr/bin/env node
// One command for the WhatsApp demo:  pnpm whatsapp
//
//  1. starts the app (pnpm dev) if it isn't already running on :3000
//  2. opens a public HTTPS link to it (ngrok static domain if NGROK_DOMAIN is
//     set, otherwise a free localhost.run link)
//  3. waits until the link really reaches the app
//  4. tells Meta to send WhatsApp webhooks to that link and subscribes the
//     app to the WhatsApp account
//  5. checks the link every 20s; if it dies, opens a new one and re-registers
//
// Reads WHATSAPP_* keys from .env.local. Ctrl+C stops everything it started.

import { spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const env = { ...Object.fromEntries(readFileSync(".env.local", "utf8").split("\n")
  .map(line => line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)).filter(Boolean).map(m => [m[1], m[2]])), ...process.env };
const need = ["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN", "WHATSAPP_APP_ID", "WHATSAPP_WABA_ID"];
const missing = need.filter(key => !env[key]);
if (missing.length) { console.error("Missing in .env.local: " + missing.join(", ")); process.exit(1); }

const GRAPH = "https://graph.facebook.com/v21.0";
const PORT = 3000;
const children = [];
const say = (...parts) => console.log(`[${new Date().toLocaleTimeString()}]`, ...parts);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function ok(url, timeout = 15000) {
  try { return (await fetch(url, { signal: AbortSignal.timeout(timeout) })).status < 500; } catch { return false; }
}

// 1. The app.
async function ensureApp() {
  if (await ok(`http://localhost:${PORT}/login`, 5000)) return say("✓ App already running on localhost:" + PORT);
  say("Starting the app (pnpm dev)…");
  const app = spawn("pnpm", ["dev"], { stdio: ["ignore", "pipe", "pipe"] });
  children.push(app);
  const relay = data => String(data).split("\n").filter(Boolean).forEach(line => console.log("  [app] " + line));
  app.stdout.on("data", relay); app.stderr.on("data", relay);
  for (let i = 0; i < 90; i++) { if (await ok(`http://localhost:${PORT}/login`, 5000)) return say("✓ App is up"); await sleep(1000); }
  throw new Error("The app did not start on port " + PORT);
}

// 2. The public link.
function openTunnel() {
  return new Promise((resolve, reject) => {
    const ngrok = env.NGROK_DOMAIN && spawnSync("which", ["ngrok"]).status === 0;
    const child = ngrok
      ? spawn("ngrok", ["http", `--url=${env.NGROK_DOMAIN}`, String(PORT), "--log", "stdout"], { stdio: ["ignore", "pipe", "pipe"] })
      : spawn("ssh", ["-T", "-o", "StrictHostKeyChecking=accept-new", "-o", "ServerAliveInterval=20", "-o", "ExitOnForwardFailure=yes",
          "-R", `80:localhost:${PORT}`, "nokey@localhost.run"], { stdio: ["ignore", "pipe", "pipe"] });
    children.push(child);
    let done = false;
    const finish = (error, url) => { if (done) return; done = true; error ? reject(error) : resolve({ child, url }); };
    if (ngrok) {
      const url = "https://" + env.NGROK_DOMAIN.replace(/^https?:\/\//, "").replace(/\/$/, "");
      child.stdout.on("data", data => { if (/started tunnel|url=/.test(String(data))) finish(null, url); });
      setTimeout(() => finish(null, url), 8000);
    } else {
      // The tunnel address looks like https://b1e03e0af0a417.app.lhr.life. The welcome
      // banner also prints https://admin.localhost.run, which must not be mistaken for it.
      const scan = data => { const url = String(data).match(/https:\/\/(?:[a-z0-9-]+\.)+lhr\.life\b/i)?.[0]; if (url) finish(null, url); };
      child.stdout.on("data", scan); child.stderr.on("data", scan);
    }
    child.on("exit", code => finish(new Error(`tunnel exited (code ${code})`)));
    setTimeout(() => finish(new Error("No public link after 45s")), 45000);
  });
}

// 3. Wait until Meta's verification would succeed through the link.
async function reachable(url) {
  const challenge = "check-" + Date.now();
  try {
    const response = await fetch(`${url}/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(env.WHATSAPP_VERIFY_TOKEN)}&hub.challenge=${challenge}`,
      { signal: AbortSignal.timeout(20000) });
    return (await response.text()) === challenge;
  } catch { return false; }
}

// 4. Point Meta at the link.
async function register(url) {
  const appToken = `${env.WHATSAPP_APP_ID}|${env.WHATSAPP_APP_SECRET}`;
  const callback = `${url}/api/webhooks/whatsapp`;
  const subscribe = await fetch(`${GRAPH}/${env.WHATSAPP_APP_ID}/subscriptions`, { method: "POST", body: new URLSearchParams({
    object: "whatsapp_business_account", callback_url: callback, verify_token: env.WHATSAPP_VERIFY_TOKEN,
    fields: "messages", access_token: appToken }) }).then(r => r.json());
  if (!subscribe.success) throw new Error("Meta rejected the webhook URL: " + JSON.stringify(subscribe.error ?? subscribe));
  const waba = await fetch(`${GRAPH}/${env.WHATSAPP_WABA_ID}/subscribed_apps`, { method: "POST",
    body: new URLSearchParams({ access_token: env.WHATSAPP_ACCESS_TOKEN }) }).then(r => r.json());
  if (!waba.success) throw new Error("Could not subscribe the app to the WhatsApp account: " + JSON.stringify(waba.error ?? waba));
  say("✓ Meta now sends WhatsApp messages to " + callback);
}

async function connect() {
  for (let attempt = 1; ; attempt++) {
    let tunnel;
    try {
      say(`Opening public link${attempt > 1 ? ` (attempt ${attempt})` : ""}…`);
      tunnel = await openTunnel();
      say("  link: " + tunnel.url);
      let live = false;
      for (let i = 0; i < 12 && !live; i++) { live = await reachable(tunnel.url); if (!live) await sleep(5000); }
      if (!live) throw new Error("The link never reached the app");
      await register(tunnel.url);
      return tunnel;
    } catch (error) {
      say("✗ " + error.message);
      tunnel?.child.kill();
      if (/rejected|subscribe the app/.test(error.message) && attempt >= 3) throw error;
      await sleep(3000);
    }
  }
}

async function main() {
  await ensureApp();
  let tunnel = await connect();
  console.log("\n  ✅ Ready. From your phone, send \"hi\" to your WhatsApp test number.\n     You should get \"You're connected ✅\" back. Keep this window open.\n");
  let failures = 0;
  let exited = false;
  const watchExit = t => t.child.on("exit", () => { exited = true; });
  watchExit(tunnel);
  for (;;) {
    await sleep(20000);
    if (!exited && await reachable(tunnel.url)) { failures = 0; continue; }
    if (++failures < 2 && !exited) continue;
    say("Link dropped. Reconnecting…");
    tunnel.child.kill();
    exited = false; failures = 0;
    tunnel = await connect();
    watchExit(tunnel);
    say("✅ Reconnected. WhatsApp messages flow again.");
  }
}

const stop = () => { for (const child of children) child.kill(); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
main().catch(error => { console.error("\n✗ " + error.message); stop(); });
