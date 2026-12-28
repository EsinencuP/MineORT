package org.mineort.bridge.map.export;

import java.io.IOException;
import java.util.BitSet;
import java.util.List;

/** Walks over the chunks that are on disk but have never been sent to the site. Used by one thread. */
final class Backlog {
    record Region(String dim, WorldFiles.Region file) {
        boolean holds(ChunkPos chunk) {
            return chunk.dim().equals(dim) && chunk.regionX() == file.x() && chunk.regionZ() == file.z();
        }
    }

    private final List<Region> regions;
    private final SentChunks sent;
    private int done;
    private BitSet missing = new BitSet();
    private int place;
    private volatile Region current;

    Backlog(List<Region> regions, SentChunks sent) {
        this.regions = regions;
        this.sent = sent;
    }

    /** The next chunk to load, null when the site has everything. */
    ChunkPos next() throws IOException {
        while (true) {
            place = missing.nextSetBit(place);
            if (place >= 0) {
                return ChunkPos.of(current.dim(), current.file().x(), current.file().z(), place++);
            }
            place = 0;
            missing = new BitSet();
            if (current != null) done++;
            if (done >= regions.size()) {
                current = null;
                return null;
            }
            current = regions.get(done);
            BitSet present = WorldFiles.chunks(current.file().file());
            for (int i = present.nextSetBit(0); i >= 0; i = present.nextSetBit(i + 1)) {
                ChunkPos chunk = ChunkPos.of(current.dim(), current.file().x(), current.file().z(), i);
                if (sent.get(chunk) == SentChunks.UNKNOWN) missing.set(i);
            }
        }
    }

    /** The region being walked, null before the start and after the end. */
    Region current() {
        return current;
    }

    int regionsDone() {
        return done;
    }

    int regions() {
        return regions.size();
    }
}
