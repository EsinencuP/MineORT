package org.mineort.bridge.activity;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.logging.Logger;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mineort.bridge.BridgeHttp;

final class EventJournalTest {
    @TempDir
    Path folder;

    private static JsonObject event(int n) {
        JsonObject event = new JsonObject();
        event.addProperty("id", n);
        return event;
    }

    private static List<Integer> ids(List<EventJournal.Entry> entries) {
        return entries.stream().map(entry -> entry.event().get("id").getAsInt()).toList();
    }

    private Path file() {
        return folder.resolve("events.journal");
    }

    private EventJournal open(int limit) throws IOException {
        return EventJournal.open(file(), limit);
    }

    @Test
    void survivesARestartWithoutLossAndWithoutRepeats() throws IOException {
        try (EventJournal journal = open(10)) {
            for (int n = 1; n <= 5; n++) journal.add(event(n));
            journal.sent(journal.first(2).getLast().number());
        }
        try (EventJournal journal = open(10)) {
            assertEquals(List.of(3, 4, 5), ids(journal.first(10)));
            journal.add(event(6));
            assertEquals(List.of(3, 4, 5, 6), ids(journal.first(10)));
            journal.sent(journal.first(10).getLast().number());
            assertTrue(journal.isEmpty());
        }
        assertEquals(0, Files.size(file()), "nothing is left on the disk");
    }

    @Test
    void ignoresALineCutOffByAPowerFailure() throws IOException {
        try (EventJournal journal = open(10)) {
            journal.add(event(1));
        }
        Files.writeString(file(), "{\"n\":2,\"event\":{\"id\"", StandardOpenOption.APPEND);
        try (EventJournal journal = open(10)) {
            journal.add(event(3));
        }
        try (EventJournal journal = open(10)) {
            assertEquals(List.of(1, 3), ids(journal.first(10)));
        }
    }

    @Test
    void dropsTheOldestAndKeepsTheFileSmall() throws IOException {
        try (EventJournal journal = open(3)) {
            List<EventJournal.Entry> onTheWay = List.of();
            for (int n = 1; n <= 50; n++) {
                assertEquals(n > 3 ? 1 : 0, journal.add(event(n)));
                if (n == 3) onTheWay = journal.first(2);
            }
            assertEquals(List.of(48, 49, 50), ids(journal.first(10)));
            journal.sent(onTheWay.getLast().number());
            assertEquals(3, journal.first(10).size(), "an old answer does not remove new events");
        }
        assertTrue(Files.readAllLines(file()).size() <= 8);
    }

    /** An hour without the site: afterwards everything arrives once and in order. */
    @Test
    void deliversEverythingOnceAfterAnOutage() throws IOException {
        List<Integer> received = new ArrayList<>();
        AtomicInteger status = new AtomicInteger(503);
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            try (exchange) {
                JsonObject body = JsonParser.parseString(
                    new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8)).getAsJsonObject();
                if (status.get() == 200) {
                    body.getAsJsonArray("events").forEach(e -> received.add(e.getAsJsonObject().get("id").getAsInt()));
                }
                byte[] answer = "{}".getBytes(StandardCharsets.UTF_8);
                exchange.sendResponseHeaders(status.get(), answer.length);
                exchange.getResponseBody().write(answer);
            }
        });
        server.start();
        URI site = URI.create("http://127.0.0.1:" + server.getAddress().getPort());
        try (EventJournal journal = open(1000); BridgeHttp bridge = new BridgeHttp(site, "key", "secret", "0.2.0")) {
            EventSender sender = new EventSender(bridge, journal, Logger.getAnonymousLogger());
            assertEquals(10, sender.round().join(), "nothing to send");
            List<Integer> expected = new ArrayList<>();
            for (int n = 1; n <= EventSender.PORTION + 5; n++) {
                sender.add(event(n));
                expected.add(n);
            }
            assertEquals(5, sender.round().join());
            assertEquals(10, sender.round().join(), "the pause grows");
            status.set(200);
            assertEquals(1, sender.round().join(), "more is waiting");
            assertEquals(10, sender.round().join());
            assertEquals(expected, received);
            sender.add(event(99));
            status.set(400);
            sender.round().join();
            assertTrue(journal.isEmpty(), "a portion the site cannot read does not block the rest");
        } finally {
            server.stop(0);
        }
    }
}
