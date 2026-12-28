package org.mineort.bridge.activity;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.bukkit.Location;
import org.bukkit.NamespacedKey;
import org.bukkit.Registry;
import org.bukkit.Server;
import org.bukkit.advancement.Advancement;
import org.bukkit.advancement.AdvancementProgress;
import org.bukkit.entity.Player;
import org.bukkit.generator.structure.GeneratedStructure;

/** Biomes and structures one player has been to since they came. The site keeps the first day of each. */
final class Discoveries {
    /** Vanilla remembers the visited biomes itself, as steps of these two advancements. */
    private static final List<NamespacedKey> HISTORY = List.of(
        NamespacedKey.minecraft("adventure/adventuring_time"), NamespacedKey.minecraft("nether/explore_nether"));

    private final Set<String> known = new HashSet<>();

    /** What the game remembers from before: it is told once, at the beginning of a visit. */
    JsonArray history(Server server, Player player) {
        JsonArray finds = new JsonArray();
        for (NamespacedKey key : HISTORY) {
            Advancement advancement = server.getAdvancement(key);
            if (advancement == null) continue; // switched off by a data pack
            AdvancementProgress progress = player.getAdvancementProgress(advancement);
            for (String step : progress.getAwardedCriteria()) {
                var day = progress.getDateAwarded(step);
                NamespacedKey biome = NamespacedKey.fromString(step);
                if (day != null && biome != null) add(finds, "biome", biome, day.toInstant());
            }
        }
        return finds;
    }

    /** The biome under the player and the structures they stand in, unless they were told already. */
    JsonArray around(Location location, Instant now) {
        JsonArray finds = new JsonArray();
        add(finds, "biome", Registry.BIOME.getKey(location.getBlock().getBiome()), now);
        for (GeneratedStructure structure : location.getChunk().getStructures()) {
            if (structure.getBoundingBox().contains(location.toVector())) {
                add(finds, "structure", Registry.STRUCTURE.getKey(structure.getStructure()), now);
            }
        }
        return finds;
    }

    /** Places of other data packs are left out: the encyclopedia is about the vanilla world. */
    void add(JsonArray finds, String kind, NamespacedKey key, Instant at) {
        if (key == null || !NamespacedKey.MINECRAFT.equals(key.getNamespace())) return;
        if (!known.add(kind + ':' + key.getKey())) return;
        JsonObject find = new JsonObject();
        find.addProperty("kind", kind);
        find.addProperty("code", key.getKey());
        find.addProperty("at", at.toString());
        finds.add(find);
    }
}
