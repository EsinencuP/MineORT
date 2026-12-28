package org.mineort.bridge.map;

import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.function.Predicate;
import org.bukkit.Location;
import org.bukkit.entity.Player;
import org.bukkit.plugin.java.JavaPlugin;
import org.mineort.bridge.Backoff;
import org.mineort.bridge.BridgeHttp;

public final class PositionReporter {
    private static final String ENDPOINT = "/api/bridge/v1/map/positions";
    private static final int IDLE_MS = 5_000;
    private final JavaPlugin plugin;
    private final BridgeHttp bridge;
    private final MapDimensions dimensions;
    private final Predicate<UUID> playing;
    private final Backoff backoff = new Backoff();
    private volatile boolean siteShowsPlayers;

    /** @param playing false until the player has entered the password and confirmed the nickname */
    public PositionReporter(JavaPlugin plugin, BridgeHttp bridge, MapDimensions dimensions, Predicate<UUID> playing) {
        this.playing = playing;
        this.plugin = plugin;
        this.bridge = bridge;
        this.dimensions = dimensions;
    }

    private record Position(String uuid, String dim, double x, double y, double z, float yaw) {}
    private record Batch(List<Position> players) {}

    public void start() {
        plugin.getServer().getScheduler().runTask(plugin, this::publish);
    }

    private void publish() {
        long started = System.nanoTime();
        List<Position> positions = plugin.getServer().getOnlinePlayers().stream()
            .filter(player -> playing.test(player.getUniqueId()))
            .map(this::snapshot)
            .filter(Objects::nonNull)
            .limit(200)
            .toList();
        // an empty server costs no requests; one empty batch clears the last players from the map
        if (positions.isEmpty() && !siteShowsPlayers) {
            later(IDLE_MS, started);
            return;
        }
        bridge.post(ENDPOINT, new Batch(positions), false).whenComplete((reply, failure) -> {
            if (failure != null || reply.status() != 200) {
                later(backoff.failed() * 1_000L, started);
                return;
            }
            backoff.succeeded();
            siteShowsPlayers = !positions.isEmpty();
            later(Math.clamp(reply.integer("interval_ms", IDLE_MS), 1_000, IDLE_MS), started);
        });
    }

    private void later(long intervalMs, long started) {
        if (!plugin.isEnabled()) return;
        long elapsed = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started);
        long delayTicks = Math.max(1, (intervalMs - elapsed + 49) / 50);
        plugin.getServer().getScheduler().runTaskLater(plugin, this::publish, delayTicks);
    }

    private Position snapshot(Player player) {
        Location location = player.getLocation();
        String dim = dimensions.forWorld(location.getWorld());
        if (dim == null) return null;
        return new Position(player.getUniqueId().toString(), dim,
            location.getX(), location.getY(), location.getZ(), location.getYaw());
    }
}
