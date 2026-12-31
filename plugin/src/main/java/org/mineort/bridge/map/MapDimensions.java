package org.mineort.bridge.map;

import java.util.Map;
import org.bukkit.World;

/** Which worlds are on the map. Others (a lobby, a test world) are never reported. */
public final class MapDimensions {
    private volatile Map<String, String> byWorld;

    public MapDimensions(Map<String, String> byWorld) {
        this.byWorld = byWorld;
    }

    /** The administrator has changed config.yml. */
    public void use(Map<String, String> worlds) {
        byWorld = worlds;
    }

    public String forWorld(World world) {
        Map<String, String> worlds = byWorld;
        String dimension = worlds.get(world.getKey().asString());
        return dimension != null ? dimension : worlds.get(world.getName());
    }
}
