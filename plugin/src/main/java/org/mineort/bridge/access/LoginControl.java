package org.mineort.bridge.access;

import io.papermc.paper.event.player.AsyncChatEvent;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.logging.Level;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.event.ClickEvent;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.format.TextDecoration;
import org.bukkit.Location;
import org.bukkit.NamespacedKey;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Player;
import org.bukkit.event.Cancellable;
import org.bukkit.event.Event;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.block.BlockBreakEvent;
import org.bukkit.event.block.BlockPlaceEvent;
import org.bukkit.event.entity.EntityDamageByEntityEvent;
import org.bukkit.event.entity.EntityDamageEvent;
import org.bukkit.event.entity.EntityPickupItemEvent;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.event.player.PlayerCommandPreprocessEvent;
import org.bukkit.event.player.PlayerDropItemEvent;
import org.bukkit.event.player.PlayerInteractEntityEvent;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.player.PlayerMoveEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.persistence.PersistentDataType;
import org.bukkit.plugin.Plugin;
import org.bukkit.plugin.java.JavaPlugin;
import org.mineort.bridge.Backoff;
import org.mineort.bridge.BridgeHttp;

/**
 * First login in the game: a player who has not confirmed the nickname stands still, sees a code
 * and plays as soon as the code is entered on the site. AuthMe asks for the password before that.
 */
public final class LoginControl implements Listener, LoginGate.Game {
    private static final int ASK_SECONDS = 5;
    private static final String AUTHME_LOGIN = "fr.xephi.authme.events.LoginEvent";

    private final JavaPlugin plugin;
    private final BridgeHttp bridge;
    private final LoginGate gate;
    private final NamespacedKey confirmed;
    private final Backoff backoff = new Backoff();
    private boolean asking;
    private boolean passwords;
    /** Players who have entered the password (or joined a server without AuthMe). */
    private final Set<UUID> entered = ConcurrentHashMap.newKeySet();

    public LoginControl(JavaPlugin plugin, BridgeHttp bridge) {
        this.plugin = plugin;
        this.bridge = bridge;
        this.gate = new LoginGate(bridge, this);
        this.confirmed = new NamespacedKey(plugin, "nickname_confirmed");
    }

    public void start() {
        plugin.getServer().getPluginManager().registerEvents(this, plugin);
        passwords = followAuthMe();
        if (!passwords && !plugin.getServer().getServerConfig().isProxyOnlineMode()) {
            plugin.getLogger().severe("AuthMe is not working and the server does not check Mojang accounts: "
                + "after the first login anybody can join under a foreign nickname. Install AuthMe.");
        }
        if (!passwords) plugin.getServer().getOnlinePlayers().forEach(this::arrived);
    }

    /** AuthMe is not a build dependency: only its login event is needed. */
    private boolean followAuthMe() {
        Plugin authMe = plugin.getServer().getPluginManager().getPlugin("AuthMe");
        if (authMe == null || !authMe.isEnabled()) return false;
        try {
            Class<? extends Event> login = Class.forName(AUTHME_LOGIN, true, authMe.getClass().getClassLoader())
                .asSubclass(Event.class);
            var player = login.getMethod("getPlayer");
            plugin.getServer().getPluginManager().registerEvent(login, this, EventPriority.MONITOR, (listener, event) -> {
                if (!login.isInstance(event)) return;
                try {
                    arrived((Player) player.invoke(event));
                } catch (ReflectiveOperationException error) {
                    plugin.getLogger().log(Level.SEVERE, "The login event of AuthMe cannot be read", error);
                }
            }, plugin);
            return true;
        } catch (ReflectiveOperationException | ClassCastException error) {
            plugin.getLogger().log(Level.SEVERE, "This version of AuthMe is not supported", error);
            return false;
        }
    }

    /** True when it is really this player: nothing personal may be shown or recorded before. */
    public boolean playing(UUID player) {
        return entered.contains(player) && !gate.holds(player);
    }

    /** AuthMe asks for passwords here. */
    public boolean passwords() {
        return passwords;
    }

    /** The password has been entered, or nobody asks for it. */
    public boolean entered(UUID player) {
        return entered.contains(player);
    }

    private void arrived(Player player) {
        gate.arrived(player.getUniqueId(), player.getName(),
            player.getPersistentDataContainer().has(confirmed, PersistentDataType.BYTE));
        entered.add(player.getUniqueId());
        ask();
    }

    /** One question for everybody who waits, then again in a few seconds while somebody does. */
    private void ask() {
        if (asking || gate.idle()) return;
        asking = true;
        gate.ask().whenComplete((reply, failure) -> {
            if (!plugin.isEnabled()) return;
            plugin.getServer().getScheduler().runTask(plugin, () -> {
                boolean ok = failure == null && reply.status() == 200;
                if (ok) backoff.succeeded();
                gate.answered(failure == null ? reply : null);
                int pause = ok ? ASK_SECONDS : backoff.failed();
                plugin.getServer().getScheduler().runTaskLater(plugin, () -> {
                    asking = false;
                    ask();
                }, pause * 20L);
            });
        });
    }

    // ---- what the player sees ----

    @Override
    public void showCode(UUID id, String code) {
        Player player = plugin.getServer().getPlayer(id);
        if (player == null) return;
        String cabinet = bridge.cabinetUrl();
        player.sendMessage(Component.text()
            .append(Component.text("Подтвердите ник на сайте. Ваш код: ", NamedTextColor.YELLOW))
            .append(Component.text(code, NamedTextColor.GREEN, TextDecoration.BOLD)
                .clickEvent(ClickEvent.copyToClipboard(code))
                .hoverEvent(Component.text("Нажмите, чтобы скопировать")))
            .append(Component.newline())
            .append(Component.text("Введите его в личном кабинете: ", NamedTextColor.YELLOW))
            .append(Component.text(cabinet, NamedTextColor.AQUA, TextDecoration.UNDERLINED)
                .clickEvent(ClickEvent.openUrl(cabinet)))
            .append(Component.newline())
            .append(Component.text("Код действует 5 минут. Не показывайте его другим.", NamedTextColor.GRAY)));
    }

    @Override
    public void remember(UUID id, boolean value) {
        Player player = plugin.getServer().getPlayer(id);
        if (player == null) return;
        if (value) player.getPersistentDataContainer().set(confirmed, PersistentDataType.BYTE, (byte) 1);
        else player.getPersistentDataContainer().remove(confirmed);
    }

    @Override
    public void welcome(UUID id) {
        Player player = plugin.getServer().getPlayer(id);
        if (player != null) player.sendMessage(Component.text("Ник подтверждён. Приятной игры!", NamedTextColor.GREEN));
    }

    @Override
    public void sendAway(UUID id, String text) {
        Player player = plugin.getServer().getPlayer(id);
        if (player != null) player.kick(Component.text(text));
    }

    // ---- until the code is entered ----

    @EventHandler
    public void onJoin(PlayerJoinEvent event) {
        if (!passwords) arrived(event.getPlayer());
    }

    @EventHandler
    public void onQuit(PlayerQuitEvent event) {
        String nickname = event.getPlayer().getName();
        entered.remove(event.getPlayer().getUniqueId());
        // a stranger must not leave a password behind that keeps the owner of the nickname out
        if (gate.left(event.getPlayer().getUniqueId()) && passwords
            && ActionVerifier.NICKNAME.matcher(nickname).matches()) {
            plugin.getServer().dispatchCommand(plugin.getServer().getConsoleSender(), "authme unregister " + nickname);
        }
    }

    private void hold(Entity who, Cancellable event) {
        if (who instanceof Player player && gate.holds(player.getUniqueId())) event.setCancelled(true);
    }

    @EventHandler(ignoreCancelled = true)
    public void onMove(PlayerMoveEvent event) {
        if (!event.hasChangedPosition() || !gate.holds(event.getPlayer().getUniqueId())) return;
        Location from = event.getFrom();
        Location to = event.getTo();
        if (from.getX() == to.getX() && from.getZ() == to.getZ() && to.getY() <= from.getY()) return; // falling
        Location stay = to.clone();
        stay.set(from.getX(), Math.min(from.getY(), to.getY()), from.getZ());
        event.setTo(stay);
    }

    /** Runs outside the main thread: the gate keeps its visitors in a concurrent map for this. */
    @EventHandler(ignoreCancelled = true)
    public void onChat(AsyncChatEvent event) {
        hold(event.getPlayer(), event);
    }

    @EventHandler(ignoreCancelled = true)
    public void onCommand(PlayerCommandPreprocessEvent event) {
        hold(event.getPlayer(), event);
    }

    @EventHandler
    public void onInteract(PlayerInteractEvent event) {
        hold(event.getPlayer(), event);
    }

    @EventHandler(ignoreCancelled = true)
    public void onInteractEntity(PlayerInteractEntityEvent event) {
        hold(event.getPlayer(), event);
    }

    @EventHandler(ignoreCancelled = true)
    public void onBreak(BlockBreakEvent event) {
        hold(event.getPlayer(), event);
    }

    @EventHandler(ignoreCancelled = true)
    public void onPlace(BlockPlaceEvent event) {
        hold(event.getPlayer(), event);
    }

    @EventHandler(ignoreCancelled = true)
    public void onDrop(PlayerDropItemEvent event) {
        hold(event.getPlayer(), event);
    }

    @EventHandler(ignoreCancelled = true)
    public void onPickup(EntityPickupItemEvent event) {
        hold(event.getEntity(), event);
    }

    @EventHandler(ignoreCancelled = true)
    public void onClick(InventoryClickEvent event) {
        hold(event.getWhoClicked(), event);
    }

    @EventHandler(ignoreCancelled = true)
    public void onDamage(EntityDamageEvent event) {
        hold(event.getEntity(), event);
        if (event instanceof EntityDamageByEntityEvent attack) hold(attack.getDamager(), event);
    }
}
