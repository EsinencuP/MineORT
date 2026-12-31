package org.mineort.bridge.wardrobe;

import com.google.gson.JsonObject;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Predicate;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Player;
import org.bukkit.event.Cancellable;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.entity.EntityDamageEvent;
import org.bukkit.event.entity.EntityTargetEvent;
import org.bukkit.event.player.PlayerInteractEntityEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.plugin.java.JavaPlugin;
import org.bukkit.scoreboard.Scoreboard;
import org.bukkit.scoreboard.Team;

/** Shows in the game what the players have earned and put on at the site. */
public final class Wardrobe implements Listener, AutoCloseable {
    private static final String TEAM = "mineort_";
    private final JavaPlugin plugin;
    private final Predicate<UUID> playing;
    /** The last word of the site, kept for players who come back. */
    private Map<UUID, Look> known = Map.of();
    private final Map<UUID, Look> shown = new HashMap<>();
    private final Map<UUID, Dressed> dressed = new HashMap<>();
    /** Things put on by the command instead of the ones from the site, until the player leaves. */
    private final Map<UUID, Set<String>> trying = new HashMap<>();

    /** @param playing false until the player has entered the password and confirmed the nickname */
    public Wardrobe(JavaPlugin plugin, Predicate<UUID> playing) {
        this.plugin = plugin;
        this.playing = playing;
    }

    public void start() {
        // left behind by a server that was killed
        for (Team team : scoreboard().getTeams()) if (team.getName().startsWith(TEAM)) team.unregister();
        plugin.getServer().getPluginManager().registerEvents(this, plugin);
        plugin.getServer().getScheduler().runTaskTimer(plugin, this::check, 20, 20);
        plugin.getServer().getScheduler().runTaskTimer(plugin, () -> dressed.values().forEach(Dressed::follow), 1, 1);
    }

    /** The answer of the site to the signal of the server. */
    public void update(JsonObject answer) {
        Map<UUID, Look> looks = Look.read(answer);
        if (looks == null) return;
        known = looks;
        check();
    }

    /** @param things null to go back to what the site says */
    void tryOn(Player player, Set<String> things) {
        UUID id = player.getUniqueId();
        if (things == null) trying.remove(id);
        else trying.put(id, things);
        undress(id);
        shown.computeIfPresent(id, (same, look) -> look.wearing(Set.of()));
        check();
    }

    private void check() {
        for (Player player : plugin.getServer().getOnlinePlayers()) {
            UUID id = player.getUniqueId();
            Look look = playing.test(id) ? known.getOrDefault(id, Look.NOTHING) : Look.NOTHING;
            Set<String> tried = trying.get(id);
            if (tried != null) look = look.wearing(tried);
            Look before = shown.getOrDefault(id, Look.NOTHING);
            if (look.equals(before)) continue;
            shown.put(id, look);
            name(player, look);
            if (!look.worn().equals(before.worn())) {
                undress(id);
                if (!look.worn().isEmpty()) {
                    dressed.put(id, new Dressed(plugin, player, look.worn(), tried != null));
                }
            }
        }
    }

    /** In the chat, in the list of players and above the head. */
    private void name(Player player, Look look) {
        player.displayName(look.plain() ? null : look.name(player.getName()));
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

    private void undress(UUID id) {
        Dressed things = dressed.remove(id);
        if (things != null) things.remove();
    }

    private void forget(Player player) {
        undress(player.getUniqueId());
        trying.remove(player.getUniqueId());
        if (shown.remove(player.getUniqueId()) != null) {
            Team own = scoreboard().getTeam(team(player));
            if (own != null) own.unregister();
        }
    }

    @EventHandler
    public void onQuit(PlayerQuitEvent quit) {
        forget(quit.getPlayer());
    }

    @EventHandler(priority = EventPriority.LOWEST)
    public void onDamage(EntityDamageEvent event) {
        keep(event.getEntity(), event);
    }

    @EventHandler(priority = EventPriority.LOWEST)
    public void onInteract(PlayerInteractEntityEvent event) {
        keep(event.getRightClicked(), event);
    }

    @EventHandler(priority = EventPriority.LOWEST)
    public void onTarget(EntityTargetEvent event) {
        if (event.getTarget() != null) keep(event.getTarget(), event);
    }

    private static void keep(Entity entity, Cancellable event) {
        if (entity.getScoreboardTags().contains(Dressed.MARK)) event.setCancelled(true);
    }

    @Override
    public void close() {
        plugin.getServer().getOnlinePlayers().forEach(this::forget);
    }
}
