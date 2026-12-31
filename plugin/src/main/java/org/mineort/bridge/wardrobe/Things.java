package org.mineort.bridge.wardrobe;

import java.util.List;
import java.util.Map;
import org.bukkit.Material;
import org.bukkit.util.Transformation;
import org.joml.Quaternionf;
import org.joml.Vector3f;

/**
 * Things to wear, built from ordinary blocks and items, so the players need no resource pack.
 * The codes are the heavy achievements of the site (src/lib/community/achievements.ts).
 * Sizes are in blocks: x to the left of the player, y up, z forward; from the feet, for the head from the neck.
 */
final class Things {
    enum Place { BACK, SHOULDER, ARM, HEAD, AROUND, TRAIL }

    sealed interface Shape permits Box, Item {
        /**
         * Where the shape is and how it is turned. Not a matrix: the game would take it apart on its own, and
         * the feathers would spin between two beats.
         * @param turn degrees: how far the wings are open, or the way made around the player
         */
        Transformation pose(float turn);
    }

    /**
     * A cuboid of one block. A side of 1 or -1 makes it a part of the left or the right wing, which is
     * turned around its own middle by `roll` degrees: 0 points away from the player, -90 down.
     */
    record Box(Material block, float x, float y, float z, float w, float h, float d, int side, float roll, boolean glows)
        implements Shape {
        @Override
        public Transformation pose(float open) {
            Quaternionf turn = new Quaternionf();
            Vector3f middle = new Vector3f(side == 0 ? x : side * x, y, z);
            if (side != 0) {
                turn.rotateY((float) Math.toRadians(side * open));
                turn.transform(middle).add(side * HINGE_X, HINGE_Y, HINGE_Z);
                turn.rotateZ((float) Math.toRadians(side * roll));
            }
            Vector3f size = new Vector3f(w, h, d);
            Vector3f corner = turn.transform(new Vector3f(size).mul(-0.5f)).add(middle);
            return new Transformation(corner, turn, size, new Quaternionf());
        }
    }

    /** An item. Items around the player start at different angles. */
    record Item(Material item, float x, float y, float z, float size, boolean orbits, float angle) implements Shape {
        @Override
        public Transformation pose(float turned) {
            Vector3f middle = new Vector3f(x, y, z);
            Quaternionf turn = new Quaternionf();
            if (orbits) { // on the circle around the player, turned along the way
                turn.rotateY((float) Math.toRadians(angle + turned));
                turn.transform(middle.set(ORBIT, y, 0));
                turn.rotateY((float) Math.toRadians(90));
            }
            return new Transformation(middle, turn, new Vector3f(size), new Quaternionf());
        }
    }

    record Thing(Place place, List<Shape> shapes) {}

    private static final float HINGE_X = 0.08f;
    private static final float HINGE_Y = 1.25f;
    private static final float HINGE_Z = -0.2f;
    private static final float ORBIT = 0.95f;
    /**
     * Where the game seats the rider of a player: on top of the head. It goes down by itself when the player
     * sneaks, as far as the body does, so the things stay on the body.
     */
    static final float SEAT = 1.8f;
    private static final float NECK = 1.4f;

    static final Map<String, Thing> ALL = Map.ofEntries(
        Map.entry("feat_dragon", new Thing(Place.BACK, DragonWings.shapes())),
        Map.entry("feat_raid", new Thing(Place.BACK, List.of(
            box(Material.SPRUCE_PLANKS, 0, 1.45f, -0.24f, 0.06f, 1.9f, 0.06f),
            box(Material.SPRUCE_PLANKS, 0, 2.38f, -0.26f, 0.84f, 0.05f, 0.05f),
            box(Material.GREEN_WOOL, 0, 1.85f, -0.3f, 0.76f, 1.02f, 0.03f),
            box(Material.WHITE_WOOL, 0, 1.98f, -0.31f, 0.34f, 0.3f, 0.04f),
            box(Material.YELLOW_WOOL, 0, 1.6f, -0.31f, 0.44f, 0.07f, 0.04f)))),
        Map.entry("feat_miner", new Thing(Place.BACK, List.of(
            new Item(Material.NETHERITE_PICKAXE, 0, 1.15f, -0.24f, 1f, false, 0)))),
        Map.entry("feat_bee", new Thing(Place.SHOULDER, Pets.bee())),
        Map.entry("feat_farm", new Thing(Place.SHOULDER, Pets.chick())),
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
            around(Material.WITHER_SKELETON_SKULL, 1.7f, 0.45f, 0),
            around(Material.WITHER_SKELETON_SKULL, 1.3f, 0.45f, 120),
            around(Material.WITHER_SKELETON_SKULL, 0.9f, 0.45f, 240)))),
        Map.entry("feat_fish", new Thing(Place.AROUND, List.of(
            around(Material.TROPICAL_FISH, 1.6f, 0.35f, 0),
            around(Material.COD, 0.8f, 0.35f, 90),
            around(Material.SALMON, 1.4f, 0.35f, 180),
            around(Material.TROPICAL_FISH, 1.0f, 0.35f, 270)))),
        Map.entry("feat_sky", new Thing(Place.TRAIL, List.of())));

    private Things() {}

    /** A pose measured from the feet (on the head: from the neck, which nods by `pitch`) for a rider of the player. */
    static Transformation seated(Place place, Transformation pose, float pitch) {
        Vector3f middle = pose.getTranslation();
        Quaternionf turn = pose.getLeftRotation();
        if (place == Place.HEAD) {
            Quaternionf nod = new Quaternionf().rotateX((float) Math.toRadians(pitch));
            nod.transform(middle).add(0, NECK, 0);
            turn = nod.mul(turn);
        }
        return new Transformation(middle.sub(0, SEAT, 0), turn, pose.getScale(), pose.getRightRotation());
    }

    private static Item around(Material item, float y, float size, float angle) {
        return new Item(item, 0, y, 0, size, true, angle);
    }

    static Box box(Material block, float x, float y, float z, float w, float h, float d) {
        return new Box(block, x, y, z, w, h, d, 0, 0, false);
    }

    /** A little wider than the right arm that hangs down. */
    private static List<Shape> glove(Material main, Material edge) {
        return List.of(
            box(main, -0.35f, 0.84f, 0, 0.27f, 0.3f, 0.28f),
            box(edge, -0.35f, 1.02f, 0, 0.31f, 0.08f, 0.32f));
    }
}
