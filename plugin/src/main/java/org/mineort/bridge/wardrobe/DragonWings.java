package org.mineort.bridge.wardrobe;

import java.util.ArrayList;
import java.util.List;
import org.bukkit.Material;
import org.mineort.bridge.wardrobe.Things.Box;
import org.mineort.bridge.wardrobe.Things.Shape;

/**
 * The wings of the dragon: black feathers with a glowing edge on a bent bone.
 * A line is {x, y from, x, y to, width} in blocks from the shoulder: x away from the player, y up.
 */
final class DragonWings {
    /** Long feathers from the hand to the elbow. */
    private static final float[][] LONG = {
        {1.02f, 0.29f, 1.58f, 0.22f, 0.13f},
        {1.00f, 0.26f, 1.90f, -0.02f, 0.17f},
        {0.94f, 0.23f, 1.76f, -0.30f, 0.19f},
        {0.86f, 0.21f, 1.50f, -0.55f, 0.20f},
        {0.76f, 0.17f, 1.22f, -0.72f, 0.20f},
        {0.64f, 0.11f, 0.92f, -0.76f, 0.19f},
        {0.52f, 0.05f, 0.64f, -0.70f, 0.18f}};
    /** Short ones from the elbow to the back. */
    private static final float[][] SHORT = {
        {0.42f, 0.02f, 0.45f, -0.55f, 0.17f},
        {0.28f, 0.00f, 0.27f, -0.42f, 0.16f},
        {0.14f, 0.00f, 0.11f, -0.34f, 0.15f}};
    private static final float[][] BONE = {
        {-0.05f, 0, 0.44f, 0.02f, 0.15f},
        {0.38f, 0, 0.88f, 0.26f, 0.15f},
        {0.80f, 0.24f, 1.32f, 0.40f, 0.11f}};
    private static final float[][] LINES = {
        {0.12f, -0.04f, 0.38f, -0.03f, 0.03f},
        {0.42f, 0.05f, 0.62f, 0.16f, 0.03f},
        {0.66f, 0.14f, 0.84f, 0.24f, 0.03f},
        {0.98f, 0.28f, 1.31f, 0.38f, 0.03f}};
    private static final Material GLOW = Material.MAGENTA_WOOL;
    private static final float LAYER = 0.011f;

    private DragonWings() {}

    /** The left wing, then the right one, which repeats it, then the plate between them. */
    static List<Shape> shapes() {
        List<Shape> parts = new ArrayList<>();
        for (int side : new int[] {1, -1}) {
            for (int i = 0; i < LONG.length; i++) {
                float z = -LAYER * i;
                Material black = i % 2 == 0 ? Material.OBSIDIAN : Material.BLACK_CONCRETE;
                parts.add(along(black, LONG[i], 0, 0.64f, 0, 1, z, 0.03f, side));
                parts.add(along(black, LONG[i], 0.56f, 0.84f, -0.14f, 0.64f, z, 0.032f, side));
                parts.add(point(black, LONG[i], 0.84f, 0.64f, -0.14f, z, 0.032f, side));
                parts.add(along(GLOW, LONG[i], 0.36f, 0.94f, 0.2f, 0.5f, z, 0.026f, side));
                parts.add(point(GLOW, LONG[i], 0.94f, 0.5f, 0.2f, z, 0.026f, side));
            }
            for (int i = 0; i < SHORT.length; i++) {
                float z = -LAYER * i;
                parts.add(along(i % 2 == 0 ? Material.OBSIDIAN : Material.BLACK_CONCRETE, SHORT[i], 0, 0.86f, 0, 1, z, 0.03f, side));
                parts.add(point(Material.OBSIDIAN, SHORT[i], 0.86f, 1, 0, z, 0.028f, side));
            }
            for (int i = 0; i < BONE.length; i++) {
                parts.add(along(Material.BLACK_CONCRETE, BONE[i], 0, 1, 0, 1, -0.03f, 0.13f - LAYER * i, side));
            }
            for (float[] line : LINES) parts.add(along(GLOW, line, 0, 1, 0, 1, -0.03f, 0.14f, side));
        }
        parts.add(Things.box(Material.OBSIDIAN, 0, 1.27f, -0.2f, 0.44f, 0.34f, 0.13f));
        parts.add(Things.box(Material.CRYING_OBSIDIAN, 0, 1.06f, -0.19f, 0.32f, 0.14f, 0.11f));
        return List.copyOf(parts);
    }

    /** A piece of a line: from and to are shares of its length, off (to the lower edge) and wide of its width. */
    private static Box along(Material block, float[] line, float from, float to, float off, float wide,
                             float z, float depth, int side) {
        return piece(block, line, (from + to) / 2, off, length(line) * (to - from), line[4] * wide, z, depth, side, 0);
    }

    /** A square on its corner ends a feather in a point; `wide` is a share of the width of the feather. */
    private static Box point(Material block, float[] line, float at, float wide, float off, float z, float depth, int side) {
        float edge = line[4] * wide / (float) Math.sqrt(2);
        return piece(block, line, at, off, edge, edge, z, depth, side, 45);
    }

    private static Box piece(Material block, float[] line, float at, float off, float w, float h,
                             float z, float depth, int side, float turned) {
        float dx = line[2] - line[0];
        float dy = line[3] - line[1];
        float down = off * line[4] / length(line);
        return new Box(block, line[0] + dx * at + dy * down, line[1] + dy * at - dx * down, z, w, h, depth, side,
            (float) Math.toDegrees(Math.atan2(dy, dx)) + turned, block == GLOW);
    }

    private static float length(float[] line) {
        return (float) Math.hypot(line[2] - line[0], line[3] - line[1]);
    }
}
