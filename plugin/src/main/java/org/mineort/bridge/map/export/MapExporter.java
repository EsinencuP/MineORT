package org.mineort.bridge.map.export;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Queue;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.logging.Level;
import org.bukkit.Chunk;
import org.bukkit.ChunkSnapshot;
import org.bukkit.Location;
import org.bukkit.World;
import org.bukkit.block.Block;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.block.BlockBreakEvent;
import org.bukkit.event.block.BlockPlaceEvent;
import org.bukkit.event.world.ChunkLoadEvent;
import org.bukkit.event.world.ChunkUnloadEvent;
import org.bukkit.plugin.java.JavaPlugin;
import org.mineort.bridge.BridgeHttp;
import org.mineort.bridge.map.MapDimensions;

/**
 * Sends the surface of the explored world to the map of the site. The server thread only copies
 * chunks, a few per second and none while the server is busy; one background thread does the rest.
 *
 * <p>Chunks come from three places: newly explored ones, the surroundings of the players every three
 * minutes, and once, slowly, everything that was explored before the plugin was installed.
 */
public final class MapExporter implements Listener, AutoCloseable {
    private static final int START_TICKS = 10 * 20;
    private static final int COPIES_PER_TICK = 2;
    private static final int LOOK_AROUND_TICKS = 3 * 60 * 20;
    private static final int LOOK_AROUND_CHUNKS = 4;
    /** Between two old chunks loaded from disk: at most ten in a second. */
    private static final int OLD_CHUNK_TICKS = 2;
    private static final int OLD_CHUNKS_AGAIN_TICKS = 60 * 60 * 20;
    private static final int SAVE_TICKS = 60 * 20;
    /** A tick may take 50 ms. Above this the map waits. */
    private static final double BUSY_TICK_MS = 40;
    private static final int MAX_WAITING = 300;
    private static final int MAX_WANTED = 20_000;

    private final JavaPlugin plugin;
    private final BridgeHttp bridge;
    private final MapDimensions dimensions;
    private final ExecutorService worker = Executors.newSingleThreadExecutor(
        Thread.ofPlatform().name("MineOrt map").daemon().priority(Thread.MIN_PRIORITY).factory());
    private final SentChunks sent;
    private final ChunkSender sender;
    private final Path pauseFile;
    private volatile boolean paused;
    private volatile Backlog backlog;

    /** Chunks to copy; filled from any thread, emptied by the server thread into {@link #wanted}. */
    private final Queue<ChunkPos> found = new ConcurrentLinkedQueue<>();
    private final Set<ChunkPos> wanted = new LinkedHashSet<>();
    /** Chunks where a player has built since the last look around. */
    private final Set<ChunkPos> touched = new HashSet<>();

    public MapExporter(JavaPlugin plugin, BridgeHttp bridge, UUID serverId, MapDimensions dimensions) throws IOException {
        this.plugin = plugin;
        this.bridge = bridge;
        this.dimensions = dimensions;
        Path folder = Files.createDirectories(plugin.getDataPath().resolve("map"));
        // another server on the site knows nothing of what this one has
        this.sent = new SentChunks(folder.resolve(serverId.toString()));
        this.sender = new ChunkSender(bridge, sent, worker, plugin.getLogger());
        this.pauseFile = folder.resolve("paused");
        this.paused = Files.exists(pauseFile);
    }

    public void start() {
        plugin.getServer().getPluginManager().registerEvents(this, plugin);
        var scheduler = plugin.getServer().getScheduler();
        scheduler.runTaskTimer(plugin, this::copyWanted, START_TICKS, 1);
        scheduler.runTaskTimer(plugin, this::lookAround, START_TICKS, LOOK_AROUND_TICKS);
        scheduler.runTaskTimer(plugin, () -> work(sent::save), SAVE_TICKS, SAVE_TICKS);
        later(START_TICKS, this::send);
        later(START_TICKS, this::startBacklog);
        if (paused) plugin.getLogger().info("The export of the map is paused. /mineortmap resume continues it.");
    }

    // ---------------------------------------------------------------- threads

    private interface Task {
        void run() throws IOException;
    }

    private void work(Task task) {
        try {
            worker.execute(() -> {
                try {
                    task.run();
                } catch (IOException | RuntimeException error) {
                    plugin.getLogger().log(Level.WARNING, "The export of the map had to skip something", error);
                }
            });
        } catch (RejectedExecutionException stopping) {
            // the server is shutting down
        }
    }

    private void later(long ticks, Runnable task) {
        if (plugin.isEnabled()) plugin.getServer().getScheduler().runTaskLater(plugin, task, ticks);
    }

    private boolean busy() {
        return paused || sender.waiting() > MAX_WAITING
            || plugin.getServer().getAverageTickTime() > BUSY_TICK_MS;
    }

    private void send() {
        if (paused) {
            later(5 * 20, this::send);
            return;
        }
        work(() -> {
            Backlog running = backlog;
            sender.round(running == null ? null : running.current())
                .thenAccept(seconds -> later(seconds * 20L, this::send));
        });
    }

    // ---------------------------------------------------------------- changes in the loaded world

    private ChunkPos position(Chunk chunk) {
        String dim = dimensions.forWorld(chunk.getWorld());
        return dim == null ? null : new ChunkPos(dim, chunk.getX(), chunk.getZ());
    }

    @EventHandler(priority = EventPriority.MONITOR)
    public void onLoad(ChunkLoadEvent event) {
        ChunkPos chunk = position(event.getChunk());
        if (chunk == null) return;
        if (event.isNewChunk()) found.add(chunk);
        else work(() -> {
            int known = sent.get(chunk);
            if (known == SentChunks.UNKNOWN || known == SentChunks.UNFINISHED) found.add(chunk);
        });
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onPlace(BlockPlaceEvent event) {
        touch(event.getBlock());
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onBreak(BlockBreakEvent event) {
        touch(event.getBlock());
    }

    private void touch(Block block) {
        String dim = dimensions.forWorld(block.getWorld());
        if (dim != null) touched.add(new ChunkPos(dim, block.getX() >> 4, block.getZ() >> 4));
    }

    /** The last moment to copy what a player has built before everyone went away. */
    @EventHandler(priority = EventPriority.MONITOR)
    public void onUnload(ChunkUnloadEvent event) {
        ChunkPos chunk = position(event.getChunk());
        if (chunk != null && touched.remove(chunk)) copy(event.getChunk(), chunk);
    }

    private void lookAround() {
        found.addAll(touched);
        touched.clear();
        for (Player player : plugin.getServer().getOnlinePlayers()) {
            Location at = player.getLocation();
            String dim = dimensions.forWorld(at.getWorld());
            if (dim == null) continue;
            for (int dx = -LOOK_AROUND_CHUNKS; dx <= LOOK_AROUND_CHUNKS; dx++) {
                for (int dz = -LOOK_AROUND_CHUNKS; dz <= LOOK_AROUND_CHUNKS; dz++) {
                    found.add(new ChunkPos(dim, (at.getBlockX() >> 4) + dx, (at.getBlockZ() >> 4) + dz));
                }
            }
        }
    }

    private void copyWanted() {
        for (ChunkPos chunk; (chunk = found.poll()) != null; ) {
            // what does not fit is found again: by the next look around or among the old chunks
            if (wanted.size() < MAX_WANTED) wanted.add(chunk);
        }
        if (wanted.isEmpty() || busy()) return;
        int copies = 0;
        for (var next = wanted.iterator(); next.hasNext() && copies < COPIES_PER_TICK; ) {
            ChunkPos chunk = next.next();
            next.remove();
            World world = world(chunk.dim());
            if (world == null || !world.isChunkLoaded(chunk.x(), chunk.z())) continue;
            copy(world.getChunkAt(chunk.x(), chunk.z()), chunk);
            copies++;
        }
    }

    private World world(String dim) {
        for (World world : plugin.getServer().getWorlds()) if (dim.equals(dimensions.forWorld(world))) return world;
        return null;
    }

    private void copy(Chunk chunk, ChunkPos at) {
        World world = chunk.getWorld();
        ChunkSnapshot snapshot = chunk.getChunkSnapshot(true, false, false);
        boolean roofed = world.hasCeiling();
        int top = roofed ? world.getMinHeight() + world.getLogicalHeight() : world.getMaxHeight();
        var blocks = new Copy(snapshot, world.getMinHeight(), top, roofed);
        long version = bridge.now().toEpochMilli();
        work(() -> sender.offer(at, SurfaceScanner.scan(blocks), version));
    }

    private record Copy(ChunkSnapshot chunk, int minY, int maxY, boolean roofed) implements SurfaceScanner.Blocks {
        @Override
        public int highestBlock(int x, int z) {
            return chunk.getHighestBlockYAt(x, z);
        }

        @Override
        public int color(int x, int y, int z) {
            return chunk.getBlockData(x, y, z).getMapColor().asRGB();
        }
    }

    // ---------------------------------------------------------------- the world explored earlier

    private void startBacklog() {
        record Source(String dim, Path folder) {}
        List<Source> worlds = new ArrayList<>();
        for (World world : plugin.getServer().getWorlds()) {
            String dim = dimensions.forWorld(world);
            if (dim != null) worlds.add(new Source(dim, world.getWorldPath()));
        }
        work(() -> {
            List<Backlog.Region> regions = new ArrayList<>();
            for (Source world : worlds) {
                for (WorldFiles.Region file : WorldFiles.regions(world.folder())) {
                    regions.add(new Backlog.Region(world.dim(), file));
                }
            }
            backlog = new Backlog(regions, sent);
            nextOldChunk();
        });
    }

    private void nextOldChunk() throws IOException {
        ChunkPos chunk = backlog.next();
        // chunks that were unloaded too quickly are picked up by the next walk
        if (chunk == null) later(OLD_CHUNKS_AGAIN_TICKS, this::startBacklog);
        else later(OLD_CHUNK_TICKS, () -> loadOldChunk(chunk));
    }

    private void loadOldChunk(ChunkPos at) {
        if (busy()) {
            later(20, () -> loadOldChunk(at));
            return;
        }
        World world = world(at.dim());
        if (world == null) {
            work(this::nextOldChunk);
            return;
        }
        // false: a chunk the world has not finished is left alone, nothing is ever generated here
        world.getChunkAtAsync(at.x(), at.z(), false, chunk -> {
            if (chunk == null) work(() -> sent.set(at, SentChunks.UNFINISHED));
            else copy(chunk, at);
            work(this::nextOldChunk);
        });
    }

    // ---------------------------------------------------------------- control

    boolean paused() {
        return paused;
    }

    void pause(boolean value) throws IOException {
        if (value) Files.writeString(pauseFile, "");
        else Files.deleteIfExists(pauseFile);
        paused = value;
    }

    /** Sends the whole world again, for example after the site has lost its map. */
    void resend() {
        work(() -> {
            sent.clear();
            later(1, this::startBacklogUnlessWalking);
        });
    }

    private void startBacklogUnlessWalking() {
        Backlog running = backlog;
        if (running == null || running.current() == null) startBacklog();
        // a walk in progress reads the cleared list from its current region on; the hourly walk does the rest
    }

    record State(boolean paused, long sent, int waiting, int regionsDone, int regions, double tickMs) {}

    State state() {
        Backlog running = backlog;
        return new State(paused, sender.sent(), sender.waiting(),
            running == null ? 0 : running.regionsDone(), running == null ? 0 : running.regions(),
            plugin.getServer().getAverageTickTime());
    }

    @Override
    public void close() {
        // what was built but not sent yet is found again after the start
        Set<ChunkPos> unsent = new HashSet<>(touched);
        unsent.addAll(wanted);
        work(() -> {
            for (ChunkPos chunk : unsent) sent.set(chunk, SentChunks.UNKNOWN);
            sent.save();
        });
        worker.shutdown();
        try {
            if (!worker.awaitTermination(5, TimeUnit.SECONDS)) worker.shutdownNow();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        }
    }
}
