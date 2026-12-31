package org.mineort.bridge;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Instant;
import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;
import org.junit.jupiter.api.Test;

class AdminCommandTest {
    private static final Instant NOW = Instant.parse("2026-12-31T12:00:00Z");

    private static String site(HeartbeatReporter.Signal signal) {
        return PlainTextComponentSerializer.plainText().serialize(AdminCommand.site(signal, NOW));
    }

    @Test
    void tellsWhetherTheSiteAnswers() {
        assertEquals("• Сайт ещё не ответил", site(null));
        assertEquals("✔ Сайт отвечает за 142 мс, последний сигнал 12 с назад",
            site(new HeartbeatReporter.Signal(NOW.minusSeconds(12), 142, null)));
        assertEquals("✖ Сайт: нет связи (30 с назад)",
            site(new HeartbeatReporter.Signal(NOW.minusSeconds(30), 5000, "нет связи")));
    }
}
