package org.mineort.bridge.access;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import java.io.IOException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

/** Who stands still, who plays and who has to leave, with a small copy of the site. */
final class LoginGateTest {
    private static final UUID ANN = UUID.fromString("0f0e1d2c-0000-4000-8000-000000000001");
    private final List<String> events = new ArrayList<>();
    private final TestSite site = new TestSite();
    private final LoginGate gate = new LoginGate(site.bridge, new LoginGate.Game() {
        @Override public void showCode(UUID player, String code) { events.add("code " + code); }
        @Override public void remember(UUID player, boolean confirmed) { events.add("remember " + confirmed); }
        @Override public void welcome(UUID player) { events.add("welcome"); }
        @Override public void sendAway(UUID player, String text) { events.add("away " + text); }
    });

    LoginGateTest() throws IOException {}

    @AfterEach
    void stop() {
        site.close();
    }

    private void says(String state, String code) {
        JsonObject answer = new JsonObject();
        answer.addProperty("uuid", ANN.toString());
        answer.addProperty("state", state);
        if (code != null) {
            answer.addProperty("code", code);
            answer.addProperty("expires_at", site.clock.plus(Duration.ofMinutes(5)).toString());
        }
        site.players = new JsonArray();
        site.players.add(answer);
    }

    /** One round; returns whether a code was asked for. */
    private boolean round() {
        gate.answered(gate.ask().join());
        return site.answers.getLast().body().getAsJsonArray("players").get(0).getAsJsonObject().get("code").getAsBoolean();
    }

    @Test
    void newPlayerWaitsForTheCodeAndThenPlays() {
        gate.arrived(ANN, "Ann_1", false);
        assertTrue(gate.holds(ANN));
        says("unconfirmed", "123456");
        assertTrue(round());
        says("unconfirmed", null);
        assertFalse(round(), "one code is enough");
        assertTrue(gate.holds(ANN));
        says("confirmed", null);
        round();
        assertFalse(gate.holds(ANN));
        assertTrue(gate.idle());
        assertEquals(List.of("code 123456", "remember true", "welcome"), events);
        assertFalse(gate.left(ANN));
    }

    @Test
    void knownPlayerIsNotStoppedEvenWithoutTheSite() {
        gate.arrived(ANN, "Ann_1", true);
        gate.answered(null);
        assertFalse(gate.holds(ANN));
        assertFalse(gate.idle(), "the site is asked again later");
        says("confirmed", null);
        assertFalse(round());
        assertTrue(gate.idle());
        assertEquals(List.of("remember true"), events);
    }

    @Test
    void resetByAnAdministratorStopsAKnownPlayer() {
        gate.arrived(ANN, "Ann_1", true);
        says("unconfirmed", null);
        round();
        assertTrue(gate.holds(ANN));
        says("unconfirmed", "654321");
        assertTrue(round());
        assertEquals(List.of("remember false", "code 654321"), events);
        assertTrue(gate.left(ANN), "left without a confirmation");
    }

    @Test
    void nobodyStandsThereForever() {
        gate.arrived(ANN, "Ann_1", false);
        says("unconfirmed", "123456");
        round();
        site.clock = site.clock.plus(Duration.ofMinutes(6));
        says("unconfirmed", null);
        round();
        assertTrue(events.getLast().startsWith("away Время"), events.toString());
        assertTrue(gate.holds(ANN), "still held until the connection is closed");
    }

    @Test
    void strangersAndPlayersWithoutAnAccount() {
        gate.arrived(ANN, "Ann_1", false);
        site.resultStatus = 503;
        round();
        assertTrue(gate.holds(ANN), "no answer is not a permission");
        assertFalse(gate.left(ANN), "silence of the site must not cost the password");
        gate.arrived(ANN, "Ann_1", false);
        site.resultStatus = 200;
        says("something new", null);
        round();
        assertTrue(gate.holds(ANN));
        says("mismatch", null);
        round();
        assertTrue(events.getLast().startsWith("away Этот ник"));
        says("unknown", null);
        round();
        assertFalse(gate.holds(ANN), "the whitelist has let this player in");
    }
}
