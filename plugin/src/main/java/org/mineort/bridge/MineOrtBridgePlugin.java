package org.mineort.bridge;

import java.io.IOException;
import java.util.Objects;
import java.util.logging.Level;
import org.bukkit.plugin.java.JavaPlugin;
import org.mineort.bridge.access.AccessControl;
import org.mineort.bridge.access.LoginControl;
import org.mineort.bridge.map.MapDimensions;
import org.mineort.bridge.map.MarkerCommand;
import org.mineort.bridge.map.PositionReporter;

public final class MineOrtBridgePlugin extends JavaPlugin {
    private BridgeHttp bridge;
    private AccessControl access;

    @Override
    public void onEnable() {
        saveDefaultConfig();
        BridgeConfig config;
        try {
            config = BridgeConfig.read(getConfig(), System.getenv());
            bridge = new BridgeHttp(config.site(), config.keyId(), config.secret(), getPluginMeta().getVersion());
            access = new AccessControl(this, bridge, config.serverId(), config.publicKeys());
        } catch (BridgeConfig.InvalidConfig invalid) {
            getLogger().severe(invalid.getMessage());
            getServer().getPluginManager().disablePlugin(this);
            return;
        } catch (IOException error) {
            getLogger().log(Level.SEVERE, "The command journal cannot be opened", error);
            getServer().getPluginManager().disablePlugin(this);
            return;
        }
        new HeartbeatReporter(this, bridge, access.journalEpoch()).start();
        access.start();
        new LoginControl(this, bridge).start();

        var marker = Objects.requireNonNull(getCommand("marker"));
        if (config.mapEnabled()) {
            var dimensions = new MapDimensions(config.worlds());
            marker.setExecutor(new MarkerCommand(this, bridge, dimensions));
            new PositionReporter(this, bridge, dimensions).start();
        } else {
            marker.setExecutor((sender, command, label, args) -> {
                sender.sendMessage("Карта отключена в настройках сервера.");
                return true;
            });
        }
    }

    /** Scheduled work is cancelled by the server. A command in progress is sent again after the start. */
    @Override
    public void onDisable() {
        if (bridge != null) bridge.close();
        if (access != null) access.close();
    }
}
