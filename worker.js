// Alt er statiske filer. Hit kommer bare adresser som ikke finnes, for eksempel gamle lenker til økter.
export default {
  async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname === "/api/health") return Response.json({ ok: true, app: "sundaytranslate-enkel" });
    if (u.pathname.startsWith("/api/") || u.pathname.startsWith("/m/")) return new Response("Finnes ikke", { status: 404 });
    return Response.redirect(new URL("/", u).href, 302);
  },
};
