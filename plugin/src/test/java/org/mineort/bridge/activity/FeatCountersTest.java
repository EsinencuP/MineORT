package org.mineort.bridge.activity;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class FeatCountersTest {
    @Test
    void anOrePutBackIsNotANewOne() {
        long best = FeatCounters.honest(0, 10, 0);
        best = FeatCounters.honest(best, 10, 10); // all ten were placed
        assertEquals(10, best);
        best = FeatCounters.honest(best, 20, 10); // and mined again
        assertEquals(10, best);
        assertEquals(13, FeatCounters.honest(best, 23, 10));
    }
}
