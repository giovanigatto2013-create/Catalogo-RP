import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const svgPath = path.resolve('public/favicon.svg');
const publicDir = path.resolve('public');
const distDir = path.resolve('dist');

const sizes = [
  { name: 'favicon-16x16.png', size: 16 },
  { name: 'favicon-32x32.png', size: 32 },
  { name: 'favicon-48x48.png', size: 48 },
  { name: 'icon-48.png', size: 48 },
  { name: 'icon-72.png', size: 72 },
  { name: 'icon-96.png', size: 96 },
  { name: 'icon-128.png', size: 128 },
  { name: 'icon-144.png', size: 144 },
  { name: 'icon-192.png', size: 192 },
  { name: 'icon-384.png', size: 384 },
  { name: 'icon-512.png', size: 512 },
  { name: 'apple-touch-icon.png', size: 180 },
];

async function generateIcons() {
  const svgBuffer = fs.readFileSync(svgPath);

  for (const { name, size } of sizes) {
    const outPath = path.join(publicDir, name);
    await sharp(svgBuffer)
      .resize(size, size, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
      .png({ quality: 100, compressionLevel: 9 })
      .toFile(outPath);
    console.log(`Generated: ${name} (${size}x${size})`);

    if (fs.existsSync(distDir)) {
      const distOutPath = path.join(distDir, name);
      fs.copyFileSync(outPath, distOutPath);
    }
  }

  // Maskable icons (with 10% safe area padding)
  const maskableSizes = [
    { name: 'icon-maskable-192.png', size: 192 },
    { name: 'icon-maskable-512.png', size: 512 },
  ];

  for (const { name, size } of maskableSizes) {
    const innerSize = Math.round(size * 0.82);
    const padding = Math.round((size - innerSize) / 2);
    const innerBuffer = await sharp(svgBuffer)
      .resize(innerSize, innerSize, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
      .png()
      .toBuffer();

    const outPath = path.join(publicDir, name);
    await sharp({
      create: {
        width: size,
        height: size,
        channels: 4,
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      },
    })
      .composite([{ input: innerBuffer, top: padding, left: padding }])
      .png()
      .toFile(outPath);
    console.log(`Generated maskable: ${name} (${size}x${size})`);

    if (fs.existsSync(distDir)) {
      const distOutPath = path.join(distDir, name);
      fs.copyFileSync(outPath, distOutPath);
    }
  }

  // Also create favicon.ico as 32x32 PNG copy (standard modern browser fallback)
  const icoPath = path.join(publicDir, 'favicon.ico');
  const fav32Buffer = await sharp(svgBuffer)
    .resize(32, 32, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
    .png()
    .toBuffer();
  fs.writeFileSync(icoPath, fav32Buffer);
  if (fs.existsSync(distDir)) {
    fs.copyFileSync(icoPath, path.join(distDir, 'favicon.ico'));
  }
  console.log('Generated: favicon.ico');

  // Copy favicon.svg to dist if dist exists
  if (fs.existsSync(distDir)) {
    fs.copyFileSync(svgPath, path.join(distDir, 'favicon.svg'));
  }
}

generateIcons().catch((err) => {
  console.error('Error generating icons:', err);
  process.exit(1);
});
