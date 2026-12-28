package org.mineort.bridge.access;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import java.io.IOException;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.function.Function;
import java.util.logging.Level;
import java.util.logging.Logger;
import org.mineort.bridge.Backoff;
import org.mineort.bridge.BridgeHttp;

/**
 * Fetches commands, carries them out one after another and reports the result. Knows nothing about
 * Minecraft: the executor does the work on the server.
 */
final class ActionLoop {
    static final String LEASE = "/api/bridge/v1/actions/lease";
    /** Small portions: each result is a request, and the site limits requests per minute. */
    private static final int PORTION = 5;
    private static final int IDLE_SECONDS = 5;
    private static final int PAUSED_SECONDS = 30;
    private static final int EXECUTION_SECONDS = 20;

    private final BridgeHttp bridge;
    private final ActionVerifier verifier;
    private final ActionJournal journal;
    private final Function<Action, CompletableFuture<Action.Outcome>> executor;
    /** Called when a command is too old for this journal: a whitelist comparison replaces it. */
    private final Runnable outdated;
    private final Logger log;
    private final Backoff backoff = new Backoff();

    ActionLoop(BridgeHttp bridge, ActionVerifier verifier, ActionJournal journal,
               Function<Action, CompletableFuture<Action.Outcome>> executor, Runnable outdated, Logger log) {
        this.bridge = bridge;
        this.verifier = verifier;
        this.journal = journal;
        this.executor = executor;
        this.outdated = outdated;
        this.log = log;
    }

    /** One round. Completes with the number of seconds to wait before the next one; never fails. */
    CompletableFuture<Integer> round() {
        return bridge.post(LEASE, Map.of("max", PORTION), true).thenCompose(reply -> {
            if (reply.status() != 200) return CompletableFuture.completedFuture(failed(describe(reply)));
            if (backoff.succeeded()) log.info("The site answers again.");
            if ("true".equals(reply.text("paused"))) return CompletableFuture.completedFuture(PAUSED_SECONDS);
            JsonArray actions = reply.body().getAsJsonArray("actions");
            CompletableFuture<Void> chain = CompletableFuture.completedFuture(null);
            for (JsonElement action : actions) {
                chain = chain.thenCompose(done -> handle(action.getAsJsonObject()));
            }
            // a full portion: there is probably more
            int pause = actions.size() == PORTION ? 1 : IDLE_SECONDS;
            return chain.thenApply(done -> pause);
        }).exceptionally(failure -> failed("connection failed"));
    }

    private int failed(String what) {
        int pause = backoff.failed();
        // the first failure is usually a short network break
        if (pause > IDLE_SECONDS) log.warning("Commands of the site cannot be fetched: " + what + ".");
        return pause;
    }

    private static String describe(BridgeHttp.Reply reply) {
        return switch (reply.text("error")) {
            case "ERR_AUTH" -> "the key is not accepted, check key-id and key-secret";
            case "ERR_KEY_REVOKED" -> "the key was revoked, issue a new one on the site";
            case "ERR_BRIDGE_OUTDATED" -> "this version of the plugin is too old, update it";
            default -> "HTTP " + reply.status();
        };
    }

    private CompletableFuture<Void> handle(JsonObject envelope) {
        UUID id;
        int attempt;
        try {
            id = UUID.fromString(ActionVerifier.string(envelope, "action_id"));
            attempt = Integer.parseInt(ActionVerifier.string(envelope, "attempt"));
        } catch (IllegalArgumentException malformed) {
            log.warning("The site sent a command without an id.");
            return CompletableFuture.completedFuture(null);
        }
        Action.Outcome earlier = journal.find(id);
        if (earlier != null) return report(id, attempt, earlier);

        Action action;
        try {
            action = verifier.verify(envelope, journal.epoch(), bridge.now());
            if (!action.id().equals(id)) throw new ActionVerifier.Rejected("ERR_ACTION_SIG_INVALID");
        } catch (ActionVerifier.Rejected rejected) {
            log.warning("Command " + id + " refused: " + rejected.code);
            if ("ERR_ACTION_TIME_INVALID".equals(rejected.code)) outdated.run();
            return report(id, attempt, Action.Outcome.refused(rejected.code));
        }
        return executor.apply(action)
            .orTimeout(EXECUTION_SECONDS, TimeUnit.SECONDS)
            .exceptionally(failure -> {
                log.log(Level.WARNING, "Command " + id + " failed", failure);
                return Action.Outcome.tryAgain("ERR_EXECUTION_FAILED", failure.getClass().getSimpleName());
            })
            .thenCompose(outcome -> {
                if (outcome.success()) {
                    log.info(action.type().wire + " " + action.nickname() + ": " + outcome.detail());
                }
                if (!outcome.repeatable()) remember(id, outcome);
                return report(id, attempt, outcome);
            });
    }

    private void remember(UUID id, Action.Outcome outcome) {
        try {
            journal.record(id, outcome, bridge.now());
        } catch (IOException error) {
            log.log(Level.SEVERE, "The command journal cannot be written. Check the disk space.", error);
        }
    }

    /** An undelivered answer is not a problem: the site sends the command again and gets it from the journal. */
    private CompletableFuture<Void> report(UUID id, int attempt, Action.Outcome outcome) {
        JsonObject body = new JsonObject();
        body.addProperty("attempt", attempt);
        body.addProperty("status", outcome.success() ? "succeeded" : "failed");
        body.addProperty("retryable", outcome.repeatable());
        body.addProperty("error_code", outcome.code());
        body.addProperty("detail", outcome.detail());
        return bridge.post("/api/bridge/v1/actions/" + id + "/result", body, true)
            .handle((reply, failure) -> null);
    }
}
