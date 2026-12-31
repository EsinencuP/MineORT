package org.mineort.bridge.map.export;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import java.io.IOException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executor;
import java.util.function.Predicate;
import java.util.logging.Logger;
import org.mineort.bridge.Backoff;
import org.mineort.bridge.BridgeHttp;

/** Hands new and changed chunks to the site, one batch after another. Everything runs on one thread. */
final class ChunkSender {
    static final String ENDPOINT = "/api/bridge/v1/map/chunks";
    static final int BATCH = 50;
    private static final int IDLE_SECONDS = 2;
    /** The site draws the regions of a batch before it answers. */
    private static final Duration TIMEOUT = Duration.ofSeconds(30);

    private record Scan(long version, int mark, byte[] data) {}
    private record Chunk(String dim, int cx, int cz, int codec, long version, String data) {}
    /** @param more true while the rest of the same region is on its way, so it need not be drawn yet */
    private record Batch(List<Chunk> chunks, boolean more) {}

    private final BridgeHttp bridge;
    private final SentChunks sent;
    private final Executor worker;
    private final Logger log;
    private final Backoff backoff = new Backoff();
    private final Map<ChunkPos, Scan> waiting = new LinkedHashMap<>();
    private volatile int waitingCount;
    private volatile long sentCount;

    ChunkSender(BridgeHttp bridge, SentChunks sent, Executor worker, Logger log) {
        this.bridge = bridge;
        this.sent = sent;
        this.worker = worker;
        this.log = log;
    }

    int waiting() {
        return waitingCount;
    }

    long sent() {
        return sentCount;
    }

    /**
     * Takes a scanned chunk. Nothing is sent when the site already has the same picture of it.
     * @param again send it even then: somebody sees that the map is wrong
     */
    void offer(ChunkPos chunk, byte[] raw, long version, boolean again) throws IOException {
        int mark = SentChunks.mark(raw);
        int known = sent.get(chunk);
        Scan queued = waiting.get(chunk);
        if (!again && (queued == null ? known == mark : queued.mark() == mark)) return;
        boolean never = known == SentChunks.UNKNOWN || known == SentChunks.UNFINISHED;
        if (queued == null && never && SurfaceScanner.empty(raw)) {
            sent.set(chunk, mark); // the void of the End is not worth a row in the database
            return;
        }
        // until the site confirms, a restart must find this chunk again
        sent.set(chunk, SentChunks.UNKNOWN);
        waiting.put(chunk, new Scan(version, mark, SurfaceScanner.compress(raw)));
        waitingCount = waiting.size();
    }

    /**
     * Sends one batch and returns the pause before the next one in seconds. Never fails.
     * @param unfinished chunks of regions that are still being read
     */
    CompletableFuture<Integer> round(Predicate<ChunkPos> unfinished) {
        if (waiting.isEmpty()) return CompletableFuture.completedFuture(IDLE_SECONDS);
        Map<ChunkPos, Scan> batch = new LinkedHashMap<>();
        for (var entry : waiting.entrySet()) {
            if (batch.size() == BATCH) break;
            batch.put(entry.getKey(), entry.getValue());
        }
        List<Chunk> chunks = new ArrayList<>();
        batch.forEach((at, scan) -> chunks.add(new Chunk(at.dim(), at.x(), at.z(), SurfaceScanner.CODEC,
            scan.version(), Base64.getEncoder().encodeToString(scan.data()))));
        boolean more = batch.keySet().stream().allMatch(unfinished);
        return bridge.post(ENDPOINT, new Batch(chunks, more), false, TIMEOUT)
            .handleAsync((reply, failure) -> {
                if (failure != null || (reply.status() != 200 && reply.status() != 400)) return backoff.failed();
                backoff.succeeded();
                if (reply.status() == 400) log.warning("The site did not understand a batch of map chunks and it was dropped");
                else reportRejected(reply.body());
                confirm(batch);
                return waiting.isEmpty() ? IDLE_SECONDS : 1;
            }, worker);
    }

    /** Drops what is waiting. A batch that is on its way is not remembered as sent either. */
    void forget() {
        waiting.clear();
        waitingCount = 0;
    }

    private void confirm(Map<ChunkPos, Scan> batch) {
        batch.forEach((chunk, scan) -> {
            // a newer picture of the chunk may have arrived in the meantime
            if (!waiting.remove(chunk, scan)) return;
            try {
                sent.set(chunk, scan.mark());
            } catch (IOException error) {
                log.warning("The list of sent map chunks cannot be written: " + error.getMessage());
            }
        });
        waitingCount = waiting.size();
        sentCount += batch.size();
    }

    private void reportRejected(JsonObject body) {
        if (!(body.get("results") instanceof JsonElement results) || !results.isJsonArray()) return;
        long rejected = results.getAsJsonArray().asList().stream()
            .filter(result -> "rejected".equals(result.getAsJsonObject().get("result").getAsString())).count();
        if (rejected > 0) log.warning("The site refused " + rejected + " map chunks; the plugin may be out of date");
    }
}
