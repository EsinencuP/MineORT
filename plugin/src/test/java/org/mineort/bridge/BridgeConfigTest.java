package org.mineort.bridge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.Objects;
import org.bukkit.configuration.file.YamlConfiguration;
import org.junit.jupiter.api.Test;

final class BridgeConfigTest {
    private static final String KEY = "MCowBQYDK2VwAyEAsooAPx1kERp+89mXYGSGWazYEH38vhevH4jt1hjlnYU=";

    private static YamlConfiguration filled() {
        YamlConfiguration yaml = new YamlConfiguration();
        yaml.set("site-url", "https://mineort.example");
        yaml.set("server-id", "11111111-1111-4111-8111-111111111111");
        yaml.set("key-id", "abc");
        yaml.set("key-secret", "hidden-value");
        yaml.set("public-keys.k1", KEY);
        return yaml;
    }

    @Test
    void readsTheLinesTheSiteShows() throws Exception {
        BridgeConfig config = BridgeConfig.read(filled(), Map.of());
        assertEquals("abc", config.keyId());
        assertEquals("hidden-value", config.secret());
        assertTrue(config.publicKeys().containsKey("k1"));
        assertTrue(config.mapEnabled());
        assertEquals("overworld", config.worlds().get("minecraft:overworld"));
        assertEquals("end", config.worlds().get("minecraft:the_end"));
    }

    @Test
    void aWorldWithoutANameStaysOffTheMap() throws Exception {
        YamlConfiguration yaml = filled();
        yaml.set("worlds.nether", "");
        yaml.set("worlds.overworld", "survival");
        assertEquals(Map.of("survival", "overworld", "minecraft:the_end", "end"),
            BridgeConfig.read(yaml, Map.of()).worlds());
    }

    @Test
    void theEnvironmentWinsOverTheFile() throws Exception {
        BridgeConfig config = BridgeConfig.read(filled(),
            Map.of("MINEORT_BRIDGE_KEY_ID", "env-id", "MINEORT_BRIDGE_SECRET", "env-secret"));
        assertEquals("env-id", config.keyId());
        assertEquals("env-secret", config.secret());
    }

    @Test
    void theShippedFileNamesEverythingThatIsMissing() {
        YamlConfiguration shipped = YamlConfiguration.loadConfiguration(new InputStreamReader(
            Objects.requireNonNull(getClass().getResourceAsStream("/config.yml")), StandardCharsets.UTF_8));
        var error = assertThrows(BridgeConfig.InvalidConfig.class, () -> BridgeConfig.read(shipped, Map.of()));
        assertEquals("Check these settings in config.yml: site-url, server-id, key-id, key-secret, public-keys",
            error.getMessage());
    }

    @Test
    void aBadValueIsNamedButNotRepeated() {
        YamlConfiguration yaml = filled();
        yaml.set("site-url", "http://mineort.example/?token=abc");
        yaml.set("public-keys.k1", "hidden-value");
        var error = assertThrows(BridgeConfig.InvalidConfig.class, () -> BridgeConfig.read(yaml, Map.of()));
        assertTrue(error.getMessage().contains("site-url, public-keys.k1"));
        assertFalse(error.getMessage().contains("hidden-value") || error.getMessage().contains("token"));
    }

    @Test
    void thePauseGrowsAndStartsAgain() {
        Backoff backoff = new Backoff();
        int[] pauses = {5, 10, 20, 40, 60, 60};
        for (int pause : pauses) assertEquals(pause, backoff.failed());
        assertTrue(backoff.succeeded());
        assertFalse(backoff.succeeded());
        assertEquals(5, backoff.failed());
    }

    @Test
    void onlyTheConnectionNeedsARestart() throws BridgeConfig.InvalidConfig {
        BridgeConfig before = BridgeConfig.read(filled(), Map.of());
        assertTrue(before.chatEnabled() && before.looksEnabled());
        YamlConfiguration yaml = filled();
        yaml.set(BridgeConfig.CHAT, false);
        yaml.set("worlds.end", "");
        BridgeConfig quiet = BridgeConfig.read(yaml, Map.of());
        assertFalse(quiet.chatEnabled());
        assertTrue(before.sameConnection(quiet));
        yaml.set("site-url", "https://other.example");
        assertFalse(before.sameConnection(BridgeConfig.read(yaml, Map.of())));
    }
}
