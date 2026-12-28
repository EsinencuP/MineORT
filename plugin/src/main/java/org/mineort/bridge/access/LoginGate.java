package org.mineort.bridge.access;

import com.google.gson.JsonElement;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import org.mineort.bridge.BridgeHttp;

/**
 * Decides who has to confirm the nickname on the site before playing. The site says who has done it
 * already; the others get a one-time code. Used on the main thread; only holds() may be called elsewhere.
 */
final class LoginGate {
    static final String ENDPOINT = "/api/bridge/v1/players/login";
    /** How long somebody may stand on the server without a confirmation. */
    static final Duration PATIENCE = Duration.ofMinutes(5);
    private static final int LARGEST_REQUEST = 50;

    /** What happens to a player in the game. */
    interface Game {
        void showCode(UUID player, String code);
        /** The answer of the site is remembered, so the player can join while the site is down. */
        void remember(UUID player, boolean confirmed);
        void welcome(UUID player);
        void sendAway(UUID player, String text);
    }

    private static final class Visitor {
        final String nickname;
        /** false: confirmed earlier, plays while the site is asked once more */
        volatile boolean held;
        boolean hasCode;
        Instant deadline;

        Visitor(String nickname, boolean held, Instant deadline) {
            this.nickname = nickname;
            this.held = held;
            this.deadline = deadline;
        }
    }

    record Asked(String uuid, String nickname, boolean code) {}
    record Question(List<Asked> players) {}

    private final Map<UUID, Visitor> visitors = new ConcurrentHashMap<>();
    private final BridgeHttp bridge;
    private final Game game;

    LoginGate(BridgeHttp bridge, Game game) {
        this.bridge = bridge;
        this.game = game;
    }

    void arrived(UUID player, String nickname, boolean confirmedBefore) {
        visitors.put(player, new Visitor(nickname, !confirmedBefore, bridge.now().plus(PATIENCE)));
    }

    /**
     * Returns true when the site has said that the nickname is not confirmed. Silence of the site
     * does not count: the password of a confirmed nickname must survive it.
     */
    boolean left(UUID player) {
        Visitor visitor = visitors.remove(player);
        return visitor != null && visitor.hasCode;
    }

    boolean holds(UUID player) {
        Visitor visitor = visitors.get(player);
        return visitor != null && visitor.held;
    }

    boolean idle() {
        return visitors.isEmpty();
    }

    CompletableFuture<BridgeHttp.Reply> ask() {
        List<Asked> players = visitors.entrySet().stream().limit(LARGEST_REQUEST)
            .map(entry -> new Asked(entry.getKey().toString(), entry.getValue().nickname,
                entry.getValue().held && !entry.getValue().hasCode))
            .toList();
        return bridge.post(ENDPOINT, new Question(players), false);
    }

    /** @param reply null when the site did not answer */
    void answered(BridgeHttp.Reply reply) {
        if (reply != null && reply.status() == 200 && reply.body().get("players") instanceof JsonElement list
            && list.isJsonArray()) {
            for (JsonElement element : list.getAsJsonArray()) {
                if (element.isJsonObject()) apply(new BridgeHttp.Reply(200, element.getAsJsonObject()));
            }
        }
        Instant now = bridge.now();
        List<UUID> late = visitors.entrySet().stream()
            .filter(entry -> entry.getValue().held && now.isAfter(entry.getValue().deadline))
            .map(Map.Entry::getKey).toList();
        for (UUID player : late) {
            game.sendAway(player, visitors.get(player).hasCode
                ? "Время на подтверждение вышло. Зайдите ещё раз, и вы получите новый код."
                : "Сайт MineOrt сейчас не отвечает, подтвердить ник нельзя. Попробуйте позже.");
        }
    }

    private void apply(BridgeHttp.Reply answer) {
        UUID player;
        try {
            player = UUID.fromString(answer.text("uuid"));
        } catch (IllegalArgumentException invalid) {
            return;
        }
        Visitor visitor = visitors.get(player);
        if (visitor == null) return; // left while the site was thinking
        switch (answer.text("state")) {
            case "confirmed" -> {
                boolean first = visitor.held;
                visitors.remove(player);
                game.remember(player, true);
                if (first) game.welcome(player);
            }
            // in the whitelist by the decision of an administrator, without an account on the site
            case "unknown" -> visitors.remove(player);
            case "mismatch" -> game.sendAway(player,
                "Этот ник подтверждён для другого игрока. Напишите администрации MineOrt.");
            case "unconfirmed" -> {
                if (!visitor.held) { // an administrator has reset the confirmation
                    visitor.held = true;
                    visitor.deadline = bridge.now().plus(PATIENCE);
                    game.remember(player, false);
                }
                String code = answer.text("code");
                if (!code.isEmpty()) {
                    visitor.hasCode = true;
                    visitor.deadline = expiry(answer.text("expires_at"));
                    game.showCode(player, code);
                }
            }
            default -> { } // an unknown answer changes nothing: the player keeps waiting
        }
    }

    private Instant expiry(String text) {
        try {
            return OffsetDateTime.parse(text).toInstant();
        } catch (DateTimeParseException invalid) {
            return bridge.now().plus(PATIENCE);
        }
    }
}
