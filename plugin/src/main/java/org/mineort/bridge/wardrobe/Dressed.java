package org.mineort.bridge.wardrobe;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.bukkit.Color;
import org.bukkit.GameMode;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.Particle;
import org.bukkit.entity.BlockDisplay;
import org.bukkit.entity.Display;
import org.bukkit.entity.ItemDisplay;
import org.bukkit.entity.Player;
import org.bukkit.entity.Pose;
import org.bukkit.inventory.ItemStack;
import org.bukkit.plugin.java.JavaPlugin;
import org.mineort.bridge.wardrobe.Things.Place;

/**
 * The things on one player. They ride the player, so every game draws them in the same place of the body
 * at any speed; the server only turns them with the body.
 */
final class Dressed {
    /** Marks our entities for commands like /kill @e[tag=mineort_look]. */
    private static final String MARK = "mineort_look";
    private static final int FLAP_TICKS = 24;
    private static final float OPEN = 14;
    private static final float CLOSED = 34;
    private static final int ORBIT_TICKS = 10;
    private static final float ORBIT_STEP = 25;
    private static final int NOD_TICKS = 2;
    /** Somebody removed the things or does not let them ride: no new hundred of entities in every tick. */
    private static final int AGAIN_TICKS = 40;
    private static final double STANDS_STILL = 0.0004; // squared distance in a tick

    private record Part(Display entity, Place place, Things.Shape shape) {}

    private final JavaPlugin plugin;
    private final Player player;
    private final Set<String> worn;
    private final boolean trying;
    private final List<Part> parts = new ArrayList<>();
    private Location last;
    private boolean elytra;
    private boolean still = true;
    private float nod;
    private int age;
    private int waitUntil;

    /** @param trying the player looks at the things from the side, so nothing is hidden from their own eyes */
    Dressed(JavaPlugin plugin, Player player, Set<String> worn, boolean trying) {
        this.plugin = plugin;
        this.player = player;
        this.worn = worn;
        this.trying = trying;
    }

    /** Every tick. */
    void follow() {
        Location at = player.getLocation();
        boolean sameWorld = last == null || last.getWorld() == at.getWorld();
        boolean moved = last == null || !sameWorld || last.distanceSquared(at) > STANDS_STILL;
        boolean upright = player.getPose() == Pose.STANDING || player.getPose() == Pose.SNEAKING;
        boolean wearsElytra = player.getInventory().getChestplate() instanceof ItemStack chest
            && chest.getType() == Material.ELYTRA;
        if (player.isDead() || unseen() || !upright) {
            remove();
        } else {
            if (!sameWorld || elytra != wearsElytra) {
                remove();
            } else if (parts.stream().anyMatch(part -> !player.equals(part.entity.getVehicle()))) {
                remove();
                waitUntil = age + AGAIN_TICKS;
            }
            elytra = wearsElytra;
            if (parts.isEmpty() && age >= waitUntil) spawn(at);
            turn(at);
            animate(moved);
        }
        trail(at, moved);
        last = at;
        age++;
    }

    private boolean unseen() {
        return player.isInvisible() || player.getGameMode() == GameMode.SPECTATOR;
    }

    void remove() {
        parts.forEach(part -> part.entity.remove());
        parts.clear();
    }

    private void spawn(Location at) {
        still = true;
        nod = at.getPitch();
        for (String code : worn) {
            Things.Thing thing = Things.ALL.get(code);
            // two pairs of wings do not fit on one back
            if (thing.place() == Place.BACK && elytra) continue;
            Location seat = at.clone().add(0, player.getHeight(), 0);
            seat.setRotation(yaw(thing.place(), at), 0);
            for (Things.Shape shape : thing.shapes()) {
                Display display = switch (shape) {
                    case Things.Box box -> at.getWorld().spawn(seat, BlockDisplay.class, block -> {
                        block.setBlock(box.block().createBlockData());
                        if (box.glows()) block.setBrightness(new Display.Brightness(15, 15));
                        settle(block, thing.place(), shape);
                    });
                    case Things.Item item -> at.getWorld().spawn(seat, ItemDisplay.class, stack -> {
                        stack.setItemStack(new ItemStack(item.item()));
                        settle(stack, thing.place(), shape);
                    });
                };
                // the head is where the player's own eyes are
                if (thing.place() == Place.HEAD && !trying) player.hideEntity(plugin, display);
                player.addPassenger(display);
                parts.add(new Part(display, thing.place(), shape));
            }
        }
    }

    private void settle(Display display, Place place, Things.Shape shape) {
        display.addScoreboardTag(MARK);
        display.setPersistent(false);
        display.setTeleportDuration(1);
        display.setViewRange(0.7f);
        display.setTransformation(Things.seated(place, shape.pose(place == Place.AROUND ? 0 : OPEN), nod));
    }

    private float yaw(Place place, Location at) {
        return switch (place) {
            case HEAD -> at.getYaw(); // turns with the eyes
            case AROUND -> 0;
            default -> player.getBodyYaw();
        };
    }

    /** The game tells the others about a turn only when there is one. */
    private void turn(Location at) {
        boolean nods = turned(nod, at.getPitch());
        if (nods) nod = at.getPitch();
        for (Part part : parts) {
            if (part.place != Place.AROUND) part.entity.setRotation(yaw(part.place, at), 0);
            if (nods && part.place == Place.HEAD) change(part, OPEN, NOD_TICKS);
        }
    }

    static boolean turned(float from, float to) {
        return Math.abs(Location.normalizeYaw(from - to)) > 1.5f;
    }

    private void animate(boolean moved) {
        boolean flap = age % FLAP_TICKS == 0;
        boolean orbit = age % ORBIT_TICKS == 0;
        boolean stops = still == moved;
        still = !moved;
        for (Part part : parts) {
            if (flap && part.shape instanceof Things.Box box && box.side() != 0) {
                change(part, age / FLAP_TICKS % 2 == 0 ? CLOSED : OPEN, FLAP_TICKS);
            } else if (orbit && part.place == Place.AROUND) {
                change(part, (age / ORBIT_TICKS + 1) * ORBIT_STEP, ORBIT_TICKS);
            } else if (stops && part.place == Place.ARM) {
                // only the game of the viewer knows how an arm swings, so on the go there are only sparks
                part.entity.setViewRange(moved ? 0 : 0.7f);
            }
        }
    }

    /** The new pose is reached after this many ticks. */
    private void change(Part part, float turn, int ticks) {
        part.entity.setInterpolationDelay(0);
        part.entity.setInterpolationDuration(ticks);
        part.entity.setTransformation(Things.seated(part.place, part.shape.pose(turn), nod));
    }

    private void trail(Location at, boolean moved) {
        if (!moved || unseen()) return;
        if (worn.contains("feat_sky")) {
            if (player.isGliding() && age % 2 == 0) {
                at.getWorld().spawnParticle(Particle.CLOUD, at, 2, 0.25, 0.1, 0.25, 0);
            } else if (player.isSprinting() && age % 6 == 0) {
                at.getWorld().spawnParticle(Particle.CLOUD, at.clone().add(0, 0.1, 0), 1, 0.1, 0, 0.1, 0);
            }
        }
        Color sparks = worn.contains("feat_midas") ? Color.fromRGB(0xFFD23E)
            : worn.contains("feat_diamond") ? Color.fromRGB(0x6EE7DD) : null;
        if (sparks != null && age % 4 == 0 && !player.isGliding()) {
            double yaw = Math.toRadians(player.getBodyYaw());
            at.getWorld().spawnParticle(Particle.DUST, at.clone().add(-0.4 * Math.cos(yaw), 0.8, -0.4 * Math.sin(yaw)),
                1, 0.05, 0.1, 0.05, 0, new Particle.DustOptions(sparks, 0.7f));
        }
    }
}
