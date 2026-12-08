import { useAppContext } from "@/client/hud/app/context";
import { DiscButton, DiscIcon, PANE_PILL } from "@/client/hud/app/pane-disc";
import { Box } from "@/ui";

/** A disc in the top bar that opens and closes the settings. */
export const SettingsButton = () => {
  const { setTabSettings } = useAppContext();
  return (
    <Box sx={PANE_PILL}>
      <DiscButton label="Settings" onClick={() => setTabSettings((prev) => !prev)}>
        <DiscIcon src="./assets/icons/settings.png" />
      </DiscButton>
    </Box>
  );
};
