import {
  getFrameHands,
  getLayerOrder,
  resolveAsset,
  getBody,
  type BuiltItem,
  type MobProfile,
} from "@/content";
import {
  ACCESSORY_HIDING_HELMETS,
  HAIR_HIDING_HELMETS,
  helmetArt,
  HAIR_HIDING_ACCESSORIES,
  FACE_HIDING_ACCESSORIES,
} from "@/content";
import { filterVisibleEquipment } from "@/rules/character";
import { memo, useEffect, useEffectEvent, useRef, type ComponentProps } from "react";
import type { CSSProperties } from "react";
import { Box } from "@/ui/kit";
import { loadSheet } from "./sprite-sheet";
import { getShadowSheet } from "./shadow-sheet";
import {
  getWalkFrameName,
  getWalkFrameRect,
  useWalkCycle,
  type WalkDirection,
  type WalkPose,
} from "./walk-cycle";
import { WeaponEffects, type HeldWeapon } from "./weapon-effects";

const FULL_CANVAS_SIZE = 160;
export const MIN_CANVAS_SIZE = 100;

const PLAYER_RENDER_CANVAS_STYLE: CSSProperties = {
  zIndex: 0,
  transform: `translate(-50%, -50%) scale(2)`,
  imageRendering: "pixelated",
  position: "absolute",
  left: "50%",
  top: "50%",
};

type PlayerAsset = {
  tint?: string;
  texture: string;
  src: string;
  previewRect: number[];
  slot?: string;
  atlas?: string;
  slotKey?: string;
  atlasFile?: string;
  isShield?: boolean;
  /** The item behind a layer, for its elemental effects (`WeaponEffects`). */
  item?: BuiltItem;
};

/** The parts of a character the renderer reads: how it looks and what it wears. */
export interface RenderablePlayer {
  profile?: MobProfile;
  equipment?: Record<string, BuiltItem | null | undefined>;
  activeItemSlots?: string[];
}

/** A look layer (hair, face...) built from the profile; it has no item behind it. */
type LookPart = { slot: string; texture?: string; tint?: string };

/** Draws the character's layers, back to front, in one go so it never shows half-drawn. */
export const drawLayers = (
  canvas: HTMLCanvasElement,
  assets: PlayerAsset[],
  layers: (HTMLCanvasElement | null)[],
  pose?: WalkPose,
  race = "human",
) => {
  const frame = pose ? getWalkFrameName(pose) : "down-stand";
  const atlas = getFrameHands(race, frame);
  const shields = shieldHands(assets);
  const order = pose ? getLayerOrder(pose.direction, shields) : undefined;
  /* A layer listed twice is drawn at its last place, the same way Phaser's bringToTop stacks it. */
  const drawOrder = assets
    .map((asset, i) => ({ asset, layer: layers[i] }))
    .sort((a, b) =>
      order
        ? order.lastIndexOf(a.asset.slotKey as never) - order.lastIndexOf(b.asset.slotKey as never)
        : 0,
    );
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, MIN_CANVAS_SIZE, MIN_CANVAS_SIZE);
  drawOrder.forEach(({ asset, layer }) => {
    if (!layer) return;
    const [x, y, w, h] = (pose && getWalkFrameRect(asset.atlasFile, pose)) || asset.previewRect;
    const isLeftWeapon = asset.slotKey === "handLeft";
    if (isLeftWeapon || asset.slotKey === "handRight") {
      /* A hand the body doesn't have holds nothing to draw */
      const hand = isLeftWeapon ? atlas?.left : atlas?.right;
      if (!hand) return;
      const { x: tx, y: ty, flipX, flipY, rotation = 0 } = hand;
      ctx.save();
      ctx.translate(
        MIN_CANVAS_SIZE / 2 + tx,
        MIN_CANVAS_SIZE / 2 + ty + getBody(race).spriteAboveFeet,
      );
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
      ctx.drawImage(layer, -w / 2, -h / 2, w, h);
      ctx.restore();
    } else {
      /* A small body's taller portrait rect lifts its walk frame, halfway to the still one */
      const [, , placeW = w, placeH = h] = asset.previewRect;
      const left = (MIN_CANVAS_SIZE - placeW) / 2;
      const top = Math.round((MIN_CANVAS_SIZE - (h + placeH) / 2) / 2);
      ctx.drawImage(layer, x, y, w, h, left, top, w, h);
    }
  });
};

type PlayerRenderProps = Omit<ComponentProps<typeof Box>, "ref"> & {
  player?: RenderablePlayer;
  filteredSlots?: string[];
  onLoadComplete?: (loaded: boolean) => void;
  /** Walks in place instead of standing: turning as it goes, or facing the given way. */
  walking?: boolean | WalkDirection;
  /** How long each walk frame shows; the game's pace by default. */
  stepMs?: number;
  /** Draws the shadow the character casts in the game. */
  shadow?: boolean;
};

export const PlayerRender = memo(
  ({
    player,
    sx,
    filteredSlots,
    onLoadComplete = () => {},
    walking = false,
    stepMs,
    shadow = false,
    ...props
  }: PlayerRenderProps) => {
    const assets = getPlayerEquipmentAssets({ player, filteredSlots, shadow });
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const pose = useWalkCycle(walking, stepMs);
    const weapons = heldWeapons(assets, pose);
    const frame = pose ? getWalkFrameName(pose) : "down-stand";

    /* Redraw only when the layers change, not on every new player object. */
    const assetsKey = JSON.stringify(assets.map(({ src, tint, slotKey }) => [src, tint, slotKey]));
    const drawPlayer = useEffectEvent(async (isCurrent: () => boolean) => {
      /* Every sheet loads at once; drawing waits for them all. */
      const layers = await Promise.all(assets.map(loadSheet));
      if (!isCurrent() || !canvasRef.current) return;
      drawLayers(canvasRef.current, assets, layers, pose, player?.profile?.race);
      onLoadComplete(true);
    });

    useEffect(() => {
      /* A newer look, or unmounting, makes this draw stale. */
      let current = true;
      drawPlayer(() => current);
      return () => {
        current = false;
      };
    }, [assetsKey, pose]);

    return (
      <Box
        sx={{ position: "relative", height: FULL_CANVAS_SIZE, width: FULL_CANVAS_SIZE, ...sx }}
        {...props}
      >
        <WeaponEffects
          weapons={weapons}
          frame={frame}
          race={player?.profile?.race}
          inFront={false}
        />
        <canvas
          ref={canvasRef}
          width={MIN_CANVAS_SIZE}
          height={MIN_CANVAS_SIZE}
          style={PLAYER_RENDER_CANVAS_STYLE}
        />
        <WeaponEffects weapons={weapons} frame={frame} race={player?.profile?.race} inFront />
      </Box>
    );
  },
);

/** The weapons in a character's hands among its layers, for their elemental effects. */
const heldWeapons = (assets: PlayerAsset[], pose?: WalkPose): HeldWeapon[] => {
  const shields = shieldHands(assets);
  const order: readonly string[] | undefined = pose
    ? getLayerOrder(pose.direction, shields)
    : undefined;
  return assets.flatMap(({ slotKey, item, src, tint }) => {
    if ((slotKey !== "handLeft" && slotKey !== "handRight") || !item) return [];
    /* Still, hands are drawn last; walking, the far hand goes behind the body */
    const inFront = !order || order.lastIndexOf(slotKey) > order.indexOf("skin");
    return [{ hand: slotKey, item, src, tint, inFront }];
  });
};

const getObscuredKeys = ({
  filteredSlots,
  visibleParts,
}: {
  filteredSlots: string[];
  visibleParts: Record<string, { texture?: string } | null | undefined>;
}) => {
  const helmetTexture = helmetArt(visibleParts?.helmet);
  const accessoryTexture = visibleParts?.accessory?.texture;
  if (HAIR_HIDING_HELMETS.includes(helmetTexture as string) && !filteredSlots?.includes("helmet")) {
    filteredSlots.push("hair");
  }
  if (ACCESSORY_HIDING_HELMETS.includes(helmetTexture as string)) {
    filteredSlots.push("accessory");
  }
  if (HAIR_HIDING_ACCESSORIES.includes(accessoryTexture as string)) {
    filteredSlots.push("hair");
  }
  if (FACE_HIDING_ACCESSORIES.includes(accessoryTexture as string)) {
    filteredSlots.push("face");
  }
  return filteredSlots;
};

export const getPlayerEquipmentAssets = ({
  player,
  filteredSlots = [],
  shadow = false,
}: {
  player?: RenderablePlayer;
  filteredSlots?: Array<string>;
  shadow?: boolean;
}) => {
  const keyOrder = [
    "skin",
    "chest",
    "hair",
    "pants",
    "boots",
    "gloves",
    "armor",
    "face",
    "whiskers",
    "accessory",
    "helmet",
    "handLeft",
    "handRight",
  ];

  const visibleParts: Record<string, LookPart | BuiltItem | null | undefined> = {
    hair: {
      slot: "hair",
      texture: player?.profile?.hair?.texture,
      tint: player?.profile?.hair?.tint,
    } as LookPart,
    face: {
      slot: "face",
      texture: player?.profile?.face?.texture,
      tint: player?.profile?.face?.tint,
    } as LookPart,
    whiskers: {
      slot: "whiskers",
      texture: player?.profile?.whiskers?.texture,
      tint: player?.profile?.whiskers?.tint,
    } as LookPart,
    skin: {
      slot: "skin",
      tint: player?.profile?.tint,
    } as LookPart,
    chest: {
      slot: "chest",
      tint: player?.profile?.tint,
    } as LookPart,
    ...filterVisibleEquipment(player ?? {}),
  };

  function resolvePreviewRect({ key }: { key: string }) {
    const isWeapon = ["handLeft", "handRight"]?.includes(key);
    if (isWeapon) return [0, 0, MIN_CANVAS_SIZE, MIN_CANVAS_SIZE];
    /* The part of the body's sheet its portrait shows, from its file */
    return [...getBody(player?.profile?.race).portraitRect];
  }

  const playerAssets: Array<PlayerAsset> = keyOrder?.reduce<PlayerAsset[]>((acc, key) => {
    const item = visibleParts[key];
    if (item) {
      const assetRes = resolveAsset(item, player);
      const playerAsset: PlayerAsset = {
        slotKey: key,
        tint: item?.tint,
        slot: item?.slot,
        isShield: (item as BuiltItem)?.type === "shield",
        item: "stats" in item ? (item as BuiltItem) : undefined,
        ...assetRes,
        atlasFile: assetRes.atlas,
        previewRect: resolvePreviewRect({ key }),
      };
      acc.push(playerAsset);
    }
    return acc;
  }, []);

  const obscuredKeys = getObscuredKeys({ filteredSlots: [...filteredSlots], visibleParts });
  const visibleAssets = playerAssets?.filter(
    (asset) => !obscuredKeys.includes(asset?.slot as string),
  );
  const shadowAsset = shadow ? getShadowSheet(player?.profile?.race ?? "human") : undefined;
  if (!shadowAsset) return visibleAssets;
  return [
    {
      ...shadowAsset,
      slotKey: "shadow",
      atlasFile: shadowAsset.atlas,
      previewRect: [...shadowAsset.previewRect],
    },
    ...visibleAssets,
  ];
};

/** Which hands the drawn assets put a shield in. */
function shieldHands(assets: readonly { slotKey?: string; isShield?: boolean }[]) {
  const holds = (hand: string) => assets.some((asset) => asset.slotKey === hand && asset.isShield);
  return { handLeft: holds("handLeft"), handRight: holds("handRight") };
}
