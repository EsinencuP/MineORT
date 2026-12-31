package org.mineort.bridge;

import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import org.bukkit.OfflinePlayer;
import org.bukkit.Server;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabExecutor;
import org.bukkit.entity.Player;
import org.bukkit.plugin.java.JavaPlugin;
import org.mineort.bridge.access.AccessControl;
import org.mineort.bridge.access.LoginControl;
import org.mineort.bridge.access.Rights;
import org.mineort.bridge.access.Rights.Right;
import org.mineort.bridge.community.GameChat;
import org.mineort.bridge.map.export.MapExporter;
import org.mineort.bridge.wardrobe.Wardrobe;

/** /mineortadmin: the state of everything, settings without a restart and the rights of helpers. */
final class AdminCommand implements TabExecutor {
    /** Changes the running plugin. */
    interface Settings {
        /** Reads config.yml again. Returns what the administrator should know. */
        String reload();

        /** Writes one switch to config.yml and applies it. Null when it worked, otherwise why not. */
        String set(String name, boolean value);
    }

    private static final List<String> ACTIONS = List.of("status", "sync", "player", "rights", "looks", "chat", "reload");
    private static final List<String> SWITCH = List.of("on", "off");
    private static final String HELP = """
        /mineortadmin status: всё ли работает
        /mineortadmin sync: сверить с сайтом сейчас
        /mineortadmin player <ник>: что с этим игроком
        /mineortadmin rights [ник] [map | look | admin] [on | off]: права без оператора
        /mineortadmin looks <on | off>: награды на игроках
        /mineortadmin chat <on | off>: общий чат с сайтом и Telegram
        /mineortadmin reload: перечитать config.yml
        /mineortmap render <радиус>: перерисовать карту вокруг себя
        /mineortmap clear: убрать с карты метки или всё""";

    private final JavaPlugin plugin;
    private final HeartbeatReporter heartbeat;
    private final AccessControl access;
    private final LoginControl login;
    private final Wardrobe wardrobe;
    private final GameChat chat;
    private final MapExporter map;
    private final Rights rights;
    private final Settings settings;

    /** @param map null when the map is off */
    AdminCommand(JavaPlugin plugin, HeartbeatReporter heartbeat, AccessControl access, LoginControl login,
                 Wardrobe wardrobe, GameChat chat, MapExporter map, Rights rights, Settings settings) {
        this.plugin = plugin;
        this.heartbeat = heartbeat;
        this.access = access;
        this.login = login;
        this.wardrobe = wardrobe;
        this.chat = chat;
        this.map = map;
        this.rights = rights;
        this.settings = settings;
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        String action = args.length == 0 ? "" : args[0].toLowerCase(Locale.ROOT);
        switch (action) {
            case "status" -> status().forEach(sender::sendMessage);
            case "sync" -> sync(sender);
            case "player" -> {
                if (args.length == 2) player(args[1]).forEach(sender::sendMessage);
                else sender.sendMessage("Напишите ник: /mineortadmin player <ник>");
            }
            case "rights" -> rights(sender, args);
            case "looks", "chat" -> flip(sender, action, args);
            case "reload" -> sender.sendMessage(settings.reload());
            default -> sender.sendMessage(HELP);
        }
        return true;
    }

    // ---------------------------------------------------------------- the state

    /** @param good null for something that is neither good nor bad */
    static Component line(Boolean good, String text) {
        Component mark = good == null ? Component.text("• ", NamedTextColor.GRAY)
            : good ? Component.text("✔ ", NamedTextColor.GREEN) : Component.text("✖ ", NamedTextColor.RED);
        return mark.append(Component.text(text, NamedTextColor.WHITE));
    }

    private List<Component> status() {
        Server server = plugin.getServer();
        List<Component> lines = new ArrayList<>();
        lines.add(Component.text("MineOrt Bridge " + plugin.getPluginMeta().getVersion() + ", "
            + server.getName() + " " + server.getMinecraftVersion(), NamedTextColor.GOLD));
        lines.add(site(heartbeat.latest(), Instant.now()));
        lines.add(server.hasWhitelist()
            ? line(true, "Белый список включён, ников: " + server.getWhitelistedPlayers().size())
            : line(false, "Белый список выключен, зайти может любой. Включить: /whitelist on"));
        boolean mojang = server.getServerConfig().isProxyOnlineMode();
        lines.add(login.passwords() ? line(true, "Пароли спрашивает AuthMe")
            : line(mojang, mojang ? "Аккаунты проверяет Mojang" : "Пароли не спрашивает никто: установите AuthMe"));
        long confirmed = server.getOnlinePlayers().stream().filter(player -> login.playing(player.getUniqueId())).count();
        lines.add(line(null, "Игроков в игре: " + server.getOnlinePlayers().size() + ", из них подтвердили ник: " + confirmed));
        lines.add(!chat.enabled() ? line(null, "Общий чат выключен")
            : line(chat.problem() == null, "Общий чат включён" + (chat.problem() == null ? "" : ", но " + chat.problem())));
        lines.add(line(wardrobe.enabled() ? true : null, wardrobe.enabled() ? "Награды на игроках включены" : "Награды на игроках выключены"));
        lines.add(line(null, map == null ? "Карта выключена в config.yml" : map.describe()));
        double tick = server.getAverageTickTime();
        lines.add(line(tick < 45, String.format(Locale.ROOT, "Тик сервера %.1f мс, TPS %.1f", tick, Math.min(20, server.getTPS()[0]))));
        return lines;
    }

    static Component site(HeartbeatReporter.Signal signal, Instant now) {
        if (signal == null) return line(null, "Сайт ещё не ответил");
        long ago = Math.max(0, Duration.between(signal.at(), now).toSeconds());
        return signal.problem() == null
            ? line(true, "Сайт отвечает за " + signal.millis() + " мс, последний сигнал " + ago + " с назад")
            : line(false, "Сайт: " + signal.problem() + " (" + ago + " с назад)");
    }

    private void sync(CommandSender sender) {
        sender.sendMessage("Сверяю с сайтом…");
        chat.now();
        heartbeat.publish().thenCombine(access.compareNow(), (signal, list) -> List.of(
            site(signal, Instant.now()),
            line(list, list ? "Белый список сверен" : "Белый список не сверен: сайт его не принял")
        )).thenAccept(lines -> {
            if (!plugin.isEnabled()) return;
            plugin.getServer().getScheduler().runTask(plugin, () -> lines.forEach(sender::sendMessage));
        });
    }

    // ---------------------------------------------------------------- one player

    private OfflinePlayer find(String name) {
        Player online = plugin.getServer().getPlayerExact(name);
        return online != null ? online : plugin.getServer().getOfflinePlayerIfCached(name);
    }

    private List<Component> player(String name) {
        OfflinePlayer player = find(name);
        if (player == null) return List.of(line(false, "Игрок " + name + " ещё не заходил на сервер."));
        UUID id = player.getUniqueId();
        List<Component> lines = new ArrayList<>();
        lines.add(Component.text(player.getName() + (player.isOnline() ? ", в игре" : ", не в игре"), NamedTextColor.GOLD));
        lines.add(line(player.isWhitelisted(), player.isWhitelisted() ? "В белом списке" : "Не в белом списке: доступ выдают на сайте"));
        if (player.isBanned()) lines.add(line(false, "Забанен на сервере"));
        if (player.isOnline()) {
            boolean playing = login.playing(id);
            lines.add(line(playing, playing ? "Ник подтверждён"
                : login.entered(id) ? "Ник не подтверждён: игрок видит код для сайта" : "Ещё не ввёл пароль"));
            Set<String> worn = wardrobe.worn(id);
            if (!worn.isEmpty()) {
                lines.add(line(null, "Надето: " + worn.stream().map(code -> code.replace("feat_", "")).sorted()
                    .collect(Collectors.joining(", "))));
            }
        }
        Set<Right> own = rights.of(id);
        lines.add(line(null, player.isOp() ? "Оператор: доступны все команды"
            : own.isEmpty() ? "Особых прав нет" : "Права: " + Rights.titles(own)));
        return lines;
    }

    private void rights(CommandSender sender, String[] args) {
        if (args.length == 1) {
            var all = rights.all();
            if (all.isEmpty()) sender.sendMessage("Прав никому не выдано. Выдать: /mineortadmin rights <ник> map on");
            all.forEach((name, titles) -> sender.sendMessage(line(null, name + ": " + titles)));
            return;
        }
        if (args.length == 2) {
            player(args[1]).forEach(sender::sendMessage);
            return;
        }
        Right right = Right.of(args[2]);
        if (args.length != 4 || right == null || !SWITCH.contains(args[3].toLowerCase(Locale.ROOT))) {
            sender.sendMessage("Например: /mineortadmin rights " + args[1] + " map on. Права: "
                + "map (карта), look (примерка наград), admin (эти команды).");
            return;
        }
        // a helper with the right "admin" cannot make other helpers
        if (!sender.isOp()) {
            sender.sendMessage(line(false, "Права выдаёт только оператор или консоль."));
            return;
        }
        OfflinePlayer player = find(args[1]);
        if (player == null) {
            sender.sendMessage(line(false, "Игрок " + args[1] + " ещё не заходил на сервер."));
            return;
        }
        boolean allowed = args[3].equalsIgnoreCase("on");
        try {
            boolean changed = rights.set(player.getUniqueId(), player.getName(), right, allowed);
            sender.sendMessage(line(true, player.getName() + ": " + right.word() + (allowed ? " разрешено" : " запрещено")
                + (changed ? "." : ", так уже было.")));
            if (changed) plugin.getLogger().info(sender.getName() + ": rights " + player.getName() + " " + right.word() + " " + allowed);
        } catch (IOException error) {
            sender.sendMessage(line(false, "Не удалось сохранить rights.yml: " + error.getMessage()));
        }
    }

    // ---------------------------------------------------------------- switches

    private void flip(CommandSender sender, String name, String[] args) {
        if (args.length != 2 || !SWITCH.contains(args[1].toLowerCase(Locale.ROOT))) {
            sender.sendMessage("Напишите on или off: /mineortadmin " + name + " on");
            return;
        }
        boolean on = args[1].equalsIgnoreCase("on");
        String refusal = settings.set(name, on);
        String title = name.equals("chat") ? "Общий чат" : "Награды на игроках";
        sender.sendMessage(refusal != null ? line(false, refusal) : line(true, title + ": " + (on ? "включено" : "выключено")));
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String label, String[] args) {
        String action = args[0].toLowerCase(Locale.ROOT);
        Stream<String> words = switch (args.length) {
            case 1 -> ACTIONS.stream();
            case 2 -> switch (action) {
                case "player", "rights" -> plugin.getServer().getOnlinePlayers().stream().map(Player::getName);
                case "looks", "chat" -> SWITCH.stream();
                default -> Stream.of();
            };
            case 3 -> action.equals("rights") ? Stream.of(Right.values()).map(Right::word) : Stream.of();
            case 4 -> action.equals("rights") ? SWITCH.stream() : Stream.of();
            default -> Stream.of();
        };
        String typed = args[args.length - 1].toLowerCase(Locale.ROOT);
        return words.filter(word -> word.toLowerCase(Locale.ROOT).startsWith(typed)).toList();
    }
}
