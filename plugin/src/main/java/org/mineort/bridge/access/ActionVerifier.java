package org.mineort.bridge.access;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParseException;
import com.google.gson.JsonParser;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.PublicKey;
import java.security.Signature;
import java.time.DateTimeException;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Checks a command before it is carried out (protocol, section 2.2). Only the signed text is read:
 * the other fields of the answer are not signed and therefore not trusted.
 */
final class ActionVerifier {
    static final Duration LONGEST_AGE = Duration.ofDays(30);
    private static final Duration FUTURE_SLACK = Duration.ofSeconds(60);
    /** The journal starts by the clock of this machine, the command by the clock of the site. */
    private static final Duration EPOCH_SLACK = Duration.ofMinutes(10);
    static final Pattern NICKNAME = Pattern.compile("[A-Za-z0-9_]{3,16}");

    static final class Rejected extends Exception {
        final String code;

        Rejected(String code) {
            super(code);
            this.code = code;
        }
    }

    private final UUID serverId;
    private final Map<String, PublicKey> publicKeys;

    ActionVerifier(UUID serverId, Map<String, PublicKey> publicKeys) {
        this.serverId = serverId;
        this.publicKeys = publicKeys;
    }

    Action verify(JsonObject envelope, Instant journalEpoch, Instant now) throws Rejected {
        String text = string(envelope, "signed_payload");
        if (!signatureMatches(text, string(envelope, "signature"), string(envelope, "sig_kid"))) {
            throw new Rejected("ERR_ACTION_SIG_INVALID");
        }
        try {
            JsonObject payload = JsonParser.parseString(text).getAsJsonObject();
            if (!serverId.equals(UUID.fromString(string(payload, "server_id")))) {
                throw new Rejected("ERR_SERVER_MISMATCH");
            }
            Action.Type type = Action.Type.of(string(payload, "type"));
            if (type == null) throw new Rejected("ERR_ACTION_TYPE_FORBIDDEN");
            checkTimes(type, payload, journalEpoch, now);

            JsonObject args = payload.getAsJsonObject("args");
            String nickname = string(args, "nickname");
            if (!NICKNAME.matcher(nickname).matches()) throw new Rejected("ERR_ARGS_INVALID");
            return new Action(UUID.fromString(string(payload, "action_id")), type, nickname, string(args, "reason"));
        } catch (JsonParseException | IllegalArgumentException | IllegalStateException
                 | ClassCastException | NullPointerException malformed) {
            throw new Rejected("ERR_ARGS_INVALID");
        }
    }

    private static void checkTimes(Action.Type type, JsonObject payload, Instant epoch, Instant now) throws Rejected {
        Instant issued;
        Instant expires;
        try {
            issued = Instant.parse(string(payload, "issued_at"));
            expires = payload.get("expires_at").isJsonNull() ? null : Instant.parse(string(payload, "expires_at"));
        } catch (DateTimeException | NullPointerException malformed) {
            throw new Rejected("ERR_ACTION_TIME_INVALID");
        }
        // expiry first: an old admission is simply too late, the site knows how to repeat it
        if (expires != null && !expires.isAfter(now)) throw new Rejected("ERR_ACTION_EXPIRED");
        boolean lifeAllowed = type.longestLife == null
            ? expires == null
            : expires != null && Duration.between(issued, expires).compareTo(type.longestLife) <= 0;
        if (!lifeAllowed
            || issued.isAfter(now.plus(FUTURE_SLACK))
            || issued.isBefore(now.minus(LONGEST_AGE))
            || issued.isBefore(epoch.minus(EPOCH_SLACK))) {
            throw new Rejected("ERR_ACTION_TIME_INVALID");
        }
    }

    private boolean signatureMatches(String text, String signature, String kid) {
        PublicKey key = publicKeys.get(kid);
        if (key == null) return false;
        try {
            Signature check = Signature.getInstance("Ed25519");
            check.initVerify(key);
            check.update(text.getBytes(StandardCharsets.UTF_8));
            return check.verify(Base64.getDecoder().decode(signature));
        } catch (GeneralSecurityException | IllegalArgumentException malformed) {
            return false;
        }
    }

    static String string(JsonObject object, String name) {
        JsonElement value = object.get(name);
        return value != null && value.isJsonPrimitive() ? value.getAsString() : "";
    }
}
