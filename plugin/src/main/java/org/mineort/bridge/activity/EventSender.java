package org.mineort.bridge.activity;

import com.google.gson.JsonObject;
import java.io.IOException;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.logging.Level;
import java.util.logging.Logger;
import org.mineort.bridge.Backoff;
import org.mineort.bridge.BridgeHttp;

/** Hands the events of the journal to the site in their order, one portion after another. */
final class EventSender {
    static final String ENDPOINT = "/api/bridge/v1/events";
    static final int PORTION = 50;
    private static final int IDLE_SECONDS = 10;

    private record Portion(List<JsonObject> events) {}

    private final BridgeHttp bridge;
    private final EventJournal journal;
    private final Logger log;
    private final Backoff backoff = new Backoff();
    private boolean diskFailed;
    private boolean dropping;

    EventSender(BridgeHttp bridge, EventJournal journal, Logger log) {
        this.bridge = bridge;
        this.journal = journal;
        this.log = log;
    }

    void add(JsonObject event) {
        try {
            boolean dropped = journal.add(event) > 0;
            if (dropped && !dropping) {
                log.warning("The site has not answered for too long: the oldest game events are being dropped");
            }
            dropping = dropped;
            diskFailed = false;
        } catch (IOException error) {
            diskFailed(error);
        }
    }

    private void diskFailed(IOException error) {
        if (!diskFailed) log.log(Level.WARNING, "The event journal cannot be written; a restart would lose events", error);
        diskFailed = true;
    }

    /** Sends one portion and returns the pause before the next one in seconds. Never fails. */
    CompletableFuture<Integer> round() {
        List<EventJournal.Entry> portion = journal.first(PORTION);
        if (portion.isEmpty()) return CompletableFuture.completedFuture(IDLE_SECONDS);
        return bridge.post(ENDPOINT, new Portion(portion.stream().map(EventJournal.Entry::event).toList()), false)
            .handle((reply, failure) -> {
                boolean refused = failure == null && reply.status() == 400;
                if (failure != null || (reply.status() != 200 && !refused)) return backoff.failed();
                if (refused) log.warning("The site did not understand a portion of game events and it was dropped");
                backoff.succeeded();
                try {
                    journal.sent(portion.getLast().number());
                } catch (IOException error) {
                    diskFailed(error);
                }
                return journal.isEmpty() ? IDLE_SECONDS : 1;
            });
    }
}
