/**
 * Renders a listing's share text as an image ("post card"): the cover photo
 * on top and the details below it.
 *
 * WhatsApp Desktop and WhatsApp on iOS drop the caption when several photos
 * are shared at once, so the details would never arrive. Drawing them into
 * the first image means they always do.
 *
 * Input is the WhatsApp-formatted text from listingShareText():
 *   "*Title*"           -> large title (first line)
 *   "*Heading*"         -> section heading
 *   "*Label:* value"    -> bold label, regular value
 *   "• item"            -> bullet line
 *   ""                  -> section gap
 */

const W = 1080;
const PAD = 64;
const TEXT_W = W - PAD * 2;
const COVER_H = 680;
// Tamil faces listed explicitly: the share text is Tamil, and some canvases
// don't fall back from system-ui to a font that has the glyphs.
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans Tamil", "Nirmala UI", "Tamil Sangam MN", sans-serif';
const C = { ink: "#0F172A", body: "#334155", muted: "#64748B", red: "#DC2626", green: "#15803D", line: "#E2E8F0" };
/** Description lines kept on the card; the rest is cut with an ellipsis. */
const MAX_BODY_LINES = 9;

const font = (size, weight = 400) => `${weight} ${size}px ${FONT}`;

/** Split "*bold* rest" into styled words so a line can wrap mid-sentence. */
function words(line, baseBold = false) {
  const out = [];
  line.split(/\*([^*\n]+)\*/).forEach((part, i) => {
    const bold = baseBold || i % 2 === 1;
    part.split(/(\s+)/).filter(Boolean).forEach((w) => out.push({ w, bold }));
  });
  return out;
}

/** Wrap styled words into rows that fit `maxW`. */
function wrap(ctx, ws, size, weight, maxW) {
  const rows = [];
  let row = [];
  let x = 0;
  for (const t of ws) {
    ctx.font = font(size, t.bold ? 700 : weight);
    const w = ctx.measureText(t.w).width;
    if (x + w > maxW && row.length && t.w.trim()) {
      rows.push(row);
      row = [];
      x = 0;
    }
    if (!row.length && !t.w.trim()) continue; // no leading spaces on a row
    row.push({ ...t, x, size, weight });
    x += w;
  }
  if (row.length) rows.push(row);
  return rows;
}

/** Turn the share text into positioned rows; returns { rows, height }. */
function layout(ctx, text) {
  const lines = text.split("\n");
  const rows = [];
  let y = 0;
  let section = "";
  let bodyLines = 0;

  const push = (wrapped, lineH, color) => {
    wrapped.forEach((r) => { rows.push({ y: y + lineH * 0.78, items: r, color }); y += lineH; });
  };

  lines.forEach((raw, idx) => {
    const line = raw.trimEnd();
    if (!line) { y += 22; return; }

    if (idx === 0) { // title
      push(wrap(ctx, words(line.replace(/^\*|\*$/g, ""), true), 54, 700, TEXT_W), 66, C.ink);
      y += 6;
      return;
    }
    const heading = /^\*[^*]+\*$/.test(line);
    if (heading) {
      section = line.slice(1, -1);
      y += 6;
      rows.push({ rule: true, y });
      y += 18;
      push(wrap(ctx, words(section, true), 34, 700, TEXT_W), 44, C.red);
      bodyLines = 0;
      return;
    }
    if (/^\*(Best price|Price|Monthly rent|Lease deposit|Budget|Unit price|சிறந்த விலை|விலை|மாத வாடகை|வாடகை முதல்|குத்தகை முன்பணம்|பட்ஜெட்|யூனிட் விலை|JV விதிமுறைகள்):\*/.test(line)) {
      push(wrap(ctx, words(line), 44, 600, TEXT_W), 56, C.green);
      return;
    }
    if (section === "Description" || section === "விளக்கம்") {
      if (bodyLines >= MAX_BODY_LINES) return;
      const wrapped = wrap(ctx, words(line), 30, 400, TEXT_W);
      const room = MAX_BODY_LINES - bodyLines;
      const kept = wrapped.slice(0, room);
      if (wrapped.length > room) kept[kept.length - 1].push({ w: " …", bold: false, x: 0, size: 30, weight: 400, tail: true });
      bodyLines += kept.length;
      push(kept, 42, C.body);
      return;
    }
    push(wrap(ctx, words(line), 32, 400, TEXT_W), 46, idx === 1 ? C.muted : C.body);
  });

  return { rows, height: y };
}

async function loadCover(file) {
  if (!file) return null;
  try {
    return await createImageBitmap(file);
  } catch {
    return null;
  }
}

/**
 * Build the post card PNG. `coverFile` is the listing's first photo (a File
 * from fetchShareFiles) or null. Resolves to a File, or null if the browser
 * can't draw it.
 */
export async function buildSharePoster(text, coverFile, name = "listing") {
  try {
    const cover = await loadCover(coverFile);
    const measure = document.createElement("canvas").getContext("2d");
    const { rows, height } = layout(measure, text);

    const top = cover ? COVER_H : 0;
    const brandH = 96;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = top + brandH + height + PAD;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, W, canvas.height);

    if (cover) {
      // Cover-crop the photo into the banner.
      const scale = Math.max(W / cover.width, COVER_H / cover.height);
      const sw = W / scale, sh = COVER_H / scale;
      ctx.drawImage(cover, (cover.width - sw) / 2, (cover.height - sh) / 2, sw, sh, 0, 0, W, COVER_H);
    }

    // Brand line.
    ctx.textBaseline = "alphabetic";
    ctx.font = font(30, 800);
    ctx.fillStyle = C.red;
    ctx.fillText("RED", PAD, top + 62);
    const redW = ctx.measureText("RED ").width;
    ctx.fillStyle = C.ink;
    ctx.fillText("HOUSE", PAD + redW, top + 62);

    const y0 = top + brandH;
    for (const r of rows) {
      if (r.rule) {
        ctx.fillStyle = C.line;
        ctx.fillRect(PAD, y0 + r.y, TEXT_W, 2);
        continue;
      }
      let tailX = 0;
      for (const t of r.items) {
        ctx.font = font(t.size, t.bold ? 700 : t.weight);
        ctx.fillStyle = r.color;
        const x = t.tail ? tailX : PAD + t.x;
        ctx.fillText(t.w, x, y0 + r.y);
        tailX = x + ctx.measureText(t.w).width;
      }
    }

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
    return blob ? new File([blob], `${name}-details.jpg`, { type: "image/jpeg" }) : null;
  } catch {
    return null;
  }
}
