package org.mineort.bridge.looks;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.event.ClickEvent;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.format.TextColor;

/**
 * What a player has chosen at the site: a tag and a colour of the nickname.
 * @param about what the tag is given for; shown when the mouse is over it
 */
public record Look(String tag, TextColor tagColor, String about, TextColor color) {
    static final Look NOTHING = new Look("", null, "", null);

    /** One look as the site writes it: {tag, tag_color, tag_about, color}. Everything may be absent. */
    public static Look of(JsonObject json) {
        return new Look(text(json, "tag"), TextColor.fromHexString(text(json, "tag_color")),
            text(json, "tag_about"), TextColor.fromHexString(text(json, "color")));
    }

    /** The answer of the site: {"<player id>": look}. Null when it says nothing. */
    static Map<UUID, Look> read(JsonObject answer) {
        if (!(answer.get("looks") instanceof JsonObject looks)) return null;
        Map<UUID, Look> read = new HashMap<>();
        for (Map.Entry<String, JsonElement> entry : looks.entrySet()) {
            if (!(entry.getValue() instanceof JsonObject look)) continue;
            try {
                read.put(UUID.fromString(entry.getKey()), of(look));
            } catch (IllegalArgumentException ignored) {
                // not an id of a player
            }
        }
        return read;
    }

    private static String text(JsonObject json, String key) {
        return json.get(key) instanceof JsonElement value && value.isJsonPrimitive() ? value.getAsString() : "";
    }

    boolean plain() {
        return tag.isEmpty() && color == null;
    }

    /** The tag with a space after it, or nothing. */
    Component prefix() {
        return tag.isEmpty() ? Component.empty()
            : Component.text("[" + tag + "] ", tagColor == null ? NamedTextColor.GRAY : tagColor);
    }

    Component name(String nickname) {
        return prefix().append(Component.text(nickname, color));
    }

    /** For the chat: the tag tells what it is for, a click on the nickname begins a private message. */
    public Component chatName(String nickname) {
        Component mark = about.isEmpty() ? prefix() : prefix().hoverEvent(Component.text(about));
        return Component.empty().append(mark).append(Component.text(nickname, color == null ? NamedTextColor.WHITE : color)
            .hoverEvent(Component.text("Нажмите, чтобы написать лично"))
            .clickEvent(ClickEvent.suggestCommand("/sms " + nickname + " ")));
    }

    /** Above the head the game knows only its sixteen colours. */
    NamedTextColor teamColor() {
        return color == null ? NamedTextColor.WHITE : NamedTextColor.nearestTo(color);
    }
}
