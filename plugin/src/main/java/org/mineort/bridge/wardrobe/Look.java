package org.mineort.bridge.wardrobe;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.format.TextColor;

/** What a player has put on at the site: a tag, a colour of the nickname and things to wear. */
public record Look(String tag, TextColor tagColor, TextColor color, Set<String> worn) {
    static final Look NOTHING = new Look("", null, null, Set.of());

    /** The answer of the site: {"<player id>": {tag, tag_color, color, worn: [codes]}}. Null when it says nothing. */
    static Map<UUID, Look> read(JsonObject answer) {
        if (!(answer.get("looks") instanceof JsonObject looks)) return null;
        Map<UUID, Look> read = new HashMap<>();
        for (Map.Entry<String, JsonElement> entry : looks.entrySet()) {
            if (!(entry.getValue() instanceof JsonObject look)) continue;
            Set<String> worn = new LinkedHashSet<>();
            if (look.get("worn") instanceof JsonElement list && list.isJsonArray()) {
                // things of a newer site are simply not drawn
                list.getAsJsonArray().forEach(code -> {
                    if (Things.ALL.containsKey(code.getAsString())) worn.add(code.getAsString());
                });
            }
            try {
                read.put(UUID.fromString(entry.getKey()), new Look(text(look, "tag"),
                    color(look, "tag_color"), color(look, "color"), Set.copyOf(worn)));
            } catch (IllegalArgumentException ignored) {
                // not an id of a player
            }
        }
        return read;
    }

    private static String text(JsonObject json, String key) {
        return json.get(key) instanceof JsonElement value && value.isJsonPrimitive() ? value.getAsString() : "";
    }

    private static TextColor color(JsonObject json, String key) {
        return TextColor.fromHexString(text(json, key));
    }

    Look wearing(Set<String> things) {
        return new Look(tag, tagColor, color, things);
    }

    /**
     * Nothing to show, so no team is needed. Things alone need one too: the game hides the name above a
     * player who carries riders, unless the player is in a team.
     */
    boolean plain() {
        return tag.isEmpty() && color == null && worn.isEmpty();
    }

    /** The tag with a space after it, or nothing. */
    Component prefix() {
        return tag.isEmpty() ? Component.empty()
            : Component.text("[" + tag + "] ", tagColor == null ? NamedTextColor.GRAY : tagColor);
    }

    Component name(String nickname) {
        return prefix().append(Component.text(nickname, color));
    }

    /** Above the head the game knows only its sixteen colours. */
    NamedTextColor teamColor() {
        return color == null ? NamedTextColor.WHITE : NamedTextColor.nearestTo(color);
    }
}
