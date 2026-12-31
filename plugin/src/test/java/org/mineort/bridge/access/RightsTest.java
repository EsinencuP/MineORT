package org.mineort.bridge.access;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Path;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mineort.bridge.access.Rights.Right;

class RightsTest {
    @Test
    void remembersWhoMayDoWhat(@TempDir Path folder) throws IOException {
        Path file = folder.resolve("rights.yml");
        UUID helper = UUID.randomUUID();
        var rights = new Rights(null, file);
        assertTrue(rights.set(helper, "Kai_Stone", Right.MAP, true));
        assertTrue(rights.set(helper, "Kai_Stone", Right.LOOK, true));
        assertFalse(rights.set(helper, "Kai_Stone", Right.MAP, true), "already so");

        var later = new Rights(null, file);
        assertEquals(Set.of(Right.MAP, Right.LOOK), later.of(helper));
        assertEquals(Map.of("Kai_Stone", "карта, примерка наград"), later.all());
        assertTrue(later.set(helper, "Kai_Stone", Right.MAP, false));
        assertTrue(later.set(helper, "Kai_Stone", Right.LOOK, false));
        assertTrue(new Rights(null, file).all().isEmpty());
    }

    @Test
    void knowsItsWords() {
        assertEquals(Right.MAP, Right.of("Map"));
        assertNull(Right.of("everything"));
    }
}
