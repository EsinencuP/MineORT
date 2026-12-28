package org.mineort.bridge.access;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.google.gson.JsonObject;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** The commands come from the site's own test, so both sides agree on the signed bytes. */
final class ActionVerifierTest {
    private static final Instant NOW = TestSite.NOW;
    private static final Instant EPOCH = NOW.minus(Duration.ofDays(1));
    private final ActionVerifier verifier = new ActionVerifier(TestSite.SERVER_ID, TestSite.KEYS);

    private String refusal(JsonObject command, Instant epoch, Instant now) {
        return assertThrows(ActionVerifier.Rejected.class, () -> verifier.verify(command, epoch, now)).code;
    }

    private String refusal(String name) {
        return refusal(TestSite.vector(name), EPOCH, NOW);
    }

    @Test
    void acceptsWhatTheSiteSigned() throws Exception {
        Action add = verifier.verify(TestSite.vector("add"), EPOCH, NOW);
        assertEquals(new Action(UUID.fromString("22222222-2222-4222-8222-000000000001"),
            Action.Type.WHITELIST_ADD, "Steve_01", ""), add);
        Action remove = verifier.verify(TestSite.vector("remove"), EPOCH, NOW);
        assertEquals(Action.Type.WHITELIST_REMOVE, remove.type());
        assertEquals("banned", remove.reason());
        assertEquals(Action.Type.PLAYER_KICK, verifier.verify(TestSite.vector("kick"), EPOCH, NOW).type());
    }

    @Test
    void refusesAnyChangeOfTheSignedText() {
        JsonObject changed = TestSite.vector("add");
        changed.addProperty("signed_payload",
            changed.get("signed_payload").getAsString().replace("Steve_01", "Steve_02"));
        assertEquals("ERR_ACTION_SIG_INVALID", refusal(changed, EPOCH, NOW));

        JsonObject swapped = TestSite.vector("add");
        swapped.add("signature", TestSite.vector("remove").get("signature"));
        assertEquals("ERR_ACTION_SIG_INVALID", refusal(swapped, EPOCH, NOW));

        JsonObject unknownKey = TestSite.vector("add");
        unknownKey.addProperty("sig_kid", "k2");
        assertEquals("ERR_ACTION_SIG_INVALID", refusal(unknownKey, EPOCH, NOW));

        assertEquals("ERR_ACTION_SIG_INVALID", refusal(new JsonObject(), EPOCH, NOW));
    }

    @Test
    void refusesSignedCommandsThatAreNotForThisServerOrNotAllowed() {
        assertEquals("ERR_SERVER_MISMATCH", refusal("foreign"));
        assertEquals("ERR_ACTION_TYPE_FORBIDDEN", refusal("unknownType"));
        assertEquals("ERR_ARGS_INVALID", refusal("badNickname"));
        assertEquals("ERR_ACTION_TIME_INVALID", refusal("tooLong"));
        assertEquals("ERR_ACTION_TIME_INVALID", refusal("removeWithExpiry"));
    }

    @Test
    void checksTheTime() throws Exception {
        assertEquals("ERR_ACTION_EXPIRED", refusal(TestSite.vector("add"), EPOCH, NOW.plus(Duration.ofDays(1))));
        // a removal has no expiry, but nothing older than the journal can be checked for repetition
        verifier.verify(TestSite.vector("remove"), EPOCH, NOW.plus(Duration.ofDays(29)));
        assertEquals("ERR_ACTION_TIME_INVALID",
            refusal(TestSite.vector("remove"), EPOCH, NOW.plus(Duration.ofDays(31))));
        assertEquals("ERR_ACTION_TIME_INVALID",
            refusal(TestSite.vector("remove"), NOW.plus(Duration.ofHours(1)), NOW.plus(Duration.ofHours(1))));
        assertEquals("ERR_ACTION_TIME_INVALID",
            refusal(TestSite.vector("remove"), EPOCH, NOW.minus(Duration.ofMinutes(10))));
    }
}
