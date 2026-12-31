package org.mineort.bridge;

import java.io.IOException;
import java.util.Objects;
import java.util.logging.Level;
import org.bukkit.command.CommandExecutor;
import org.bukkit.plugin.java.JavaPlugin;
import org.mineort.bridge.access.AccessControl;
import org.mineort.bridge.access.LoginControl;
import org.mineort.bridge.access.Rights;
import org.mineort.bridge.activity.ActivityReporter;
import org.mineort.bridge.community.GameChat;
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
    private GameChat chat;
    private MapDimensions dimensions;
    /** The settings in use; the connection in them is the one made at the start. */
    private BridgeConfig config;

    @Override
    public void onEnable() {
        saveDefaultConfig();
        LoginControl login;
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
        chat = new GameChat(this, bridge, login::playing);
        apply(config);
        wardrobe.start();
        chat.start();
        var heartbeat = new HeartbeatReporter(this, bridge, access.journalEpoch(), wardrobe::update);
        heartbeat.start();
        access.start();
        login.start();
        activity.start();
        new GameMessages(this, bridge, login::playing).start();
        Objects.requireNonNull(getCommand("sms")).setExecutor(new SmsCommand(this, bridge));
        Objects.requireNonNull(getCommand("mineort")).setExecutor(new MineOrtCommand(this, bridge));
        Objects.requireNonNull(getCommand("mineortlook")).setExecutor(new LookCommand(wardrobe));
        var rights = new Rights(this, getDataPath().resolve("rights.yml"));
        rights.start();
        Objects.requireNonNull(getCommand("mineortadmin")).setExecutor(new AdminCommand(this, heartbeat, access, login,
            wardrobe, chat, map, rights, new LiveSettings(heartbeat)));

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

    /** What can change without a restart. */
    private void apply(BridgeConfig fresh) {
        if (wardrobe.enabled() != fresh.looksEnabled()) wardrobe.enable(fresh.looksEnabled());
        if (chat.enabled() != fresh.chatEnabled()) chat.enable(fresh.chatEnabled());
        dimensions.use(fresh.worlds());
    }

    private final class LiveSettings implements AdminCommand.Settings {
        private final HeartbeatReporter heartbeat;

        LiveSettings(HeartbeatReporter heartbeat) {
            this.heartbeat = heartbeat;
        }

        @Override
        public String reload() {
            reloadConfig();
            return use();
        }

        private String use() {
            BridgeConfig fresh;
            try {
                fresh = BridgeConfig.read(getConfig(), System.getenv());
            } catch (BridgeConfig.InvalidConfig invalid) {
                return "Настройки не приняты, работают прежние. Проверьте в config.yml: " + String.join(", ", invalid.names) + ".";
            }
            apply(fresh);
            heartbeat.publish(); // the answer says who wears what
            return config.sameConnection(fresh) ? "Настройки перечитаны."
                : "Настройки перечитаны. Адрес сайта, ключ и включение карты подействуют после перезапуска сервера.";
        }

        @Override
        public String set(String name, boolean value) {
            reloadConfig(); // the file may have been edited by hand meanwhile
            if (getConfig().getString("site-url", "").isEmpty()) return "Не удалось прочитать config.yml, ничего не изменено.";
            getConfig().set(name.equals("chat") ? BridgeConfig.CHAT : BridgeConfig.LOOKS, value);
            saveConfig();
            String answer = use();
            return answer.startsWith("Настройки не приняты") ? answer : null;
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
