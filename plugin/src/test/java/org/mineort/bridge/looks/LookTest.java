package org.mineort.bridge.looks;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.util.UUID;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.event.ClickEvent;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.format.TextColor;
import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;
import org.junit.jupiter.api.Test;

class LookTest {
    private static final UUID PLAYER = UUID.fromString("3f1c2d4e-0000-4000-8000-000000000001");

    private static JsonObject json(String text) {
        return JsonParser.parseString(text).getAsJsonObject();
    }

    private static String plain(Component text) {
        return PlainTextComponentSerializer.plainText().serialize(text);
    }

    @Test
    void readsTheAnswerOfTheSite() {
        // "worn" comes from a site that is older than this plugin
        var looks = Look.read(json("""
            {"ok": true, "looks": {"%s": {"tag": "Dragonborn", "tag_color": "#c9a2ff", "tag_about": "Драконоборец",
              "color": "#ffd24a", "worn": ["feat_dragon"]}, "not-a-player": {"tag": "x"}}}""".formatted(PLAYER)));
        Look look = looks.get(PLAYER);
        assertEquals(1, looks.size());
        assertEquals("[Dragonborn] Kai_Stone", plain(look.name("Kai_Stone")));
        assertEquals(NamedTextColor.YELLOW, look.teamColor());
        assertFalse(look.plain());
    }

    @Test
    void anAnswerWithoutLooksChangesNothing() {
        assertNull(Look.read(json("{\"ok\": true}")));
        assertTrue(Look.read(json("{\"looks\": {}}")).isEmpty());
        var look = Look.read(json("{\"looks\": {\"%s\": {\"tag\": null, \"color\": null}}}".formatted(PLAYER)));
        assertEquals(Look.NOTHING, look.get(PLAYER));
        assertTrue(look.get(PLAYER).plain());
    }

    @Test
    void theChatShowsTheColoursAndAnswersToTheMouse() {
        Look look = Look.of(json("""
            {"tag": "Dragonborn", "tag_color": "#c9a2ff", "tag_about": "Победить дракона Края 10 раз", "color": "#ffd24a"}"""));
        Component name = look.chatName("Kai_Stone");
        assertEquals("[Dragonborn] Kai_Stone", plain(name));
        Component tag = name.children().get(0);
        Component nick = name.children().get(1);
        assertEquals(TextColor.fromHexString("#c9a2ff"), tag.color());
        assertEquals("Победить дракона Края 10 раз", plain((Component) tag.hoverEvent().value()));
        assertEquals(TextColor.fromHexString("#ffd24a"), nick.color());
        assertEquals(ClickEvent.suggestCommand("/sms Kai_Stone "), nick.clickEvent());
    }

    @Test
    void aTagAloneLeavesTheNicknameWhite() {
        Component name = Look.of(json("{\"tag\": \"Картограф\"}")).chatName("Kai_Stone");
        assertEquals("[Картограф] Kai_Stone", plain(name));
        assertEquals(NamedTextColor.GRAY, name.children().get(0).color());
        assertEquals(NamedTextColor.WHITE, name.children().get(1).color());
        assertEquals("Kai_Stone", plain(Look.NOTHING.chatName("Kai_Stone")));
    }
}
