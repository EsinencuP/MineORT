package org.mineort.bridge.map.export;

/** A chunk of one dimension of the map. */
record ChunkPos(String dim, int x, int z) {
    static final int REGION_CHUNKS = 32;

    /** Place of the chunk in the lists of its region, 0 to 1023. */
    int inRegion() {
        return (z & 31) * REGION_CHUNKS + (x & 31);
    }

    int regionX() {
        return x >> 5;
    }

    int regionZ() {
        return z >> 5;
    }

    static ChunkPos of(String dim, int regionX, int regionZ, int inRegion) {
        return new ChunkPos(dim, (regionX << 5) + (inRegion & 31), (regionZ << 5) + (inRegion >> 5));
    }
}
