package org.mineort.bridge.map.export;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.logging.Logger;
import java.util.zip.InflaterInputStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mineort.bridge.BridgeHttp;

final class MapExportTest {
    private static final int GRASS = 0x7FB238;
    private static final int STONE = 0x707070;
    @TempDir
    Path folder;

    /** A made-up chunk: solid ground up to a height, with single blocks put on top. */
    private static final class Fake implements SurfaceScanner.Blocks {
        final Map<List<Integer>, Integer> blocks = new HashMap<>();
        int ground = 63;
        boolean roofed;

        void put(int x, int y, int z, int color) {
            blocks.put(List.of(x, y, z), color);
        }

        @Override
        public int minY() {
            return -64;
        }

        @Override
        public int maxY() {
            return roofed ? 64 : 320;
        }

        @Override
        public boolean roofed() {
            return roofed;
        }

        @Override
        public int highestBlock(int x, int z) {
            return ground;
        }

        @Override
        public int color(int x, int y, int z) {
            Integer own = blocks.get(List.of(x, y, z));
            return own != null ? own : y <= ground ? (y == ground ? GRASS : STONE) : 0;
        }
    }

    private static int height(byte[] raw, int column) {
        return (raw[1 + column * 2] & 255 | (raw[2 + column * 2] & 255) << 8) - 64;
    }

    private static int depth(byte[] raw, int column) {
        return raw[1 + 512 + column] & 255;
    }

    private static int color(byte[] raw, int column) {
        int at = 1 + 768 + column * 4;
        return raw[at] & 255 | (raw[at + 1] & 255) << 8 | (raw[at + 2] & 255) << 16 | (raw[at + 3] & 255) << 24;
    }

    private static byte[] scan(int seed) {
        Fake chunk = new Fake();
        chunk.put(seed & 15, 64, seed >> 4 & 15, GRASS + seed);
        return SurfaceScanner.scan(chunk);
    }

    @Test
    void readsGroundPlantsWaterAndGlass() {
        Fake chunk = new Fake();
        chunk.put(1, 65, 0, 0x007C00); // the upper half of tall grass
        for (int y = 58; y <= 63; y++) chunk.put(2, y, 0, SurfaceScanner.WATER);
        chunk.put(3, 63, 0, 0); // glass over stone
        for (int y = -64; y <= 63; y++) chunk.put(4, y, 0, 0); // a hole through the world
        byte[] raw = SurfaceScanner.scan(chunk);
        assertEquals(63, height(raw, 0));
        assertEquals(0xFF000000 | GRASS, color(raw, 0));
        assertEquals(65, height(raw, 1));
        assertEquals(63, height(raw, 2));
        assertEquals(6, depth(raw, 2));
        assertEquals(62, height(raw, 3));
        assertEquals(0xFF000000 | STONE, color(raw, 3));
        assertEquals(0, color(raw, 4));
        assertEquals(0, depth(raw, 0));
    }

    @Test
    void looksUnderTheRoofOfTheNether() {
        Fake chunk = new Fake();
        chunk.roofed = true; // solid up to 63, the roof ends at 64
        for (int y = 31; y < 50; y++) chunk.put(0, y, 0, 0); // a cave with its floor at 30
        byte[] raw = SurfaceScanner.scan(chunk);
        assertEquals(30, height(raw, 0));
        assertEquals(0xFF000000 | STONE, color(raw, 0));
    }

    /** The same file is read by src/lib/map/chunk-codec.test.ts, so both sides agree on the layout. */
    @Test
    void writesTheLayoutTheSiteReads() throws IOException {
        Fake chunk = new Fake();
        chunk.put(1, 64, 0, 0x007C00);
        for (int y = 60; y <= 63; y++) chunk.put(0, y, 1, SurfaceScanner.WATER);
        String file;
        try (var in = Objects.requireNonNull(getClass().getResourceAsStream("/map-chunk.txt"))) {
            file = new String(in.readAllBytes(), StandardCharsets.US_ASCII).strip();
        }
        byte[] expected;
        try (var in = new InflaterInputStream(new java.io.ByteArrayInputStream(Base64.getDecoder().decode(file)))) {
            expected = in.readAllBytes();
        }
        assertArrayEquals(expected, SurfaceScanner.scan(chunk),
            Base64.getEncoder().encodeToString(SurfaceScanner.compress(SurfaceScanner.scan(chunk))));
    }

    @Test
    void remembersSentChunksAfterARestart() throws IOException {
        ChunkPos west = new ChunkPos("nether", -1, -33);
        SentChunks first = new SentChunks(folder);
        first.set(west, 77);
        for (int x = 0; x < 100; x++) first.set(new ChunkPos("overworld", x * 32, 0), x + 5); // more than stay open
        first.save();
        SentChunks second = new SentChunks(folder);
        assertEquals(77, second.get(west));
        assertEquals(5, second.get(new ChunkPos("overworld", 0, 0)));
        assertEquals(104, second.get(new ChunkPos("overworld", 99 * 32, 0)));
        assertEquals(SentChunks.UNKNOWN, second.get(new ChunkPos("overworld", 1, 0)));
        second.clear();
        assertEquals(SentChunks.UNKNOWN, second.get(west));
    }

    private void region(Path world, int x, int z, int... chunks) throws IOException {
        ByteBuffer list = ByteBuffer.allocate(8192);
        for (int chunk : chunks) list.putInt(chunk * 4, 0x201);
        Files.createDirectories(world);
        Files.write(world.resolve("r." + x + "." + z + ".mca"), list.array());
    }

    @Test
    void walksOnlyOverChunksTheSiteDoesNotHave() throws IOException {
        Path world = folder.resolve("world");
        region(world.resolve("region"), 3, 0, 0, 1023);
        region(world.resolve("region"), -1, 0, 33);
        Files.write(world.resolve("region/r.9.9.mca"), new byte[0]); // the server has only just created it
        SentChunks sent = new SentChunks(folder.resolve("sent"));
        sent.set(new ChunkPos("overworld", 96, 0), 9);
        List<Backlog.Region> regions = WorldFiles.regions(world).stream()
            .map(file -> new Backlog.Region("overworld", file)).toList();
        Backlog backlog = new Backlog(regions, sent);
        assertEquals(new ChunkPos("overworld", -31, 1), backlog.next(), "the middle of the world comes first");
        assertTrue(backlog.current().holds(new ChunkPos("overworld", -1, 0)));
        assertEquals(new ChunkPos("overworld", 127, 31), backlog.next());
        assertNull(backlog.next());
        assertEquals(3, backlog.regionsDone());

        region(folder.resolve("old_nether/DIM-1/region"), 0, 0, 5);
        assertEquals(1, WorldFiles.regions(folder.resolve("old_nether")).size());
        assertTrue(WorldFiles.regions(folder.resolve("nothing")).isEmpty());
    }

    @Test
    void sendsEachPictureOnceAndRepeatsAfterAFailure() throws Exception {
        List<JsonObject> batches = new CopyOnWriteArrayList<>();
        int[] status = {500};
        HttpServer site = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        site.createContext("/", exchange -> {
            try (exchange) {
                batches.add(JsonParser.parseString(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8)).getAsJsonObject());
                byte[] reply = "{\"results\":[]}".getBytes(StandardCharsets.UTF_8);
                exchange.sendResponseHeaders(status[0], reply.length);
                exchange.getResponseBody().write(reply);
            }
        });
        site.start();
        try (BridgeHttp bridge = new BridgeHttp(URI.create("http://127.0.0.1:" + site.getAddress().getPort()), "key", "secret", "test")) {
            SentChunks sent = new SentChunks(folder);
            ChunkSender sender = new ChunkSender(bridge, sent, Runnable::run, Logger.getAnonymousLogger());
            List<ChunkPos> chunks = new ArrayList<>();
            for (int i = 0; i < 60; i++) {
                chunks.add(new ChunkPos("overworld", i & 31, i >> 5));
                sender.offer(chunks.get(i), scan(i), 1, false);
            }
            Backlog.Region region = new Backlog.Region("overworld", new WorldFiles.Region(folder, 0, 0));
            assertEquals(5, sender.round(region::holds).join(), "the site is away: wait");
            assertEquals(60, sender.waiting());

            status[0] = 200;
            sender.offer(chunks.get(3), scan(200), 2, false); // built upon while waiting
            assertEquals(1, sender.round(region::holds).join());
            assertEquals(2, sender.round(chunk -> false).join());
            assertEquals(0, sender.waiting());
            assertEquals(ChunkSender.BATCH, batches.get(1).getAsJsonArray("chunks").size());
            assertTrue(batches.get(1).get("more").getAsBoolean());
            assertFalse(batches.get(2).get("more").getAsBoolean());
            JsonObject fourth = batches.get(1).getAsJsonArray("chunks").get(3).getAsJsonObject();
            assertEquals(2, fourth.get("version").getAsInt());

            sender.offer(chunks.get(0), scan(0), 3, false);
            assertEquals(0, sender.waiting(), "the site has this picture already");
            sender.offer(chunks.get(0), scan(0), 3, true);
            assertEquals(1, sender.waiting(), "but the owner wants it drawn again");
            assertEquals(2, sender.round(chunk -> false).join());
            Fake empty = new Fake();
            empty.ground = -65;
            sender.offer(new ChunkPos("end", 500, 500), SurfaceScanner.scan(empty), 4, false);
            assertEquals(0, sender.waiting(), "the void is not sent");
            sender.offer(chunks.get(0), SurfaceScanner.scan(empty), 5, false);
            assertEquals(1, sender.waiting(), "but a place that has become empty is");
            assertEquals(SentChunks.UNKNOWN, sent.get(chunks.get(0)), "a restart now would find it again");
        } finally {
            site.stop(0);
        }
    }

    @Test
    void tellsTheOwnerHowFarItIs() {
        assertEquals("Карта: отправляется, исследованный мир: регион 3 из 10. С запуска отправлено чанков: 120, в очереди: 7. Тик сервера: 12.3 мс.",
            MapCommand.describe(new MapExporter.State(false, 120, 7, 2, 10, 12.34, -1)));
        assertTrue(MapCommand.describe(new MapExporter.State(true, 0, 0, 10, 10, 1, 40))
            .startsWith("Карта: на паузе, исследованный мир на сайте, перерисовка: 40%"));
    }

    @Test
    void sendsAgainWhatWasOnItsWayWhenTheMapWasCleared() throws Exception {
        var arrived = new java.util.concurrent.CountDownLatch(1);
        var release = new java.util.concurrent.CountDownLatch(1);
        HttpServer site = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        site.createContext("/", exchange -> {
            exchange.getRequestBody().readAllBytes();
            arrived.countDown();
            try {
                release.await();
            } catch (InterruptedException stopped) {
                Thread.currentThread().interrupt();
            }
            byte[] body = "{\"results\":[]}".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        site.start();
        URI address = URI.create("http://127.0.0.1:" + site.getAddress().getPort());
        try (BridgeHttp bridge = new BridgeHttp(address, "key", "secret", "test")) {
            SentChunks sent = new SentChunks(folder.resolve("cleared"));
            var sender = new ChunkSender(bridge, sent, Runnable::run, Logger.getAnonymousLogger());
            ChunkPos chunk = new ChunkPos("overworld", 1, 2);
            sender.offer(chunk, scan(0), 1, false);
            var round = sender.round(at -> false);
            arrived.await();
            sender.forget();
            sent.clear();
            release.countDown();
            round.join();
            assertEquals(SentChunks.UNKNOWN, sent.get(chunk));
            assertEquals(0, sender.waiting());
        } finally {
            release.countDown();
            site.stop(0);
        }
    }

    @Test
    void saysWhatWasCleared() {
        assertEquals("Меток и названий убрано: 13.", MapExporter.cleared(false, 13, false));
        assertTrue(MapExporter.cleared(true, 0, false).contains("рисуется заново"));
        assertTrue(MapExporter.cleared(true, 0, true).contains("/mineortmap resume"));
    }

    @Test
    void drawsASquareAgainRegionAfterRegion() {
        var job = new Redraw("overworld", 0, 5, 10);
        List<ChunkPos> read = new ArrayList<>();
        int unfinished = 0;
        for (ChunkPos chunk; (chunk = job.next()) != null; ) {
            read.add(chunk);
            if (job.holds(chunk)) unfinished++;
            job.done(chunk.x() != 3);
        }
        assertTrue(job.finished());
        assertEquals(21 * 21, new java.util.HashSet<>(read).size());
        assertTrue(read.stream().allMatch(chunk -> Math.abs(chunk.x()) <= 10 && Math.abs(chunk.z() - 5) <= 10));
        List<String> regions = read.stream().map(chunk -> chunk.regionX() + "," + chunk.regionZ()).distinct().toList();
        assertEquals(4, regions.size());
        assertEquals("0,0", regions.get(0).replace("-1", "0"), "the closest first");
        // only the last chunk of a region lets the site draw it
        assertEquals(read.size() - regions.size(), unfinished);
        assertEquals(21, job.missing());
        assertEquals(100, job.percent());
    }

    @Test
    void readsOnlyAFewChunksAtOnce() {
        var job = new Redraw("nether", 0, 0, 5);
        int taken = 0;
        while (job.next() != null) taken++;
        assertEquals(16, taken);
        assertFalse(job.finished());
        job.done(true);
        assertTrue(job.next() != null);
    }

    @Test
    void understandsWhatToDrawAgain() {
        assertEquals(new MapCommand.Area(10, null, null, null), MapCommand.Area.read(new String[] {"render", "10"}));
        assertEquals(new MapCommand.Area(4, -100, 200, "nether"),
            MapCommand.Area.read(new String[] {"render", "4", "-100", "200", "Nether"}));
        for (String wrong : List.of("render", "render far", "render -1", "render 65", "render 4 100", "render 4 1 2 moon")) {
            assertEquals(null, MapCommand.Area.read(wrong.split(" ")), wrong);
        }
    }
}
