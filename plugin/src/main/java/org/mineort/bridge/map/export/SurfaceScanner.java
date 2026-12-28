package org.mineort.bridge.map.export;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.zip.Deflater;
import java.util.zip.DeflaterOutputStream;

/**
 * Reads what a map shows of a chunk: for each of the 256 columns the height of the surface, the depth
 * of the water and the vanilla map colour. The layout is described in src/lib/map/chunk-codec.ts.
 */
final class SurfaceScanner {
    static final int CODEC = 2;
    private static final int COLUMNS = 256;
    private static final int RAW_BYTES = 1 + COLUMNS * 7;
    private static final int HEIGHT_OFFSET = 64;
    private static final int OPAQUE = 0xFF000000;
    /** Blocks that do not stop movement (grass, flowers, sugar cane) stand above the reported height. */
    private static final int PLANTS_ABOVE = 4;
    /** The vanilla colour of water; seagrass and kelp have it too. */
    static final int WATER = 0x4040FF;

    /** The blocks of a chunk copy. */
    interface Blocks {
        int minY();

        /** The first height above the world, or above the caves under a roof of bedrock. */
        int maxY();

        /** Whether the world has a roof, as the Nether does. */
        boolean roofed();

        int highestBlock(int x, int z);

        /** Vanilla map colour 0xRRGGBB, 0 for air, glass and other blocks a map does not show. */
        int color(int x, int y, int z);
    }

    private SurfaceScanner() {}

    static byte[] scan(Blocks blocks) {
        ByteBuffer raw = ByteBuffer.allocate(RAW_BYTES).order(ByteOrder.LITTLE_ENDIAN);
        raw.put(0, (byte) CODEC);
        for (int i = 0; i < COLUMNS; i++) {
            int x = i & 15;
            int z = i >> 4;
            int y = top(blocks, x, z);
            int color = 0;
            while (y >= blocks.minY() && (color = blocks.color(x, y, z)) == 0) y--;
            int depth = 0;
            if (color == WATER) {
                while (depth < 255 && y - depth >= blocks.minY() && blocks.color(x, y - depth, z) == WATER) depth++;
            }
            raw.putShort(1 + i * 2, (short) (Math.max(y, blocks.minY()) + HEIGHT_OFFSET));
            raw.put(1 + COLUMNS * 2 + i, (byte) depth);
            raw.putInt(1 + COLUMNS * 3 + i * 4, color == 0 ? 0 : color | OPAQUE);
        }
        return raw.array();
    }

    private static int top(Blocks blocks, int x, int z) {
        if (!blocks.roofed()) {
            return Math.min(blocks.maxY() - 1, blocks.highestBlock(x, z) + PLANTS_ABOVE);
        }
        // under a roof: the ground of the highest cave
        int y = blocks.maxY() - 1;
        while (y > blocks.minY() && blocks.color(x, y, z) != 0) y--;
        return y;
    }

    /** Nothing to draw in any column, as in the void of the End. */
    static boolean empty(byte[] raw) {
        for (int i = 1 + COLUMNS * 3; i < raw.length; i++) if (raw[i] != 0) return false;
        return true;
    }

    static byte[] compress(byte[] raw) {
        ByteArrayOutputStream packed = new ByteArrayOutputStream(256);
        Deflater deflater = new Deflater(Deflater.BEST_COMPRESSION);
        try (DeflaterOutputStream out = new DeflaterOutputStream(packed, deflater)) {
            out.write(raw);
        } catch (IOException impossible) {
            throw new UncheckedIOException(impossible);
        } finally {
            deflater.end();
        }
        return packed.toByteArray();
    }
}
