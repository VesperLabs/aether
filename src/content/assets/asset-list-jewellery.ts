import { amuletFamilies } from "../items/amulet";
import { ringFamilies } from "../items/ring";

const icon = (texture: string, folder: string) => ({
  texture,
  src: `./assets/atlas/${folder}/${texture}.png`,
  atlas: "./assets/atlas/32x32-stackable.json",
  previewRect: [0, 0, 32, 32] as const,
});

/** Every ring and amulet tier's art (`ring-gold-ruby`): one per bar and stone. */
const worn = [...Object.values(ringFamilies), ...Object.values(amuletFamilies)].flatMap((family) =>
  family.tiers.flatMap((tier) => (tier ? [icon(tier.texture, family.type)] : [])),
);

/** The jewellery, and the three gem shapes every gem recolours. */
export const jewelleryAssets = [
  ...worn,
  ...["cut", "hex", "crystal"].map((shape) => icon(`stackable-gem-${shape}`, "stackable")),
];
