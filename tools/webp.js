// Joins still WebP images into an animated one, by moving their image data into a new file unchanged.
// Format: https://developers.google.com/speed/webp/docs/riff_container
const chunk = (name, body) => {
  const head = Buffer.alloc(8);
  head.write(name, 'latin1');
  head.writeUInt32LE(body.length, 4);
  return Buffer.concat([head, body, Buffer.alloc(body.length % 2)]);
};

const uint24 = n => Buffer.from([n & 255, (n >> 8) & 255, n >> 16]);

// The picture itself, without metadata.
function picture(file) {
  for (let at = 12; at < file.length;) {
    const size = file.readUInt32LE(at + 4);
    const end = at + 8 + size + (size % 2);
    if (/^VP8[ L]$/.test(file.toString('latin1', at, at + 4))) return file.subarray(at, end);
    at = end;
  }
  throw new Error('No picture found');
}

export function animate(files, { width, height, ms, lastMs = ms }) {
  const size = Buffer.concat([uint24(width - 1), uint24(height - 1)]);
  const frames = files.map((file, i) => chunk('ANMF', Buffer.concat([
    Buffer.alloc(6), size, uint24(i === files.length - 1 ? lastMs : ms), Buffer.from([2]), picture(file),
  ])));
  const body = Buffer.concat([
    Buffer.from('WEBP'),
    chunk('VP8X', Buffer.concat([Buffer.from([2, 0, 0, 0]), size])),
    chunk('ANIM', Buffer.alloc(6)),
    ...frames,
  ]);
  return chunk('RIFF', body);
}
