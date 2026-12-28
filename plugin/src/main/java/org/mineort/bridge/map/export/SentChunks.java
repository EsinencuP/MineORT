package org.mineort.bridge.map.export;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.stream.Stream;
import java.util.zip.CRC32;

/**
 * Remembers what the site already has: one number for each chunk, 4 KB on disk for each region. An
 * unchanged chunk is not sent again, also after a restart, and the first export goes on from where it
 * stopped. Used by one thread.
 */
final class SentChunks {
    static final int UNKNOWN = 0;
    /** The chunk is on disk but the world has not finished generating it. */
    static final int UNFINISHED = 1;
    private static final int CHUNKS = 1024;
    private static final int OPEN_REGIONS = 64;
    private final Path folder;
    private final Map<String, Region> open = new LinkedHashMap<>(16, 0.75f, true);

    private static final class Region {
        final int[] marks = new int[CHUNKS];
        boolean changed;
    }

    SentChunks(Path folder) throws IOException {
        this.folder = Files.createDirectories(folder);
    }

    static int mark(byte[] raw) {
        CRC32 sum = new CRC32();
        sum.update(raw);
        int mark = (int) sum.getValue();
        return mark == UNKNOWN || mark == UNFINISHED ? 2 : mark;
    }

    int get(ChunkPos chunk) throws IOException {
        return region(chunk.dim(), chunk.regionX(), chunk.regionZ()).marks[chunk.inRegion()];
    }

    void set(ChunkPos chunk, int mark) throws IOException {
        Region region = region(chunk.dim(), chunk.regionX(), chunk.regionZ());
        if (region.marks[chunk.inRegion()] == mark) return;
        region.marks[chunk.inRegion()] = mark;
        region.changed = true;
    }

    private Region region(String dim, int x, int z) throws IOException {
        String name = dim + "." + x + "." + z + ".bin";
        Region region = open.get(name);
        if (region != null) return region;
        region = new Region();
        try {
            byte[] data = Files.readAllBytes(folder.resolve(name));
            // a damaged file only means that its chunks are sent once more
            if (data.length == CHUNKS * Integer.BYTES) ByteBuffer.wrap(data).asIntBuffer().get(region.marks);
        } catch (NoSuchFileException first) {
            // nothing of this region has been sent yet
        }
        if (open.size() >= OPEN_REGIONS) {
            var oldest = open.entrySet().iterator().next();
            write(oldest.getKey(), oldest.getValue());
            open.remove(oldest.getKey());
        }
        open.put(name, region);
        return region;
    }

    void save() throws IOException {
        for (var entry : open.entrySet()) write(entry.getKey(), entry.getValue());
    }

    private void write(String name, Region region) throws IOException {
        if (!region.changed) return;
        ByteBuffer data = ByteBuffer.allocate(CHUNKS * Integer.BYTES);
        data.asIntBuffer().put(region.marks);
        Path fresh = folder.resolve(name + ".new");
        Files.write(fresh, data.array());
        Files.move(fresh, folder.resolve(name), StandardCopyOption.REPLACE_EXISTING);
        region.changed = false;
    }

    /** Forgets everything, so the whole world is sent again. */
    void clear() throws IOException {
        open.clear();
        try (Stream<Path> files = Files.list(folder)) {
            for (Path file : files.filter(path -> path.getFileName().toString().endsWith(".bin")).toList()) {
                Files.delete(file);
            }
        }
    }
}
