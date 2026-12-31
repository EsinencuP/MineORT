package org.mineort.bridge.map.export;

import java.io.IOException;
import java.util.List;
import java.util.Locale;
import org.bukkit.Location;
import org.bukkit.World;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabExecutor;
import org.bukkit.entity.Player;

/** /mineortmap: how far the export of the world is, pause, a part or the whole of it once more. */
public final class MapCommand implements TabExecutor {
    private static final List<String> ACTIONS = List.of("status", "render", "cancel", "clear", "pause", "resume", "resend");
    private static final List<String> CLEAR = List.of("icons", "all");
    private static final List<String> WORLDS = List.of("overworld", "nether", "end");
    private static final String RENDER = "Перерисовать карту вокруг себя: /mineortmap render <радиус в чанках, до "
        + Redraw.MAX_RADIUS + ">\nВ другом месте: /mineortmap render <радиус> <x> <z> [overworld | nether | end]";
    private static final String CLEAR_HELP = """
        Что убрать с карты? Метки исчезнут у всех игроков, и вернуть их из игры нельзя.
        /mineortmap clear icons: все метки, названия, области и дороги
        /mineortmap clear all: то же и сам рисунок карты, сервер нарисует мир заново""";
    private final MapExporter exporter;

    public MapCommand(MapExporter exporter) {
        this.exporter = exporter;
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        String action = args.length == 0 ? "status" : args[0].toLowerCase(Locale.ROOT);
        try {
            switch (action) {
                case "status" -> { }
                case "render" -> {
                    render(sender, args);
                    return true;
                }
                case "cancel" -> {
                    sender.sendMessage(exporter.cancelRedraw() ? "Перерисовка остановлена." : "Сейчас ничего не перерисовывается.");
                    return true;
                }
                case "clear" -> {
                    clear(sender, args.length == 2 ? args[1].toLowerCase(Locale.ROOT) : "");
                    return true;
                }
                case "pause" -> exporter.pause(true);
                case "resume" -> exporter.pause(false);
                case "resend" -> exporter.resend();
                default -> {
                    return false;
                }
            }
        } catch (IOException error) {
            sender.sendMessage("Не удалось сохранить настройку: " + error.getMessage());
            return true;
        }
        if (action.equals("resend")) sender.sendMessage("Карта будет отправлена на сайт заново.");
        sender.sendMessage(describe(exporter.state()));
        return true;
    }

    private void clear(CommandSender sender, String what) {
        if (!sender.hasPermission("mineort.admin")) {
            sender.sendMessage("Очищать карту может только администратор.");
        } else if (!CLEAR.contains(what)) {
            sender.sendMessage(CLEAR_HELP);
        } else {
            sender.sendMessage("Очищаю карту…");
            exporter.clear(what.equals("all"), sender instanceof Player player ? player.getUniqueId() : null, sender::sendMessage);
        }
    }

    /** What to draw again. Coordinates are in blocks, as the game shows them. */
    record Area(int radius, Integer x, Integer z, String dim) {
        /** Null when the words make no sense. */
        static Area read(String[] args) {
            if (args.length != 2 && args.length != 4 && args.length != 5) return null;
            try {
                int radius = Integer.parseInt(args[1]);
                if (radius < 0 || radius > Redraw.MAX_RADIUS) return null;
                if (args.length == 2) return new Area(radius, null, null, null);
                String dim = args.length == 5 ? args[4].toLowerCase(Locale.ROOT) : null;
                if (dim != null && !WORLDS.contains(dim)) return null;
                return new Area(radius, Integer.valueOf(args[2]), Integer.valueOf(args[3]), dim);
            } catch (NumberFormatException words) {
                return null;
            }
        }
    }

    private void render(CommandSender sender, String[] args) {
        Area area = Area.read(args);
        Location here = sender instanceof Player player ? player.getLocation() : null;
        if (area == null || (area.x() == null && here == null)) {
            sender.sendMessage(RENDER);
            return;
        }
        World world = area.dim() != null ? exporter.world(area.dim())
            : here != null ? here.getWorld() : exporter.world(WORLDS.getFirst());
        if (world == null) {
            sender.sendMessage("Этого мира нет на карте.");
            return;
        }
        int x = area.x() != null ? area.x() : here.getBlockX();
        int z = area.z() != null ? area.z() : here.getBlockZ();
        String refusal = exporter.redraw(world, x >> 4, z >> 4, area.radius(), sender::sendMessage);
        int side = 2 * area.radius() + 1;
        sender.sendMessage(refusal != null ? refusal : "Перерисовываю карту, чанков: " + side * side
            + ". Напишу, когда закончу. Остановить: /mineortmap cancel");
    }

    static String describe(MapExporter.State state) {
        String progress = state.regionsDone() >= state.regions()
            ? "исследованный мир на сайте"
            : "исследованный мир: регион " + (state.regionsDone() + 1) + " из " + state.regions();
        String again = state.redraw() < 0 ? "" : ", перерисовка: " + state.redraw() + "%";
        return String.format(Locale.ROOT, "Карта: %s, %s%s. С запуска отправлено чанков: %d, в очереди: %d. Тик сервера: %.1f мс.",
            state.paused() ? "на паузе" : "отправляется", progress, again, state.sent(), state.waiting(), state.tickMs());
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String label, String[] args) {
        List<String> words = args.length == 1 ? ACTIONS
            : args.length == 2 && args[0].equalsIgnoreCase("clear") ? CLEAR
            : !args[0].equalsIgnoreCase("render") ? List.of()
            : args.length == 2 ? List.of("4", "8", "16", "32", "64")
            : args.length == 5 ? WORLDS : List.of();
        String typed = args[args.length - 1].toLowerCase(Locale.ROOT);
        return words.stream().filter(word -> word.startsWith(typed)).toList();
    }
}
