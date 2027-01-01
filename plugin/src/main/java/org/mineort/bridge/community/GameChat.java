package org.mineort.bridge.community;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import io.papermc.paper.event.player.AsyncChatEvent;
import java.util.List;
import java.util.Queue;
import java.util.UUID;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.function.Predicate;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.plugin.java.JavaPlugin;
import org.mineort.bridge.Backoff;
import org.mineort.bridge.BridgeHttp;
import org.mineort.bridge.looks.Look;

/**
 * One chat for the game, the site and Telegram. One request carries what the players have written and
 * brings what was written outside: at once when a player writes, otherwise every few seconds.
 */
public final class GameChat implements Listener {
    private static final String ENDPOINT = "/api/bridge/v1/community/chat";
    static final int LIMIT = 256;
    private static final int CHECK_TICKS = 5;
    private static final int PORTION = 20;
    /** While the site is away the players still talk; more than this is old news anyway. */
    private static final int MAX_WAITING = 200;
    private static final int SWITCHED_OFF_MS = 10 * 60_000;
    private static final int SHORTEST_MS = 1_000;
    private static final int LONGEST_MS = 15_000;

    private record Line(String player_uuid, String text, String operation_id) {}
    /** @param after the last message this server has seen; null right after the start: old talk is not repeated */
    private record Exchange(List<Line> messages, Long after) {}

    private final JavaPlugin plugin;
    private final BridgeHttp bridge;
    private final Predicate<UUID> playing;
    private final Backoff backoff = new Backoff();
    private final Queue<Line> waiting = new ConcurrentLinkedQueue<>();
    private volatile boolean enabled;
    private boolean asking;
    private Long seen;
    private long nextAt;
    /** After a failure even a new message waits. */
    private long retryAt;
    private String problem;

    /** @param playing false until the player has entered the password and confirmed the nickname */
    public GameChat(JavaPlugin plugin, BridgeHttp bridge, Predicate<UUID> playing) {
        this.plugin = plugin;
        this.bridge = bridge;
        this.playing = playing;
    }

    public void start() {
        plugin.getServer().getPluginManager().registerEvents(this, plugin);
        plugin.getServer().getScheduler().runTaskTimer(plugin, this::check, CHECK_TICKS, CHECK_TICKS);
    }

    public void enable(boolean value) {
        enabled = value;
        waiting.clear();
        seen = null;
        problem = null;
        now();
    }

    public boolean enabled() {
        return enabled;
    }

    /** What is wrong with the connection, or null. */
    public String problem() {
        return problem;
    }

    /** Asks the site at the next opportunity, without a pause after failures. */
    public void now() {
        nextAt = 0;
        retryAt = 0;
    }

    /** Runs outside the main thread. Commands and private messages do not come here. */
    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onChat(AsyncChatEvent event) {
        if (!enabled || !playing.test(event.getPlayer().getUniqueId())) return;
        String text = PlainTextComponentSerializer.plainText().serialize(event.message()).strip();
        if (text.isEmpty() || waiting.size() >= MAX_WAITING) return;
        waiting.add(new Line(event.getPlayer().getUniqueId().toString(),
            text.length() > LIMIT ? text.substring(0, LIMIT) : text, UUID.randomUUID().toString()));
    }

    private void check() {
        long time = System.currentTimeMillis();
        if (!enabled || asking || time < retryAt) return;
        // nobody would read it, so an empty server costs no requests
        if (waiting.isEmpty() && (time < nextAt || players().isEmpty())) return;
        asking = true;
        List<Line> portion = waiting.stream().limit(PORTION).toList();
        bridge.post(ENDPOINT, new Exchange(portion, seen), false).whenComplete((reply, failure) -> {
            if (!plugin.isEnabled()) return;
            plugin.getServer().getScheduler().runTask(plugin, () -> {
                asking = false;
                if (enabled) answered(portion, failure == null ? reply : null);
            });
        });
    }

    private void answered(List<Line> portion, BridgeHttp.Reply reply) {
        long time = System.currentTimeMillis();
        if (reply != null && reply.status() == 200) {
            backoff.succeeded();
            problem = null;
            waiting.removeAll(portion);
            seen = reply.integer("last", seen == null ? 0 : seen);
            nextAt = time + Math.clamp(reply.integer("interval_ms", LONGEST_MS), SHORTEST_MS, LONGEST_MS);
            show(reply);
        } else if (reply != null && reply.status() == 404) {
            problem = "чат выключен на сайте";
            waiting.clear();
            retryAt = time + SWITCHED_OFF_MS;
        } else {
            problem = reply == null ? "нет связи с сайтом" : "сайт ответил HTTP " + reply.status();
            if (reply != null && reply.status() == 400) waiting.removeAll(portion); // it will not get better
            retryAt = time + backoff.failed() * 1_000L;
        }
    }

    private List<? extends Player> players() {
        return plugin.getServer().getOnlinePlayers().stream()
            .filter(player -> playing.test(player.getUniqueId())).toList();
    }

    private void show(BridgeHttp.Reply reply) {
        if (!(reply.body().get("messages") instanceof JsonElement list) || !list.isJsonArray()) return;
        for (JsonElement element : list.getAsJsonArray()) {
            Component line = line(new BridgeHttp.Reply(200, element.getAsJsonObject()));
            players().forEach(player -> player.sendMessage(line));
            plugin.getServer().getConsoleSender().sendMessage(line);
        }
    }

    /** @param message {source, from, look, text} */
    static Component line(BridgeHttp.Reply message) {
        boolean telegram = "telegram".equals(message.text("source"));
        return Component.empty()
            .append(Component.text(telegram ? "[Telegram] " : "[Сайт] ", telegram ? NamedTextColor.AQUA : NamedTextColor.GREEN))
            .append(author(message))
            .append(Component.text(": " + message.text("text"), NamedTextColor.WHITE));
    }

    /** Who has written it, with the tag and the colour of that player. */
    static Component author(BridgeHttp.Reply message) {
        return Look.of(message.body().get("look") instanceof JsonObject look ? look : new JsonObject())
            .chatName(message.text("from"));
    }
}
