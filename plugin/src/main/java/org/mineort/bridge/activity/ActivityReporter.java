package org.mineort.bridge.activity;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import java.io.IOException;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.logging.Level;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.Statistic;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.entity.PlayerDeathEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.plugin.java.JavaPlugin;
import org.mineort.bridge.BridgeHttp;
import org.mineort.bridge.map.MapDimensions;

/** Visits, vanilla statistics, explored regions, discoveries and deaths. Everything goes through the journal. */
public final class ActivityReporter implements Listener, AutoCloseable {
    private static final int JOURNAL_LIMIT = 20_000;
    private static final int LOOK_TICKS = 5 * 20;
    private static final int SNAPSHOT_EVERY_LOOKS = 60; // five minutes
    private static final int REGIONS_PER_EVENT = 200;
    /** The site refuses a message of a version it does not know, instead of misreading it. */
    private static final int SCHEMA = 1;
    private static final List<Material> BLOCKS =
        Arrays.stream(Material.values()).filter(material -> !material.isLegacy() && material.isBlock()).toList();

    record Region(String dim, int rx, int rz) {}

    private static final class Visit {
        final Set<Region> known = new HashSet<>();
        final Set<Region> fresh = new LinkedHashSet<>();
        final Discoveries discoveries = new Discoveries();
        int looks;
    }

    private final JavaPlugin plugin;
    private final BridgeHttp bridge;
    private final MapDimensions dimensions;
    private final Predicate<UUID> playing;
    private final EventJournal journal;
    private final EventSender sender;
    private final FeatCounters feats;
    private final Map<UUID, Visit> visits = new HashMap<>();

    /** @param playing false until the player has entered the password and confirmed the nickname */
    public ActivityReporter(JavaPlugin plugin, BridgeHttp bridge, MapDimensions dimensions, Predicate<UUID> playing)
        throws IOException {
        this.plugin = plugin;
        this.bridge = bridge;
        this.dimensions = dimensions;
        this.playing = playing;
        this.journal = EventJournal.open(plugin.getDataPath().resolve("events.journal"), JOURNAL_LIMIT);
        this.sender = new EventSender(bridge, journal, plugin.getLogger());
        this.feats = new FeatCounters(plugin);
    }

    public void start() {
        plugin.getServer().getPluginManager().registerEvents(this, plugin);
        plugin.getServer().getPluginManager().registerEvents(feats, plugin);
        plugin.getServer().getScheduler().runTaskTimer(plugin, this::look, LOOK_TICKS, LOOK_TICKS);
        send();
    }

    private void send() {
        sender.round().thenAccept(seconds -> {
            if (plugin.isEnabled()) {
                plugin.getServer().getScheduler().runTaskLaterAsynchronously(plugin, this::send, seconds * 20L);
            }
        });
    }

    private void look() {
        int turn = 0;
        for (Player player : plugin.getServer().getOnlinePlayers()) {
            UUID id = player.getUniqueId();
            if (!playing.test(id)) continue;
            Visit visit = visits.get(id);
            if (visit == null) {
                visit = new Visit();
                visits.put(id, visit);
                sender.add(event("player.join", id));
                tell(id, visit.discoveries.history(plugin.getServer(), player));
            }
            Location location = player.getLocation();
            String dim = dimensions.forWorld(location.getWorld());
            if (dim != null) {
                Region region = new Region(dim, location.getBlockX() >> 9, location.getBlockZ() >> 9);
                if (visit.known.add(region)) visit.fresh.add(region);
                tell(id, visit.discoveries.around(location, bridge.now()));
            }
            // the first snapshot at once: it separates what was before from what is played now
            if (visit.looks++ % SNAPSHOT_EVERY_LOOKS == 0) {
                Visit current = visit;
                // one player per tick, so that a full server does not notice it
                plugin.getServer().getScheduler().runTaskLater(plugin, () -> {
                    if (visits.get(id) == current) snapshot(player, current);
                }, turn++);
            }
        }
    }

    private void tell(UUID player, JsonArray finds) {
        if (finds.isEmpty()) return;
        JsonObject event = event("player.discoveries", player);
        event.add("finds", finds);
        sender.add(event);
    }

    private void snapshot(Player player, Visit visit) {
        JsonObject values = new JsonObject();
        values.addProperty("play_seconds", player.getStatistic(Statistic.PLAY_ONE_MINUTE) / 20); // counted in ticks
        values.addProperty("walked_blocks", (sum(player, Statistic.WALK_ONE_CM, Statistic.SPRINT_ONE_CM,
            Statistic.CROUCH_ONE_CM)) / 100);
        values.addProperty("elytra_blocks", sum(player, Statistic.AVIATE_ONE_CM) / 100);
        values.addProperty("mob_kills", sum(player, Statistic.MOB_KILLS));
        values.addProperty("deaths", sum(player, Statistic.DEATHS));
        long mined = 0;
        for (Material block : BLOCKS) mined += player.getStatistic(Statistic.MINE_BLOCK, block);
        values.addProperty("mined_blocks", mined);
        feats.add(player, values);

        JsonObject event = event("player.stats", player.getUniqueId());
        event.add("values", values);
        JsonArray regions = new JsonArray();
        Iterator<Region> fresh = visit.fresh.iterator();
        while (fresh.hasNext() && regions.size() < REGIONS_PER_EVENT) {
            Region region = fresh.next();
            fresh.remove();
            JsonObject json = new JsonObject();
            json.addProperty("dim", region.dim);
            json.addProperty("rx", region.rx);
            json.addProperty("rz", region.rz);
            regions.add(json);
        }
        event.add("regions", regions);
        sender.add(event);
    }

    private static long sum(Player player, Statistic... statistics) {
        long total = 0;
        for (Statistic statistic : statistics) total += player.getStatistic(statistic);
        return total;
    }

    private JsonObject event(String type, UUID player) {
        JsonObject event = new JsonObject();
        event.addProperty("event_id", UUID.randomUUID().toString());
        event.addProperty("schema_version", SCHEMA);
        event.addProperty("type", type);
        event.addProperty("player_uuid", player.toString());
        event.addProperty("occurred_at", bridge.now().toString());
        return event;
    }

    private void finish(Player player) {
        Visit visit = visits.remove(player.getUniqueId());
        if (visit == null) return;
        snapshot(player, visit);
        sender.add(event("player.quit", player.getUniqueId()));
    }

    @EventHandler
    public void onQuit(PlayerQuitEvent quit) {
        finish(quit.getPlayer());
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onDeath(PlayerDeathEvent death) {
        Player player = death.getEntity();
        if (!visits.containsKey(player.getUniqueId())) return;
        JsonObject event = event("player.death", player.getUniqueId());
        Location location = player.getLocation();
        String dim = dimensions.forWorld(location.getWorld());
        if (dim != null) {
            event.addProperty("dim", dim);
            event.addProperty("x", location.getBlockX());
            event.addProperty("y", location.getBlockY());
            event.addProperty("z", location.getBlockZ());
        }
        sender.add(event);
    }

    /** The server stops without sending the players away first, so their visits end here. */
    @Override
    public void close() {
        plugin.getServer().getOnlinePlayers().forEach(this::finish);
        try {
            journal.close();
        } catch (IOException error) {
            plugin.getLogger().log(Level.WARNING, "The event journal was not closed properly", error);
        }
    }
}
