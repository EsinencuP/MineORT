package org.mineort.bridge.access;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.TextComponent;
import org.bukkit.OfflinePlayer;
import org.bukkit.Server;
import org.bukkit.entity.Player;
import org.junit.jupiter.api.Test;

/** The rules around the whitelist, on a stand-in for the server that keeps the list by player id as Paper does. */
final class GameAccessTest {
    private final Map<UUID, String> whitelist = new HashMap<>();
    private final Map<String, List<String>> online = new HashMap<>();
    private boolean diskFull;
    private final GameAccess game = new GameAccess(fake(Server.class, (proxy, method, args) -> switch (method.getName()) {
        case "getOfflinePlayer" -> offline((String) args[0]);
        case "getWhitelistedPlayers" -> whitelist.values().stream().map(this::offline).collect(Collectors.toSet());
        case "getPlayerExact" -> online.keySet().stream()
            .filter(name -> name.equalsIgnoreCase((String) args[0])).findFirst().map(this::player).orElse(null);
        default -> throw new UnsupportedOperationException(method.getName());
    }), Runnable::run);

    @SuppressWarnings("unchecked")
    private static <T> T fake(Class<T> type, InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[] {type}, handler);
    }

    /** Without Mojang accounts the id depends on the exact spelling. */
    private static UUID idOf(String nickname) {
        return UUID.nameUUIDFromBytes(("OfflinePlayer:" + nickname).getBytes(StandardCharsets.UTF_8));
    }

    private OfflinePlayer offline(String nickname) {
        UUID id = idOf(nickname);
        return fake(OfflinePlayer.class, (proxy, method, args) -> switch (method.getName()) {
            case "getName" -> nickname;
            case "getUniqueId" -> id;
            case "isWhitelisted" -> whitelist.containsKey(id);
            case "setWhitelisted" -> {
                if (!diskFull && (boolean) args[0]) whitelist.put(id, nickname);
                else if (!diskFull) whitelist.remove(id);
                yield null;
            }
            case "hashCode" -> id.hashCode();
            case "equals" -> proxy == args[0];
            default -> throw new UnsupportedOperationException(method.getName());
        });
    }

    private Player player(String nickname) {
        return fake(Player.class, (proxy, method, args) -> {
            if (!method.getName().equals("kick")) throw new UnsupportedOperationException(method.getName());
            online.remove(nickname).add(((TextComponent) (Component) args[0]).content());
            return null;
        });
    }

    private List<String> join(String nickname) {
        List<String> messages = new ArrayList<>();
        online.put(nickname, messages);
        return messages;
    }

    private Action.Outcome run(Action.Type type, String nickname, String reason) {
        return game.run(new Action(UUID.randomUUID(), type, nickname, reason)).join();
    }

    @Test
    void addsOnceAndSaysSo() {
        assertEquals(Action.Outcome.done("applied"), run(Action.Type.WHITELIST_ADD, "Steve_01", ""));
        assertEquals(Action.Outcome.done("already_applied"), run(Action.Type.WHITELIST_ADD, "Steve_01", ""));
        assertEquals(Map.of(idOf("Steve_01"), "Steve_01"), whitelist);
        assertEquals(List.of(new GameAccess.Listed("Steve_01", idOf("Steve_01").toString())), game.whitelist().join());
    }

    @Test
    void removesEverySpellingAndSendsThePlayerAway() {
        whitelist.put(idOf("Steve_01"), "Steve_01");
        whitelist.put(idOf("steve_01"), "steve_01");
        whitelist.put(idOf("Alex"), "Alex");
        List<String> messages = join("Steve_01");
        assertEquals(Action.Outcome.done("applied, kicked"), run(Action.Type.WHITELIST_REMOVE, "Steve_01", "banned"));
        assertEquals(Map.of(idOf("Alex"), "Alex"), whitelist);
        assertTrue(messages.getFirst().startsWith("Вы заблокированы"));
        assertEquals(Action.Outcome.done("already_applied"), run(Action.Type.WHITELIST_REMOVE, "Steve_01", "banned"));
    }

    @Test
    void neverReportsWhatTheServerDidNotDo() {
        diskFull = true;
        whitelist.put(idOf("Alex"), "Alex");
        assertEquals("ERR_WHITELIST_APPLY_FAILED", run(Action.Type.WHITELIST_ADD, "Steve_01", "").code());
        Action.Outcome removal = run(Action.Type.WHITELIST_REMOVE, "Alex", "");
        assertEquals("ERR_WHITELIST_APPLY_FAILED", removal.code());
        assertTrue(removal.repeatable());
    }

    @Test
    void kicksOnlySomebodyWhoIsPlaying() {
        assertEquals(Action.Outcome.done("not_online"), run(Action.Type.PLAYER_KICK, "Alex", "suspended"));
        List<String> messages = join("Alex");
        assertEquals(Action.Outcome.done("kicked"), run(Action.Type.PLAYER_KICK, "Alex", "suspended"));
        assertTrue(messages.getFirst().contains("приостановлен"));
    }

    @Test
    void leavesNamesOfOtherPluginsOutOfTheComparison() {
        whitelist.put(idOf(".BedrockPlayer"), ".BedrockPlayer");
        assertEquals(List.of(), game.whitelist().join());
    }
}
