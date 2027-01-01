package org.mineort.bridge.access;

import java.io.IOException;
import java.security.PublicKey;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.logging.Level;
import org.bukkit.plugin.java.JavaPlugin;
import org.mineort.bridge.Backoff;
import org.mineort.bridge.BridgeHttp;

/** Decisions of the site in the game: commands every few seconds, a whitelist comparison every 15 minutes. */
public final class AccessControl implements AutoCloseable {
    private static final String RECONCILE = "/api/bridge/v1/reconcile";
    private static final int COMPARE_SECONDS = 15 * 60;
    /** Nobody waits for a command on an empty server, and the free plan of the site counts requests. */
    private static final int EMPTY_SECONDS = 15;
    /** Time for the site to close the refused command before the comparison creates a new one. */
    private static final int SOON_SECONDS = 5;

    private final JavaPlugin plugin;
    private final BridgeHttp bridge;
    private final GameAccess game;
    private final ActionJournal journal;
    private final ActionLoop loop;
    private final Backoff compareBackoff = new Backoff();
    private final AtomicBoolean compareSoon = new AtomicBoolean();

    public AccessControl(JavaPlugin plugin, BridgeHttp bridge, UUID serverId, Map<String, PublicKey> publicKeys)
        throws IOException {
        this.plugin = plugin;
        this.bridge = bridge;
        this.game = new GameAccess(plugin.getServer(),
            work -> plugin.getServer().getScheduler().runTask(plugin, work));
        this.journal = ActionJournal.open(plugin.getDataPath().resolve("actions.journal"), Instant.now());
        this.loop = new ActionLoop(bridge, new ActionVerifier(serverId, publicKeys), journal,
            game::run, this::compareSoon, plugin.getLogger());
    }

    public Instant journalEpoch() {
        return journal.epoch();
    }

    public void start() {
        if (!plugin.getServer().hasWhitelist()) {
            plugin.getLogger().warning("The whitelist of the server is off, so anybody can join. Turn it on: /whitelist on");
        }
        compare(true);
        fetch();
    }

    private void fetch() {
        loop.round().thenAccept(seconds -> {
            boolean empty = plugin.getServer().getOnlinePlayers().isEmpty();
            later(empty && seconds == ActionLoop.IDLE_SECONDS ? EMPTY_SECONDS : seconds, this::fetch);
        });
    }

    private void compareSoon() {
        if (compareSoon.compareAndSet(false, true)) {
            later(SOON_SECONDS, () -> {
                compareSoon.set(false);
                compare(false);
            });
        }
    }

    private record Snapshot(List<GameAccess.Listed> entries) {}

    /** Compares the whitelist with the site now. True when the site has taken it. */
    public CompletableFuture<Boolean> compareNow() {
        return compare(false);
    }

    /** @param regular true for the run that schedules its successor, false for an extra one */
    private CompletableFuture<Boolean> compare(boolean regular) {
        return game.whitelist()
            .thenCompose(entries -> bridge.post(RECONCILE, new Snapshot(entries), true))
            .handle((reply, failure) -> {
                int pause = COMPARE_SECONDS;
                if (failure != null || reply.status() != 200) {
                    // a paused server gets 423: nothing to do until an administrator resumes it
                    if (failure != null || reply.status() != 423) pause = compareBackoff.failed();
                } else {
                    compareBackoff.succeeded();
                    if ("true".equals(reply.text("suspicious"))) {
                        plugin.getLogger().warning("The whitelist is empty although the site had confirmed players. "
                            + "The site changed nothing: check whitelist.json or send the list again from the site.");
                    }
                }
                if (regular) later(pause, () -> compare(true));
                return failure == null && reply.status() == 200;
            });
    }

    private void later(int seconds, Runnable work) {
        if (!plugin.isEnabled()) return;
        plugin.getServer().getScheduler().runTaskLaterAsynchronously(plugin, work, seconds * 20L);
    }

    @Override
    public void close() {
        try {
            journal.close();
        } catch (IOException error) {
            plugin.getLogger().log(Level.WARNING, "The command journal was not closed properly", error);
        }
    }
}
