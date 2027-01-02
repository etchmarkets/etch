// The 1200 x 630 picture for a shared market: a chip photo, the question and the used price today.
const fs = require("fs"), path = require("path"), mk = require("./_mk.js");
const dir = path.join(__dirname, "_og"), b64 = (f, t) => `data:${t};base64,` + fs.readFileSync(path.join(dir, f)).toString("base64");
const el = (style, children, type = "div", more = {}) => ({ type, props: { style: { display: "flex", ...style }, children, ...more } });
module.exports = async (req, res) => {
  const m = mk(req.query.id);
  if (!m) { res.statusCode = 404; return res.end("Not found"); }
  try {
    const [{ ImageResponse }, now] = await Promise.all([import("@vercel/og"), mk.now(m.gpu)]);
    const tree = el({ width: 1200, height: 630, position: "relative", color: "#fff", fontFamily: "SG" }, [
      el({ position: "absolute", left: 0, top: 0 }, undefined, "img", { src: b64(m.photo + ".jpg", "image/jpeg"), width: 1200, height: 630 }),
      el({ position: "absolute", left: 64, top: 60, width: 1000, fontSize: 84, lineHeight: 1.08, letterSpacing: "-0.035em", fontWeight: 400 }, m.q),
      el({ position: "absolute", left: 64, bottom: 56, flexDirection: "column" }, now ? [el({ fontSize: 76, lineHeight: 1, letterSpacing: "-0.04em" }, now), el({ fontSize: 30, marginTop: 14, color: "#DCE5FF" }, "used price now")] : [el({ fontSize: 34, color: "#DCE5FF" }, "Bet with test money")]),
      el({ position: "absolute", right: 64, bottom: 58, alignItems: "center", fontSize: 48, fontWeight: 500, letterSpacing: "-0.03em" }, [el({ marginRight: 14 }, undefined, "img", { src: b64("mark.svg", "image/svg+xml"), width: 44, height: 44 }), "Etch"])]);
    const r = new ImageResponse(tree, { width: 1200, height: 630, fonts: [400, 500].map(w => ({ name: "SG", weight: w, style: "normal", data: fs.readFileSync(path.join(dir, `sg${w}.ttf`)) })) });
    const b = Buffer.from(await r.arrayBuffer());
    res.setHeader("Content-Type", "image/png"); res.setHeader("Cache-Control", now || !m.gpu ? "public, s-maxage=21600, stale-while-revalidate=86400" : "public, s-maxage=300"); res.end(b);
  } catch (e) {
    console.error(e); res.setHeader("Content-Type", "image/jpeg"); res.setHeader("Cache-Control", "public, s-maxage=60"); res.end(fs.readFileSync(path.join(dir, m.photo + ".jpg")));
  }
};
