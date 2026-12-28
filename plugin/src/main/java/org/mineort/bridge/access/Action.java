package org.mineort.bridge.access;

import java.time.Duration;
import java.util.UUID;

/** A verified command of the site. There are no free-form console commands on purpose. */
record Action(UUID id, Type type, String nickname, String reason) {
    enum Type {
        WHITELIST_ADD("whitelist.add", Duration.ofHours(24)),
        /** Never expires: a player who lost access must not stay because the server was off. */
        WHITELIST_REMOVE("whitelist.remove", null),
        PLAYER_KICK("player.kick", Duration.ofMinutes(10));

        final String wire;
        final Duration longestLife;

        Type(String wire, Duration longestLife) {
            this.wire = wire;
            this.longestLife = longestLife;
        }

        static Type of(String wire) {
            for (Type type : values()) if (type.wire.equals(wire)) return type;
            return null;
        }
    }

    /** What happened. A repeatable failure is not final: the site sends the command again later. */
    record Outcome(boolean success, boolean repeatable, String code, String detail) {
        static Outcome done(String detail) {
            return new Outcome(true, false, null, detail);
        }

        static Outcome tryAgain(String code, String detail) {
            return new Outcome(false, true, code, detail);
        }

        static Outcome refused(String code) {
            return new Outcome(false, false, code, null);
        }
    }
}
