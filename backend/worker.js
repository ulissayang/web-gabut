// Backend Web Gabut — Cloudflare Worker + KV.
// GET  /  -> { result: "success", data: [{ pesan, timestamp }, ...] } (lama -> baru)
// POST /  -> form field "pesan" (atau JSON {pesan}); validasi + rate-limit sederhana.
const ALLOWED_ORIGIN = "https://ulissayang.github.io";
const MAX_LEN = 1000;
const MAX_MESSAGES = 1000;
const RATE_LIMIT = 5; // pesan per menit per IP

function cors(origin) {
  return {
    "Access-Control-Allow-Origin": origin === ALLOWED_ORIGIN ? origin : ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}
function json(obj, status, origin) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: { "Content-Type": "application/json; charset=utf-8", ...cors(origin) },
  });
}
async function ipHash(request) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("web-gabut:" + ip));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 24);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors(origin) });
    }
    if (request.method === "GET") {
      const raw = await env.DB.get("messages");
      let data = [];
      try { data = raw ? JSON.parse(raw) : []; } catch { data = []; }
      if (!Array.isArray(data)) data = [];
      return json({ result: "success", data }, 200, origin);
    }
    if (request.method === "POST") {
      if (origin && origin !== ALLOWED_ORIGIN) {
        return json({ result: "error", message: "Origin tidak diizinkan." }, 403, origin);
      }
      let pesan = "";
      const ct = request.headers.get("Content-Type") || "";
      try {
        if (ct.includes("application/json")) {
          pesan = String((await request.json()).pesan || "");
        } else {
          const form = await request.formData();
          pesan = String(form.get("pesan") || "");
        }
      } catch {
        return json({ result: "error", message: "Format kiriman tidak dikenal." }, 400, origin);
      }
      pesan = pesan.trim();
      if (!pesan) return json({ result: "error", message: "Pesan masih kosong." }, 400, origin);
      if (pesan.length > MAX_LEN) {
        return json({ result: "error", message: "Pesan terlalu panjang (maks. " + MAX_LEN + " karakter)." }, 400, origin);
      }
      // Rate-limit sederhana: maks. RATE_LIMIT pesan/menit/IP (IP di-hash, tidak disimpan mentah).
      const minute = Math.floor(Date.now() / 60000);
      const rlKey = "rl:" + (await ipHash(request)) + ":" + minute;
      const count = parseInt((await env.DB.get(rlKey)) || "0", 10);
      if (count >= RATE_LIMIT) {
        return json({ result: "error", message: "Terlalu cepat — tunggu sebentar lalu coba lagi." }, 429, origin);
      }
      await env.DB.put(rlKey, String(count + 1), { expirationTtl: 120 });

      const raw = await env.DB.get("messages");
      let data = [];
      try { data = raw ? JSON.parse(raw) : []; } catch { data = []; }
      if (!Array.isArray(data)) data = [];
      data.push({ pesan, timestamp: new Date().toISOString() });
      if (data.length > MAX_MESSAGES) data = data.slice(-MAX_MESSAGES);
      await env.DB.put("messages", JSON.stringify(data));
      return json({ result: "success" }, 200, origin);
    }
    return json({ result: "error", message: "Metode tidak didukung." }, 405, origin);
  },
};
