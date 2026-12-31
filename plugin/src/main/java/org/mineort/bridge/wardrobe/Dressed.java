package org.mineort.bridge.wardrobe;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.bukkit.Color;
import org.bukkit.GameMode;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.Particle;
import org.bukkit.attribute.Attribute;
import org.bukkit.entity.Ageable;
import org.bukkit.entity.BlockDisplay;
import org.bukkit.entity.Display;
import org.bukkit.entity.Entity;
import org.bukkit.entity.ItemDisplay;
import org.bukkit.entity.LivingEntity;
import org.bukkit.entity.Player;
import org.bukkit.entity.Pose;
import org.bukkit.event.entity.CreatureSpawnEvent;
import org.bukkit.inventory.ItemStack;
import org.bukkit.plugin.java.JavaPlugin;
import org.mineort.bridge.wardrobe.Things.Place;

/** The things on one player: they appear, follow every step and go away. */
final class Dressed {
    /** Marks our entities: nobody may hurt, feed or lead them away. */
    static final String MARK = "mineort_look";
    /** Other players' clients move a player over three ticks, so the things move at the same pace. */
    private static final int FOLLOW_TICKS = 3;
    private static final int FLAP_TICKS = 24;
    private static final float OPEN = 14;
    private static final float CLOSED = 34;
    private static final int ORBIT_TICKS = 10;
    private static final float ORBIT_STEP = 25;
    private static final double NECK = 1.4;
    private static final double SNEAK = 0.22;
    private static final double STANDS_STILL = 0.0004; // squared distance in a tick

    private record Part(Entity entity, Place place, Things.Shape shape) {}

    private final JavaPlugin plugin;
    private final Player player;
    private final Set<String> worn;
    private final boolean trying;
    private final List<Part> parts = new ArrayList<>();
    private Location last;
    private boolean elytra;
    private boolean still = true;
    private int age;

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
        boolean moved = last == null || last.getWorld() != at.getWorld() || last.distanceSquared(at) > STANDS_STILL;
        boolean upright = player.getPose() == Pose.STANDING || player.getPose() == Pose.SNEAKING;
        boolean wearsElytra = player.getInventory().getChestplate() instanceof ItemStack chest
            && chest.getType() == Material.ELYTRA;
        if (player.isDead() || unseen() || !upright) {
            remove();
        } else {
            boolean lost = parts.stream().anyMatch(part -> !part.entity.isValid());
            if (lost || elytra != wearsElytra || (last != null && last.getWorld() != at.getWorld())) remove();
            elytra = wearsElytra;
            if (parts.isEmpty()) spawn(at);
            move(at);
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
        for (String code : worn) {
            Things.Thing thing = Things.ALL.get(code);
            // two pairs of wings do not fit on one back
            if (thing.place() == Place.BACK && elytra) continue;
            for (Things.Shape shape : thing.shapes()) {
                Location where = place(thing.place(), shape, at);
                Entity entity = switch (shape) {
                    case Things.Box box -> at.getWorld().spawn(where, BlockDisplay.class, display -> {
                        display.setBlock(box.block().createBlockData());
                        display.setTransformation(box.pose(OPEN));
                        if (box.glows()) display.setBrightness(new Display.Brightness(15, 15));
                        settle(display);
                    });
                    case Things.Item item -> at.getWorld().spawn(where, ItemDisplay.class, display -> {
                        display.setItemStack(new ItemStack(item.item()));
                        display.setTransformationMatrix(thing.place() == Place.AROUND ? item.orbit(0) : item.matrix());
                        settle(display);
                    });
                    case Things.Pet pet -> at.getWorld().spawnEntity(where, pet.type(),
                        CreatureSpawnEvent.SpawnReason.CUSTOM, animal -> settle(animal, pet));
                };
                // the head is where the player's own eyes are
                if (thing.place() == Place.HEAD && !trying) player.hideEntity(plugin, entity);
                parts.add(new Part(entity, thing.place(), shape));
            }
        }
    }

    private static void settle(Display display) {
        display.addScoreboardTag(MARK);
        display.setPersistent(false);
        display.setTeleportDuration(FOLLOW_TICKS);
        display.setViewRange(0.7f);
    }

    private static void settle(Entity entity, Things.Pet pet) {
        entity.addScoreboardTag(MARK);
        entity.setPersistent(false);
        entity.setSilent(true);
        entity.setInvulnerable(true);
        entity.setGravity(false);
        if (entity instanceof LivingEntity animal) {
            animal.setAI(false);
            animal.setCollidable(false);
            var scale = animal.getAttribute(Attribute.SCALE);
            if (scale != null) scale.setBaseValue(pet.scale());
        }
        if (entity instanceof Ageable animal) animal.setAdult();
    }

    /** Where the entity itself stands; the shape is moved from there by its own matrix. */
    private Location place(Place place, Things.Shape shape, Location at) {
        Location where = at.clone();
        if (player.getPose() == Pose.SNEAKING) where.subtract(0, SNEAK, 0);
        switch (place) {
            case HEAD -> where.add(0, NECK, 0); // turns with the eyes
            case AROUND -> where.setRotation(0, 0);
            default -> where.setRotation(player.getBodyYaw(), 0);
        }
        if (shape instanceof Things.Pet pet) {
            double yaw = Math.toRadians(where.getYaw());
            where.add(pet.x() * Math.cos(yaw) - pet.z() * Math.sin(yaw), pet.y(),
                pet.x() * Math.sin(yaw) + pet.z() * Math.cos(yaw));
        }
        return where;
    }

    private void move(Location at) {
        for (Part part : parts) {
            Location where = place(part.place, part.shape, at);
            Location now = part.entity.getLocation();
            if (now.distanceSquared(where) > STANDS_STILL / 4 || turned(now.getYaw(), where.getYaw())
                || turned(now.getPitch(), where.getPitch())) {
                part.entity.teleport(where);
            }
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
                Display display = slow((Display) part.entity, FLAP_TICKS);
                display.setTransformation(box.pose(age / FLAP_TICKS % 2 == 0 ? CLOSED : OPEN));
            } else if (orbit && part.place == Place.AROUND && part.shape instanceof Things.Item item) {
                Display display = slow((Display) part.entity, ORBIT_TICKS);
                display.setTransformationMatrix(item.orbit((age / ORBIT_TICKS + 1) * ORBIT_STEP));
            } else if (stops && part.place == Place.ARM) {
                // an arm that swings would leave the glove behind, so on the go there are only sparks
                ((Display) part.entity).setViewRange(moved ? 0 : 0.7f);
            }
        }
    }

    /** The next change of the shape takes this many ticks. */
    private static Display slow(Display display, int ticks) {
        display.setInterpolationDelay(0);
        display.setInterpolationDuration(ticks);
        return display;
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
