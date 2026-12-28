package org.mineort.bridge.activity;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParseException;
import com.google.gson.JsonParser;
import java.io.IOException;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;

/**
 * Events that the site has not confirmed yet. They live in a file, so neither a restart nor an
 * outage of the site loses them. When the limit is reached the oldest events are dropped.
 */
final class EventJournal implements AutoCloseable {
    record Entry(long number, JsonObject event) {}

    private final Path file;
    private final int limit;
    private final Deque<Entry> waiting = new ArrayDeque<>();
    private Writer out;
    private long next = 1;
    private int lines;

    private EventJournal(Path file, int limit) {
        this.file = file;
        this.limit = limit;
    }

    static EventJournal open(Path file, int limit) throws IOException {
        EventJournal journal = new EventJournal(file, limit);
        if (Files.exists(file)) {
            for (String line : Files.readAllLines(file, StandardCharsets.UTF_8)) journal.read(line);
        }
        journal.rewrite();
        return journal;
    }

    /** A line is an event with its number, or the number up to which the site has everything. */
    private void read(String line) {
        try {
            JsonElement json = JsonParser.parseString(line);
            if (!json.isJsonObject()) return;
            JsonObject object = json.getAsJsonObject();
            if (object.has("sent")) {
                long through = object.get("sent").getAsLong();
                waiting.removeIf(entry -> entry.number <= through);
                next = Math.max(next, through + 1);
            } else {
                Entry entry = new Entry(object.get("n").getAsLong(), object.getAsJsonObject("event"));
                if (entry.event == null) return;
                waiting.add(entry);
                next = Math.max(next, entry.number + 1);
            }
        } catch (JsonParseException | IllegalStateException | UnsupportedOperationException
                 | NumberFormatException | NullPointerException damaged) {
            // the last line may be cut off by a power failure
        }
    }

    /** Returns the number of dropped events: normally 0. The event is kept in memory even if the disk fails. */
    synchronized int add(JsonObject event) throws IOException {
        Entry entry = new Entry(next++, event);
        waiting.add(entry);
        int dropped = 0;
        while (waiting.size() > limit) {
            waiting.removeFirst();
            dropped++;
        }
        write(line(entry));
        return dropped;
    }

    synchronized List<Entry> first(int count) {
        return waiting.stream().limit(count).toList();
    }

    synchronized boolean isEmpty() {
        return waiting.isEmpty();
    }

    /** The site has everything up to this number. */
    synchronized void sent(long through) throws IOException {
        while (!waiting.isEmpty() && waiting.peekFirst().number <= through) waiting.removeFirst();
        if (waiting.isEmpty() || lines > 2 * limit) {
            rewrite();
        } else {
            JsonObject mark = new JsonObject();
            mark.addProperty("sent", through);
            write(mark.toString());
        }
    }

    private static String line(Entry entry) {
        JsonObject line = new JsonObject();
        line.addProperty("n", entry.number);
        line.add("event", entry.event);
        return line.toString();
    }

    private void write(String line) throws IOException {
        if (lines > 2 * limit) {
            rewrite();
            return;
        }
        if (out == null) throw new IOException("the event journal is closed");
        out.write(line + "\n");
        out.flush();
        lines++;
    }

    /** Leaves only the waiting events in the file. */
    private void rewrite() throws IOException {
        if (out != null) out.close();
        out = null;
        Files.createDirectories(file.toAbsolutePath().getParent());
        Path fresh = file.resolveSibling(file.getFileName() + ".tmp");
        Files.write(fresh, waiting.stream().map(EventJournal::line).toList(), StandardCharsets.UTF_8);
        Files.move(fresh, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        out = Files.newBufferedWriter(file, StandardCharsets.UTF_8, StandardOpenOption.APPEND);
        lines = waiting.size();
    }

    @Override
    public synchronized void close() throws IOException {
        if (out != null) out.close();
        out = null;
    }
}
