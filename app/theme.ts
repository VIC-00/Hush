export const editions = ['Original', 'Hybrid', 'Print'] as const;
export type Edition = typeof editions[number];
export const modes = ['Light', 'Dark', 'AMOLED'] as const;
export type Mode = typeof modes[number];
export const tones = {
  Lime: 0xc1e748, Ocean: 0x4386c5, Plum: 0x9963bb, Coral: 0xf27658, Mint: 0x3bb992, Gold: 0xe6af37,
};
export type Tone = keyof typeof tones;
export type Appearance = {edition: Edition; mode: Mode; adaptive: boolean; tone: Tone};

export function readAppearance(value: string): Appearance {
  const [style, display, source, tint] = value.split('-');
  return {
    edition: editions.find(e => e === style) ?? 'Print',
    mode: modes.find(m => m.toLowerCase() === display?.toLowerCase()) ?? 'Light',
    adaptive: source !== 'fixed',
    tone: Object.keys(tones).find(t => t === tint) as Tone | undefined ?? 'Lime',
  };
}

export function serialize({edition, mode, adaptive, tone}: Appearance) {
  return [edition, mode, adaptive ? 'album' : 'fixed', tone].join('-');
}

export const hex = (color: number) => '#' + color.toString(16).padStart(6, '0');
const channels = (color: number) => [color >> 16, (color >> 8) & 255, color & 255];
function mix(a: number, b: number, ratio: number) {
  const end = channels(b);
  return channels(a).reduce((n, v, i) => n * 256 + Math.round(v + (end[i] - v) * ratio), 0);
}
function luminance(color: number) {
  const [r,g,b] = channels(color).map(v => v / 255).map(x =>
    x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4);
  return .2126*r + .7152*g + .0722*b;
}
export function contrast(a: number, b: number) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x,y) + .05) / (Math.min(x,y) + .05);
}

export function palette({mode, adaptive, tone, edition}: Appearance, samples: number[] = []) {
  const dark = mode !== 'Light';
  const white = 0xffffff;
  const primary = adaptive && samples.length ? samples[0] : tones[tone];
  const secondary = adaptive ? samples[1] ?? primary : primary;
  const base = dark ? 0 : white;
  const edge = dark ? white : 0;
  const paper = mode === 'AMOLED' ? 0 : mix(base, primary, dark ? .12 : edition === 'Original' ? .08 : .14);
  const surface = mix(paper, secondary, dark ? .08 : .06);
  const selected = mix(paper, primary, .2);
  const line = mix(paper, edge, .18);
  function readable(source: number, minimum: number) {
    for (let i = 0; i <= 20; i++) {
      const candidate = mix(source, edge, i / 20);
      if ([paper, surface, selected, line].every(bg => contrast(candidate, bg) >= minimum)) return candidate;
    }
    return edge;
  }
  const deck = mix(0, primary, .13);
  return {
    paper: hex(paper), surface: hex(surface), selected: hex(selected), rule: hex(line),
    ink: hex(readable(mix(edge, primary, .14), 7)),
    muted: hex(readable(mix(edge, primary, .56), 4.5)),
    accent: hex(readable(primary, 4.5)), secondary: hex(readable(secondary, 4.5)),
    key: hex(mix(primary, white, .52)), deck: hex(deck),
  };
}
