const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { createCanvas, GlobalFonts } = require('@napi-rs/canvas');

const TEXT_COLOR = '#FFFFFF';
const BACKGROUND = '#000000';
const FONT_FAMILY = 'CaptchaFont';

const FONT_FILE = 'DejaVuSans-Bold.ttf';

/** No 0/O, 1/I/l — readable offline captcha alphabet. */
const CHAR_PRESET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789abcdefghjkmnpqrstuvwxyz';

function resolveFontPath() {
  const roots = [
    path.join(process.cwd(), 'fonts'),
    path.join(__dirname, '..', '..', 'fonts')
  ];
  for (const root of roots) {
    const fontPath = path.join(root, FONT_FILE);
    if (fs.existsSync(fontPath)) {
      return fontPath;
    }
  }
  throw new Error(
    `Offline captcha font missing: fonts/${FONT_FILE} (expected under ${roots.join(' or ')})`
  );
}

let fontRegistered = false;
function ensureFont() {
  if (!fontRegistered) {
    GlobalFonts.registerFromPath(resolveFontPath(), FONT_FAMILY);
    fontRegistered = true;
  }
}

function randomCaptchaText(size) {
  const bytes = crypto.randomBytes(size);
  let text = '';
  for (let i = 0; i < size; i++) {
    text += CHAR_PRESET[bytes[i] % CHAR_PRESET.length];
  }
  return text;
}

function randomJitter(maxPx) {
  const bytes = crypto.randomBytes(1);
  const t = bytes[0] / 255;
  return (t * 2 - 1) * maxPx;
}

/** Raster PNG — solid fill (offline: local TTF + @napi-rs/canvas). */
function createImageTextCaptcha({
  size = 6,
  width = 220,
  height = 56,
  fontSize = 36,
  background = BACKGROUND,
  textColor = TEXT_COLOR
} = {}) {
  ensureFont();
  const text = randomCaptchaText(size);
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = textColor;
  ctx.textBaseline = 'middle';
  ctx.font = `${fontSize}px ${FONT_FAMILY}`;

  const slot = width / (text.length + 1);
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const x = slot * (i + 1);
    const y = height / 2 + randomJitter(2);
    const angle = randomJitter(0.12);
    const metrics = ctx.measureText(ch);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillText(ch, -metrics.width / 2, 0);
    ctx.restore();
  }

  const pngBase64 = canvas.toBuffer('image/png').toString('base64');
  return { text, pngBase64 };
}

module.exports = { createImageTextCaptcha, TEXT_COLOR, BACKGROUND };
