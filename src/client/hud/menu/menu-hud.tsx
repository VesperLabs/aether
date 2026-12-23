import { useEffect, useRef, useState } from "react";
import { Box, Flex, Grid, Tooltip, isMobile } from "@/ui";
import { useAppContext, type HudCharacter } from "@/client/hud/app/context";
import { streamHasUsableVideo } from "@/client/hud/video/video-support";
import { useNpcPlates } from "./use-npc-plates";
import { PORTRAIT_GAP, PlayerHud } from "./player-plate";
import { FoePlates, TargetFrame } from "./foe-plates";

/**
 * Small plates, two to a row in even halves of your plate's width: its 56px portrait, the gap and
 * its 100px bars. Fixed, not taken from your plate, whose buff row grows it, so plates never shift
 * as names and buffs change.
 */
const PLATE_GRID = {
  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
  gap: "2px 8px",
  mt: 1,
  width: 56 + PORTRAIT_GAP + 100,
};

/** Fade-out duration for proximity plates; WebRTC teardown is delayed to match (see VideoFrame). */
const NEARBY_EXIT_MS = 380;
/** Fade-in duration for a proximity plate when a player comes into range. */
const NEARBY_FADE_IN_MS = 380;

function remotePortraitStream(
  videoChatOn: boolean,
  remoteVideoStreams: Record<string, MediaStream>,
  player: FullCharacterState | null | undefined,
): MediaStream | null {
  if (!videoChatOn || !player?.peerId) return null;
  const s = remoteVideoStreams[player.peerId];
  return s && streamHasUsableVideo(s) ? s : null;
}

export const MenuHud = () => {
  const {
    hero,
    party,
    players,
    awayMembers,
    zoom,
    userSettings,
    localVideoChatStream,
    remoteVideoStreams,
    isConnected,
  } = useAppContext();
  const { owned, foes, moreFoes, hovered, target, adventurers } = useNpcPlates();
  const targetId = target?.id;
  const isFighting = foes.length > 0;
  const [nearbySocketIds, setNearbySocketIds] = useState<string[]>([]);
  const [exitingNearbyIds, setExitingNearbyIds] = useState<Set<string>>(() => new Set());
  const nearbyExitTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const partyIds = party?.members
    ?.map((p: { id?: string }) => p?.id)
    ?.filter((id): id is string => !!id && hero?.id !== id);
  const hasParty = (partyIds?.length ?? 0) > 0;
  const videoChatOn = !!userSettings?.videoChat;

  const heroPortraitVideo =
    videoChatOn && streamHasUsableVideo(localVideoChatStream) ? localVideoChatStream : null;

  /* Disconnecting clears the nearby list */
  if (!isConnected && (nearbySocketIds.length > 0 || exitingNearbyIds.size > 0)) {
    setNearbySocketIds([]);
    setExitingNearbyIds(new Set());
  }

  useEffect(() => {
    if (isConnected) return;
    nearbyExitTimersRef.current.forEach((t) => clearTimeout(t));
    nearbyExitTimersRef.current.clear();
  }, [isConnected]);

  useEffect(() => {
    const onNear = (e: Event) => {
      const socketId = (e as CustomEvent<{ socketId?: string }>)?.detail?.socketId;
      if (!socketId) return;
      const pending = nearbyExitTimersRef.current.get(socketId);
      if (pending) {
        clearTimeout(pending);
        nearbyExitTimersRef.current.delete(socketId);
      }
      setExitingNearbyIds((prev) => {
        if (!prev.has(socketId)) return prev;
        const next = new Set(prev);
        next.delete(socketId);
        return next;
      });
      setNearbySocketIds((prev) => (prev.includes(socketId) ? prev : [...prev, socketId]));
    };
    const onAway = (e: Event) => {
      const socketId = (e as CustomEvent<{ socketId?: string }>)?.detail?.socketId;
      if (!socketId) return;
      const pending = nearbyExitTimersRef.current.get(socketId);
      if (pending) clearTimeout(pending);
      setExitingNearbyIds((prev) => new Set(prev).add(socketId));
      const t = setTimeout(() => {
        nearbyExitTimersRef.current.delete(socketId);
        setNearbySocketIds((prev) => prev.filter((id) => id !== socketId));
        setExitingNearbyIds((prev) => {
          const next = new Set(prev);
          next.delete(socketId);
          return next;
        });
      }, NEARBY_EXIT_MS);
      nearbyExitTimersRef.current.set(socketId, t);
    };
    window.addEventListener("HERO_NEAR_PLAYER", onNear);
    window.addEventListener("HERO_AWAY_PLAYER", onAway);
    return () => {
      window.removeEventListener("HERO_NEAR_PLAYER", onNear);
      window.removeEventListener("HERO_AWAY_PLAYER", onAway);
    };
  }, []);

  const partyIdSet = new Set((partyIds ?? []).map(String));
  const nearbyNonPartyIds = nearbySocketIds.filter((sid) => {
    if (!sid || partyIdSet.has(String(sid)) || String(sid) === String(hero?.id)) return false;
    return !!players?.some(
      (pl) => String(pl?.socketId) === String(sid) || String(pl?.id) === String(sid),
    );
  });

  return (
    <Box
      sx={{
        top: 2,
        left: 2,
        position: "absolute",
        transform: `scale(${(1.25 * parseFloat(zoom)).toFixed(1)})`,
        transformOrigin: "top left",
      }}
    >
      <Tooltip id="hud" />
      {/* The target's frame beside yours, or under it on a narrow phone screen */}
      <Flex sx={{ gap: 3, flexDirection: isMobile ? "column" : "row", alignItems: "flex-start" }}>
        <PlayerHud
          player={structuredClone(hero)}
          isBig={true}
          portraitVideoStream={heroPortraitVideo}
        />
        {target && <TargetFrame npc={target} />}
      </Flex>
      {/* Your party, your pets and followers, then foes fighting you and the NPC under the cursor;
          players near you come before the foes, or after them in a fight */}
      <Grid sx={PLATE_GRID}>
        {hasParty &&
          partyIds?.map((id: string) => {
            /* An adventurer in the party, live from the scene while it's in the room */
            const adventurer = adventurers.find((npc) => npc.id === id);
            if (adventurer) {
              return (
                <PlayerHud player={adventurer as Partial<HudCharacter>} isBig={false} key={id} />
              );
            }
            /* A member in another room comes from the server's once-a-second `partyMembers` */
            const p =
              players?.find((pl) => pl?.id === id) ?? awayMembers?.find((pl) => pl?.id === id);
            if (!p) return null;
            return (
              <PlayerHud
                isBig={false}
                player={structuredClone(p)}
                key={id}
                portraitVideoStream={remotePortraitStream(videoChatOn, remoteVideoStreams, p)}
              />
            );
          })}
        {owned.map((npc) => (
          <PlayerHud player={npc as Partial<HudCharacter>} isBig={false} key={npc.id} />
        ))}
        {isFighting && (
          <FoePlates foes={foes} hovered={hovered} moreFoes={moreFoes} targetId={targetId} />
        )}
        {nearbyNonPartyIds.map((socketId) => {
          const p = players?.find(
            (pl) =>
              String(pl?.socketId) === String(socketId) || String(pl?.id) === String(socketId),
          );
          if (!p) return null;
          const isExiting = exitingNearbyIds.has(socketId);
          return (
            <Flex
              key={`nearby-${socketId}`}
              sx={{
                opacity: isExiting ? 0 : 1,
                transition: `opacity ${NEARBY_EXIT_MS}ms ease-out`,
                animation: `nearby-plate-in ${NEARBY_FADE_IN_MS}ms ease-out`,
                pointerEvents: isExiting ? "none" : "auto",
              }}
            >
              <PlayerHud
                isBig={false}
                isNearby={true}
                player={structuredClone(p)}
                portraitVideoStream={remotePortraitStream(videoChatOn, remoteVideoStreams, p)}
              />
            </Flex>
          );
        })}
        {!isFighting && (
          <FoePlates foes={foes} hovered={hovered} moreFoes={moreFoes} targetId={targetId} />
        )}
      </Grid>
    </Box>
  );
};
