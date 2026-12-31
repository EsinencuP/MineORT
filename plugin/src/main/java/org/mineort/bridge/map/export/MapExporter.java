package org.mineort.bridge.map.export;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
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
import java.util.function.Consumer;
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
    private static final int REDRAW_NEWS_TICKS = 15 * 20;
    static final String CLEAR = "/api/bridge/v1/map/clear";
    private static final Duration CLEAR_TIMEOUT = Duration.ofSeconds(30);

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

    /** What an administrator has asked to draw again, and who wants to hear about it. */
    private volatile Redraw redraw;
    private Consumer<String> redrawNews;
    private int redrawTicks;
    private volatile boolean redrawScanned;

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
        scheduler.runTaskTimer(plugin, this::readRedraw, START_TICKS, 1);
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
            Backlog.Region region = backlog == null ? null : backlog.current();
            Redraw asked = redraw;
            sender.round(chunk -> (region != null && region.holds(chunk)) || (asked != null && asked.holds(chunk)))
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
        if (chunk != null && touched.remove(chunk)) copy(event.getChunk(), chunk, false);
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
            copy(world.getChunkAt(chunk.x(), chunk.z()), chunk, false);
            copies++;
        }
    }

    World world(String dim) {
        for (World world : plugin.getServer().getWorlds()) if (dim.equals(dimensions.forWorld(world))) return world;
        return null;
    }

    private void copy(Chunk chunk, ChunkPos at, boolean again) {
        World world = chunk.getWorld();
        ChunkSnapshot snapshot = chunk.getChunkSnapshot(true, false, false);
        boolean roofed = world.hasCeiling();
        int top = roofed ? world.getMinHeight() + world.getLogicalHeight() : world.getMaxHeight();
        var blocks = new Copy(snapshot, world.getMinHeight(), top, roofed);
        long version = bridge.now().toEpochMilli();
        work(() -> sender.offer(at, SurfaceScanner.scan(blocks), version, again));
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
        walk(false);
    }

    /** @param afresh begin again even when a walk is in progress */
    private void walk(boolean afresh) {
        record Source(String dim, Path folder) {}
        List<Source> worlds = new ArrayList<>();
        for (World world : plugin.getServer().getWorlds()) {
            String dim = dimensions.forWorld(world);
            if (dim != null) worlds.add(new Source(dim, world.getWorldPath()));
        }
        work(() -> {
            boolean walking = backlog != null && backlog.current() != null;
            if (walking && !afresh) return;
            List<Backlog.Region> regions = new ArrayList<>();
            for (Source world : worlds) {
                for (WorldFiles.Region file : WorldFiles.regions(world.folder())) {
                    regions.add(new Backlog.Region(world.dim(), file));
                }
            }
            backlog = new Backlog(regions, sent);
            // a walk in progress goes on along the new list by itself
            if (!walking) nextOldChunk();
        });
    }

    private void nextOldChunk() throws IOException {
        ChunkPos chunk = backlog.next();
        // chunks that were unloaded too quickly are picked up by the next walk
        if (chunk == null) later(OLD_CHUNKS_AGAIN_TICKS, this::startBacklog);
        else later(OLD_CHUNK_TICKS, () -> loadOldChunk(chunk));
    }

    private void loadOldChunk(ChunkPos at) {
        if (busy() || redraw != null) {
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
            else copy(chunk, at, false);
            work(this::nextOldChunk);
        });
    }

    // ---------------------------------------------------------------- a part of the map drawn again

    /**
     * Reads the chunks around a place and sends them even when the site should already have them.
     * @param news gets a line now and then, and the last one at the end
     * @return null when it has started, otherwise why it has not
     */
    String redraw(World world, int x, int z, int radius, Consumer<String> news) {
        String dim = dimensions.forWorld(world);
        if (dim == null) return "Этого мира нет на карте.";
        if (paused) return "Карта на паузе. Сначала /mineortmap resume";
        if (redraw != null) return "Карта уже перерисовывается. Остановить: /mineortmap cancel";
        redrawNews = news;
        redrawTicks = 0;
        redrawScanned = false;
        redraw = new Redraw(dim, x, z, radius);
        return null;
    }

    /** False when nothing was being drawn. What has been read already still goes to the site. */
    boolean cancelRedraw() {
        boolean running = redraw != null;
        redraw = null;
        return running;
    }

    private void readRedraw() {
        Redraw job = redraw;
        if (job == null) return;
        if (job.finished()) {
            if (redrawTicks >= 0) {
                redrawTicks = -1;
                work(() -> redrawScanned = true); // after the pictures that are still being made
            } else if (redrawScanned && sender.waiting() == 0) {
                redraw = null;
                redrawNews.accept("Карта перерисована. Чанков: " + job.read()
                    + (job.missing() == 0 ? "." : ", ещё не исследовано: " + job.missing() + "."));
            }
            return;
        }
        if (++redrawTicks % REDRAW_NEWS_TICKS == 0) redrawNews.accept(describe(job));
        if (busy()) return;
        World world = world(job.dim());
        for (int i = 0; i < COPIES_PER_TICK; i++) {
            ChunkPos at = world == null ? null : job.next();
            if (at == null) return;
            // false: nothing is ever generated here
            world.getChunkAtAsync(at.x(), at.z(), false, chunk -> {
                job.done(chunk != null);
                if (chunk != null && redraw == job) copy(chunk, at, true);
            });
        }
    }

    private String describe(Redraw job) {
        return "Карта перерисовывается: " + job.percent() + "%"
            + (paused ? ", на паузе" : "") + ". Ждут отправки на сайт: " + sender.waiting() + ".";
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
            later(1, () -> walk(true));
        });
    }

    private record Clear(boolean drawing, String player_uuid) {}

    /**
     * Empties the map of the site: every marker and name, and with {@code drawing} the drawn world too,
     * which is then sent again.
     * @param player who has asked, null for the console
     */
    void clear(boolean drawing, UUID player, Consumer<String> news) {
        var question = new Clear(drawing, player == null ? null : player.toString());
        bridge.post(CLEAR, question, true, CLEAR_TIMEOUT).whenComplete((reply, failure) -> {
            boolean done = failure == null && reply.status() == 200;
            if (done && drawing) {
                redraw = null;
                work(() -> {
                    sender.forget();
                    sent.clear();
                    later(1, () -> {
                        lookAround();
                        walk(true);
                    });
                });
            }
            String text = done ? cleared(drawing, reply.integer("markers", 0), paused)
                : failure == null && reply.status() == 404 ? "Сайт ещё не умеет очищать карту. Сначала обновите сайт."
                : "Сайт не ответил. Попробуйте ещё раз.";
            later(1, () -> news.accept(text));
        });
    }

    static String cleared(boolean drawing, long markers, boolean paused) {
        String icons = "Меток и названий убрано: " + markers + ".";
        if (!drawing) return icons;
        return "Карта очищена. " + icons + (paused
            ? " Карта на паузе, рисовать заново она начнёт после /mineortmap resume"
            : " Мир рисуется заново, ход работы: /mineortmap status");
    }

    /** @param redraw percent of the part that is being drawn again, or -1 */
    record State(boolean paused, long sent, int waiting, int regionsDone, int regions, double tickMs, int redraw) {}

    /** One line for the administrator. */
    public String describe() {
        return MapCommand.describe(state());
    }

    State state() {
        Backlog running = backlog;
        Redraw job = redraw;
        return new State(paused, sender.sent(), sender.waiting(),
            running == null ? 0 : running.regionsDone(), running == null ? 0 : running.regions(),
            plugin.getServer().getAverageTickTime(), job == null ? -1 : job.percent());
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
