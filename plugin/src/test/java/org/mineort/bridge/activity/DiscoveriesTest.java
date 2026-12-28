package org.mineort.bridge.activity;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.google.gson.JsonArray;
import java.time.Instant;
import org.bukkit.NamespacedKey;
import org.junit.jupiter.api.Test;

class DiscoveriesTest {
    private static final Instant NOW = Instant.parse("2026-12-29T10:00:00Z");

    @Test
    void tellsEveryVanillaPlaceOnce() {
        Discoveries discoveries = new Discoveries();
        JsonArray finds = new JsonArray();
        discoveries.add(finds, "biome", NamespacedKey.minecraft("cherry_grove"), NOW);
        discoveries.add(finds, "biome", NamespacedKey.minecraft("cherry_grove"), NOW.plusSeconds(5));
        discoveries.add(finds, "structure", NamespacedKey.minecraft("cherry_grove"), NOW);
        discoveries.add(finds, "biome", NamespacedKey.fromString("terralith:canyon"), NOW);
        discoveries.add(finds, "biome", null, NOW);
        assertEquals("[{\"kind\":\"biome\",\"code\":\"cherry_grove\",\"at\":\"2026-12-29T10:00:00Z\"},"
            + "{\"kind\":\"structure\",\"code\":\"cherry_grove\",\"at\":\"2026-12-29T10:00:00Z\"}]", finds.toString());
    }
}
