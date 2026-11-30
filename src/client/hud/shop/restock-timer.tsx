import { useEffect, useState } from "react";
import { useAppContext } from "@/client/hud/app/context";
import { KeeperBadge } from "./keeper-badge";

const TOOLTIP_ID = "restock-timer";

/** "1:23:05", "23:05", "0:45": the time left, to the second. */
export function formatRestockIn(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`;
  return `${minutes}:${seconds}`;
}

/**
 * A clock beside the keeper's shelves, counting down to when they restock (a new game day). When
 * it runs out the keeper is asked again, which restocks it and sends the fresh shelves.
 */
export const RestockTimer = ({ restockAt }: { restockAt: number }) => {
  const { socket, keeper, tabKeeper } = useAppContext();
  const [now, setNow] = useState(() => Date.now());
  const left = restockAt - now;
  const isDue = left <= 0;

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    /* Only while their window is open: asking opens it */
    if (!isDue || !tabKeeper || !keeper?.id) return;
    socket.emit("chatNpc", { npcId: keeper.id });
  }, [isDue, tabKeeper, keeper?.id, socket]);

  return (
    <KeeperBadge
      icon="clock"
      tooltipId={TOOLTIP_ID}
      tooltip={`Restocks in ${formatRestockIn(left)}, when a new day starts.`}
    >
      {formatRestockIn(left)}
    </KeeperBadge>
  );
};
