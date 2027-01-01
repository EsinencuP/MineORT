package org.mineort.bridge.community;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonParser;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.TextColor;
import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;
import org.junit.jupiter.api.Test;
import org.mineort.bridge.BridgeHttp;

class GameChatTest {
    private static final String LOOK = """
        "look": {"tag": "Dragonborn", "tag_color": "#c9a2ff", "color": "#ffd24a"}""";

    private static BridgeHttp.Reply message(String json) {
        return new BridgeHttp.Reply(200, JsonParser.parseString(json).getAsJsonObject());
    }

    private static String plain(Component text) {
        return PlainTextComponentSerializer.plainText().serialize(text);
    }

    private static boolean has(Component text, String colour) {
        return TextColor.fromHexString(colour).equals(text.color())
            || text.children().stream().anyMatch(part -> has(part, colour));
    }

    @Test
    void saysWhereAMessageComesFrom() {
        assertEquals("[Telegram] Kai_Stone: иду!",
            plain(GameChat.line(message("{\"source\": \"telegram\", \"from\": \"Kai_Stone\", \"text\": \"иду!\"}"))));
        assertEquals("[Сайт] Kai_Stone: <red>иду!",
            plain(GameChat.line(message("{\"source\": \"site\", \"from\": \"Kai_Stone\", \"text\": \"<red>иду!\", \"look\": null}"))));
    }

    @Test
    void keepsTheTagAndTheColourOfTheAuthor() {
        Component line = GameChat.line(message("{\"source\": \"site\", \"from\": \"Kai_Stone\", \"text\": \"иду!\", " + LOOK + "}"));
        assertEquals("[Сайт] [Dragonborn] Kai_Stone: иду!", plain(line));
        assertTrue(has(line, "#c9a2ff") && has(line, "#ffd24a"));
    }

    @Test
    void aPrivateMessageHasThemToo() {
        Component text = GameMessages.text(message("{\"from\": \"Kai_Stone\", \"text\": \"привет\", " + LOOK + "}"));
        assertEquals("[SMS] [Dragonborn] Kai_Stone: привет", plain(text));
        assertTrue(has(text, "#c9a2ff") && has(text, "#ffd24a"));
        assertEquals("[MineOrt] Событие: Ярмарка", plain(GameMessages.text(message("{\"text\": \"Событие: Ярмарка\"}"))));
    }
}
