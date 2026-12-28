package org.mineort.bridge.access;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

final class ActionJournalTest {
    private static final Instant START = Instant.parse("2026-12-01T00:00:00Z");
    private static final Action.Outcome APPLIED = Action.Outcome.done("applied");
    private final UUID first = UUID.randomUUID();
    private final UUID second = UUID.randomUUID();
    @TempDir
    private Path folder;
    private Path file;

    @BeforeEach
    void name() {
        file = folder.resolve("data/actions.journal");
    }

    @Test
    void survivesARestart() throws Exception {
        try (ActionJournal journal = ActionJournal.open(file, START)) {
            journal.record(first, APPLIED, START);
            journal.record(second, Action.Outcome.refused("ERR_ARGS_INVALID"), START);
        }
        try (ActionJournal journal = ActionJournal.open(file, START.plus(Duration.ofDays(3)))) {
            assertEquals(START, journal.epoch());
            assertEquals(APPLIED, journal.find(first));
            assertEquals(Action.Outcome.refused("ERR_ARGS_INVALID"), journal.find(second));
            assertNull(journal.find(UUID.randomUUID()));
        }
    }

    @Test
    void aLineCutOffByACrashIsDroppedAndTheRestStays() throws Exception {
        try (ActionJournal journal = ActionJournal.open(file, START)) {
            journal.record(first, APPLIED, START);
        }
        Files.write(file, new byte[] {'{', '"', 'i', 'd', '"', ':', '"', (byte) 0xD0}, StandardOpenOption.APPEND);
        try (ActionJournal journal = ActionJournal.open(file, START)) {
            assertEquals(APPLIED, journal.find(first));
            journal.record(second, APPLIED, START); // the next line starts cleanly
        }
        try (ActionJournal journal = ActionJournal.open(file, START)) {
            assertEquals(APPLIED, journal.find(second));
        }
    }

    @Test
    void forgetsWhatIsOlderThanAnyAcceptedCommand() throws Exception {
        try (ActionJournal journal = ActionJournal.open(file, START)) {
            journal.record(first, APPLIED, START);
            journal.record(second, APPLIED, START.plus(Duration.ofDays(20)));
        }
        try (ActionJournal journal = ActionJournal.open(file, START.plus(Duration.ofDays(32)))) {
            assertNull(journal.find(first));
            assertEquals(APPLIED, journal.find(second));
            assertEquals(START, journal.epoch());
        }
    }

    @Test
    void anUnreadableFileIsKeptAsideAndANewEpochBegins() throws Exception {
        Files.createDirectories(file.getParent());
        Files.writeString(file, "not a journal\n");
        Instant later = START.plus(Duration.ofDays(1));
        try (ActionJournal journal = ActionJournal.open(file, later)) {
            assertEquals(later, journal.epoch());
        }
        assertTrue(Files.exists(file.resolveSibling("actions.journal.broken-" + later.toEpochMilli())));
    }
}
