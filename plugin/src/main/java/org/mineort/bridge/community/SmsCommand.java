package org.mineort.bridge.community;

import java.util.Arrays;
import java.util.UUID;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import org.bukkit.command.Command;
import org.bukkit.command.CommandExecutor;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Player;
import org.bukkit.plugin.java.JavaPlugin;
import org.mineort.bridge.BridgeHttp;

/** /sms: a message that also reaches a player who is not in the game. */
public final class SmsCommand implements CommandExecutor {
    private static final String ENDPOINT = "/api/bridge/v1/community/sms";
    static final int LIMIT = 300;
    private final PlayerReply site;

    public SmsCommand(JavaPlugin plugin, BridgeHttp bridge) {
        this.site = new PlayerReply(plugin, bridge);
    }

    private record Message(String player_uuid, String to, String text, String operation_id) {}

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (!(sender instanceof Player player)) {
            sender.sendMessage(Component.text("Команда доступна игрокам."));
            return true;
        }
        if (args.length < 2) return false;
        String text = String.join(" ", Arrays.copyOfRange(args, 1, args.length)).strip();
        if (text.length() > LIMIT) {
            PlayerReply.refuse(player, "Сообщение длиннее " + LIMIT + " символов.");
            return true;
        }
        site.ask(player, ENDPOINT,
            new Message(player.getUniqueId().toString(), args[0], text, UUID.randomUUID().toString()),
            (current, reply) -> {
                if (reply.status() == 200) {
                    current.sendMessage(Component.text("Сообщение для " + args[0] + " отправлено.", NamedTextColor.GREEN));
                } else {
                    PlayerReply.refuse(current, switch (reply.text("error")) {
                        case "sms_unavailable" -> "Такого игрока нет или он не принимает от вас сообщения.";
                        case "sms_invalid" -> "Проверьте ник и текст сообщения.";
                        default -> PlayerReply.common(reply);
                    });
                }
            });
        return true;
    }
}
