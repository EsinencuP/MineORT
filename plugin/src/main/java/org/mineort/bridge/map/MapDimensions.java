package org.mineort.bridge.map;

import java.util.Map;
import org.bukkit.World;

/** Which worlds are on the map. Others (a lobby, a test world) are never reported. */
public record MapDimensions(Map<String, String> byWorld) {
    public String forWorld(World world) {
        String dimension = byWorld.get(world.getKey().asString());
        return dimension != null ? dimension : byWorld.get(world.getName());
    }
}
