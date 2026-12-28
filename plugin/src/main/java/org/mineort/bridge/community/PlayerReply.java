package org.mineort.bridge.community;

import java.util.UUID;
import java.util.function.BiConsumer;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import org.bukkit.entity.Player;
import org.bukkit.plugin.java.JavaPlugin;
import org.mineort.bridge.BridgeHttp;

/** Brings an answer of the site back to the player who asked, if the player is still there. */
record PlayerReply(JavaPlugin plugin, BridgeHttp bridge) {
    void ask(Player player, String path, Object question, BiConsumer<Player, BridgeHttp.Reply> answer) {
        UUID id = player.getUniqueId();
        bridge.post(path, question, true).whenComplete((reply, failure) -> {
            if (!plugin.isEnabled()) return;
            plugin.getServer().getScheduler().runTask(plugin, () -> {
                Player current = plugin.getServer().getPlayer(id);
                if (current == null) return;
                if (failure != null || reply.status() >= 500) refuse(current, "Сайт не отвечает. Попробуйте позже.");
                else answer.accept(current, reply);
            });
        });
    }

    static void refuse(Player player, String text) {
        player.sendMessage(Component.text(text, NamedTextColor.RED));
    }

    /** Text for the codes that every command can get. */
    static String common(BridgeHttp.Reply reply) {
        if (reply.status() == 404 && reply.text("error").isEmpty()) return "Эта возможность сейчас выключена на сайте.";
        return switch (reply.text("error")) {
            case "ERR_PLAYER_NOT_FOUND" -> "Подтвердите ник в личном кабинете на сайте MineOrt.";
            case "ERR_RATE_LIMIT", "sms_rate_limited" -> "Слишком часто. Попробуйте через минуту.";
            default -> "Не получилось. Попробуйте позже.";
        };
    }
}
