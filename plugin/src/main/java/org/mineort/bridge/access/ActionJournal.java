package org.mineort.bridge.access;

import com.google.gson.Gson;
import com.google.gson.JsonObject;
import com.google.gson.JsonParseException;
import com.google.gson.JsonParser;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.time.DateTimeException;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Finished commands on disk, one JSON object per line. The site may send a command twice (a lost
 * answer, a restart); the journal makes sure it is carried out once and answered the same way.
 * The first line holds the epoch: when this journal began. A command from before it cannot be
 * checked for repetition and is refused; the whitelist comparison restores what is needed.
 */
final class ActionJournal implements AutoCloseable {
    /** Longer than the oldest command the verifier accepts. */
    private static final Duration KEEP = ActionVerifier.LONGEST_AGE.plusDays(1);
    private static final Gson JSON = new Gson();

    private record Entry(Instant at, Action.Outcome outcome) {}

    private final Map<UUID, Entry> entries;
    private final Instant epoch;
    private final FileChannel file;

    private ActionJournal(Map<UUID, Entry> entries, Instant epoch, FileChannel file) {
        this.entries = entries;
        this.epoch = epoch;
        this.file = file;
    }

    static ActionJournal open(Path path, Instant now) throws IOException {
        Map<UUID, Entry> entries = new LinkedHashMap<>();
        Instant epoch = null;
        if (Files.exists(path)) {
            // malformed bytes of a torn last line must not make the whole file unreadable
            String[] lines = new String(Files.readAllBytes(path), StandardCharsets.UTF_8).split("\n");
            epoch = readEpoch(lines[0]);
            if (epoch == null) {
                Files.move(path, path.resolveSibling(path.getFileName() + ".broken-" + now.toEpochMilli()));
            } else {
                for (int i = 1; i < lines.length; i++) readEntry(lines[i], now.minus(KEEP), entries);
            }
        }
        if (epoch == null) epoch = now;

        // rewritten on every start: drops old entries and a torn last line
        Files.createDirectories(path.toAbsolutePath().getParent());
        Path fresh = path.resolveSibling(path.getFileName() + ".tmp");
        StringBuilder text = new StringBuilder(epochLine(epoch));
        entries.forEach((id, entry) -> text.append(entryLine(id, entry)));
        try (FileChannel out = FileChannel.open(fresh, StandardOpenOption.CREATE,
            StandardOpenOption.WRITE, StandardOpenOption.TRUNCATE_EXISTING)) {
            write(out, text.toString());
        }
        Files.move(fresh, path, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        return new ActionJournal(entries, epoch, FileChannel.open(path, StandardOpenOption.APPEND));
    }

    Instant epoch() {
        return epoch;
    }

    synchronized Action.Outcome find(UUID id) {
        Entry entry = entries.get(id);
        return entry == null ? null : entry.outcome();
    }

    /** On disk before the site hears about it. */
    synchronized void record(UUID id, Action.Outcome outcome, Instant now) throws IOException {
        Entry entry = new Entry(now, outcome);
        entries.put(id, entry); // first: a full disk must not lead to a second execution in this run
        write(file, entryLine(id, entry));
    }

    @Override
    public synchronized void close() throws IOException {
        file.close();
    }

    private static void write(FileChannel out, String text) throws IOException {
        ByteBuffer bytes = StandardCharsets.UTF_8.encode(text);
        while (bytes.hasRemaining()) out.write(bytes);
        out.force(true);
    }

    private static String epochLine(Instant epoch) {
        JsonObject line = new JsonObject();
        line.addProperty("epoch", epoch.toString());
        return JSON.toJson(line) + "\n";
    }

    private static String entryLine(UUID id, Entry entry) {
        JsonObject line = new JsonObject();
        line.addProperty("id", id.toString());
        line.addProperty("at", entry.at().toString());
        line.addProperty("ok", entry.outcome().success());
        line.addProperty("code", entry.outcome().code());
        line.addProperty("detail", entry.outcome().detail());
        return JSON.toJson(line) + "\n";
    }

    private static Instant readEpoch(String line) {
        try {
            return Instant.parse(JsonParser.parseString(line).getAsJsonObject().get("epoch").getAsString());
        } catch (JsonParseException | IllegalStateException | NullPointerException | DateTimeException broken) {
            return null;
        }
    }

    private static void readEntry(String line, Instant oldest, Map<UUID, Entry> into) {
        try {
            JsonObject json = JsonParser.parseString(line).getAsJsonObject();
            Instant at = Instant.parse(json.get("at").getAsString());
            if (at.isBefore(oldest)) return;
            String code = ActionVerifier.string(json, "code");
            String detail = ActionVerifier.string(json, "detail");
            into.put(UUID.fromString(json.get("id").getAsString()), new Entry(at, new Action.Outcome(
                json.get("ok").getAsBoolean(), false, code.isEmpty() ? null : code, detail.isEmpty() ? null : detail)));
        } catch (JsonParseException | IllegalStateException | IllegalArgumentException
                 | NullPointerException | DateTimeException broken) {
            // a line cut off by a crash: that command was not confirmed, so the site sends it again
        }
    }
}
