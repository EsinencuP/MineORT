package org.mineort.bridge.map.export;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Queue;

/**
 * A square of chunks that somebody asked to draw again: region after region, because the site draws a
 * region as a whole, the closest one first. Everything except {@link #holds} belongs to the server thread.
 */
final class Redraw {
    /** 129 by 129 chunks, about 2 by 2 kilometres. */
    static final int MAX_RADIUS = 64;
    private static final int AT_ONCE = 16;

    private final String dim;
    private final Queue<ChunkPos> left;
    private final int total;
    private int reading;
    private int read;
    private int missing;
    private volatile ChunkPos upcoming;

    Redraw(String dim, int x, int z, int radius) {
        this.dim = dim;
        List<ChunkPos> square = new ArrayList<>();
        for (int cz = z - radius; cz <= z + radius; cz++) {
            for (int cx = x - radius; cx <= x + radius; cx++) square.add(new ChunkPos(dim, cx, cz));
        }
        square.sort(Comparator.<ChunkPos>comparingLong(chunk -> away(chunk, x, z))
            .thenComparingInt(ChunkPos::regionX).thenComparingInt(ChunkPos::regionZ)
            .thenComparingInt(ChunkPos::inRegion));
        left = new ArrayDeque<>(square);
        total = square.size();
        upcoming = left.peek();
    }

    /** From the middle of the square to the middle of the region of the chunk. */
    private static long away(ChunkPos chunk, int x, int z) {
        long dx = (chunk.regionX() * 32L + 16) - x;
        long dz = (chunk.regionZ() * 32L + 16) - z;
        return dx * dx + dz * dz;
    }

    /** The next chunk to read, or null when it is not the time or nothing is left. */
    ChunkPos next() {
        if (reading >= AT_ONCE || left.isEmpty()) return null;
        ChunkPos chunk = left.poll();
        upcoming = left.peek();
        reading++;
        return chunk;
    }

    /** @param exists false when nobody has been there yet: nothing is generated for the map */
    void done(boolean exists) {
        reading--;
        if (exists) read++;
        else missing++;
    }

    /** True while the rest of the region of this chunk is still to be read, so it need not be drawn yet. */
    boolean holds(ChunkPos chunk) {
        ChunkPos next = upcoming;
        return next != null && next.dim().equals(chunk.dim())
            && next.regionX() == chunk.regionX() && next.regionZ() == chunk.regionZ();
    }

    boolean finished() {
        return left.isEmpty() && reading == 0;
    }

    String dim() {
        return dim;
    }

    int read() {
        return read;
    }

    int missing() {
        return missing;
    }

    int percent() {
        return (read + missing) * 100 / total;
    }
}
