export const editions = ['Original', 'Hybrid', 'Print'] as const;
export type Edition = typeof editions[number];

export function palette(color: number, dark: boolean) {
  const tint = (goal: number, amount: number) => {
    const channels = [16, 8, 0].map(shift =>
      Math.round(((color >> shift) & 255) * (1 - amount) + goal * amount)
    );
    return 'rgb(' + channels.join(',') + ')';
  };
  return {
    paper: dark ? tint(0, .86) : tint(255, .81),
    ink: dark ? tint(255, .89) : tint(0, .83),
    muted: dark ? tint(255, .66) : tint(0, .65),
    accent: dark ? tint(255, .57) : tint(0, .57),
    rule: dark ? tint(0, .61) : tint(255, .51),
    key: tint(255, .5),
    deck: tint(0, .91),
  };
}
