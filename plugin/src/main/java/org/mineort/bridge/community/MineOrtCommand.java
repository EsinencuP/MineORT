package org.mineort.bridge.community;

import com.google.gson.JsonElement;
import java.time.DateTimeException;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.event.ClickEvent;
import net.kyori.adventure.text.format.NamedTextColor;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabExecutor;
import org.bukkit.entity.Player;
import org.bukkit.plugin.java.JavaPlugin;
import org.mineort.bridge.BridgeHttp;

/** /mineort: the cabinet, the events of the player and the connection of the Telegram bot. */
public final class MineOrtCommand implements TabExecutor {
    private static final String EVENTS = "/api/bridge/v1/community/events";
    private static final String BOT_LINK = "/api/bridge/v1/community/bot-link";
    /** The same time zone as on the site. */
    private static final DateTimeFormatter WHEN =
        DateTimeFormatter.ofPattern("d MMMM, HH:mm", Locale.of("ru")).withZone(ZoneId.of("Europe/Chisinau"));
    private final BridgeHttp bridge;
    private final PlayerReply site;

    public MineOrtCommand(JavaPlugin plugin, BridgeHttp bridge) {
        this.bridge = bridge;
        this.site = new PlayerReply(plugin, bridge);
    }

    private record Who(String player_uuid) {}
    private record Link(String player_uuid, String code) {}

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (!(sender instanceof Player player)) {
            sender.sendMessage(Component.text("Команда доступна игрокам."));
            return true;
        }
        String id = player.getUniqueId().toString();
        if (args.length == 0) {
            player.sendMessage(link("Личный кабинет: ", bridge.cabinetUrl(), bridge.cabinetUrl()));
            player.sendMessage(Component.text("/mineort events: мои события\n/mineort link <код>: подключить Telegram-бота"));
            if (player.hasPermission("mineort.admin")) player.sendMessage(Component.text("/mineortadmin: управление сервером"));
        } else if ("events".equalsIgnoreCase(args[0])) {
            site.ask(player, EVENTS, new Who(id), this::showEvents);
        } else if ("link".equalsIgnoreCase(args[0]) && args.length == 2) {
            site.ask(player, BOT_LINK, new Link(id, args[1]), (current, reply) -> {
                if (reply.status() == 200) {
                    current.sendMessage(Component.text("Telegram-бот подключён.", NamedTextColor.GREEN));
                } else {
                    PlayerReply.refuse(current, "ERR_BOT_CODE_INVALID".equals(reply.text("error"))
                        ? "Код не подошёл. Отправьте боту /link и введите новый код."
                        : PlayerReply.common(reply));
                }
            });
        } else {
            return false;
        }
        return true;
    }

    private void showEvents(Player player, BridgeHttp.Reply reply) {
        if (reply.status() != 200 || !(reply.body().get("events") instanceof JsonElement list) || !list.isJsonArray()) {
            PlayerReply.refuse(player, PlayerReply.common(reply));
            return;
        }
        if (list.getAsJsonArray().isEmpty()) {
            player.sendMessage(Component.text("Вы не записаны на ближайшие события."));
            return;
        }
        for (JsonElement element : list.getAsJsonArray()) {
            BridgeHttp.Reply event = new BridgeHttp.Reply(200, element.getAsJsonObject());
            player.sendMessage(link(when(event.text("starts_at")) + ": ", event.text("title"), event.text("url")));
        }
    }

    static String when(String time) {
        try {
            return WHEN.format(OffsetDateTime.parse(time));
        } catch (DateTimeException invalid) {
            return "Время уточняется";
        }
    }

    private static Component link(String before, String text, String url) {
        Component target = Component.text(text, NamedTextColor.AQUA);
        return Component.text(before).append(url.startsWith("http") ? target.clickEvent(ClickEvent.openUrl(url)) : target);
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String label, String[] args) {
        return args.length == 1
            ? List.of("events", "link").stream().filter(name -> name.startsWith(args[0].toLowerCase(Locale.ROOT))).toList()
            : List.of();
    }
}
