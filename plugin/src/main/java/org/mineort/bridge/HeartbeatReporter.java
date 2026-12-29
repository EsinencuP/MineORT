package org.mineort.bridge;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.bukkit.World;
import org.bukkit.entity.Player;
import org.bukkit.plugin.java.JavaPlugin;

final class HeartbeatReporter {
    private static final String ENDPOINT = "/api/bridge/v1/heartbeat";
    private static final long HEARTBEAT_TICKS = 30 * 20;
    private final JavaPlugin plugin;
    private final BridgeHttp bridge;
    private final Instant journalEpoch;
    private volatile boolean lost;

    HeartbeatReporter(JavaPlugin plugin, BridgeHttp bridge, Instant journalEpoch) {
        this.plugin = plugin;
        this.bridge = bridge;
        this.journalEpoch = journalEpoch;
    }

    private record Heartbeat(
        String bridge_version, String server_version, int online_count, int max_players,
        String journal_epoch, boolean whitelist_enabled,
        Integer world_time, List<UUID> online_player_ids
    ) {}

    void start() {
        plugin.getServer().getScheduler().runTaskTimer(plugin, this::publish, 1, HEARTBEAT_TICKS);
    }

    private void publish() {
        var server = plugin.getServer();
        var players = server.getOnlinePlayers();
        var worldTime = server.getWorlds().stream()
            .filter(world -> world.getEnvironment() == World.Environment.NORMAL)
            .findFirst()
            .map(world -> Math.floorMod(world.getTime(), 24_000))
            .orElse(null);
        var heartbeat = new Heartbeat(
            plugin.getPluginMeta().getVersion(),
            server.getName() + " " + server.getMinecraftVersion(),
            players.size(),
            server.getMaxPlayers(),
            journalEpoch.toString(),
            server.hasWhitelist(),
            worldTime,
            players.stream().limit(200).map(Player::getUniqueId).toList()
        );
        bridge.post(ENDPOINT, heartbeat, true).whenComplete((reply, failure) -> {
            if (!plugin.isEnabled()) return;
            boolean ok = failure == null && reply.status() == 200;
            // one line when the connection breaks and one when it returns, not one per attempt
            if (!ok && !lost) {
                plugin.getLogger().warning("The site does not get the signals of this server ("
                    + (failure == null ? "HTTP " + reply.status() : "connection failed") + ").");
            } else if (ok && lost) {
                plugin.getLogger().info("The site gets the signals of this server again.");
            }
            lost = !ok;
        });
    }
}
