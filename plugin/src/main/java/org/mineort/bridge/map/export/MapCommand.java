package org.mineort.bridge.map.export;

import java.io.IOException;
import java.util.List;
import java.util.Locale;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabExecutor;

/** /mineortmap: how far the export of the world is, pause and a fresh start. For the owner of the server. */
public final class MapCommand implements TabExecutor {
    private static final List<String> ACTIONS = List.of("status", "pause", "resume", "resend");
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

    static String describe(MapExporter.State state) {
        String progress = state.regionsDone() >= state.regions()
            ? "исследованный мир на сайте"
            : "исследованный мир: регион " + (state.regionsDone() + 1) + " из " + state.regions();
        return String.format(Locale.ROOT, "Карта: %s, %s. С запуска отправлено чанков: %d, в очереди: %d. Тик сервера: %.1f мс.",
            state.paused() ? "на паузе" : "отправляется", progress, state.sent(), state.waiting(), state.tickMs());
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String label, String[] args) {
        return args.length == 1
            ? ACTIONS.stream().filter(action -> action.startsWith(args[0].toLowerCase(Locale.ROOT))).toList()
            : List.of();
    }
}
