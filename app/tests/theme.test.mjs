import assert from 'node:assert/strict';
import test from 'node:test';
import { editions, modes, tones, palette, contrast, readAppearance, serialize } from '../.test-build/app/theme.js';

test('legacy settings migrate and all combinations round trip', () => {
  assert.deepEqual(readAppearance('Original-dark'), { edition:'Original', mode:'Dark', tone:'Lime', adaptive:true });
  for (const edition of editions) for (const mode of modes) for (const adaptive of [true, false])
    for (const tone of Object.keys(tones)) {
      const a = { edition, mode, adaptive, tone };
      assert.deepEqual(readAppearance(serialize(a)), a);
      assert.deepEqual(palette(a), palette({...a, adaptive:false}, [0xff0000]));
      if (mode === 'AMOLED') assert.equal(palette(a).paper, '#000000');
    }
});
test('readable labels on surfaces and playback controls across the RGB cube', () => {
  const num = s => parseInt(s.slice(1),16);
  for (const edition of editions) for (const mode of modes)
    for (let r=0; r<=255; r+=51) for (let g=0; g<=255; g+=51) for (let b=0; b<=255; b+=51) {
      const color = (r<<16) + (g<<8) + b;
      const p = palette({mode, edition, adaptive:true, tone:'Mint'}, [color, color ^ 0xffffff]);
      for (const bg of [p.paper,p.selected,p.surface,p.rule])
        for (const fg of [p.ink,p.accent,p.muted,p.secondary])
          assert.ok(contrast(num(bg), num(fg)) >= 4.5, bg + ' / ' + fg);
      assert.ok(contrast(num(p.deck),num(p.key)) >= 4.5);
    }
});
