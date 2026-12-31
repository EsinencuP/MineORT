package org.mineort.bridge.community;

import static org.junit.jupiter.api.Assertions.assertEquals;

import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;
import org.junit.jupiter.api.Test;

class GameChatTest {
    private static String plain(String source, String from, String text) {
        return PlainTextComponentSerializer.plainText().serialize(GameChat.line(source, from, text));
    }

    @Test
    void saysWhereAMessageComesFrom() {
        assertEquals("[Telegram] Kai_Stone: иду!", plain("telegram", "Kai_Stone", "иду!"));
        assertEquals("[Сайт] Kai_Stone: <red>иду!", plain("site", "Kai_Stone", "<red>иду!"));
    }
}
