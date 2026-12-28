package org.mineort.bridge.access;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Function;
import java.util.logging.Level;
import java.util.logging.Logger;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** The whole way of a command except Minecraft itself: site, signature, journal, answer. */
final class ActionLoopTest {
    private static final Instant EPOCH = TestSite.NOW.minus(Duration.ofDays(1));
    @TempDir
    private Path folder;
    private TestSite site;
    private ActionJournal journal;
    private final List<String> carriedOut = new CopyOnWriteArrayList<>();
    private final AtomicInteger comparisons = new AtomicInteger();
    private volatile Function<Action, Action.Outcome> game = action -> Action.Outcome.done("applied");

    @BeforeEach
    void open() throws Exception {
        site = new TestSite();
        journal = ActionJournal.open(folder.resolve("actions.journal"), EPOCH);
    }

    @AfterEach
    void close() throws Exception {
        site.close();
        journal.close();
    }

    private int round() throws Exception {
        Logger quiet = Logger.getAnonymousLogger();
        quiet.setLevel(Level.OFF);
        return new ActionLoop(site.bridge, new ActionVerifier(TestSite.SERVER_ID, TestSite.KEYS), journal, action -> {
            carriedOut.add(action.type().wire + ":" + action.nickname());
            return CompletableFuture.supplyAsync(() -> game.apply(action));
        }, comparisons::incrementAndGet, quiet).round().get(20, TimeUnit.SECONDS);
    }

    private JsonObject answer(int index) {
        return site.answers.get(index).body();
    }

    @Test
    void carriesCommandsOutInOrderAndReports() throws Exception {
        site.handOut(TestSite.vector("remove"), TestSite.vector("kick"));
        assertEquals(5, round());
        assertEquals(List.of("whitelist.remove:Steve_01", "player.kick:Alex"), carriedOut);
        assertEquals("/api/bridge/v1/actions/22222222-2222-4222-8222-000000000002/result", site.answers.get(0).path());
        assertEquals("{\"attempt\":1,\"status\":\"succeeded\",\"retryable\":false,\"detail\":\"applied\"}",
            answer(0).toString());
    }

    @Test
    void aRepeatedCommandIsAnsweredButNotCarriedOutAgainEvenAfterARestart() throws Exception {
        site.resultStatus = 500; // the first answer gets lost
        site.handOut(TestSite.vector("add"));
        round();
        journal.close();
        journal = ActionJournal.open(folder.resolve("actions.journal"), TestSite.NOW);

        site.resultStatus = 200;
        site.answers.clear();
        JsonObject again = TestSite.vector("add");
        again.addProperty("attempt", 2);
        site.handOut(again);
        round();
        assertEquals(1, carriedOut.size());
        assertEquals("succeeded", answer(0).get("status").getAsString());
        assertEquals(2, answer(0).get("attempt").getAsInt());
    }

    @Test
    void aRepeatableFailureIsTriedAgain() throws Exception {
        game = action -> Action.Outcome.tryAgain("ERR_WHITELIST_APPLY_FAILED", "disk");
        site.handOut(TestSite.vector("add"));
        round();
        assertTrue(answer(0).get("retryable").getAsBoolean());
        game = action -> Action.Outcome.done("applied");
        round();
        assertEquals(2, carriedOut.size());
        assertEquals("succeeded", answer(1).get("status").getAsString());
    }

    @Test
    void anExceptionInTheGameDoesNotStopTheRestOfThePortion() throws Exception {
        game = action -> {
            if (action.type() == Action.Type.WHITELIST_REMOVE) throw new IllegalStateException("boom");
            return Action.Outcome.done("kicked");
        };
        site.handOut(TestSite.vector("remove"), TestSite.vector("kick"));
        round();
        assertEquals("ERR_EXECUTION_FAILED", answer(0).get("error_code").getAsString());
        assertTrue(answer(0).get("retryable").getAsBoolean());
        assertEquals("succeeded", answer(1).get("status").getAsString());
    }

    @Test
    void aForgedCommandIsRefusedAndNeverReachesTheGame() throws Exception {
        JsonObject forged = TestSite.vector("add");
        forged.addProperty("signed_payload", forged.get("signed_payload").getAsString().replace("Steve_01", "Evil"));
        JsonObject renamed = TestSite.vector("remove");
        renamed.addProperty("action_id", "22222222-2222-4222-8222-000000000099");
        site.handOut(forged, renamed);
        round();
        assertEquals(List.of(), carriedOut);
        for (int i = 0; i < 2; i++) {
            assertEquals("ERR_ACTION_SIG_INVALID", answer(i).get("error_code").getAsString());
            assertFalse(answer(i).get("retryable").getAsBoolean());
        }
        // the forged answer must not block the real command with the same id
        site.handOut(TestSite.vector("add"));
        round();
        assertEquals(List.of("whitelist.add:Steve_01"), carriedOut);
    }

    @Test
    void aCommandFromBeforeTheJournalAsksForAComparison() throws Exception {
        journal.close();
        site.clock = TestSite.NOW.plus(Duration.ofHours(2));
        journal = ActionJournal.open(folder.resolve("new.journal"), site.clock);
        site.handOut(TestSite.vector("add"));
        round();
        assertEquals("ERR_ACTION_TIME_INVALID", answer(0).get("error_code").getAsString());
        assertEquals(1, comparisons.get());
        assertEquals(List.of(), carriedOut);
    }

    @Test
    void theClockOfTheSiteDecides() throws Exception {
        // this machine lives in another time than the site: the command is fresh by the site's clock
        site.clock = TestSite.NOW;
        site.handOut(TestSite.vector("kick"));
        round();
        assertEquals(List.of("player.kick:Alex"), carriedOut);
        assertTrue(Duration.between(TestSite.NOW, site.bridge.now()).abs().toSeconds() <= 6);
    }

    @Test
    void waitsLongerWhileTheSiteIsUnavailable() throws Exception {
        site.leaseStatus = 503;
        Logger quiet = Logger.getAnonymousLogger();
        quiet.setLevel(Level.OFF);
        ActionLoop loop = new ActionLoop(site.bridge, new ActionVerifier(TestSite.SERVER_ID, TestSite.KEYS), journal,
            action -> CompletableFuture.completedFuture(Action.Outcome.done("applied")), () -> {}, quiet);
        assertEquals(5, loop.round().get(20, TimeUnit.SECONDS));
        assertEquals(10, loop.round().get(20, TimeUnit.SECONDS));
        site.leaseStatus = 200;
        assertEquals(5, loop.round().get(20, TimeUnit.SECONDS));
        site.leaseStatus = 503;
        assertEquals(5, loop.round().get(20, TimeUnit.SECONDS));
    }
}
