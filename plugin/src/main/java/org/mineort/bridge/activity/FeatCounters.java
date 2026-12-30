package org.mineort.bridge.activity;

import com.google.gson.JsonObject;
import java.util.List;
import java.util.Map;
import org.bukkit.Material;
import org.bukkit.NamespacedKey;
import org.bukkit.Statistic;
import org.bukkit.block.Block;
import org.bukkit.block.data.type.Beehive;
import org.bukkit.entity.EntityType;
import org.bukkit.entity.Player;
import org.bukkit.event.Event;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.block.Action;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.persistence.PersistentDataType;
import org.bukkit.plugin.java.JavaPlugin;

/** Counters for the heavy achievements of the site. What the game counts itself is taken from the game. */
final class FeatCounters implements Listener {
    private static final String HONEY = "honey_harvests";
    private static final Map<String, EntityType> KILLS = Map.of(
        "dragon_kills", EntityType.ENDER_DRAGON,
        "wither_kills", EntityType.WITHER,
        "warden_kills", EntityType.WARDEN);
    private static final Map<String, Statistic> PLAIN = Map.of(
        "animals_bred", Statistic.ANIMALS_BRED,
        "fish_caught", Statistic.FISH_CAUGHT,
        "raids_won", Statistic.RAID_WIN);
    private static final Map<String, List<Material>> ORES = Map.of(
        "diamond_ore", List.of(Material.DIAMOND_ORE, Material.DEEPSLATE_DIAMOND_ORE),
        "gold_ore", List.of(Material.GOLD_ORE, Material.DEEPSLATE_GOLD_ORE, Material.NETHER_GOLD_ORE),
        "ancient_debris", List.of(Material.ANCIENT_DEBRIS));

    private final JavaPlugin plugin;

    FeatCounters(JavaPlugin plugin) {
        this.plugin = plugin;
    }

    void add(Player player, JsonObject values) {
        KILLS.forEach((name, mob) -> values.addProperty(name, player.getStatistic(Statistic.KILL_ENTITY, mob)));
        PLAIN.forEach((name, statistic) -> values.addProperty(name, player.getStatistic(statistic)));
        ORES.forEach((name, blocks) -> {
            long mined = 0;
            long placed = 0;
            for (Material block : blocks) {
                mined += player.getStatistic(Statistic.MINE_BLOCK, block);
                placed += player.getStatistic(Statistic.USE_ITEM, block);
            }
            long best = honest(kept(player, name), mined, placed);
            keep(player, name, best);
            values.addProperty(name, best);
        });
        values.addProperty(HONEY, kept(player, HONEY));
    }

    /**
     * An ore put back and mined again is not a new one, so what was placed is taken away.
     * The number never goes down: the site counts only what is added.
     */
    static long honest(long best, long mined, long placed) {
        return Math.max(best, mined - placed);
    }

    private long kept(Player player, String name) {
        return player.getPersistentDataContainer().getOrDefault(key(name), PersistentDataType.LONG, 0L);
    }

    private void keep(Player player, String name, long value) {
        player.getPersistentDataContainer().set(key(name), PersistentDataType.LONG, value);
    }

    private NamespacedKey key(String name) {
        return new NamespacedKey(plugin, name);
    }

    /** Honey or combs taken by hand from a full hive. The game has no counter for it. */
    @EventHandler(priority = EventPriority.MONITOR)
    public void onHarvest(PlayerInteractEvent event) {
        Block hive = event.getClickedBlock();
        if (event.getAction() != Action.RIGHT_CLICK_BLOCK || hive == null
            || event.useItemInHand() == Event.Result.DENY || !full(hive)) return;
        Material tool = event.getMaterial();
        if (tool != Material.GLASS_BOTTLE && tool != Material.SHEARS) return;
        Player player = event.getPlayer();
        // the hive is empty a moment later when the honey was really taken
        plugin.getServer().getScheduler().runTask(plugin, () -> {
            if (player.isOnline() && hive.getBlockData() instanceof Beehive && !full(hive)) {
                keep(player, HONEY, kept(player, HONEY) + 1);
            }
        });
    }

    private static boolean full(Block block) {
        return block.getBlockData() instanceof Beehive hive && hive.getHoneyLevel() == hive.getMaximumHoneyLevel();
    }
}
