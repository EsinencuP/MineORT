package org.mineort.bridge.access;

import java.util.List;
import java.util.Objects;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executor;
import java.util.stream.Stream;
import net.kyori.adventure.text.Component;
import org.bukkit.OfflinePlayer;
import org.bukkit.Server;
import org.bukkit.entity.Player;

/** Carries commands out on the server, on its main thread. */
final class GameAccess {
    private final Server server;
    private final Executor mainThread;

    GameAccess(Server server, Executor mainThread) {
        this.server = server;
        this.mainThread = mainThread;
    }

    record Listed(String nickname, String uuid) {}

    CompletableFuture<Action.Outcome> run(Action action) {
        return CompletableFuture.supplyAsync(() -> switch (action.type()) {
            case WHITELIST_ADD -> add(action.nickname());
            case WHITELIST_REMOVE -> remove(action.nickname(), action.reason());
            case PLAYER_KICK -> Action.Outcome.done(kick(action.nickname(), action.reason()) ? "kicked" : "not_online");
        }, mainThread);
    }

    /** What the server really has. Names the site cannot know (other plugins) are left out. */
    CompletableFuture<List<Listed>> whitelist() {
        return CompletableFuture.supplyAsync(() -> server.getWhitelistedPlayers().stream()
            .filter(player -> player.getName() != null && ActionVerifier.NICKNAME.matcher(player.getName()).matches())
            .map(player -> new Listed(player.getName(), player.getUniqueId().toString()))
            .toList(), mainThread);
    }

    private Action.Outcome add(String nickname) {
        // without Mojang accounts the player id is made from the exact spelling of the nickname
        OfflinePlayer player = server.getOfflinePlayer(nickname);
        if (player.isWhitelisted()) return Action.Outcome.done("already_applied");
        player.setWhitelisted(true);
        return player.isWhitelisted()
            ? Action.Outcome.done("applied")
            : Action.Outcome.tryAgain("ERR_WHITELIST_APPLY_FAILED", "not in the whitelist after adding");
    }

    private Action.Outcome remove(String nickname, String reason) {
        // also other spellings: an entry added by hand may differ in upper and lower case
        List<OfflinePlayer> listed = Stream.concat(
                Stream.of(server.getOfflinePlayer(nickname)),
                server.getWhitelistedPlayers().stream().filter(p -> nickname.equalsIgnoreCase(p.getName())))
            .filter(OfflinePlayer::isWhitelisted)
            .toList();
        listed.forEach(player -> player.setWhitelisted(false));
        // the whitelist is checked only at login, so somebody who is playing has to be sent away
        boolean kicked = kick(nickname, reason);
        if (listed.stream().anyMatch(OfflinePlayer::isWhitelisted)) {
            return Action.Outcome.tryAgain("ERR_WHITELIST_APPLY_FAILED", "still in the whitelist after removing");
        }
        return Action.Outcome.done((listed.isEmpty() ? "already_applied" : "applied") + (kicked ? ", kicked" : ""));
    }

    private boolean kick(String nickname, String reason) {
        Player player = server.getPlayerExact(nickname);
        if (player == null) return false;
        player.kick(Component.text(kickText(reason)));
        return true;
    }

    static String kickText(String reason) {
        return switch (Objects.requireNonNullElse(reason, "")) {
            case "suspended" -> "Ваш доступ к серверу приостановлен. Причина указана на сайте MineOrt.";
            case "banned" -> "Вы заблокированы на этом сервере. Причина и срок указаны на сайте MineOrt.";
            case "account_deleted" -> "Аккаунт MineOrt удалён, поэтому доступ к серверу закрыт.";
            case "nickname_changed" -> "Ваш ник изменён на сайте. Войдите с новым ником.";
            case "not_admitted" -> "Этого ника нет среди участников. Подайте заявку на сайте MineOrt.";
            default -> "Доступ к серверу закрыт. Подробности на сайте MineOrt.";
        };
    }
}
