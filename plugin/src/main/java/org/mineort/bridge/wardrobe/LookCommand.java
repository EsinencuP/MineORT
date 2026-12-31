package org.mineort.bridge.wardrobe;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabExecutor;
import org.bukkit.entity.Player;

/** /mineortlook: the owner of the server looks at the things without earning them. The site is not told. */
public final class LookCommand implements TabExecutor {
    private static final String FEAT = "feat_";
    static final List<String> NAMES = Things.ALL.keySet().stream().map(code -> code.substring(FEAT.length())).sorted().toList();
    private final Wardrobe wardrobe;

    public LookCommand(Wardrobe wardrobe) {
        this.wardrobe = wardrobe;
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (!(sender instanceof Player player)) {
            sender.sendMessage("Команда доступна игрокам.");
            return true;
        }
        if (!wardrobe.enabled()) {
            player.sendMessage("Награды выключены. Включить: /mineortadmin looks on");
            return true;
        }
        if (args.length == 1 && args[0].equalsIgnoreCase("off")) {
            wardrobe.tryOn(player, null);
            player.sendMessage("Примерка закончена.");
            return true;
        }
        Set<String> things = things(args);
        if (things.isEmpty()) {
            player.sendMessage("Примерить: /mineortlook <вещь> [ещё вещь]. Вещи: " + String.join(", ", NAMES) + ".");
            return true;
        }
        wardrobe.tryOn(player, things);
        player.sendMessage("Примерка: видно всем на сервере, на сайте ничего не меняется. Снять: /mineortlook off");
        return true;
    }

    /** The codes of the named things, or nothing when one of the names is wrong. */
    static Set<String> things(String[] names) {
        Set<String> codes = Arrays.stream(names).map(name -> FEAT + name.toLowerCase(Locale.ROOT)).collect(Collectors.toSet());
        return Things.ALL.keySet().containsAll(codes) ? codes : Set.of();
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String label, String[] args) {
        String typed = args[args.length - 1].toLowerCase(Locale.ROOT);
        List<String> words = new ArrayList<>(NAMES);
        if (args.length == 1) words.add("off");
        return words.stream().filter(word -> word.startsWith(typed)).toList();
    }
}
