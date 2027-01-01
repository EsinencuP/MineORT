package org.mineort.bridge.looks;

import com.google.gson.JsonObject;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.function.Predicate;
import net.kyori.adventure.text.Component;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.plugin.java.JavaPlugin;
import org.bukkit.scoreboard.Scoreboard;
import org.bukkit.scoreboard.Team;

/** Tags and colours of the nicknames: in the chat, in the list of players and above the head. */
public final class Looks implements Listener, AutoCloseable {
    private static final String TEAM = "mineort_";
    private final JavaPlugin plugin;
    private final Predicate<UUID> playing;
    /** The last word of the site, kept for players who come back. */
    private Map<UUID, Look> known = Map.of();
    private final Map<UUID, Look> shown = new HashMap<>();
    private boolean enabled;

    /** @param playing false until the player has entered the password and confirmed the nickname */
    public Looks(JavaPlugin plugin, Predicate<UUID> playing) {
        this.plugin = plugin;
        this.playing = playing;
    }

    public void start() {
        // left behind by a server that was killed
        for (Team team : scoreboard().getTeams()) if (team.getName().startsWith(TEAM)) team.unregister();
        plugin.getServer().getPluginManager().registerEvents(this, plugin);
        plugin.getServer().getScheduler().runTaskTimer(plugin, this::check, 20, 20);
    }

    /** Off: every nickname is plain at once and stays so. */
    public void enable(boolean value) {
        enabled = value;
        if (value) return;
        known = Map.of();
        check();
    }

    public boolean enabled() {
        return enabled;
    }

    /** The name of a player as the chat shows it now. */
    public Component name(Player player) {
        return shown.getOrDefault(player.getUniqueId(), Look.NOTHING).chatName(player.getName());
    }

    /** The answer of the site to the signal of the server. */
    public void update(JsonObject answer) {
        if (!enabled) return;
        Map<UUID, Look> looks = Look.read(answer);
        if (looks == null) return;
        known = looks;
        check();
    }

    private void check() {
        for (Player player : plugin.getServer().getOnlinePlayers()) {
            UUID id = player.getUniqueId();
            Look look = playing.test(id) ? known.getOrDefault(id, Look.NOTHING) : Look.NOTHING;
            if (look.equals(shown.getOrDefault(id, Look.NOTHING))) continue;
            shown.put(id, look);
            show(player, look);
        }
    }

    private void show(Player player, Look look) {
        // the chat of the game writes the display name before the words
        player.displayName(look.plain() ? null : look.chatName(player.getName()));
        player.playerListName(look.plain() ? null : look.name(player.getName()));
        Team own = scoreboard().getTeam(team(player));
        Team other = scoreboard().getEntryTeam(player.getName());
        if (look.plain()) {
            if (own != null) own.unregister();
        } else if (other == null || other.equals(own)) { // a team of a game is more important
            if (own == null) own = scoreboard().registerNewTeam(team(player));
            own.prefix(look.prefix());
            own.color(look.teamColor());
            own.addEntry(player.getName());
        }
    }

    private Scoreboard scoreboard() {
        return plugin.getServer().getScoreboardManager().getMainScoreboard();
    }

    private static String team(Player player) {
        return TEAM + player.getUniqueId();
    }

    private void forget(Player player) {
        if (shown.remove(player.getUniqueId()) == null) return;
        Team own = scoreboard().getTeam(team(player));
        if (own != null) own.unregister();
    }

    @EventHandler
    public void onQuit(PlayerQuitEvent quit) {
        forget(quit.getPlayer());
    }

    @Override
    public void close() {
        plugin.getServer().getOnlinePlayers().forEach(this::forget);
    }
}
