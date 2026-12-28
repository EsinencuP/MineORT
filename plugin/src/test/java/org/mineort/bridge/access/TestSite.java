package org.mineort.bridge.access;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.PublicKey;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import org.mineort.bridge.BridgeHttp;
import org.mineort.bridge.TestKeys;

/** A small copy of the site: hands out the given commands and remembers the answers. */
final class TestSite implements AutoCloseable {
    /** Ten minutes after the commands of the file were issued. */
    static final Instant NOW = Instant.parse("2026-12-28T10:05:00Z");
    static final JsonObject VECTORS = JsonParser.parseReader(new InputStreamReader(
        Objects.requireNonNull(TestSite.class.getResourceAsStream("/action-vectors.json")),
        StandardCharsets.UTF_8)).getAsJsonObject();
    static final UUID SERVER_ID = UUID.fromString(VECTORS.get("server_id").getAsString());
    static final Map<String, PublicKey> KEYS = Map.of("k1", TestKeys.publicKey(VECTORS.get("public_key").getAsString()));

    record Answer(String path, JsonObject body) {}

    final List<Answer> answers = new CopyOnWriteArrayList<>();
    volatile JsonArray actions = new JsonArray();
    volatile JsonArray players = new JsonArray();
    volatile int leaseStatus = 200;
    volatile int resultStatus = 200;
    volatile String error = "";
    volatile Instant clock = NOW;
    private final HttpServer server;
    final BridgeHttp bridge;

    TestSite() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            try (exchange) {
                String path = exchange.getRequestURI().getPath();
                String text = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                JsonObject reply = new JsonObject();
                reply.addProperty("server_time", clock.getEpochSecond());
                int status;
                if (path.equals(ActionLoop.LEASE)) {
                    status = leaseStatus;
                    if (status == 200) reply.add("actions", actions);
                    else reply.addProperty("error", error);
                } else {
                    status = resultStatus;
                    if (path.equals(LoginGate.ENDPOINT)) reply.add("players", players);
                    answers.add(new Answer(path, JsonParser.parseString(text).getAsJsonObject()));
                }
                byte[] bytes = reply.toString().getBytes(StandardCharsets.UTF_8);
                exchange.sendResponseHeaders(status, bytes.length);
                exchange.getResponseBody().write(bytes);
            }
        });
        server.start();
        bridge = new BridgeHttp(URI.create("http://127.0.0.1:" + server.getAddress().getPort()), "key", "secret", "0.2.0");
    }

    static JsonObject vector(String name) {
        return VECTORS.getAsJsonObject("actions").getAsJsonObject(name).deepCopy();
    }

    void handOut(JsonObject... commands) {
        JsonArray list = new JsonArray();
        for (JsonObject command : commands) list.add(command);
        actions = list;
    }

    @Override
    public void close() {
        bridge.close();
        server.stop(0);
    }
}
