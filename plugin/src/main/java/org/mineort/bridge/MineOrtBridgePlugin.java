package org.mineort.bridge;

import java.io.IOException;
import java.util.Objects;
import java.util.logging.Level;
import org.bukkit.command.CommandExecutor;
import org.bukkit.plugin.java.JavaPlugin;
import org.mineort.bridge.access.AccessControl;
import org.mineort.bridge.access.LoginControl;
import org.mineort.bridge.activity.ActivityReporter;
import org.mineort.bridge.community.GameMessages;
import org.mineort.bridge.community.MineOrtCommand;
import org.mineort.bridge.community.SmsCommand;
import org.mineort.bridge.map.MapDimensions;
import org.mineort.bridge.map.MarkerCommand;
import org.mineort.bridge.map.PositionReporter;
import org.mineort.bridge.map.export.MapCommand;
import org.mineort.bridge.map.export.MapExporter;
import org.mineort.bridge.wardrobe.LookCommand;
import org.mineort.bridge.wardrobe.Wardrobe;

public final class MineOrtBridgePlugin extends JavaPlugin {
    private BridgeHttp bridge;
    private AccessControl access;
    private ActivityReporter activity;
    private MapExporter map;
    private Wardrobe wardrobe;

    @Override
    public void onEnable() {
        saveDefaultConfig();
        BridgeConfig config;
        LoginControl login;
        MapDimensions dimensions;
        try {
            config = BridgeConfig.read(getConfig(), System.getenv());
            bridge = new BridgeHttp(config.site(), config.keyId(), config.secret(), getPluginMeta().getVersion());
            access = new AccessControl(this, bridge, config.serverId(), config.publicKeys());
            login = new LoginControl(this, bridge);
            dimensions = new MapDimensions(config.worlds());
            activity = new ActivityReporter(this, bridge, dimensions, login::playing);
            if (config.mapEnabled()) map = new MapExporter(this, bridge, config.serverId(), dimensions);
        } catch (BridgeConfig.InvalidConfig invalid) {
            getLogger().severe(invalid.getMessage());
            getServer().getPluginManager().disablePlugin(this);
            return;
        } catch (IOException error) {
            getLogger().log(Level.SEVERE, "A journal of the plugin cannot be opened", error);
            getServer().getPluginManager().disablePlugin(this);
            return;
        }
        wardrobe = new Wardrobe(this, login::playing);
        new HeartbeatReporter(this, bridge, access.journalEpoch(), answer -> {
            if (config.looksEnabled()) wardrobe.update(answer);
        }).start();
        access.start();
        login.start();
        activity.start();
        new GameMessages(this, bridge, login::playing).start();
        Objects.requireNonNull(getCommand("sms")).setExecutor(new SmsCommand(this, bridge));
        Objects.requireNonNull(getCommand("mineort")).setExecutor(new MineOrtCommand(this, bridge));

        var look = Objects.requireNonNull(getCommand("mineortlook"));
        if (config.looksEnabled()) {
            wardrobe.start();
            look.setExecutor(new LookCommand(wardrobe));
        } else {
            look.setExecutor(off("Награды отключены в настройках сервера."));
        }

        var marker = Objects.requireNonNull(getCommand("marker"));
        var export = Objects.requireNonNull(getCommand("mineortmap"));
        if (map != null) {
            map.start();
            export.setExecutor(new MapCommand(map));
            marker.setExecutor(new MarkerCommand(this, bridge, dimensions));
            new PositionReporter(this, bridge, dimensions, login::playing).start();
        } else {
            marker.setExecutor(off("Карта отключена в настройках сервера."));
            export.setExecutor(off("Карта отключена в настройках сервера."));
        }
    }

    private static CommandExecutor off(String why) {
        return (sender, command, label, args) -> {
            sender.sendMessage(why);
            return true;
        };
    }

    /** Scheduled work is cancelled by the server. A command in progress is sent again after the start. */
    @Override
    public void onDisable() {
        if (activity != null) activity.close();
        if (map != null) map.close();
        if (wardrobe != null) wardrobe.close();
        if (bridge != null) bridge.close();
        if (access != null) access.close();
    }
}
