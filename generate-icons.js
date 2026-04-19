const { createCanvas } = require('canvas');
const fs = require('fs');
const path = require('path');

function drawIcon(size) {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const r = size * 0.16;

  // Rounded rectangle background
  ctx.fillStyle = '#1e1e2e';
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(size - r, 0);
  ctx.arcTo(size, 0, size, r, r);
  ctx.lineTo(size, size - r);
  ctx.arcTo(size, size, size - r, size, r);
  ctx.lineTo(r, size);
  ctx.arcTo(0, size, 0, size - r, r);
  ctx.lineTo(0, r);
  ctx.arcTo(0, 0, r, 0, r);
  ctx.closePath();
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (size >= 48) {
    // "VS" on top, "cite" below
    ctx.fillStyle = '#89b4fa';
    ctx.font = `bold ${Math.round(size * 0.40)}px -apple-system, Arial, sans-serif`;
    ctx.fillText('VS', size / 2, size * 0.41);
    ctx.fillStyle = '#a6adc8';
    ctx.font = `${Math.round(size * 0.19)}px -apple-system, Arial, sans-serif`;
    ctx.fillText('cite', size / 2, size * 0.73);
  } else {
    // 16px: just "VS" condensed
    ctx.fillStyle = '#89b4fa';
    ctx.font = `bold ${Math.round(size * 0.60)}px Arial, sans-serif`;
    ctx.fillText('VS', size / 2, size * 0.54);
  }

  return canvas.toBuffer('image/png');
}

const iconsDir = path.join(__dirname, 'icons');
if (!fs.existsSync(iconsDir)) fs.mkdirSync(iconsDir);

[16, 48, 128].forEach(size => {
  const buf = drawIcon(size);
  fs.writeFileSync(path.join(iconsDir, `icon${size}.png`), buf);
  console.log(`  icons/icon${size}.png`);
});

console.log('Done.');
