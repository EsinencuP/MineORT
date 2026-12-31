package org.mineort.bridge;

import java.net.URI;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.PublicKey;
import java.security.spec.X509EncodedKeySpec;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.bukkit.configuration.ConfigurationSection;

/** Settings from config.yml. The key can come from the environment instead of the file. */
record BridgeConfig(
    URI site, UUID serverId, String keyId, String secret,
    Map<String, PublicKey> publicKeys, boolean mapEnabled, Map<String, String> worlds, boolean looksEnabled,
    boolean chatEnabled
) {
    static final String LOOKS = "looks-enabled";
    static final String CHAT = "chat-enabled";

    /** Says which settings are wrong and never repeats their values: some of them are secret. */
    static final class InvalidConfig extends Exception {
        final List<String> names;

        InvalidConfig(List<String> names) {
            super("Check these settings in config.yml: " + String.join(", ", names));
            this.names = List.copyOf(names);
        }
    }

    static BridgeConfig read(ConfigurationSection yaml, Map<String, String> env) throws InvalidConfig {
        List<String> wrong = new ArrayList<>();
        URI site = site(yaml.getString("site-url", ""));
        if (site == null) wrong.add("site-url");
        UUID serverId = uuid(yaml.getString("server-id", ""));
        if (serverId == null) wrong.add("server-id");
        String keyId = env.getOrDefault("MINEORT_BRIDGE_KEY_ID", yaml.getString("key-id", "")).strip();
        if (keyId.isEmpty()) wrong.add("key-id");
        String secret = env.getOrDefault("MINEORT_BRIDGE_SECRET", yaml.getString("key-secret", "")).strip();
        if (secret.isEmpty()) wrong.add("key-secret");

        Map<String, PublicKey> keys = new HashMap<>();
        ConfigurationSection keySection = yaml.getConfigurationSection("public-keys");
        if (keySection != null) {
            for (String kid : keySection.getKeys(false)) {
                PublicKey key = publicKey(keySection.getString(kid, ""));
                if (key == null) wrong.add("public-keys." + kid);
                else keys.put(kid, key);
            }
        }
        if (keys.isEmpty() && wrong.stream().noneMatch(name -> name.startsWith("public-keys"))) {
            wrong.add("public-keys");
        }
        if (!wrong.isEmpty()) throw new InvalidConfig(wrong);
        return new BridgeConfig(site, serverId, keyId, secret, Map.copyOf(keys),
            yaml.getBoolean("map-enabled", true),
            worlds(yaml),
            yaml.getBoolean(LOOKS, true),
            yaml.getBoolean(CHAT, true));
    }

    /** The connection is made once, at the start: a change of it needs a restart of the server. */
    boolean sameConnection(BridgeConfig other) {
        return site.equals(other.site) && serverId.equals(other.serverId) && keyId.equals(other.keyId)
            && secret.equals(other.secret) && publicKeys.equals(other.publicKeys) && mapEnabled == other.mapEnabled;
    }

    /** Which world of the server is which on the map. An empty value keeps that world off the map. */
    private static Map<String, String> worlds(ConfigurationSection yaml) {
        Map<String, String> worlds = new HashMap<>();
        Map.of("overworld", "minecraft:overworld", "nether", "minecraft:the_nether", "end", "minecraft:the_end")
            .forEach((dimension, usual) -> {
                String world = yaml.getString("worlds." + dimension, usual).strip();
                if (!world.isEmpty()) worlds.put(world, dimension);
            });
        return Map.copyOf(worlds);
    }

    private static URI site(String value) {
        try {
            URI site = URI.create(value.strip());
            String host = site.getHost();
            boolean bare = host != null && site.getRawUserInfo() == null && site.getRawQuery() == null
                && site.getRawFragment() == null && (site.getPath().isEmpty() || "/".equals(site.getPath()));
            boolean local = "localhost".equals(host) || "127.0.0.1".equals(host);
            return bare && ("https".equals(site.getScheme()) || (local && "http".equals(site.getScheme())))
                ? site : null;
        } catch (IllegalArgumentException invalid) {
            return null;
        }
    }

    private static UUID uuid(String value) {
        try {
            return UUID.fromString(value.strip());
        } catch (IllegalArgumentException invalid) {
            return null;
        }
    }

    static PublicKey publicKey(String base64) {
        try {
            byte[] der = Base64.getDecoder().decode(base64.strip());
            return KeyFactory.getInstance("Ed25519").generatePublic(new X509EncodedKeySpec(der));
        } catch (IllegalArgumentException | GeneralSecurityException invalid) {
            return null;
        }
    }
}
