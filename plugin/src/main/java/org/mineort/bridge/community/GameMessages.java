package org.mineort.bridge.community;

import com.google.gson.JsonElement;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Predicate;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.event.ClickEvent;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.format.TextColor;
import net.kyori.adventure.title.Title;
import org.bukkit.Sound;
import org.bukkit.entity.Player;
import org.bukkit.plugin.java.JavaPlugin;
import org.mineort.bridge.Backoff;
import org.mineort.bridge.BridgeHttp;

/** Private messages and reminders from the site, shown to players who are in the game. */
public final class GameMessages {
    private static final String ENDPOINT = "/api/bridge/v1/community/deliveries";
    private static final int PAUSE_SECONDS = 15;
    private static final int SWITCHED_OFF_SECONDS = 600;
    private final JavaPlugin plugin;
    private final BridgeHttp bridge;
    private final Predicate<UUID> playing;
    private final Backoff backoff = new Backoff();
    private List<String> shown = List.of();

    public GameMessages(JavaPlugin plugin, BridgeHttp bridge, Predicate<UUID> playing) {
        this.plugin = plugin;
        this.bridge = bridge;
        this.playing = playing;
    }

    private record Question(List<String> players, List<String> acknowledged) {}

    public void start() {
        later(PAUSE_SECONDS);
    }

    private void later(int seconds) {
        plugin.getServer().getScheduler().runTaskLater(plugin, this::ask, seconds * 20L);
    }

    private void ask() {
        List<String> players = plugin.getServer().getOnlinePlayers().stream()
            .map(Player::getUniqueId).filter(playing).map(UUID::toString).limit(200).toList();
        List<String> acknowledged = shown;
        if (players.isEmpty() && acknowledged.isEmpty()) {
            later(PAUSE_SECONDS);
            return;
        }
        bridge.post(ENDPOINT, new Question(players, acknowledged), false).whenComplete((reply, failure) -> {
            if (!plugin.isEnabled()) return;
            plugin.getServer().getScheduler().runTask(plugin, () -> {
                if (failure != null || reply.status() != 200) {
                    boolean off = failure == null && reply.status() == 404;
                    later(off ? SWITCHED_OFF_SECONDS : backoff.failed());
                    return;
                }
                backoff.succeeded();
                shown = show(reply);
                later(PAUSE_SECONDS);
            });
        });
    }

    /** Returns what was really shown; the rest comes again when the player is back. */
    private List<String> show(BridgeHttp.Reply reply) {
        List<String> done = new ArrayList<>();
        if (!(reply.body().get("deliveries") instanceof JsonElement list) || !list.isJsonArray()) return done;
        for (JsonElement element : list.getAsJsonArray()) {
            BridgeHttp.Reply message = new BridgeHttp.Reply(200, element.getAsJsonObject());
            Player player = plugin.getServer().getPlayer(UUID.fromString(message.text("player")));
            if (player == null || !playing.test(player.getUniqueId())) continue;
            player.sendMessage(text(message));
            if (!message.text("feat").isEmpty()) celebrate(player, message.text("feat"), message.text("color"));
            done.add(message.text("lease"));
        }
        return done;
    }

    /** Weeks of work are worth a moment of everybody's attention. */
    private void celebrate(Player player, String feat, String hex) {
        TextColor color = Objects.requireNonNullElse(TextColor.fromHexString(hex), NamedTextColor.GOLD);
        Component name = Component.text("«" + feat + "»", color);
        plugin.getServer().broadcast(Component.text("[MineOrt] ", NamedTextColor.GREEN)
            .append(Component.text(player.getName() + " получает достижение ", NamedTextColor.WHITE)).append(name));
        player.showTitle(Title.title(Component.text(feat, color), Component.text("Тег и цвет ника ждут на сайте: /mineort")));
        player.getWorld().playSound(player.getLocation(), Sound.UI_TOAST_CHALLENGE_COMPLETE, 1, 1);
    }

    /** @param message {from, look, text} from a player or {text, url} from the site */
    static Component text(BridgeHttp.Reply message) {
        Component text = Component.text(message.text("text"), NamedTextColor.WHITE);
        String from = message.text("from");
        if (!from.isEmpty()) {
            return Component.empty()
                .append(Component.text("[SMS] ", NamedTextColor.LIGHT_PURPLE))
                .append(GameChat.author(message))
                .append(Component.text(": ", NamedTextColor.WHITE))
                .append(text)
                .clickEvent(ClickEvent.suggestCommand("/sms " + from + " "))
                .hoverEvent(Component.text("Нажмите, чтобы ответить"));
        }
        Component line = Component.text("[MineOrt] ", NamedTextColor.GREEN).append(text);
        String url = message.text("url");
        return url.startsWith("http") ? line.clickEvent(ClickEvent.openUrl(url)) : line;
    }
}
