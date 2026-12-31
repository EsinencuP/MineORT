package org.mineort.bridge.access;

import java.io.IOException;
import java.nio.file.Path;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import java.util.stream.Collectors;
import org.bukkit.configuration.ConfigurationSection;
import org.bukkit.configuration.file.YamlConfiguration;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.permissions.PermissionAttachment;
import org.bukkit.plugin.java.JavaPlugin;

/** Commands of this plugin for single players, so that a helper need not be an operator. Kept in rights.yml. */
public final class Rights implements Listener {
    public enum Right {
        MAP("mineort.map.admin", "карта"),
        LOOK("mineort.look.try", "примерка наград"),
        ADMIN("mineort.admin", "управление");

        private final String permission;
        final String title;

        Right(String permission, String title) {
            this.permission = permission;
            this.title = title;
        }

        public String word() {
            return name().toLowerCase(Locale.ROOT);
        }

        /** Null for an unknown word. */
        public static Right of(String word) {
            for (Right right : values()) if (right.word().equalsIgnoreCase(word)) return right;
            return null;
        }
    }

    private record Holder(String name, Set<Right> rights) {}

    private final JavaPlugin plugin;
    private final Path file;
    private final Map<UUID, Holder> holders = new HashMap<>();
    private final Map<UUID, PermissionAttachment> given = new HashMap<>();

    public Rights(JavaPlugin plugin, Path file) {
        this.plugin = plugin;
        this.file = file;
        read();
    }

    private void read() {
        ConfigurationSection players = YamlConfiguration.loadConfiguration(file.toFile()).getConfigurationSection("players");
        if (players == null) return;
        for (String key : players.getKeys(false)) {
            Set<Right> rights = EnumSet.noneOf(Right.class);
            for (String word : players.getStringList(key + ".rights")) {
                Right right = Right.of(word);
                if (right != null) rights.add(right);
            }
            try {
                if (!rights.isEmpty()) holders.put(UUID.fromString(key), new Holder(players.getString(key + ".name", key), rights));
            } catch (IllegalArgumentException edited) {
                plugin.getLogger().warning("rights.yml: " + key + " is not an id of a player");
            }
        }
    }

    public void start() {
        plugin.getServer().getPluginManager().registerEvents(this, plugin);
        plugin.getServer().getOnlinePlayers().forEach(this::apply);
    }

    /** True when it was not so before. */
    public boolean set(UUID player, String name, Right right, boolean allowed) throws IOException {
        Set<Right> rights = EnumSet.noneOf(Right.class);
        rights.addAll(of(player));
        if (allowed ? !rights.add(right) : !rights.remove(right)) return false;
        Holder before = rights.isEmpty() ? holders.remove(player) : holders.put(player, new Holder(name, rights));
        try {
            save();
        } catch (IOException error) {
            if (before == null) holders.remove(player);
            else holders.put(player, before);
            throw error;
        }
        if (plugin != null && plugin.getServer().getPlayer(player) instanceof Player online) {
            apply(online);
            online.updateCommands();
        }
        return true;
    }

    private void save() throws IOException {
        var yaml = new YamlConfiguration();
        holders.forEach((id, holder) -> {
            yaml.set("players." + id + ".name", holder.name());
            yaml.set("players." + id + ".rights", holder.rights().stream().map(Right::word).toList());
        });
        yaml.save(file.toFile());
    }

    public Set<Right> of(UUID player) {
        Holder holder = holders.get(player);
        return holder == null ? Set.of() : Set.copyOf(holder.rights());
    }

    /** Nicknames in the order of the alphabet and what each may do. */
    public Map<String, String> all() {
        Map<String, String> list = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        holders.values().forEach(holder -> list.put(holder.name(), titles(holder.rights())));
        return new LinkedHashMap<>(list);
    }

    public static String titles(Set<Right> rights) {
        return rights.stream().sorted().map(right -> right.title).collect(Collectors.joining(", "));
    }

    private void apply(Player player) {
        PermissionAttachment old = given.remove(player.getUniqueId());
        if (old != null) player.removeAttachment(old);
        Set<Right> rights = of(player.getUniqueId());
        if (rights.isEmpty()) return;
        PermissionAttachment attachment = player.addAttachment(plugin);
        rights.forEach(right -> attachment.setPermission(right.permission, true));
        given.put(player.getUniqueId(), attachment);
    }

    @EventHandler(priority = EventPriority.LOW)
    public void onJoin(PlayerJoinEvent event) {
        given.remove(event.getPlayer().getUniqueId());
        apply(event.getPlayer());
    }

    @EventHandler
    public void onQuit(PlayerQuitEvent event) {
        given.remove(event.getPlayer().getUniqueId());
    }
}
