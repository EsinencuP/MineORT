package org.mineort.bridge.wardrobe;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.regex.Pattern;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;
import org.joml.Vector3f;
import org.junit.jupiter.api.Test;

class WardrobeTest {
    private static final UUID PLAYER = UUID.fromString("3f1c2d4e-0000-4000-8000-000000000001");

    private static JsonObject json(String text) {
        return JsonParser.parseString(text).getAsJsonObject();
    }

    @Test
    void everyThingOfTheSiteCanBeDrawn() throws IOException {
        String site = Files.readString(Path.of("../src/lib/community/achievements.ts"));
        var codes = new TreeSet<String>();
        var names = Pattern.compile("^ {2}(feat_[a-z]+): \\{", Pattern.MULTILINE).matcher(site);
        while (names.find()) codes.add(names.group(1));
        assertEquals(12, codes.size());
        assertEquals(codes, new TreeSet<>(Things.ALL.keySet()));
    }

    @Test
    void readsTheAnswerOfTheSite() {
        var looks = Look.read(json("""
            {"ok": true, "looks": {"%s": {"tag": "Dragonborn", "tag_color": "#c9a2ff", "color": "#ffd24a",
              "worn": ["feat_dragon", "feat_of_a_newer_site"]}, "not-a-player": {"tag": "x"}}}""".formatted(PLAYER)));
        Look look = looks.get(PLAYER);
        assertEquals(1, looks.size());
        assertEquals(Set.of("feat_dragon"), look.worn());
        assertEquals("[Dragonborn] Kai_Stone", PlainTextComponentSerializer.plainText().serialize(look.name("Kai_Stone")));
        assertEquals(NamedTextColor.YELLOW, look.teamColor());
        assertFalse(look.plain());
    }

    @Test
    void anAnswerWithoutLooksChangesNothing() {
        assertNull(Look.read(json("{\"ok\": true}")));
        assertTrue(Look.read(json("{\"looks\": {}}")).isEmpty());
        var look = Look.read(json("{\"looks\": {\"%s\": {\"tag\": null, \"color\": null, \"worn\": []}}}".formatted(PLAYER)));
        assertEquals(Look.NOTHING, look.get(PLAYER));
        assertTrue(look.get(PLAYER).plain());
    }

    /** Where the game draws a point of the unit cube. */
    private static Vector3f at(Things.Box box, float open, float point) {
        var pose = box.pose(open);
        Vector3f scaled = new Vector3f(point).mul(pose.getScale());
        return pose.getLeftRotation().transform(scaled).add(pose.getTranslation());
    }

    @Test
    void aBoxIsPutAroundItsMiddle() {
        var band = (Things.Box) Things.ALL.get("feat_debris").shapes().getFirst();
        Vector3f middle = at(band, 0, 0.5f);
        assertEquals(0, middle.x, 1e-5);
        assertEquals(band.y(), middle.y, 1e-5);
        Vector3f corner = at(band, 0, 1);
        assertEquals(band.w() / 2, corner.x, 1e-5);
    }

    @Test
    void wingsMirrorEachOtherBehindTheBack() {
        var wings = Things.ALL.get("feat_dragon").shapes().stream()
            .map(Things.Box.class::cast).filter(box -> box.side() != 0).toList();
        int half = wings.size() / 2;
        assertTrue(half > 20 && half < 50, "many feathers, but every one is an entity: " + half);
        for (int i = 0; i < half; i++) {
            Vector3f left = at(wings.get(i), 40, 0.5f);
            Vector3f right = at(wings.get(i + half), 40, 0.5f);
            assertEquals(left.x, -right.x, 1e-5);
            assertEquals(left.y, right.y, 1e-5);
            assertEquals(left.z, right.z, 1e-5);
            assertTrue(left.x > 0 && left.z < -0.2f, "the left wing is on the left and goes back: " + left);
        }
    }

    @Test
    void thingsAroundThePlayerKeepTheirDistance() {
        for (Things.Shape shape : Things.ALL.get("feat_fish").shapes()) {
            var fish = (Things.Item) shape;
            for (float turned = 0; turned < 360; turned += 25) {
                Vector3f at = fish.pose(turned).getTranslation();
                assertEquals(0.95, Math.hypot(at.x, at.z), 1e-4);
                assertEquals(fish.y(), at.y, 1e-5);
            }
        }
    }

    @Test
    void thingsAreMeasuredFromTheSeatOnTheHead() {
        var bee = (Things.Box) Things.ALL.get("feat_bee").shapes().getFirst();
        Vector3f feet = bee.pose(0).getTranslation();
        Vector3f seat = Things.seated(Things.Place.SHOULDER, bee.pose(0), 80).getTranslation();
        assertEquals(feet.y - Things.SEAT, seat.y, 1e-5);
        assertEquals(feet.x, seat.x, 1e-5);
        assertEquals(feet.z, seat.z, 1e-5);
    }

    @Test
    void theCrownNodsAroundTheNeck() {
        var gem = (Things.Box) Things.ALL.get("feat_debris").shapes().getLast();
        Vector3f ahead = middle(Things.seated(Things.Place.HEAD, gem.pose(0), 0));
        Vector3f down = middle(Things.seated(Things.Place.HEAD, gem.pose(0), 90));
        // the neck is 1.4 above the feet; what was above it is in front of it when the player looks down
        assertEquals(1.4 - Things.SEAT + gem.y(), ahead.y, 1e-5);
        assertEquals(gem.z(), ahead.z, 1e-5);
        assertEquals(1.4 - Things.SEAT - gem.z(), down.y, 1e-5);
        assertEquals(gem.y(), down.z, 1e-5);
    }

    private static Vector3f middle(org.bukkit.util.Transformation pose) {
        Vector3f half = new Vector3f(0.5f).mul(pose.getScale());
        return pose.getLeftRotation().transform(half).add(pose.getTranslation());
    }

    @Test
    void aPlayerWithThingsNeedsATeam() {
        assertFalse(Look.NOTHING.wearing(Set.of("feat_bee")).plain());
        assertTrue(Look.NOTHING.plain());
    }

    @Test
    void theCommandKnowsEveryThingByItsShortName() {
        assertEquals(Things.ALL.keySet(), LookCommand.things(LookCommand.NAMES.toArray(String[]::new)));
        assertEquals(Set.of("feat_dragon", "feat_bee"), LookCommand.things(new String[] {"Dragon", "bee"}));
        assertTrue(LookCommand.things(new String[] {"dragon", "boots"}).isEmpty());
        assertTrue(LookCommand.things(new String[0]).isEmpty());
    }

    @Test
    void aTurnIsMeasuredTheShortWay() {
        assertFalse(Dressed.turned(179.5f, -179.5f));
        assertTrue(Dressed.turned(10, 14));
    }
}
