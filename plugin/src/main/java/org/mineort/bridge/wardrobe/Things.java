package org.mineort.bridge.wardrobe;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.bukkit.Material;
import org.bukkit.entity.EntityType;
import org.joml.Matrix4f;

/**
 * Things to wear, built from ordinary blocks and items, so the players need no resource pack.
 * The codes are the heavy achievements of the site (src/lib/community/achievements.ts).
 * Sizes are in blocks: x to the left of the player, y up, z forward; from the feet, for the head from the neck.
 */
final class Things {
    enum Place { BACK, SHOULDER, ARM, HEAD, AROUND, TRAIL }

    sealed interface Shape permits Box, Item, Pet {}

    /** A cuboid of one block. A side of 1 or -1 makes it a part of the left or the right wing. */
    record Box(Material block, float x, float y, float z, float w, float h, float d, int side) implements Shape {
        /** Puts the unit cube where it belongs. `open` is the angle of the wings in degrees. */
        Matrix4f matrix(float open) {
            Matrix4f m = new Matrix4f();
            if (side != 0) {
                m.translate(side * HINGE_X, HINGE_Y, HINGE_Z).rotateY((float) Math.toRadians(side * open));
            }
            return m.translate(side == 0 ? x : side * x, y, z).scale(w, h, d).translate(-0.5f, -0.5f, -0.5f);
        }
    }

    /** An item. Items around the player start at different angles. */
    record Item(Material item, float x, float y, float z, float size, float angle) implements Shape {
        Matrix4f matrix() {
            return new Matrix4f().translate(x, y, z).scale(size);
        }

        /** On the circle around the player, turned along the way. */
        Matrix4f orbit(float turned) {
            float at = (float) Math.toRadians(angle + turned);
            return new Matrix4f().rotateY(at).translate(ORBIT, y, 0).rotateY((float) Math.toRadians(90)).scale(size);
        }
    }

    /** A small animal that sits still. */
    record Pet(EntityType type, float x, float y, float z, double scale) implements Shape {}

    record Thing(Place place, List<Shape> shapes) {}

    private static final float HINGE_X = 0.08f;
    private static final float HINGE_Y = 1.25f;
    private static final float HINGE_Z = -0.2f;
    private static final float ORBIT = 0.95f;

    static final Map<String, Thing> ALL = Map.ofEntries(
        Map.entry("feat_dragon", new Thing(Place.BACK, wings())),
        Map.entry("feat_raid", new Thing(Place.BACK, List.of(
            box(Material.SPRUCE_PLANKS, 0, 1.45f, -0.24f, 0.06f, 1.9f, 0.06f),
            box(Material.SPRUCE_PLANKS, 0, 2.38f, -0.26f, 0.84f, 0.05f, 0.05f),
            box(Material.GREEN_WOOL, 0, 1.85f, -0.3f, 0.76f, 1.02f, 0.03f),
            box(Material.WHITE_WOOL, 0, 1.98f, -0.31f, 0.34f, 0.3f, 0.04f),
            box(Material.YELLOW_WOOL, 0, 1.6f, -0.31f, 0.44f, 0.07f, 0.04f)))),
        Map.entry("feat_miner", new Thing(Place.BACK, List.of(
            new Item(Material.NETHERITE_PICKAXE, 0, 1.15f, -0.24f, 1f, 0)))),
        Map.entry("feat_bee", new Thing(Place.SHOULDER, List.of(
            new Pet(EntityType.BEE, 0.36f, 1.42f, 0, 0.45)))),
        Map.entry("feat_farm", new Thing(Place.SHOULDER, List.of(
            new Pet(EntityType.CHICKEN, 0.36f, 1.4f, 0, 0.4)))),
        Map.entry("feat_diamond", new Thing(Place.ARM, glove(Material.DIAMOND_BLOCK, Material.PRISMARINE_BRICKS))),
        Map.entry("feat_midas", new Thing(Place.ARM, glove(Material.GOLD_BLOCK, Material.RAW_GOLD_BLOCK))),
        Map.entry("feat_debris", new Thing(Place.HEAD, List.of(
            box(Material.NETHERITE_BLOCK, 0, 0.44f, 0, 0.55f, 0.12f, 0.55f),
            box(Material.GOLD_BLOCK, 0.24f, 0.56f, 0.24f, 0.07f, 0.14f, 0.07f),
            box(Material.GOLD_BLOCK, -0.24f, 0.56f, 0.24f, 0.07f, 0.14f, 0.07f),
            box(Material.GOLD_BLOCK, 0.24f, 0.56f, -0.24f, 0.07f, 0.14f, 0.07f),
            box(Material.GOLD_BLOCK, -0.24f, 0.56f, -0.24f, 0.07f, 0.14f, 0.07f),
            box(Material.REDSTONE_BLOCK, 0, 0.46f, 0.28f, 0.08f, 0.08f, 0.03f)))),
        Map.entry("feat_warden", new Thing(Place.HEAD, List.of(
            box(Material.SCULK, 0.31f, 0.4f, 0, 0.18f, 0.09f, 0.09f),
            box(Material.SCULK, -0.31f, 0.4f, 0, 0.18f, 0.09f, 0.09f),
            box(Material.WARPED_WART_BLOCK, 0.4f, 0.55f, 0, 0.08f, 0.28f, 0.08f),
            box(Material.WARPED_WART_BLOCK, -0.4f, 0.55f, 0, 0.08f, 0.28f, 0.08f),
            box(Material.SEA_LANTERN, 0.45f, 0.74f, 0, 0.06f, 0.16f, 0.06f),
            box(Material.SEA_LANTERN, -0.45f, 0.74f, 0, 0.06f, 0.16f, 0.06f)))),
        Map.entry("feat_wither", new Thing(Place.AROUND, List.of(
            new Item(Material.WITHER_SKELETON_SKULL, 0, 1.7f, 0, 0.45f, 0),
            new Item(Material.WITHER_SKELETON_SKULL, 0, 1.3f, 0, 0.45f, 120),
            new Item(Material.WITHER_SKELETON_SKULL, 0, 0.9f, 0, 0.45f, 240)))),
        Map.entry("feat_fish", new Thing(Place.AROUND, List.of(
            new Item(Material.TROPICAL_FISH, 0, 1.6f, 0, 0.35f, 0),
            new Item(Material.COD, 0, 0.8f, 0, 0.35f, 90),
            new Item(Material.SALMON, 0, 1.4f, 0, 0.35f, 180),
            new Item(Material.TROPICAL_FISH, 0, 1.0f, 0, 0.35f, 270)))),
        Map.entry("feat_sky", new Thing(Place.TRAIL, List.of())));

    private Things() {}

    private static Box box(Material block, float x, float y, float z, float w, float h, float d) {
        return new Box(block, x, y, z, w, h, d, 0);
    }

    /** A dark bone on top and three panels, each next one shorter; the right wing repeats the left one. */
    private static List<Shape> wings() {
        List<Shape> parts = new ArrayList<>();
        for (int side : new int[] {1, -1}) {
            parts.add(new Box(Material.BLACK_CONCRETE, 0.5f, 0.5f, 0, 1.0f, 0.08f, 0.07f, side));
            parts.add(new Box(Material.PURPLE_WOOL, 0.18f, 0.02f, 0, 0.34f, 0.9f, 0.03f, side));
            parts.add(new Box(Material.PURPLE_CONCRETE, 0.51f, 0.12f, 0, 0.32f, 0.7f, 0.03f, side));
            parts.add(new Box(Material.PURPLE_WOOL, 0.82f, 0.24f, 0, 0.3f, 0.46f, 0.03f, side));
            parts.add(new Box(Material.BLACK_CONCRETE, 1.0f, 0.34f, 0, 0.05f, 0.4f, 0.05f, side));
        }
        return List.copyOf(parts);
    }

    /** A little wider than the right arm that hangs down. */
    private static List<Shape> glove(Material main, Material edge) {
        return List.of(
            box(main, -0.35f, 0.84f, 0, 0.27f, 0.3f, 0.28f),
            box(edge, -0.35f, 1.02f, 0, 0.31f, 0.08f, 0.32f));
    }
}
