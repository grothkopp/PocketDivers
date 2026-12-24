import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
// the sprite offsets only fit the audio files of the same build, so their address carries a hash of the content
const h = createHash('sha1'); for (const f of readdirSync('public/audio').sort()) h.update(readFileSync('public/audio/' + f));
export default defineConfig({ base: './', define: { __AUDIO__: JSON.stringify(h.digest('hex').slice(0, 8)) }, build: { target: 'es2021', chunkSizeWarningLimit: 1500, assetsInlineLimit: 0 } });
