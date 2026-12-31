package org.mineort.bridge;

import com.google.gson.JsonObject;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.function.Consumer;
import org.bukkit.World;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.plugin.java.JavaPlugin;

final class HeartbeatReporter implements Listener {
    private static final String ENDPOINT = "/api/bridge/v1/heartbeat";
    private static final long HEARTBEAT_TICKS = 30 * 20;
    private static final long AFTER_JOIN_TICKS = 2 * 20;
    private final JavaPlugin plugin;
    private final BridgeHttp bridge;
    private final Instant journalEpoch;
    private final Consumer<JsonObject> answered;
    private volatile boolean lost;
    private volatile Signal latest;
    private boolean joined;

    /** @param answered gets every good answer of the site, on the main thread */
    HeartbeatReporter(JavaPlugin plugin, BridgeHttp bridge, Instant journalEpoch, Consumer<JsonObject> answered) {
        this.plugin = plugin;
        this.bridge = bridge;
        this.journalEpoch = journalEpoch;
        this.answered = answered;
    }

    private record Heartbeat(
        String bridge_version, String server_version, int online_count, int max_players,
        String journal_epoch, boolean whitelist_enabled,
        Integer world_time, List<UUID> online_player_ids
    ) {}

    /** The last signal: when it was sent, how long the site took, and what was wrong or null. */
    record Signal(Instant at, long millis, String problem) {}

    Signal latest() {
        return latest;
    }

    void start() {
        plugin.getServer().getScheduler().runTaskTimer(plugin, this::publish, 1, HEARTBEAT_TICKS);
        plugin.getServer().getPluginManager().registerEvents(this, plugin);
    }

    /** The answer tells what the player wears, so it does not wait for the next turn. One signal for all who come together. */
    @EventHandler
    public void onJoin(PlayerJoinEvent event) {
        if (joined) return;
        joined = true;
        plugin.getServer().getScheduler().runTaskLater(plugin, () -> {
            joined = false;
            publish();
        }, AFTER_JOIN_TICKS);
    }

    /** Sends a signal. Completes on the main thread when the site has answered or has not. */
    CompletableFuture<Signal> publish() {
        var done = new CompletableFuture<Signal>();
        Instant at = Instant.now();
        long started = System.nanoTime();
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
            var signal = new Signal(at, (System.nanoTime() - started) / 1_000_000, ok ? null
                : failure != null ? "нет связи" : problem(reply));
            latest = signal;
            // one line when the connection breaks and one when it returns, not one per attempt
            if (!ok && !lost) {
                plugin.getLogger().warning("The site does not get the signals of this server ("
                    + (failure == null ? "HTTP " + reply.status() : "connection failed") + ").");
            } else if (ok && lost) {
                plugin.getLogger().info("The site gets the signals of this server again.");
            }
            lost = !ok;
            plugin.getServer().getScheduler().runTask(plugin, () -> {
                if (ok) answered.accept(reply.body());
                done.complete(signal);
            });
        });
        return done;
    }

    private static String problem(BridgeHttp.Reply reply) {
        return switch (reply.text("error")) {
            case "ERR_AUTH" -> "сайт не принимает ключ, проверьте key-id и key-secret в config.yml";
            case "ERR_KEY_REVOKED" -> "ключ отозван, выпустите новый на сайте: «Управление → Сервер»";
            case "ERR_RATE_LIMIT" -> "слишком много запросов";
            default -> "HTTP " + reply.status();
        };
    }
}
