package org.mineort.bridge.wardrobe;

import static org.mineort.bridge.wardrobe.Things.box;

import java.util.List;
import org.bukkit.Material;
import org.mineort.bridge.wardrobe.Things.Shape;

/**
 * The bee and the chick on the left shoulder, built from blocks: a living animal cannot sit beside the
 * head of the player who carries it, the game puts it on top.
 */
final class Pets {
    /** The middle of the shoulder. */
    private static final float X = 0.375f;
    private static final float Y = 1.41f;

    private Pets() {}

    static List<Shape> bee() {
        return List.of(
            // stripes from the face to the sting
            part(Material.YELLOW_CONCRETE, 0, 0.12f, 0.115f, 0.19f, 0.18f, 0.07f),
            part(Material.BROWN_CONCRETE, 0, 0.12f, 0.06f, 0.194f, 0.184f, 0.04f),
            part(Material.YELLOW_CONCRETE, 0, 0.12f, 0.02f, 0.19f, 0.18f, 0.04f),
            part(Material.BROWN_CONCRETE, 0, 0.12f, -0.02f, 0.194f, 0.184f, 0.04f),
            part(Material.YELLOW_CONCRETE, 0, 0.12f, -0.065f, 0.19f, 0.18f, 0.05f),
            part(Material.BLACK_CONCRETE, 0, 0.12f, -0.105f, 0.03f, 0.03f, 0.04f),
            part(Material.BLACK_CONCRETE, 0.066f, 0.125f, 0.148f, 0.05f, 0.07f, 0.01f),
            part(Material.BLACK_CONCRETE, -0.066f, 0.125f, 0.148f, 0.05f, 0.07f, 0.01f),
            part(Material.BLACK_CONCRETE, 0.045f, 0.225f, 0.15f, 0.02f, 0.05f, 0.05f),
            part(Material.BLACK_CONCRETE, -0.045f, 0.225f, 0.15f, 0.02f, 0.05f, 0.05f),
            part(Material.WHITE_STAINED_GLASS, 0.085f, 0.222f, -0.01f, 0.14f, 0.012f, 0.11f),
            part(Material.WHITE_STAINED_GLASS, -0.085f, 0.222f, -0.01f, 0.14f, 0.012f, 0.11f),
            part(Material.BLACK_CONCRETE, 0, 0.015f, 0.03f, 0.1f, 0.03f, 0.1f));
    }

    static List<Shape> chick() {
        return List.of(
            part(Material.WHITE_WOOL, 0, 0.12f, -0.02f, 0.15f, 0.13f, 0.18f),
            part(Material.WHITE_CONCRETE, 0.083f, 0.125f, -0.02f, 0.02f, 0.09f, 0.13f),
            part(Material.WHITE_CONCRETE, -0.083f, 0.125f, -0.02f, 0.02f, 0.09f, 0.13f),
            part(Material.WHITE_CONCRETE, 0, 0.17f, -0.12f, 0.07f, 0.07f, 0.04f),
            part(Material.WHITE_WOOL, 0, 0.225f, 0.085f, 0.1f, 0.14f, 0.08f),
            part(Material.BLACK_CONCRETE, 0.052f, 0.25f, 0.095f, 0.006f, 0.025f, 0.025f),
            part(Material.BLACK_CONCRETE, -0.052f, 0.25f, 0.095f, 0.006f, 0.025f, 0.025f),
            part(Material.ORANGE_CONCRETE, 0, 0.225f, 0.14f, 0.06f, 0.03f, 0.04f),
            part(Material.RED_CONCRETE, 0, 0.19f, 0.132f, 0.03f, 0.04f, 0.02f),
            part(Material.ORANGE_CONCRETE, 0.04f, 0.028f, 0, 0.02f, 0.056f, 0.02f),
            part(Material.ORANGE_CONCRETE, -0.04f, 0.028f, 0, 0.02f, 0.056f, 0.02f),
            part(Material.ORANGE_CONCRETE, 0.04f, 0.006f, 0.02f, 0.05f, 0.012f, 0.05f),
            part(Material.ORANGE_CONCRETE, -0.04f, 0.006f, 0.02f, 0.05f, 0.012f, 0.05f));
    }

    private static Shape part(Material block, float x, float y, float z, float w, float h, float d) {
        return box(block, X + x, Y + y, z, w, h, d);
    }
}
